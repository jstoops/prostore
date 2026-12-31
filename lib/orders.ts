import { z } from 'zod';
import { UserError } from './errors';
import { prisma } from '@/db/prisma';
import { sendPurchaseReceipt } from '@/email';
import { PaymentResult, ShippingAddress } from '@/types';

// A payment that this order can't take. Trying again won't help
export class PaymentError extends UserError {}

// Not a server action, so that the browser can't call it. Whoever calls it
// checks that the payment was completed. This checks that it's for the whole
// order, and uses it once
export async function updateOrderToPaid({
  orderId,
  paymentResult,
  currency,
}: {
  orderId: string;
  paymentResult?: PaymentResult;
  currency?: string;
}): Promise<void> {
  // Prisma would match any order without an id
  if (!z.guid().safeParse(orderId).success) {
    throw new PaymentError('Order not found');
  }

  // Get order from database
  const order = await prisma.order.findFirst({
    where: {
      id: orderId,
    },
    include: {
      orderitems: true,
    },
  });

  if (!order) throw new PaymentError('Order not found');

  if (order.isPaid) {
    // The same payment can be reported more than once
    const paidBy = (order.paymentResult as PaymentResult | null)?.id;
    if (paymentResult && paymentResult.id === paidBy) return;

    throw new PaymentError('Order is already paid');
  }

  if (
    paymentResult &&
    (currency?.toUpperCase() !== 'USD' ||
      Number(paymentResult.pricePaid) !== Number(order.totalPrice))
  ) {
    throw new PaymentError("The payment doesn't match the order's total");
  }

  // Transaction to update order and account for product stock
  const updated = await prisma.$transaction(async (tx) => {
    // Set the order to paid, unless another payment just did
    const { count } = await tx.order.updateMany({
      where: { id: orderId, isPaid: false },
      data: {
        isPaid: true,
        paidAt: new Date(),
        paymentResult,
      },
    });
    if (count === 0) return false;

    // Take the stock, always in the same order of products. Two payments at
    // the same moment could otherwise each wait for the other
    const items = order.orderitems.toSorted((a, b) =>
      a.productId < b.productId ? -1 : 1
    );
    for (const item of items) {
      await tx.product.update({
        where: { id: item.productId },
        data: { stock: { increment: -item.qty } },
      });
    }

    return true;
  });

  // Look again at who paid it
  if (!updated) return updateOrderToPaid({ orderId, paymentResult, currency });

  // Get updated order after transaction
  const updatedOrder = await prisma.order.findFirst({
    where: { id: orderId },
    include: {
      orderitems: true,
      user: { select: { name: true, email: true } },
    },
  });

  if (!updatedOrder) throw new UserError('Order not found');

  sendPurchaseReceipt({
    order: {
      ...updatedOrder,
      shippingAddress: updatedOrder.shippingAddress as ShippingAddress,
      paymentResult: updatedOrder.paymentResult as PaymentResult,
    },
  });
}
