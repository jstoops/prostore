import { NextRequest, NextResponse } from 'next/server';
import Stripe from 'stripe';
import { PaymentError, updateOrderToPaid } from '@/lib/orders';

export async function POST(req: NextRequest) {
  let event: Stripe.Event;

  try {
    event = Stripe.webhooks.constructEvent(
      await req.text(),
      req.headers.get('stripe-signature') as string,
      process.env.STRIPE_WEBHOOK_SECRET as string
    );
  } catch (error) {
    console.warn('Stripe webhook refused:', (error as Error).message);
    return NextResponse.json({ message: 'Invalid signature' }, { status: 400 });
  }

  // Check for successful payment
  if (event.type !== 'charge.succeeded') {
    return NextResponse.json({ message: 'event is not charge.succeeded' });
  }

  const { object } = event.data;

  // Update order status
  try {
    await updateOrderToPaid({
      orderId: object.metadata.orderId,
      currency: object.currency,
      paymentResult: {
        id: object.id,
        status: 'COMPLETED',
        email_address: object.billing_details.email ?? '',
        pricePaid: (object.amount / 100).toFixed(2),
      },
    });
  } catch (error) {
    // Anything else may work later, so Stripe should send it again
    if (!(error instanceof PaymentError)) throw error;

    // Stripe has the money, so someone must look at it
    console.error(`Stripe charge ${object.id} not used: ${error.message}`);
    return NextResponse.json({ message: error.message });
  }

  return NextResponse.json({ message: 'updateOrderToPaid was successful' });
}
