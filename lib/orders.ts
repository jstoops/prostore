import { z } from 'zod';
import { UserError } from './errors';
import { prisma } from '@/db/prisma';
import { sendPurchaseReceipt } from '@/email';
import { inStockOrder } from './stock';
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

  if (order.cancelledAt) throw new PaymentError('Order was cancelled');

  if (
    paymentResult &&
    (currency?.toUpperCase() !== 'USD' ||
      Number(paymentResult.pricePaid) !== Number(order.totalPrice))
  ) {
    throw new PaymentError("The payment doesn't match the order's total");
  }

  const updated = await prisma.$transaction(async (tx) => {
    // Set the order to paid, unless it was just paid or cancelled
    const { count } = await tx.order.updateMany({
      where: { id: orderId, isPaid: false, cancelledAt: null },
      data: {
        isPaid: true,
        paidAt: new Date(),
        paymentResult,
        stockTaken: true,
      },
    });
    if (count === 0) return false;

    // Orders take their stock when they're placed, except those from before
    // that was so
    for (const item of order.stockTaken ? [] : inStockOrder(order.orderitems)) {
      await tx.product.update({
        where: { id: item.productId },
        data: { stock: { increment: -item.qty } },
      });
    }

    return true;
  });

  // Look again at what happened to it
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

type PayPalPayment = {
  id?: string;
  status?: string;
  payer?: { email_address?: string };
  purchase_units?: {
    payments?: {
      captures?: {
        status: string;
        amount?: { value: string; currency_code: string };
      }[];
    };
  }[];
} | null;

// Marks an order as paid with what PayPal says about its payment. PayPal may
// have the money already, so what goes wrong is logged
export async function recordPayPalPayment(
  orderId: string,
  paypalId: string,
  payment: PayPalPayment
) {
  try {
    const capture = payment?.purchase_units?.[0]?.payments?.captures?.[0];

    // PayPal can complete its order while the money is still pending
    if (
      payment?.id !== paypalId ||
      payment.status !== 'COMPLETED' ||
      capture?.status !== 'COMPLETED'
    ) {
      throw new UserError(
        'PayPal has not completed the payment. Please contact us before you pay again'
      );
    }

    await updateOrderToPaid({
      orderId,
      currency: capture.amount?.currency_code,
      paymentResult: {
        id: payment.id,
        status: payment.status,
        email_address: payment.payer?.email_address ?? '',
        pricePaid: capture.amount?.value ?? '',
      },
    });
  } catch (error) {
    console.error(
      'PayPal payment not used:',
      paypalId,
      'order:',
      orderId,
      error
    );
    throw error;
  }
}
