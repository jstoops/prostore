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

import {
  addItemToCart,
  getMyCart,
  removeItemFromCart,
} from '@/lib/actions/cart.actions';
import {
  getAllOrders,
  getMyOrders,
  getOrderById,
  getOrderSummary,
} from '@/lib/actions/order.actions';
import {
  getAllProducts,
  getProductBySlug,
} from '@/lib/actions/product.actions';
import { createUpdateReview, getReviews } from '@/lib/actions/review.actions';
import { endSession, findSession, startSession } from '@/lib/sessions';
import {
  as,
  db,
  disconnect,
  emptyDatabase,
  makeOrder,
  makeProduct,
  makeUser,
} from './helpers';

beforeEach(emptyDatabase);
afterAll(disconnect);

describe('the cart', () => {
  const guest = { cartId: 'guest-1' };

  it("keeps a guest's items, up to the number in stock", async () => {
    const shirt = await makeProduct({ price: 19.99, stock: 2 });
    const add = () => as(guest, () => addItemToCart(shirt.id));

    await add();
    await add();
    await expect(add()).resolves.toEqual({
      success: false,
      message: 'Not enough stock',
    });

    await expect(as(guest, getMyCart)).resolves.toMatchObject({
      items: [{ productId: shirt.id, qty: 2, price: '19.99' }],
      itemsPrice: '39.98',
      totalPrice: '55.98',
    });
    await expect(as({ cartId: 'guest-2' }, getMyCart)).resolves.toBeUndefined();
  });

  it('removes one at a time, and then the line', async () => {
    const shirt = await makeProduct();
    await as(guest, () => addItemToCart(shirt.id));
    await as(guest, () => addItemToCart(shirt.id));

    await as(guest, () => removeItemFromCart(shirt.id));
    await expect(as(guest, getMyCart)).resolves.toMatchObject({
      items: [{ qty: 1 }],
    });
    await as(guest, () => removeItemFromCart(shirt.id));
    await expect(as(guest, getMyCart)).resolves.toMatchObject({
      items: [],
      itemsPrice: '0',
    });
  });
});

describe('orders', () => {
  it('are shown to their shopper and to admins only', async () => {
    const [jane, joe, admin] = [
      await makeUser(),
      await makeUser({ name: 'Joe' }),
      await makeUser({ role: 'admin' }),
    ];
    const shirt = await makeProduct();
    const order = await makeOrder(jane.id, 'PayPal', [shirt.id, 1]);
    const open = (userId: string) =>
      as({ userId }, () => getOrderById(order.id));

    await expect(open(jane.id)).resolves.toMatchObject({
      id: order.id,
      totalPrice: '33',
    });
    await expect(open(admin.id)).resolves.toMatchObject({ id: order.id });
    await expect(open(joe.id)).resolves.toBeNull();

    const mine = (userId: string) =>
      as({ userId }, () => getMyOrders({ page: 1 }));
    expect((await mine(jane.id)).data.map((x) => x.id)).toEqual([order.id]);
    expect((await mine(joe.id)).data).toEqual([]);
  });

  it('are found and added up for the admin', async () => {
    const admin = await makeUser({ role: 'admin' });
    const jane = await makeUser({ name: 'Jane Doe' });
    const joe = await makeUser({ name: 'Joe' });
    const shirt = await makeProduct();
    const [a, b] = [
      await makeOrder(jane.id, 'PayPal', [shirt.id, 1]),
      await makeOrder(joe.id, 'PayPal', [shirt.id, 2]),
    ];
    await db.order.update({
      where: { id: a.id },
      data: { createdAt: new Date('2026-01-31T23:00:00Z') },
    });
    await db.order.update({
      where: { id: b.id },
      data: { createdAt: new Date('2026-02-01T01:00:00Z') },
    });
    const asAdmin = <T>(act: () => Promise<T>) => as({ userId: admin.id }, act);

    const found = await asAdmin(() => getAllOrders({ page: 1, query: 'DOE' }));
    expect(found.data.map((x) => [x.id, x.user.name])).toEqual([
      [a.id, 'Jane Doe'],
    ]);

    const summary = await asAdmin(getOrderSummary);
    expect(summary).toMatchObject({
      ordersCount: 2,
      productsCount: 1,
      usersCount: 3,
    });
    expect(String(summary.totalSales._sum.totalPrice)).toBe('89');
    expect(summary.latestSales.map((x) => x.id)).toEqual([b.id, a.id]);
    expect(
      new Map(summary.salesData.map((x) => [x.month, x.totalSales]))
    ).toEqual(
      new Map([
        ['01/26', 33],
        ['02/26', 56],
      ])
    );
  });
});

describe('products', () => {
  it('are found by name, category, price and rating, and sorted', async () => {
    await makeProduct({ name: 'Polo Shirt', price: 60, rating: 4.5 });
    await makeProduct({
      name: 'Polo Hat',
      category: 'Hats',
      price: 20,
      rating: 3,
    });
    await makeProduct({ name: 'Jeans', price: 45.5, rating: 5 });
    const names = async (
      filter: Partial<Parameters<typeof getAllProducts>[0]>
    ) =>
      (await getAllProducts({ query: 'all', page: 1, ...filter })).data.map(
        (x) => x.name
      );

    await expect(names({ query: 'polo', sort: 'lowest' })).resolves.toEqual([
      'Polo Hat',
      'Polo Shirt',
    ]);
    await expect(names({ category: 'Hats' })).resolves.toEqual(['Polo Hat']);
    await expect(names({ price: '40-50' })).resolves.toEqual(['Jeans']);
    await expect(names({ rating: '4', sort: 'highest' })).resolves.toEqual([
      'Polo Shirt',
      'Jeans',
    ]);
    await expect(names({ sort: 'rating', limit: 1, page: 2 })).resolves.toEqual(
      ['Polo Shirt']
    );
  });

  it('show the average of their reviews, one for each shopper', async () => {
    const shirt = await makeProduct();
    const review = async (userId: string, rating: number) =>
      expect(
        await as({ userId }, () =>
          createUpdateReview({
            productId: shirt.id,
            userId,
            title: 'Good',
            description: 'Fits',
            rating,
          })
        )
      ).toMatchObject({ success: true });
    const [jane, joe] = [await makeUser(), await makeUser()];

    await review(jane.id, 1);
    await review(joe.id, 5);
    await review(jane.id, 4);

    await expect(getProductBySlug(shirt.slug)).resolves.toMatchObject({
      rating: '4.5',
      numReviews: 2,
    });
    expect((await getReviews({ productId: shirt.id })).data).toHaveLength(2);
  });
});

describe('sessions', () => {
  it('end by signing out, by expiring and with the account', async () => {
    const user = await makeUser({ role: 'admin' });
    const [out, old, last] = [
      await startSession(user.id),
      await startSession(user.id),
      await startSession(user.id),
    ];
    await expect(findSession(last)).resolves.toEqual({
      userId: user.id,
      role: 'admin',
    });

    await endSession(out);
    await db.session.update({
      where: { sessionToken: old },
      data: { expires: new Date(0) },
    });
    await expect(findSession(out)).resolves.toBeNull();
    await expect(findSession(old)).resolves.toBeNull();
    await expect(findSession(last)).resolves.not.toBeNull();

    await db.user.update({ where: { id: user.id }, data: { role: 'user' } });
    await expect(findSession(last)).resolves.toMatchObject({ role: 'user' });
    await db.user.delete({ where: { id: user.id } });
    await expect(findSession(last)).resolves.toBeNull();
  });
});
