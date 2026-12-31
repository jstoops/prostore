jest.mock('@/auth', () => ({
  auth: jest.fn(),
}));

jest.mock('@/db/prisma', () => ({
  prisma: { user: { findUnique: jest.fn() } },
}));

jest.mock('next/navigation', () => ({
  redirect: jest.fn(() => {
    throw new Error('REDIRECT');
  }),
}));

import { auth } from '@/auth';
import { prisma } from '@/db/prisma';
import { redirect } from 'next/navigation';
import {
  assertAdmin,
  isAdmin,
  ownOrders,
  requireAdmin,
  requireSignIn,
  requireUserId,
} from '@/lib/auth-guard';

function signedInAs(sessionRole: string, databaseRole: string | null) {
  (auth as jest.Mock).mockResolvedValue({
    user: { id: 'user-1', role: sessionRole },
  });
  (prisma.user.findUnique as jest.Mock).mockResolvedValue(
    databaseRole && { role: databaseRole }
  );
}

describe('admin checks', () => {
  it('lets an admin through', async () => {
    signedInAs('admin', 'admin');

    await expect(isAdmin()).resolves.toBe(true);
    await expect(assertAdmin()).resolves.toBeUndefined();
    await expect(requireAdmin()).resolves.toBeUndefined();
    expect(redirect).not.toHaveBeenCalled();
    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      select: { role: true },
    });
  });

  it.each([
    ['a shopper', 'user', 'user'],
    ['another case of the role', 'Admin', 'Admin'],
    ['an admin who no longer is one', 'admin', 'user'],
    ['an admin whose account is deleted', 'admin', null],
  ])('stops %s', async (_who, sessionRole, databaseRole) => {
    signedInAs(sessionRole, databaseRole);

    await expect(isAdmin()).resolves.toBe(false);
    await expect(assertAdmin()).rejects.toThrow('Not authorized');
    await expect(requireAdmin()).rejects.toThrow('REDIRECT');
    expect(redirect).toHaveBeenCalledWith('/unauthorized');
  });

  it.each([null, {}, { user: {} }])(
    'stops a visitor without asking the database',
    async (session) => {
      (auth as jest.Mock).mockResolvedValue(session);

      await expect(isAdmin()).resolves.toBe(false);
      await expect(assertAdmin()).rejects.toThrow('Not authorized');
      await expect(requireAdmin()).rejects.toThrow('REDIRECT');
      expect(prisma.user.findUnique).not.toHaveBeenCalled();
    }
  );
});

describe('user checks', () => {
  it.each([null, {}, { user: {} }])('requires a user id', async (session) => {
    (auth as jest.Mock).mockResolvedValue(session);

    await expect(requireUserId()).rejects.toThrow('User is not authenticated');
    await expect(ownOrders()).rejects.toThrow('User is not authenticated');
  });

  it('limits a shopper, but not an admin, to their own orders', async () => {
    signedInAs('user', 'user');
    await expect(requireUserId()).resolves.toBe('user-1');
    await expect(ownOrders()).resolves.toEqual({ userId: 'user-1' });

    signedInAs('admin', 'admin');
    await expect(ownOrders()).resolves.toEqual({});
  });

  it('sends a visitor from a page to sign in, and back', async () => {
    (auth as jest.Mock).mockResolvedValue(null);
    await expect(requireSignIn('/order/1')).rejects.toThrow('REDIRECT');
    expect(redirect).toHaveBeenCalledWith('/sign-in?callbackUrl=%2Forder%2F1');

    signedInAs('user', 'user');
    await expect(requireSignIn('/order/1')).resolves.toBe('user-1');
  });
});
