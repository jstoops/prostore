const paymentIntents = { create: jest.fn(), retrieve: jest.fn() };

jest.mock('stripe', () => ({
  __esModule: true,
  default: jest.fn(() => ({ paymentIntents })),
}));
jest.mock('@/db/prisma', () => ({
  prisma: { order: { updateMany: jest.fn() } },
}));

import { prisma } from '@/db/prisma';
import { getStripeClientSecret } from '@/lib/stripe';

const order = { id: 'order-1', totalPrice: '78.99', paymentResult: null as unknown };
const saved = { ...order, paymentResult: { id: 'pi_1' } };

describe('getStripeClientSecret', () => {
  beforeEach(() => {
    paymentIntents.create.mockResolvedValue({ id: 'pi_new', client_secret: 'secret_new' });
    (prisma.order.updateMany as jest.Mock).mockResolvedValue({ count: 1 });
  });

  it('makes one payment for the total in cents, and keeps its id on the order', async () => {
    await expect(getStripeClientSecret(order)).resolves.toBe('secret_new');

    expect(paymentIntents.create).toHaveBeenCalledWith(
      { amount: 7899, currency: 'usd', metadata: { orderId: 'order-1' } },
      { idempotencyKey: 'order-order-1-after-none' }
    );
    // Never over the payment of an order that was paid in the meantime
    expect(prisma.order.updateMany).toHaveBeenCalledWith({
      where: { id: 'order-1', isPaid: false },
      data: { paymentResult: expect.objectContaining({ id: 'pi_new' }) },
    });
  });

  it('uses the same payment again when the page is opened again', async () => {
    paymentIntents.retrieve.mockResolvedValue({
      status: 'requires_payment_method',
      client_secret: 'secret_1',
    });
    await expect(getStripeClientSecret(saved)).resolves.toBe('secret_1');
    expect(paymentIntents.retrieve).toHaveBeenCalledWith('pi_1');
    expect(paymentIntents.create).not.toHaveBeenCalled();
  });

  it.each(['succeeded', 'processing'])('offers no second payment when one is %s', async (status) => {
    paymentIntents.retrieve.mockResolvedValue({ status, client_secret: 'secret_1' });
    await expect(getStripeClientSecret(saved)).resolves.toBeNull();
    expect(paymentIntents.create).not.toHaveBeenCalled();
  });

  it('starts again when the payment was cancelled or Stripe does not know it', async () => {
    paymentIntents.retrieve.mockResolvedValueOnce({ status: 'canceled' });
    await expect(getStripeClientSecret(saved)).resolves.toBe('secret_new');
    expect(paymentIntents.create).toHaveBeenLastCalledWith(expect.anything(), {
      idempotencyKey: 'order-order-1-after-pi_1',
    });

    paymentIntents.retrieve.mockRejectedValueOnce({ code: 'resource_missing' });
    await expect(getStripeClientSecret(saved)).resolves.toBe('secret_new');
  });

  it('makes no new payment when Stripe cannot be reached', async () => {
    paymentIntents.retrieve.mockRejectedValue(new Error('stripe down'));
    await expect(getStripeClientSecret(saved)).rejects.toThrow('stripe down');
    expect(paymentIntents.create).not.toHaveBeenCalled();
  });
});
