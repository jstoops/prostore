import { prisma } from '@/db/prisma';

// Not server actions, so that the browser can't call them

type Transaction = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

export class NotEnoughStock extends Error {}

type Line = { productId: string; qty: number };

// Always the same order of products. Two orders at the same moment could
// otherwise each wait for the other
export const inStockOrder = <T extends Line>(items: T[]) =>
  items.toSorted((a, b) => (a.productId < b.productId ? -1 : 1));

// Call it in the transaction that makes the order, so that an error undoes it
export async function takeStock(tx: Transaction, items: Line[]) {
  for (const { productId, qty } of inStockOrder(items)) {
    const { count } = await tx.product.updateMany({
      where: { id: productId, stock: { gte: qty } },
      data: { stock: { decrement: qty } },
    });
    if (count === 0) throw new NotEnoughStock();
  }
}

// Puts an unpaid order's items back in stock, once. With a date, it also
// cancels the order
export async function releaseOrder(orderId: string, cancelledAt?: Date) {
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.order.updateMany({
      where: { id: orderId, isPaid: false, stockTaken: true },
      data: { stockTaken: false, cancelledAt },
    });

    if (count > 0) {
      const items = await tx.orderItem.findMany({ where: { orderId } });
      for (const { productId, qty } of inStockOrder(items)) {
        await tx.product.updateMany({
          where: { id: productId },
          data: { stock: { increment: qty } },
        });
      }
    } else if (cancelledAt) {
      // From before orders took stock, so there is nothing to put back
      await tx.order.updateMany({
        where: { id: orderId, isPaid: false, cancelledAt: null },
        data: { cancelledAt },
      });
    }
  });
}
