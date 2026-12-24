import { prisma } from '@/db/prisma';

// Not a server action, so that the browser can't call it. Whoever calls it
// checks who may see the user
export async function getUserById(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    omit: { password: true },
  });
  if (!user) throw new Error('User not found');
  return user;
}
