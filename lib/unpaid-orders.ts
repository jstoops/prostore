import { prisma } from '@/db/prisma';
import { PaymentResult } from '@/types';
import { PAYMENT_HOURS } from './constants';
import { recordPayPalPayment } from './orders';
import { paypal } from './paypal';
import { releaseOrder } from './stock';
import { cancelStripePayment } from './stripe';

// Not server actions, so that the browser can't call them

const HOUR = 60 * 60 * 1000;
const PAID_LATER = 'CashOnDelivery';

// Whether it's too late to start paying. getOrderById gives dates as text,
// whatever its type says
export function paymentEnded(order: {
  paymentMethod: string;
  createdAt: Date | string;
  cancelledAt: Date | string | null;
}) {
  return (
    order.cancelledAt !== null ||
    (order.paymentMethod !== PAID_LATER &&
      new Date(order.createdAt).getTime() < Date.now() - PAYMENT_HOURS * HOUR)
  );
}

// Cancels the orders that weren't paid in time, and puts their items back in
// stock. They get an extra hour, so that a payment that was started just in
// time has ended
export async function cancelUnpaidOrders() {
  const orders = await prisma.order.findMany({
    where: {
      isPaid: false,
      cancelledAt: null,
      paymentMethod: { not: PAID_LATER },
      createdAt: { lt: new Date(Date.now() - (PAYMENT_HOURS + 1) * HOUR) },
    },
    select: { id: true, paymentMethod: true, paymentResult: true },
    orderBy: { createdAt: 'asc' },
    take: 200,
  });

  let cancelled = 0;
  let kept = 0;

  for (const order of orders) {
    try {
      if (await stopPayment(order)) {
        await releaseOrder(order.id, new Date());
        cancelled++;
        continue;
      }
      console.error('Unpaid order not cancelled, it has a payment:', order.id);
    } catch (error) {
      // The next run tries again
      console.error('Unpaid order not cancelled:', order.id, error);
    }
    kept++;
  }

  return { cancelled, kept };
}

// Makes sure that the order can't be paid any more. False when there is a
// payment already
async function stopPayment(order: {
  id: string;
  paymentMethod: string;
  paymentResult: unknown;
}) {
  const paymentId = (order.paymentResult as PaymentResult | null)?.id;
  if (!paymentId) return true;

  if (order.paymentMethod === 'Stripe') return cancelStripePayment(paymentId);

  // Only the shop can take the money from PayPal, and it no longer does. But it
  // may have been taken without the order being marked as paid
  const payment = await paypal.getOrder(paymentId);
  if (payment?.status !== 'COMPLETED') return true;

  await recordPayPalPayment(order.id, paymentId, payment);
  return false;
}
