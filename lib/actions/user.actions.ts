'use server';
import {
  shippingAddressSchema,
  signInFormSchema,
  signUpFormSchema,
  paymentMethodSchema,
  updateProfileSchema,
  updateUserSchema,
} from '../validators';
import { signIn, signOut } from '@/auth';
import { UserError } from '../errors';
import { isRedirectError } from 'next/dist/client/components/redirect-error';
import { hashSync } from 'bcrypt-ts-edge';
import { prisma } from '@/db/prisma';
import { formatError, pageRange } from '../utils';
import { ShippingAddress } from '@/types';
import { PAGE_SIZE } from '../constants';
import { releaseOrder } from '../stock';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { getMyCart } from './cart.actions';
import { assertAdmin, requireUserId } from '../auth-guard';

// The code that auth.ts gives when there were too many attempts to sign in
const isTooMany = (error: unknown) =>
  (error as { code?: unknown } | null)?.code === 'too_many';

const TOO_MANY = 'Too many attempts. Please try again in 10 minutes';

// Sign in the user with credentials
export async function signInWithCredentials(
  prevState: unknown,
  formData: FormData
) {
  try {
    const user = signInFormSchema.parse({
      email: formData.get('email'),
      password: formData.get('password'),
    });

    await signIn('credentials', user);

    return { success: true, message: 'Signed in successfully' };
  } catch (error) {
    if (isRedirectError(error)) {
      throw error;
    }
    return {
      success: false,
      message: isTooMany(error) ? TOO_MANY : 'Invalid email or password',
    };
  }
}

// Sign user out
export async function signOutUser() {
  // get current users cart and delete it so it does not persist to next user
  const currentCart = await getMyCart();

  if (currentCart?.id) {
    await prisma.cart.delete({ where: { id: currentCart.id } });
  } else {
    console.warn('No cart found for deletion.');
  }
  await signOut();
}

// Sign up user
export async function signUpUser(prevState: unknown, formData: FormData) {
  try {
    const user = signUpFormSchema.parse({
      name: formData.get('name'),
      email: formData.get('email'),
      password: formData.get('password'),
      confirmPassword: formData.get('confirmPassword'),
    });

    const plainPassword = user.password;
    user.password = hashSync(user.password, 10);

    await prisma.user.create({
      data: {
        name: user.name,
        email: user.email,
        password: user.password,
      },
    });

    await signIn('credentials', {
      email: user.email,
      password: plainPassword,
    });

    return { success: true, message: 'User registered successfully' };
  } catch (error) {
    if (isRedirectError(error)) {
      throw error;
    }
    // The account is made by now, only signing in to it failed
    if (isTooMany(error)) {
      return {
        success: false,
        message: 'Your account is ready. Please sign in to it in 10 minutes',
      };
    }
    return { success: false, message: formatError(error) };
  }
}

// Update user address
export async function updaterUserAddress(data: ShippingAddress) {
  try {
    const userId = await requireUserId();

    const currentUser = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (!currentUser) throw new UserError('User not found');

    const address = shippingAddressSchema.parse(data);

    await prisma.user.update({
      where: { id: currentUser.id },
      data: { address },
    });

    return { success: true, message: 'User updated successfully' };
  } catch (error) {
    return { success: false, message: formatError(error) };
  }
}

// Update user's payment method
export async function updateUserPaymentMethod(
  data: z.infer<typeof paymentMethodSchema>
) {
  try {
    const userId = await requireUserId();

    const currentUser = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (!currentUser) throw new UserError('User not found');

    const paymentMethod = paymentMethodSchema.parse(data);

    await prisma.user.update({
      where: { id: currentUser.id },
      data: { paymentMethod: paymentMethod.type },
    });

    return { success: true, message: 'User updated successfully' };
  } catch (error) {
    return { success: false, message: formatError(error) };
  }
}

// Update the user profile
export async function updateProfile(user: { name: string; email: string }) {
  try {
    const userId = await requireUserId();
    const { name } = updateProfileSchema.pick({ name: true }).parse(user);

    const currentUser = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (!currentUser) throw new UserError('User not found');

    await prisma.user.update({
      where: {
        id: currentUser.id,
      },
      data: {
        name,
      },
    });

    return {
      success: true,
      message: 'User updated successfully',
    };
  } catch (error) {
    return { success: false, message: formatError(error) };
  }
}

// Get all the users
export async function getAllUsers({
  limit = PAGE_SIZE,
  page,
  query,
}: {
  limit?: number;
  page: number;
  query: string;
}) {
  await assertAdmin();

  const range = pageRange(page, limit);
  const queryFilter: Prisma.UserWhereInput =
    query && query !== 'all'
      ? {
          name: {
            contains: query,
            mode: 'insensitive',
          } as Prisma.StringFilter,
        }
      : {};

  const data = await prisma.user.findMany({
    where: {
      ...queryFilter,
    },
    select: { id: true, name: true, email: true, role: true },
    orderBy: { createdAt: 'desc' },
    ...range,
  });

  const dataCount = await prisma.user.count();

  return {
    data,
    totalPages: Math.ceil(dataCount / range.take),
  };
}

// Delete a user
export async function deleteUser(id: string) {
  try {
    await assertAdmin();

    // Deleting the user deletes their orders
    const unpaid = await prisma.order.findMany({
      where: { userId: id, isPaid: false, stockTaken: true },
      select: { id: true },
    });
    for (const order of unpaid) await releaseOrder(order.id);

    await prisma.user.delete({ where: { id } });

    revalidatePath('/admin/users');

    return { success: true, message: 'User deleted successfully' };
  } catch (error) {
    return { success: false, message: formatError(error) };
  }
}

// Update a user
export async function updateUser(data: z.infer<typeof updateUserSchema>) {
  try {
    await assertAdmin();

    const user = updateUserSchema.parse(data);

    await prisma.user.update({
      where: { id: user.id },
      data: {
        name: user.name,
        role: user.role,
      },
    });

    revalidatePath('/admin/users');

    return { success: true, message: 'User updated successfully' };
  } catch (error) {
    return { success: false, message: formatError(error) };
  }
}
