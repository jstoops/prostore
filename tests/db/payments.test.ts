jest.mock('@/auth', () => ({
  auth: async () => {
    const { userId } = jest.requireActual('./helpers').currentVisitor();
    return userId ? { user: { id: userId } } : null;
  },
}));
jest.mock('next/headers', () => ({
  cookies: async () => {
    const { userId, cartId } = jest.requireActual('./helpers').currentVisitor();
    return { get: () => ({ value: cartId ?? `cart-of-${userId}` }) };
  },
}));
jest.mock('next/cache', () => ({ revalidatePath: jest.fn() }));
jest.mock('@/email', () => ({ sendPurchaseReceipt: jest.fn() }));
jest.mock('@/lib/paypal', () => ({
  paypal: { createOrder: jest.fn(), capturePayment: jest.fn() },
}));

import Stripe from 'stripe';
import { NextRequest } from 'next/server';
import { POST } from '@/app/api/webhooks/stripe/route';
import {
  approvePayPalOrder,
  createPayPalOrder,
  deliverOrder,
  updateOrderToPaidCOD,
} from '@/lib/actions/order.actions';
import { updateOrderToPaid } from '@/lib/orders';
import { paypal } from '@/lib/paypal';
import {
  as,
  db,
  disconnect,
  emptyDatabase,
  makeOrder,
  makeProduct,
  makeUser,
  stockOf,
  together,
} from './helpers';

const SECRET = 'whsec_only_for_tests';
const MISSING = '11111111-1111-4111-8111-111111111111';

let userId: string;
let productId: string;

beforeEach(async () => {
  process.env.STRIPE_WEBHOOK_SECRET = SECRET;
  await emptyDatabase();
  userId = (await makeUser()).id;
  productId = (await makeProduct({ price: 20, stock: 5 })).id;
});
afterEach(() => jest.restoreAllMocks());
afterAll(disconnect);

// 2 of the product: $40 + $6 tax + $10 shipping
const orderOf = (method: string) => makeOrder(userId, method, [productId, 2]);

const pay = (orderId: string, paymentId: string, pricePaid = '56.00') =>
  updateOrderToPaid({
    orderId,
    currency: 'USD',
    paymentResult: {
      id: paymentId,
      status: 'COMPLETED',
      email_address: '',
      pricePaid,
    },
  });

const paymentOf = async (id: string) => {
  const { isPaid, paymentResult } = await db.order.findUniqueOrThrow({
    where: { id },
  });
  return [isPaid, (paymentResult as { id: string } | null)?.id];
};

const outcome = (results: PromiseSettledResult<unknown>[]) =>
  results
    .map((x) =>
      x.status === 'fulfilled' ? 'accepted' : (x.reason as Error).message
    )
    .sort();

describe('paying an order', () => {
  it('marks it paid and takes the stock', async () => {
    const order = await orderOf('PayPal');
    await pay(order.id, 'PAY-1');

    await expect(paymentOf(order.id)).resolves.toEqual([true, 'PAY-1']);
    await expect(stockOf(productId)).resolves.toBe(3);
  });

  it('accepts one of two payments at the same moment', async () => {
    const order = await orderOf('PayPal');

    const results = await together(
      'Order',
      [order.id],
      [() => pay(order.id, 'PAY-1'), () => pay(order.id, 'PAY-2')]
    );

    expect(outcome(results)).toEqual(['Order is already paid', 'accepted']);
    const winner = results[0].status === 'fulfilled' ? 'PAY-1' : 'PAY-2';
    await expect(paymentOf(order.id)).resolves.toEqual([true, winner]);
    await expect(stockOf(productId)).resolves.toBe(3);
  });

  it('takes the stock once when one payment is reported twice at the same moment', async () => {
    const order = await orderOf('Stripe');

    const results = await together(
      'Order',
      [order.id],
      [() => pay(order.id, 'ch_1'), () => pay(order.id, 'ch_1')]
    );

    expect(outcome(results)).toEqual(['accepted', 'accepted']);
    await expect(stockOf(productId)).resolves.toBe(3);
  });

  it('takes the stock of both orders when two are paid at the same moment', async () => {
    const orders = [await orderOf('PayPal'), await orderOf('PayPal')];

    const results = await together(
      'Product',
      [productId],
      orders.map((order, i) => () => pay(order.id, `PAY-${i}`))
    );

    expect(outcome(results)).toEqual(['accepted', 'accepted']);
    await expect(stockOf(productId)).resolves.toBe(1);
  });

  it('accepts two orders of the same products, listed the other way round, at the same moment', async () => {
    const other = (await makeProduct({ price: 20, stock: 5 })).id;
    const orders = [
      await makeOrder(userId, 'PayPal', [productId, 1], [other, 1]),
      await makeOrder(userId, 'PayPal', [other, 1], [productId, 1]),
    ];

    const results = await together(
      'Product',
      [productId, other],
      orders.map((order, i) => () => pay(order.id, `PAY-${i}`))
    );

    expect(outcome(results)).toEqual(['accepted', 'accepted']);
    await expect(stockOf(productId)).resolves.toBe(3);
    await expect(stockOf(other)).resolves.toBe(3);
  });

  it('leaves it unpaid when the stock can not be written', async () => {
    const order = await orderOf('PayPal');
    // The lowest number that fits, so that taking 2 fails
    await db.product.update({
      where: { id: productId },
      data: { stock: -2147483648 },
    });

    await expect(pay(order.id, 'PAY-1')).rejects.toThrow();
    await expect(paymentOf(order.id)).resolves.toEqual([false, undefined]);
  });
});

describe('PayPal', () => {
  it('keeps the payment on the order, takes the money and marks it paid', async () => {
    const order = await orderOf('PayPal');
    (paypal.createOrder as jest.Mock).mockResolvedValue({ id: 'PAY-1' });
    (paypal.capturePayment as jest.Mock).mockResolvedValue({
      id: 'PAY-1',
      status: 'COMPLETED',
      purchase_units: [
        {
          payments: {
            captures: [
              {
                status: 'COMPLETED',
                amount: { value: '56.00', currency_code: 'USD' },
              },
            ],
          },
        },
      ],
    });

    await as({ userId }, () => createPayPalOrder(order.id));
    expect(paypal.createOrder).toHaveBeenCalledWith(56);
    await expect(paymentOf(order.id)).resolves.toEqual([false, 'PAY-1']);

    await expect(
      as({ userId }, () => approvePayPalOrder(order.id, { orderID: 'PAY-1' }))
    ).resolves.toEqual({ success: true, message: 'Your order has been paid' });
    await expect(paymentOf(order.id)).resolves.toEqual([true, 'PAY-1']);
  });

  it('changes no order but the one that the shopper pays', async () => {
    const other = await makeOrder((await makeUser()).id, 'PayPal', [
      productId,
      1,
    ]);
    await orderOf('PayPal');
    (paypal.createOrder as jest.Mock).mockResolvedValue({ id: 'PAY-1' });

    for (const id of [other.id, undefined as unknown as string]) {
      await as({ userId }, () => createPayPalOrder(id));
      await expect(paymentOf(other.id)).resolves.toEqual([false, undefined]);
    }
  });
});

describe("Stripe's webhook", () => {
  const send = (
    orderId: string | undefined,
    amount = 5600,
    secret = SECRET
  ) => {
    const body = JSON.stringify({
      type: 'charge.succeeded',
      data: {
        object: {
          id: 'ch_1',
          amount,
          currency: 'usd',
          metadata: { orderId },
          billing_details: { email: 'jane@example.com' },
        },
      },
    });
    return POST(
      new NextRequest('http://localhost/api/webhooks/stripe', {
        method: 'POST',
        body,
        headers: {
          'stripe-signature': Stripe.webhooks.generateTestHeaderString({
            payload: body,
            secret,
          }),
        },
      })
    );
  };

  it('marks the order paid, also when it is sent again', async () => {
    const order = await orderOf('Stripe');

    expect((await send(order.id)).status).toBe(200);
    expect((await send(order.id)).status).toBe(200);

    await expect(paymentOf(order.id)).resolves.toEqual([true, 'ch_1']);
    await expect(stockOf(productId)).resolves.toBe(3);
  });

  it('changes nothing for another amount, an unknown order or a wrong signature', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    const order = await orderOf('Stripe');

    expect((await send(order.id, 100)).status).toBe(200);
    expect((await send(undefined)).status).toBe(200);
    expect((await send(MISSING)).status).toBe(200);
    expect((await send(order.id, 5600, 'whsec_another')).status).toBe(400);

    await expect(paymentOf(order.id)).resolves.toEqual([false, undefined]);
    await expect(stockOf(productId)).resolves.toBe(5);
  });
});

describe('cash on delivery', () => {
  it('is marked paid and then delivered by an admin only', async () => {
    const admin = (await makeUser({ role: 'admin' })).id;
    const order = await orderOf('CashOnDelivery');
    const paid = (who: string) =>
      as({ userId: who }, () => updateOrderToPaidCOD(order.id));

    await expect(paid(userId)).resolves.toEqual({
      success: false,
      message: 'Not authorized',
    });
    await expect(paid(admin)).resolves.toMatchObject({ success: true });
    await expect(
      as({ userId: admin }, () => deliverOrder(order.id))
    ).resolves.toMatchObject({ success: true });

    await expect(
      db.order.findUniqueOrThrow({ where: { id: order.id } })
    ).resolves.toMatchObject({
      isPaid: true,
      isDelivered: true,
      paymentResult: null,
    });
    await expect(stockOf(productId)).resolves.toBe(3);
  });
});
