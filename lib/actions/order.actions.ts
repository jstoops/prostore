'use server';

import { isRedirectError } from 'next/dist/client/components/redirect-error';
import { UserError } from '../errors';
import { convertToPlainObject, formatError, pageRange } from '../utils';
import { auth } from '@/auth';
import { getMyCart } from './cart.actions';
import { calcPrice, refreshCartItems } from '../cart';
import { getUserById } from '../users';
import { updateOrderToPaid } from '../orders';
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
      await prisma.cart.update({
        where: { id: cart.id },
        data: { items: items as Prisma.CartUpdateitemsInput[], ...prices },
      });

      return {
        success: false,
        message:
          'Prices or stock have changed, so your cart was updated. Please check it before you order',
        redirectTo: '/cart',
      };
    }

    // Create order object
    const order = insertOrderSchema.parse({
      userId: user.id,
      shippingAddress: user.address,
      paymentMethod: user.paymentMethod,
      ...prices,
    });

    // Create a transaction to create order and order items in database
    const insertedOrderId = await prisma.$transaction(async (tx) => {
      // Create order
      const insertedOrder = await tx.order.create({ data: order });
      // Create order items from the cart items
      for (const item of items) {
        await tx.orderItem.create({
          data: {
            ...item,
            orderId: insertedOrder.id,
          },
        });
      }
      // Clear cart
      await tx.cart.update({
        where: { id: cart.id },
        data: {
          items: [],
          totalPrice: 0,
          taxPrice: 0,
          shippingPrice: 0,
          itemsPrice: 0,
        },
      });

      return insertedOrder.id;
    });

    if (!insertedOrderId) throw new UserError('Order not created');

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

// What the lists of orders show
const orderRow = {
  id: true,
  createdAt: true,
  totalPrice: true,
  isPaid: true,
  paidAt: true,
  isDelivered: true,
  deliveredAt: true,
};

// Get order by id, if the user may see it
export async function getOrderById(orderId: string) {
  const data = await prisma.order.findFirst({
    where: {
      id: orderId,
      ...(await ownOrders()),
    },
    omit: { userId: true, paymentResult: true },
    include: { orderitems: true },
  });

  return convertToPlainObject(data);
}

function assertCanPayWithPayPal(order: {
  isPaid: boolean;
  paymentMethod: string;
}) {
  if (order.isPaid) throw new UserError('Order is already paid');
  if (order.paymentMethod !== 'PayPal') {
    throw new UserError("This order isn't paid with PayPal");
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

    // Update order with paypal order id, unless it was paid in the meantime
    const { count } = await prisma.order.updateMany({
      where: { id: order.id, isPaid: false },
      data: {
        paymentResult: {
          id: paypalOrder.id,
          email_address: '',
          status: '',
          pricePaid: '0',
        },
      },
    });
    if (count === 0) throw new UserError('Order is already paid');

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

    // From here PayPal may have the money, so log what goes wrong
    try {
      const capture = captureData?.purchase_units?.[0]?.payments?.captures?.[0];

      // PayPal can complete its order while the money is still pending
      if (
        captureData?.id !== paypalId ||
        captureData.status !== 'COMPLETED' ||
        capture?.status !== 'COMPLETED'
      ) {
        throw new UserError(
          'PayPal has not completed the payment. Please contact us before you pay again'
        );
      }

      // Update order to paid
      await updateOrderToPaid({
        orderId: order.id,
        currency: capture.amount?.currency_code,
        paymentResult: {
          id: captureData.id,
          status: captureData.status,
          email_address: captureData.payer?.email_address ?? '',
          pricePaid: capture.amount?.value,
        },
      });
    } catch (error) {
      console.error('PayPal payment not used:', paypalId, 'order:', order.id, error);
      throw error;
    }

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
