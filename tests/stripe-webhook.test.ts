jest.mock('stripe', () => ({
  __esModule: true,
  default: {
    webhooks: {
      constructEvent: jest.fn(),
    },
  },
}));

jest.mock('@/lib/orders', () => ({
  PaymentError: class PaymentError extends Error {},
  updateOrderToPaid: jest.fn(),
}));

import Stripe from 'stripe';
import { PaymentError, updateOrderToPaid } from '@/lib/orders';
import { POST } from '@/app/api/webhooks/stripe/route';

function request(signature: string | null = 'sig_test') {
  return {
    text: async () => 'raw-body',
    headers: {
      get: (name: string) => (name === 'stripe-signature' ? signature : null),
    },
  } as unknown as Parameters<typeof POST>[0];
}

function charge(email: string | null = 'buyer@example.com') {
  return {
    type: 'charge.succeeded',
    data: {
      object: {
        id: 'ch_1',
        amount: 2590,
        currency: 'usd',
        metadata: { orderId: 'order-1' },
        billing_details: { email },
      },
    },
  };
}

describe('Stripe webhook', () => {
  const constructEvent = Stripe.webhooks.constructEvent as jest.Mock;

  beforeEach(() => {
    process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test';
    (updateOrderToPaid as jest.Mock).mockResolvedValue(undefined);
  });

  it('marks the order paid when a charge succeeds', async () => {
    constructEvent.mockReturnValue(charge());

    const response = await POST(request());

    expect(constructEvent).toHaveBeenCalledWith('raw-body', 'sig_test', 'whsec_test');
    expect(updateOrderToPaid).toHaveBeenCalledWith({
      orderId: 'order-1',
      currency: 'usd',
      paymentResult: {
        id: 'ch_1',
        status: 'COMPLETED',
        email_address: 'buyer@example.com',
        pricePaid: '25.90',
      },
    });
    await expect(response.json()).resolves.toEqual({
      message: 'updateOrderToPaid was successful',
    });
  });

  it('ignores other event types', async () => {
    constructEvent.mockReturnValue({ type: 'payment_intent.created', data: { object: {} } });

    const response = await POST(request(null));

    expect(constructEvent).toHaveBeenCalledWith('raw-body', null, 'whsec_test');
    expect(updateOrderToPaid).not.toHaveBeenCalled();
    await expect(response.json()).resolves.toEqual({
      message: 'event is not charge.succeeded',
    });
  });

  it('records a charge without an email', async () => {
    constructEvent.mockReturnValue(charge(null));
    await POST(request());
    expect(updateOrderToPaid).toHaveBeenCalledWith(
      expect.objectContaining({
        paymentResult: expect.objectContaining({ email_address: '' }),
      })
    );
  });

  it('refuses a bad signature with 400', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    constructEvent.mockImplementation(() => {
      throw new Error('No signatures found');
    });
    const response = await POST(request('forged'));
    expect(response.status).toBe(400);
    expect(updateOrderToPaid).not.toHaveBeenCalled();
    constructEvent.mockReset();
  });

  it('accepts and logs a charge that no order can use, so that Stripe stops sending it', async () => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    constructEvent.mockReturnValue(charge());
    (updateOrderToPaid as jest.Mock).mockRejectedValue(new PaymentError('Order not found'));

    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(log).toHaveBeenCalledWith('Stripe charge not used:', 'ch_1', 'Order not found');
  });

  it('fails when the order could not be saved, so that Stripe sends it again', async () => {
    constructEvent.mockReturnValue(charge());
    (updateOrderToPaid as jest.Mock).mockRejectedValue(new Error('database down'));
    await expect(POST(request())).rejects.toThrow('database down');
  });
});
