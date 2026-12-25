import { CartItem } from '@/types';
import { prisma } from '@/db/prisma';
import { round2 } from './utils';

// Not server actions, so that the browser can't call them

type CartProduct = {
  id: string;
  name: string;
  slug: string;
  images: string[];
  price: string;
};

// Calculate cart prices
export function calcPrice(items: CartItem[]) {
  const itemsPrice = round2(
      items.reduce((acc, item) => acc + Number(item.price) * item.qty, 0)
    ),
    shippingPrice = round2(itemsPrice > 100 ? 0 : 10),
    taxPrice = round2(0.15 * itemsPrice),
    totalPrice = round2(itemsPrice + taxPrice + shippingPrice);

  return {
    itemsPrice: itemsPrice.toFixed(2),
    shippingPrice: shippingPrice.toFixed(2),
    taxPrice: taxPrice.toFixed(2),
    totalPrice: totalPrice.toFixed(2),
  };
}

// Make a cart line from the product in the database
export function toCartItem(product: CartProduct, qty: number): CartItem {
  return {
    productId: product.id,
    name: product.name,
    slug: product.slug,
    qty,
    image: product.images[0],
    price: product.price,
  };
}

// Make the lines of a saved cart again from the products as they are now.
// `changed` says whether that changes what the shopper would get or pay
export async function refreshCartItems(items: CartItem[]) {
  const products = await prisma.product.findMany({
    where: { id: { in: items.map((item) => item.productId) } },
  });

  const current: CartItem[] = [];
  let changed = false;

  for (const item of items) {
    const product = products.find((x) => x.id === item.productId);
    const qty =
      product && Number.isInteger(item.qty)
        ? Math.min(item.qty, product.stock)
        : 0;

    if (!product || qty < 1) {
      changed = true;
      continue;
    }

    if (qty !== item.qty || Number(product.price) !== Number(item.price)) {
      changed = true;
    }
    current.push(toCartItem(product, qty));
  }

  return { items: current, changed };
}
