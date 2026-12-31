'use server';

import { cookies } from 'next/headers';
import { UserError } from '../errors';
import { CartItem } from '@/types';
import { convertToPlainObject, formatError } from '../utils';
import { calcPrice, toCartItem } from '../cart';
import { auth } from '@/auth';
import { prisma } from '@/db/prisma';
import { insertCartSchema, productIdSchema } from '../validators';
import { revalidatePath } from 'next/cache';
import { Prisma } from '@prisma/client';

// Add one of a product to the cart. Everything but its id comes from the database
export async function addItemToCart(productId: string) {
  try {
    // Check for cart cookie
    const sessionCartId = (await cookies()).get('sessionCartId')?.value;
    if (!sessionCartId) throw new UserError('Cart session not found');

    // Get session and user ID
    const session = await auth();
    const userId = session?.user?.id ? (session.user.id as string) : undefined;

    // Get cart
    const cart = await getMyCart();

    // Find product in database
    const product = await prisma.product.findFirst({
      where: { id: productIdSchema.parse(productId) },
    });

    if (!product) throw new UserError('Product not found');

    // Check if item is already in cart
    const items = (cart?.items ?? []) as CartItem[];
    const existItem = items.find((x) => x.productId === product.id);
    const item = toCartItem(product, (existItem?.qty ?? 0) + 1);

    // Check stock
    if (product.stock < item.qty) throw new UserError('Not enough stock');

    if (!cart) {
      // Create new cart object
      const newCart = insertCartSchema.parse({
        userId: userId,
        items: [item],
        sessionCartId: sessionCartId,
        ...calcPrice([item]),
      });

      // Add to database
      await prisma.cart.create({
        data: newCart,
      });
    } else {
      // Replace the item, or add it
      const newItems = existItem
        ? items.map((x) => (x === existItem ? item : x))
        : [...items, item];

      // Save to database
      await prisma.cart.update({
        where: { id: cart.id },
        data: {
          items: newItems as Prisma.CartUpdateitemsInput[],
          ...calcPrice(newItems),
        },
      });
    }

    // Revalidate product page
    revalidatePath(`/product/${product.slug}`);

    return {
      success: true,
      message: `${product.name} ${existItem ? 'updated in' : 'added to'} cart`,
    };
  } catch (error) {
    return {
      success: false,
      message: formatError(error),
    };
  }
}

export async function getMyCart() {
  // Check for cart cookie
  const sessionCartId = (await cookies()).get('sessionCartId')?.value;
  if (!sessionCartId) throw new UserError('Cart session not found');

  // Get session and user ID
  const session = await auth();
  const userId = session?.user?.id ? (session.user.id as string) : undefined;

  // Get user cart from database
  const cart = await prisma.cart.findFirst({
    where: userId ? { userId: userId } : { sessionCartId: sessionCartId },
  });

  if (!cart) return undefined;

  // Convert decimals. The id in the cookie stays on the server
  return convertToPlainObject({
    id: cart.id,
    items: cart.items as CartItem[],
    itemsPrice: cart.itemsPrice.toString(),
    totalPrice: cart.totalPrice.toString(),
    shippingPrice: cart.shippingPrice.toString(),
    taxPrice: cart.taxPrice.toString(),
  });
}

export async function removeItemFromCart(productId: string) {
  try {
    // Check for cart cookie
    const sessionCartId = (await cookies()).get('sessionCartId')?.value;
    if (!sessionCartId) throw new UserError('Cart session not found');

    // Get product
    const product = await prisma.product.findFirst({
      where: { id: productIdSchema.parse(productId) },
    });
    if (!product) throw new UserError('Product not found');

    // get user cart
    const cart = await getMyCart();
    if (!cart) throw new UserError('Cart not found');

    // Check for item'
    const exist = (cart.items as CartItem[]).find(
      (x) => x.productId === productId
    );
    if (!exist) throw new UserError('Item not found');

    // Check if only one in qty
    if (exist.qty === 1) {
      // Remove from cart
      cart.items = (cart.items as CartItem[]).filter(
        (x) => x.productId !== exist.productId
      );
    } else {
      // Decrease qty
      (cart.items as CartItem[]).find((x) => x.productId === productId)!.qty =
        exist.qty - 1;
    }

    // Update cart in database
    await prisma.cart.update({
      where: { id: cart.id },
      data: {
        items: cart.items as Prisma.CartUpdateitemsInput[],
        ...calcPrice(cart.items as CartItem[]),
      },
    });

    // Revalidate product page
    revalidatePath(`/product/${product.slug}`);

    return {
      success: true,
      message: `${product.name} was removed from cart`,
    };
  } catch (error) {
    return { success: false, message: formatError(error) };
  }
}
