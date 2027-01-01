'use server';

import { isRedirectError } from 'next/dist/client/components/redirect-error';
import { UserError } from '../errors';
import { convertToPlainObject, formatError, pageRange } from '../utils';
import { auth } from '@/auth';
import { getMyCart } from './cart.actions';
import { calcPrice, refreshCartItems } from '../cart';
import { getUserById } from '../users';
import { recordPayPalPayment, updateOrderToPaid } from '../orders';
import { NotEnoughStock, releaseOrder, takeStock } from '../stock';
import { paymentEnded } from '../unpaid-orders';
import { assertAdmin, ownOrders, requireUserId } from '../auth-guard';
import { insertOrderSchema } from '../validators';
import { prisma } from '@/db/prisma';
import { CartItem, PaymentResult } from '@/types';
import { paypal } from '../paypal';
import { revalidatePath } from 'next/cache';
import { PAGE_SIZE } from '../constants';
import { Prisma } from '@prisma/client';

// Create order and create the order items
export async function createOrder() {
  try {
    const session = await auth();
    if (!session) throw new UserError('User is not authenticated');

    const cart = await getMyCart();
    const userId = session?.user?.id;
    if (!userId) throw new UserError('User not found');

    const user = await getUserById(userId);

    if (!cart || cart.items.length === 0) {
      return {
        success: false,
        message: 'Your cart is empty',
        redirectTo: '/cart',
      };
    }

    if (!user.address) {
      return {
        success: false,
        message: 'No shipping address',
        redirectTo: '/shipping-address',
      };
    }

    if (!user.paymentMethod) {
      return {
        success: false,
        message: 'No payment method',
        redirectTo: '/payment-method',
      };
    }

    // Use the products' prices and stock as they are now, not as they were
    // when the cart was saved
    const { items, changed } = await refreshCartItems(cart.items as CartItem[]);
    const prices = calcPrice(items);

    // Never charge for something else than the shopper was shown
    if (changed || Number(prices.totalPrice) !== Number(cart.totalPrice)) {
      return updateChangedCart(cart.id, items);
    }

    // Create order object
    const order = insertOrderSchema.parse({
      userId: user.id,
      shippingAddress: user.address,
      paymentMethod: user.paymentMethod,
      ...prices,
    });

    // Everything happens, or nothing does
    let insertedOrderId: string | null;
    try {
      insertedOrderId = await prisma.$transaction(async (tx) => {
        // Empty the cart first. Placing the same order twice at the same moment
        // waits here, and then finds another total
        const { count } = await tx.cart.updateMany({
          where: { id: cart.id, totalPrice: cart.totalPrice },
          data: {
            items: [],
            totalPrice: 0,
            taxPrice: 0,
            shippingPrice: 0,
            itemsPrice: 0,
          },
        });
        if (count === 0) return null;

        await takeStock(tx, items);

        const insertedOrder = await tx.order.create({
          data: { ...order, stockTaken: true },
        });
        // Create order items from the cart items
        for (const item of items) {
          await tx.orderItem.create({
            data: {
              ...item,
              orderId: insertedOrder.id,
            },
          });
        }

        return insertedOrder.id;
      });
    } catch (error) {
      if (!(error instanceof NotEnoughStock)) throw error;

      // Someone else just ordered it
      const now = await refreshCartItems(items);
      return updateChangedCart(cart.id, now.items);
    }

    if (!insertedOrderId) {
      return {
        success: false,
        message:
          'This cart was just ordered or changed. Please check your orders before you order again',
        redirectTo: '/user/orders',
      };
    }

    return {
      success: true,
      message: 'Order created',
      redirectTo: `/order/${insertedOrderId}`,
    };
  } catch (error) {
    if (isRedirectError(error)) throw error;
    return { success: false, message: formatError(error) };
  }
}

async function updateChangedCart(id: string, items: CartItem[]) {
  await prisma.cart.update({
    where: { id },
    data: { items: items as Prisma.CartUpdateitemsInput[], ...calcPrice(items) },
  });

  return {
    success: false,
    message:
      'Prices or stock have changed, so your cart was updated. Please check it before you order',
    redirectTo: '/cart',
  };
}

// What the lists of orders show
const orderRow = {
  id: true,
  createdAt: true,
  totalPrice: true,
  isPaid: true,
  paidAt: true,
  isDelivered: true,
  deliveredAt: true,
  cancelledAt: true,
};

// Get order by id, if the user may see it
export async function getOrderById(orderId: string) {
  const data = await prisma.order.findFirst({
    where: {
      id: orderId,
      ...(await ownOrders()),
    },
    omit: { userId: true, paymentResult: true, stockTaken: true },
    include: { orderitems: true },
  });

  return convertToPlainObject(data);
}

function assertCanPayWithPayPal(order: {
  isPaid: boolean;
  paymentMethod: string;
  createdAt: Date;
  cancelledAt: Date | null;
}) {
  if (order.isPaid) throw new UserError('Order is already paid');
  if (order.paymentMethod !== 'PayPal') {
    throw new UserError("This order isn't paid with PayPal");
  }
  if (paymentEnded(order)) {
    throw new UserError('The time to pay this order has ended');
  }
}

// Create new PayPal order
export async function createPayPalOrder(orderId: string) {
  try {
    // Get order from database, if the user may pay it
    const order = await prisma.order.findFirst({
      where: {
        id: orderId,
        ...(await ownOrders()),
      },
    });

    if (!order) throw new UserError('Order not found');
    assertCanPayWithPayPal(order);

    // Create paypal order
    const paypalOrder = await paypal.createOrder(Number(order.totalPrice));

    // Update order with paypal order id, unless it was paid or cancelled in
    // the meantime
    const { count } = await prisma.order.updateMany({
      where: { id: order.id, isPaid: false, cancelledAt: null },
      data: {
        paymentResult: {
          id: paypalOrder.id,
          email_address: '',
          status: '',
          pricePaid: '0',
        },
      },
    });
    if (count === 0) {
      throw new UserError('Order is already paid or cancelled');
    }

    return {
      success: true,
      message: 'Item order created successfully',
      data: paypalOrder.id,
    };
  } catch (error) {
    return { success: false, message: formatError(error) };
  }
}

// Approve paypal order and update order to paid
export async function approvePayPalOrder(
  orderId: string,
  data: { orderID: string }
) {
  try {
    // Get order from database, if the user may pay it
    const order = await prisma.order.findFirst({
      where: {
        id: orderId,
        ...(await ownOrders()),
      },
    });

    if (!order) throw new UserError('Order not found');

    // Check everything that can be checked before taking the money
    assertCanPayWithPayPal(order);
    const paypalId = (order.paymentResult as PaymentResult | null)?.id;
    if (!paypalId || data.orderID !== paypalId) {
      throw new UserError('This PayPal payment is out of date. Please try again');
    }

    const captureData = await paypal.capturePayment(paypalId);

    await recordPayPalPayment(order.id, paypalId, captureData);

    revalidatePath(`/order/${orderId}`);

    return { success: true, message: 'Your order has been paid' };
  } catch (error) {
    return { success: false, message: formatError(error) };
  }
}

// Get user's orders
export async function getMyOrders({
  limit = PAGE_SIZE,
  page,
}: {
  limit?: number;
  page: number;
}) {
  const userId = await requireUserId();
  const range = pageRange(page, limit);

  const data = await prisma.order.findMany({
    where: { userId },
    select: orderRow,
    orderBy: { createdAt: 'desc' },
    ...range,
  });

  const dataCount = await prisma.order.count({
    where: { userId },
  });

  return {
    data,
    totalPages: Math.ceil(dataCount / range.take),
  };
}

type SalesDataType = {
  month: string;
  totalSales: number;
}[];

// Get sales data and order summary
export async function getOrderSummary() {
  await assertAdmin();

  // Get counts for each resource
  const ordersCount = await prisma.order.count();
  const productsCount = await prisma.product.count();
  const usersCount = await prisma.user.count();

  // Calculate the total sales
  const totalSales = await prisma.order.aggregate({
    _sum: { totalPrice: true },
  });

  // Get monthly sales
  const salesDataRaw = await prisma.$queryRaw<
    Array<{ month: string; totalSales: Prisma.Decimal }>
  >`SELECT to_char("createdAt", 'MM/YY') as "month", sum("totalPrice") as "totalSales" FROM "Order" GROUP BY to_char("createdAt", 'MM/YY')`;

  const salesData: SalesDataType = salesDataRaw.map((entry) => ({
    month: entry.month,
    totalSales: Number(entry.totalSales),
  }));

  // Get latest sales
  const latestSales = await prisma.order.findMany({
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      createdAt: true,
      totalPrice: true,
      user: { select: { name: true } },
    },
    take: 6,
  });

  return {
    ordersCount,
    productsCount,
    usersCount,
    totalSales,
    latestSales,
    salesData,
  };
}

// Get all orders
export async function getAllOrders({
  limit = PAGE_SIZE,
  page,
  query,
}: {
  limit?: number;
  page: number;
  query: string;
}) {
  await assertAdmin();

  const range = pageRange(page, limit);
  const queryFilter: Prisma.OrderWhereInput =
    query && query !== 'all'
      ? {
          user: {
            name: {
              contains: query,
              mode: 'insensitive',
            } as Prisma.StringFilter,
          },
        }
      : {};

  const data = await prisma.order.findMany({
    where: {
      ...queryFilter,
    },
    orderBy: { createdAt: 'desc' },
    ...range,
    select: { ...orderRow, user: { select: { name: true } } },
  });

  const dataCount = await prisma.order.count();

  return {
    data,
    totalPages: Math.ceil(dataCount / range.take),
  };
}

// Delete an order
export async function deleteOrder(id: string) {
  try {
    await assertAdmin();

    await releaseOrder(id);
    await prisma.order.delete({ where: { id } });

    revalidatePath('/admin/orders');

    return {
      success: true,
      message: 'Order deleted successfully',
    };
  } catch (error) {
    return { success: false, message: formatError(error) };
  }
}

// Update COD order to paid
export async function updateOrderToPaidCOD(orderId: string) {
  try {
    await assertAdmin();

    const order = await prisma.order.findFirst({
      where: { id: orderId },
      select: { paymentMethod: true },
    });
    if (!order) throw new UserError('Order not found');
    if (order.paymentMethod !== 'CashOnDelivery') {
      throw new UserError('Only cash on delivery orders can be marked as paid');
    }

    await updateOrderToPaid({ orderId });

    revalidatePath(`/order/${orderId}`);

    return { success: true, message: 'Order marked as paid' };
  } catch (error) {
    return { success: false, message: formatError(error) };
  }
}

// Update COD order to delivered
export async function deliverOrder(orderId: string) {
  try {
    await assertAdmin();

    const order = await prisma.order.findFirst({
      where: {
        id: orderId,
      },
    });

    if (!order) throw new UserError('Order not found');
    if (!order.isPaid) throw new UserError('Order is not paid');

    await prisma.order.update({
      where: { id: orderId },
      data: {
        isDelivered: true,
        deliveredAt: new Date(),
      },
    });

    revalidatePath(`/order/${orderId}`);

    return {
      success: true,
      message: 'Order has been marked delivered',
    };
  } catch (error) {
    return { success: false, message: formatError(error) };
  }
}
