import { AsyncLocalStorage } from 'async_hooks';
import { PrismaClient } from '@prisma/client';
import { calcPrice, toCartItem } from '@/lib/cart';
import { prisma } from '@/db/prisma';
import { address } from '../fixtures';

// Who is calling. Two shoppers can do something at the same moment, so it
// goes with each call instead of being set for all of them
type Visitor = { userId?: string; cartId?: string };
const visitor = new AsyncLocalStorage<Visitor>();

export const as = <T>(who: Visitor, act: () => Promise<T>) =>
  visitor.run(who, act);

export const currentVisitor = () => visitor.getStore() ?? {};

// For looking at the database, and for holding locks, apart from the shop's
// own connections
export const db = new PrismaClient();

export async function emptyDatabase() {
  await db.$executeRaw`TRUNCATE "User", "Product", "Cart", "Order", "OrderItem", "Review", "Session", "Account", "VerificationToken" CASCADE`;
}

export async function disconnect() {
  await db.$disconnect();
  await prisma.$disconnect();
}

let made = 0;

export function makeProduct(
  data: {
    price?: number;
    stock?: number;
    name?: string;
    category?: string;
    rating?: number;
  } = {}
) {
  made++;
  return db.product.create({
    data: {
      name: `Shirt ${made}`,
      slug: `shirt-${made}`,
      category: 'Shirts',
      brand: 'Polo',
      description: 'A shirt',
      images: ['/images/p1.jpg'],
      price: 20,
      stock: 5,
      ...data,
    },
  });
}

export function makeUser(
  data: { role?: string; paymentMethod?: string; name?: string } = {}
) {
  made++;
  return db.user.create({
    data: {
      name: 'Jane',
      email: `jane-${made}@example.com`,
      address,
      paymentMethod: 'PayPal',
      ...data,
    },
  });
}

type Line = [productId: string, qty: number];

async function cartLines(lines: Line[]) {
  const items = [];
  for (const [id, qty] of lines) {
    const product = await db.product.findUniqueOrThrow({ where: { id } });
    items.push(
      toCartItem({ ...product, price: product.price.toString() }, qty)
    );
  }
  return items;
}

export async function makeCart(userId: string, ...lines: Line[]) {
  const items = await cartLines(lines);
  return db.cart.create({
    data: {
      userId,
      sessionCartId: `cart-of-${userId}`,
      items,
      ...calcPrice(items),
    },
  });
}

// Placed without taking stock, as orders once were
export async function makeOrder(
  userId: string,
  paymentMethod: string,
  ...lines: Line[]
) {
  const items = await cartLines(lines);
  return db.order.create({
    data: {
      userId,
      paymentMethod,
      shippingAddress: address,
      ...calcPrice(items),
      orderitems: { create: items },
    },
  });
}

export const stockOf = async (id: string) =>
  (await db.product.findUniqueOrThrow({ where: { id } })).stock;

// Makes several calls really happen at the same moment: another connection
// keeps the rows locked until every call is waiting for them. With `apart`, in
// milliseconds, they get their turn in the order given
export async function together<T>(
  table: 'Cart' | 'Order' | 'Product',
  ids: string[],
  calls: (() => Promise<T>)[],
  apart = 0
): Promise<PromiseSettledResult<T>[]> {
  let results: Promise<PromiseSettledResult<T>[]> = Promise.resolve([]);

  try {
    await db.$transaction(
      async (tx) => {
        await tx.$queryRawUnsafe(
          `SELECT id FROM "${table}" WHERE id = ANY($1::uuid[]) FOR UPDATE`,
          ids
        );
        results = Promise.allSettled(
          calls.map(async (call, i) => {
            await new Promise((resolve) => setTimeout(resolve, i * apart));
            return call();
          })
        );
        await untilWaiting(calls.length);
      },
      { timeout: 10_000 }
    );
  } finally {
    // Also after an error, or they would still run during the next test
    await results;
  }

  return results;
}

// Not in the transaction above, which would see the same answer each time
async function untilWaiting(count: number) {
  const giveUp = Date.now() + 5000;

  for (;;) {
    const [{ waiting }] = await db.$queryRaw<[{ waiting: number }]>`
      SELECT count(*)::int AS waiting FROM pg_stat_activity
      WHERE datname = current_database() AND wait_event_type = 'Lock'`;
    if (waiting >= count) return;
    if (Date.now() > giveUp) {
      throw new Error(`Only ${waiting} of ${count} calls are waiting`);
    }
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}
