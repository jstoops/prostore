import { auth } from '@/auth';
import { UserError } from './errors';
import { prisma } from '@/db/prisma';
import { redirect } from 'next/navigation';

// Every server action can be called by anyone, whatever the pages show, so
// each one that isn't public starts with one of these.

// The signed-in user's id. Never pass an id to Prisma that may be undefined:
// it leaves out the condition, and matches every row.
export async function requireUserId(): Promise<string> {
  const userId = (await auth())?.user?.id;
  if (!userId) throw new UserError('User is not authenticated');

  return userId;
}

// For pages. The middleware only sees that there is a cookie, so a session that
// was ended gets this far
export async function requireSignIn(path: string): Promise<string> {
  const userId = (await auth())?.user?.id;
  if (!userId) redirect(`/sign-in?callbackUrl=${encodeURIComponent(path)}`);

  return userId;
}

// Reads the role from the database, since the session keeps the role that the
// user had when they signed in
export async function isAdmin(): Promise<boolean> {
  const userId = (await auth())?.user?.id;
  if (!userId) return false;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true },
  });

  return user?.role === 'admin';
}

// For server actions
export async function assertAdmin(): Promise<void> {
  if (!(await isAdmin())) throw new UserError('Not authorized');
}

// For pages
export async function requireAdmin(): Promise<void> {
  if (!(await isAdmin())) redirect('/unauthorized');
}

// The orders that the user may see and pay: their own, or all for an admin.
// Goes in the query's `where`
export async function ownOrders(): Promise<{ userId?: string }> {
  const userId = await requireUserId();

  return (await isAdmin()) ? {} : { userId };
}
