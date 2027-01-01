import Stripe from 'stripe';
import { prisma } from '@/db/prisma';
import { PaymentResult } from '@/types';

type StripeOrder = { id: string; totalPrice: string };

// Not a server action, so that the browser can't call it.
// Each order has one Stripe payment, however often its page is opened, so that
// it can't be paid twice. Returns null when that payment is already on its way
export async function getStripeClientSecret(order: StripeOrder) {
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY as string);
  const amount = Math.round(Number(order.totalPrice) * 100);

  // Pages don't get the payment, so that they can't send it to the browser
  const saved = await prisma.order.findUnique({
    where: { id: order.id },
    select: { paymentResult: true },
  });
  const savedId = (saved?.paymentResult as PaymentResult | null)?.id;

  if (savedId) {
    const payment = await findPayment(stripe, savedId);

    if (payment?.status === 'succeeded' || payment?.status === 'processing') {
      return null;
    }
    if (payment && payment.status !== 'canceled') return payment.client_secret;
  }

  const payment = await stripe.paymentIntents.create(
    { amount, currency: 'usd', metadata: { orderId: order.id } },
    // Two pages opened at the same moment get the same payment
    { idempotencyKey: `order-${order.id}-after-${savedId ?? 'none'}` }
  );

  await prisma.order.updateMany({
    where: { id: order.id, isPaid: false, cancelledAt: null },
    data: {
      paymentResult: {
        id: payment.id,
        status: '',
        email_address: '',
        pricePaid: '0',
      },
    },
  });

  return payment.client_secret;
}

// Returns false when the payment was made, or is on its way
export async function cancelStripePayment(id: string) {
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY as string);
  const payment = await findPayment(stripe, id);

  if (!payment || payment.status === 'canceled') return true;
  if (payment.status === 'succeeded' || payment.status === 'processing') {
    return false;
  }

  await stripe.paymentIntents.cancel(id);
  return true;
}

// Undefined when Stripe doesn't know it, such as after changing accounts
async function findPayment(stripe: Stripe, id: string) {
  try {
    return await stripe.paymentIntents.retrieve(id);
  } catch (error) {
    if ((error as { code?: string }).code === 'resource_missing') return;
    throw error;
  }
}
