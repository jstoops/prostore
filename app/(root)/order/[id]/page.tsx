import { Metadata } from 'next';
import { getOrderById } from '@/lib/actions/order.actions';
import { notFound } from 'next/navigation';
import OrderDetailsTable from './order-details-table';
import { ShippingAddress } from '@/types';
import { isAdmin, requireSignIn } from '@/lib/auth-guard';
import { getStripeClientSecret } from '@/lib/stripe';
import { paymentEnded } from '@/lib/unpaid-orders';

export const metadata: Metadata = {
  title: 'Order Details',
};

const OrderDetailsPage = async (props: {
  params: Promise<{
    id: string;
  }>;
}) => {
  const { id } = await props.params;

  await requireSignIn(`/order/${id}`);

  const order = await getOrderById(id);
  if (!order) notFound();

  const canBePaid = !order.isPaid && !paymentEnded(order);
  let client_secret = null;

  if (order.paymentMethod === 'Stripe' && canBePaid) {
    client_secret = await getStripeClientSecret(order);
  }

  return (
    <OrderDetailsTable
      order={{
        ...order,
        shippingAddress: order.shippingAddress as ShippingAddress,
      }}
      canBePaid={canBePaid}
      stripeClientSecret={client_secret}
      paypalClientId={process.env.PAYPAL_CLIENT_ID || 'sb'}
      isAdmin={await isAdmin()}
    />
  );
};

export default OrderDetailsPage;
