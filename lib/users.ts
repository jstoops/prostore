import { prisma } from '@/db/prisma';
import { UserError } from './errors';

// Not a server action, so that the browser can't call it. Whoever calls it
// checks who may see the user
export async function getUserById(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      address: true,
      paymentMethod: true,
    },
  });
  if (!user) throw new UserError('User not found');
  return user;
}
