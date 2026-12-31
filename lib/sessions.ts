import { cache } from 'react';
import { prisma } from '@/db/prisma';

export const SESSION_MAX_AGE = 30 * 24 * 60 * 60; // 30 days

// The cookie alone can't be taken back, so each sign-in also has a row in the
// database. The session ends when the row does: by signing out, when the
// account is deleted, or when someone deletes the row

export async function startSession(userId: string) {
  const sessionToken = crypto.randomUUID();

  await prisma.session.deleteMany({
    where: { userId, expires: { lt: new Date() } },
  });
  await prisma.session.create({
    data: {
      sessionToken,
      userId,
      expires: new Date(Date.now() + SESSION_MAX_AGE * 1000),
    },
  });

  return sessionToken;
}

// The user's role now, or null when the session has ended. Pages ask several
// times, and `cache` looks it up once for each request
export const findSession = cache(async (sessionToken: unknown) => {
  // Prisma would match any session without one
  if (typeof sessionToken !== 'string' || !sessionToken) return null;

  const session = await prisma.session.findUnique({
    where: { sessionToken },
    select: { userId: true, expires: true, user: { select: { role: true } } },
  });
  if (!session || session.expires <= new Date()) return null;

  return { userId: session.userId, role: session.user.role };
});

export async function endSession(sessionToken: unknown) {
  if (typeof sessionToken !== 'string' || !sessionToken) return;

  await prisma.session.deleteMany({ where: { sessionToken } });
}
