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

import { createOrder } from '@/lib/actions/order.actions';
import {
  as,
  db,
  disconnect,
  emptyDatabase,
  makeCart,
  makeProduct,
  makeUser,
  together,
} from './helpers';
import { address } from '../fixtures';

beforeEach(emptyDatabase);
afterAll(disconnect);

const order = (userId: string) => as({ userId }, createOrder);

describe('placing an order', () => {
  it('saves the order with its items and empties the cart', async () => {
    const user = await makeUser();
    const shirt = await makeProduct({ price: 19.99 });
    const hat = await makeProduct({ price: 5.5 });
    await makeCart(user.id, [shirt.id, 2], [hat.id, 1]);

    const result = await order(user.id);

    const saved = await db.order.findFirstOrThrow({
      include: { orderitems: { orderBy: { qty: 'desc' } } },
    });
    expect(result).toEqual({
      success: true,
      message: 'Order created',
      redirectTo: `/order/${saved.id}`,
    });
    expect(saved).toMatchObject({
      userId: user.id,
      shippingAddress: address,
      paymentMethod: 'PayPal',
      isPaid: false,
    });
    expect(
      [
        saved.itemsPrice,
        saved.taxPrice,
        saved.shippingPrice,
        saved.totalPrice,
      ].map(String)
    ).toEqual(['45.48', '6.82', '10', '62.3']);
    expect(
      saved.orderitems.map((x) => [x.productId, x.qty, String(x.price)])
    ).toEqual([
      [shirt.id, 2, '19.99'],
      [hat.id, 1, '5.5'],
    ]);

    const cart = await db.cart.findFirstOrThrow();
    expect([cart.items, String(cart.totalPrice)]).toEqual([[], '0']);
    await expect(order(user.id)).resolves.toMatchObject({
      redirectTo: '/cart',
    });
    await expect(db.order.count()).resolves.toBe(1);
  });

  it.each([
    ['the price', { price: 25 }, '25', 2],
    ['the stock', { stock: 1 }, '20', 1],
  ])(
    'makes no order when %s has changed, but updates the cart',
    async (_what, data, price, qty) => {
      const user = await makeUser();
      const shirt = await makeProduct({ price: 20 });
      await makeCart(user.id, [shirt.id, 2]);
      await db.product.update({ where: { id: shirt.id }, data });

      await expect(order(user.id)).resolves.toMatchObject({
        success: false,
        redirectTo: '/cart',
      });

      await expect(db.order.count()).resolves.toBe(0);
      const cart = await db.cart.findFirstOrThrow();
      expect(cart.items).toEqual([expect.objectContaining({ price, qty })]);
    }
  );

  it('leaves nothing behind when it fails part-way', async () => {
    const user = await makeUser();
    const shirt = await makeProduct();
    // The database refuses the same product twice in one order, by which time
    // the order and its first line are written
    await makeCart(user.id, [shirt.id, 1], [shirt.id, 1]);

    await expect(order(user.id)).resolves.toMatchObject({ success: false });

    await expect(db.order.count()).resolves.toBe(0);
    await expect(db.orderItem.count()).resolves.toBe(0);
    expect((await db.cart.findFirstOrThrow()).items).toHaveLength(2);
  });

  // Known problems, in docs/maintenance-plan.md. When one is fixed its test
  // fails here: then change `it.failing` to `it`

  it.failing('F-01: sells the last one only once', async () => {
    const shirt = await makeProduct({ stock: 1 });
    const [jane, joe] = [await makeUser(), await makeUser()];
    await makeCart(jane.id, [shirt.id, 1]);
    await makeCart(joe.id, [shirt.id, 1]);

    await order(jane.id);
    await order(joe.id);

    await expect(db.order.count()).resolves.toBe(1);
  });

  it.failing(
    'F-02: makes one order when Place Order is sent twice',
    async () => {
      const user = await makeUser();
      const shirt = await makeProduct();
      const cart = await makeCart(user.id, [shirt.id, 1]);

      await together(
        'Cart',
        [cart.id],
        [() => order(user.id), () => order(user.id)]
      );

      await expect(db.order.count()).resolves.toBe(1);
    }
  );
});
