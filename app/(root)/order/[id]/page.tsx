import { Metadata } from 'next';
import { getOrderById } from '@/lib/actions/order.actions';
import { notFound } from 'next/navigation';
import OrderDetailsTable from './order-details-table';
import { ShippingAddress } from '@/types';
import { isAdmin, requireSignIn } from '@/lib/auth-guard';
import { getStripeClientSecret } from '@/lib/stripe';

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

  let client_secret = null;

  // Check if not paid and using stripe
  if (order.paymentMethod === 'Stripe' && !order.isPaid) {
    client_secret = await getStripeClientSecret(order);
  }

  return (
    <OrderDetailsTable
      order={{
        ...order,
        shippingAddress: order.shippingAddress as ShippingAddress,
      }}
      stripeClientSecret={client_secret}
      paypalClientId={process.env.PAYPAL_CLIENT_ID || 'sb'}
      isAdmin={await isAdmin()}
    />
  );
};

export default OrderDetailsPage;
