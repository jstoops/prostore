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
  paypal: {
    createOrder: jest.fn(),
    capturePayment: jest.fn(),
    getOrder: jest.fn(),
  },
}));

// An ES module, which Jest can't load
jest.mock('bcrypt-ts-edge', () => ({ hashSync: jest.fn() }));
jest.mock('@/lib/stripe', () => ({ cancelStripePayment: jest.fn() }));

import {
  createOrder,
  deleteOrder,
  getOrderById,
} from '@/lib/actions/order.actions';
import { deleteUser } from '@/lib/actions/user.actions';
import { updateOrderToPaid } from '@/lib/orders';
import { paypal } from '@/lib/paypal';
import { cancelStripePayment } from '@/lib/stripe';
import { releaseOrder } from '@/lib/stock';
import { cancelUnpaidOrders, paymentEnded } from '@/lib/unpaid-orders';
import {
  as,
  db,
  disconnect,
  emptyDatabase,
  makeCart,
  makeOrder,
  makeProduct,
  makeUser,
  stockOf,
  together,
} from './helpers';

let productId: string;
let log: jest.SpyInstance;

beforeEach(async () => {
  await emptyDatabase();
  productId = (await makeProduct({ price: 20, stock: 5 })).id;
  log = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  (cancelStripePayment as jest.Mock).mockResolvedValue(true);
  (paypal.getOrder as jest.Mock).mockResolvedValue({ status: 'CREATED' });
});
afterAll(disconnect);

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3600_000);

// 2 of the product, $56, placed by a new shopper
async function place(paymentMethod: string, hours = 26, paymentId?: string) {
  const user = await makeUser({ paymentMethod });
  await makeCart(user.id, [productId, 2]);
  await as({ userId: user.id }, createOrder);
  const { id } = await db.order.findFirstOrThrow({
    where: { userId: user.id },
  });
  return db.order.update({
    where: { id },
    data: {
      createdAt: hoursAgo(hours),
      paymentResult: paymentId && { id: paymentId },
    },
  });
}

const stateOf = async (id: string) => {
  const order = await db.order.findUniqueOrThrow({ where: { id } });
  return order.isPaid ? 'paid' : order.cancelledAt ? 'cancelled' : 'unpaid';
};

const pay = (orderId: string) =>
  updateOrderToPaid({
    orderId,
    currency: 'USD',
    paymentResult: {
      id: 'ch_1',
      status: 'COMPLETED',
      email_address: '',
      pricePaid: '56.00',
    },
  });

const completed = (capture: string) => ({
  id: 'PAY-1',
  status: 'COMPLETED',
  purchase_units: [
    {
      payments: {
        captures: [
          { status: capture, amount: { value: '56.00', currency_code: 'USD' } },
        ],
      },
    },
  ],
});

describe('cancelling unpaid orders', () => {
  it.each(['PayPal', 'Stripe'])(
    'puts the stock of a %s order back, once',
    async (method) => {
      const order = await place(method, 26, 'PAY-1');
      await expect(stockOf(productId)).resolves.toBe(3);

      await expect(cancelUnpaidOrders()).resolves.toEqual({
        cancelled: 1,
        kept: 0,
      });
      await expect(cancelUnpaidOrders()).resolves.toEqual({
        cancelled: 0,
        kept: 0,
      });

      await expect(stateOf(order.id)).resolves.toBe('cancelled');
      await expect(stockOf(productId)).resolves.toBe(5);
    }
  );

  it('leaves new, paid and cash on delivery orders', async () => {
    await place('PayPal', 24.5);
    await place('CashOnDelivery', 1000);

    await expect(cancelUnpaidOrders()).resolves.toEqual({
      cancelled: 0,
      kept: 0,
    });

    const paid = (
      await db.order.findFirstOrThrow({ where: { paymentMethod: 'PayPal' } })
    ).id;
    await pay(paid);
    await db.order.update({
      where: { id: paid },
      data: { createdAt: hoursAgo(1000) },
    });
    await expect(cancelUnpaidOrders()).resolves.toEqual({
      cancelled: 0,
      kept: 0,
    });
    await expect(stockOf(productId)).resolves.toBe(1);
  });

  it('puts nothing back for an order from before orders took stock', async () => {
    const order = await makeOrder((await makeUser()).id, 'PayPal', [
      productId,
      2,
    ]);
    await db.order.update({
      where: { id: order.id },
      data: { createdAt: hoursAgo(26) },
    });

    await expect(cancelUnpaidOrders()).resolves.toEqual({
      cancelled: 1,
      kept: 0,
    });

    await expect(stateOf(order.id)).resolves.toBe('cancelled');
    await expect(stockOf(productId)).resolves.toBe(5);
  });

  it('keeps an order with a Stripe payment, or when Stripe does not answer', async () => {
    const order = await place('Stripe', 26, 'pi_1');

    (cancelStripePayment as jest.Mock).mockResolvedValueOnce(false);
    await expect(cancelUnpaidOrders()).resolves.toEqual({
      cancelled: 0,
      kept: 1,
    });
    (cancelStripePayment as jest.Mock).mockRejectedValueOnce(
      new Error('stripe down')
    );
    await expect(cancelUnpaidOrders()).resolves.toEqual({
      cancelled: 0,
      kept: 1,
    });

    await expect(stateOf(order.id)).resolves.toBe('unpaid');
    await expect(stockOf(productId)).resolves.toBe(3);
    expect(log).toHaveBeenCalledTimes(2);
  });

  it('marks an order paid when PayPal has the money, and keeps it while that is pending', async () => {
    const order = await place('PayPal', 26, 'PAY-1');

    (paypal.getOrder as jest.Mock).mockResolvedValue(completed('PENDING'));
    await expect(cancelUnpaidOrders()).resolves.toEqual({
      cancelled: 0,
      kept: 1,
    });
    await expect(stateOf(order.id)).resolves.toBe('unpaid');

    (paypal.getOrder as jest.Mock).mockResolvedValue(completed('COMPLETED'));
    await cancelUnpaidOrders();
    await expect(stateOf(order.id)).resolves.toBe('paid');
    await expect(stockOf(productId)).resolves.toBe(3);
  });

  it('goes on with the next order after one that fails', async () => {
    await place('Stripe', 27, 'pi_1');
    const next = await place('Stripe', 26, 'pi_2');
    (cancelStripePayment as jest.Mock).mockRejectedValueOnce(
      new Error('stripe down')
    );

    await expect(cancelUnpaidOrders()).resolves.toEqual({
      cancelled: 1,
      kept: 1,
    });
    await expect(stateOf(next.id)).resolves.toBe('cancelled');
  });

  it.each([
    ['paid', true],
    ['cancelled', false],
  ])(
    'ends %s when that comes first at the same moment',
    async (state, payFirst) => {
      const order = await place('Stripe', 26, 'pi_1');
      const calls = [
        () => pay(order.id),
        () => releaseOrder(order.id, new Date()),
      ];

      await together(
        'Order',
        [order.id],
        payFirst ? calls : calls.reverse(),
        100
      );

      await expect(stateOf(order.id)).resolves.toBe(state);
      await expect(stockOf(productId)).resolves.toBe(payFirst ? 3 : 5);
    }
  );
});

describe('the time to pay', () => {
  it.each([
    ['PayPal', 23.9, false],
    ['Stripe', 24.1, true],
    ['CashOnDelivery', 1000, false],
  ])(
    'of a %s order after %s hours has ended: %s',
    async (method, hours, ended) => {
      const { id, userId } = await place(method, hours);
      const order = await as({ userId }, () => getOrderById(id));
      expect(paymentEnded(order!)).toBe(ended);
    }
  );

  it('has ended for a cancelled order', async () => {
    const { id, userId } = await place('PayPal', 1);
    await releaseOrder(id, new Date());
    const order = await as({ userId }, () => getOrderById(id));
    expect(paymentEnded(order!)).toBe(true);
  });
});

describe('an order with its stock taken', () => {
  it('takes no more when it is paid', async () => {
    const order = await place('Stripe');
    await pay(order.id);
    await expect(stockOf(productId)).resolves.toBe(3);
  });

  it('can not be paid once it is cancelled', async () => {
    const order = await place('Stripe');
    await cancelUnpaidOrders();

    await expect(pay(order.id)).rejects.toThrow('Order was cancelled');
    await expect(stateOf(order.id)).resolves.toBe('cancelled');
    await expect(stockOf(productId)).resolves.toBe(5);
  });

  it('gives it back when it is deleted unpaid, also with its shopper, but not when paid', async () => {
    const admin = { userId: (await makeUser({ role: 'admin' })).id };

    const first = await place('CashOnDelivery');
    await as(admin, () => deleteOrder(first.id));
    await expect(stockOf(productId)).resolves.toBe(5);

    const second = await place('CashOnDelivery');
    await as(admin, () => deleteUser(second.userId));
    await expect(stockOf(productId)).resolves.toBe(5);

    const third = await place('Stripe');
    await pay(third.id);
    await as(admin, () => deleteOrder(third.id));
    await expect(stockOf(productId)).resolves.toBe(3);
    await expect(db.order.count()).resolves.toBe(0);
  });
});
