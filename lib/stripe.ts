import Stripe from 'stripe';
import { prisma } from '@/db/prisma';
import { PaymentResult } from '@/types';

type StripeOrder = { id: string; totalPrice: string; paymentResult: unknown };

// Not a server action, so that the browser can't call it.
// Each order has one Stripe payment, however often its page is opened, so that
// it can't be paid twice. Returns null when that payment is already on its way
export async function getStripeClientSecret(order: StripeOrder) {
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY as string);
  const amount = Math.round(Number(order.totalPrice) * 100);
  const savedId = (order.paymentResult as PaymentResult | null)?.id;

  if (savedId) {
    const saved = await findPayment(stripe, savedId);

    if (saved?.status === 'succeeded' || saved?.status === 'processing') {
      return null;
    }
    if (saved && saved.status !== 'canceled') return saved.client_secret;
  }

  const payment = await stripe.paymentIntents.create(
    { amount, currency: 'usd', metadata: { orderId: order.id } },
    // Two pages opened at the same moment get the same payment
    { idempotencyKey: `order-${order.id}-after-${savedId ?? 'none'}` }
  );

  await prisma.order.updateMany({
    where: { id: order.id, isPaid: false },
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

// Undefined when Stripe doesn't know it, such as after changing accounts
async function findPayment(stripe: Stripe, id: string) {
  try {
    return await stripe.paymentIntents.retrieve(id);
  } catch (error) {
    if ((error as { code?: string }).code === 'resource_missing') return;
    throw error;
  }
}
