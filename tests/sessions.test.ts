jest.mock('@/db/prisma', () => ({
  prisma: { session: { create: jest.fn(), findUnique: jest.fn(), deleteMany: jest.fn() } },
}));

import { prisma } from '@/db/prisma';
import { endSession, findSession, startSession } from '@/lib/sessions';

const find = prisma.session.findUnique as jest.Mock;
const DAY = 24 * 60 * 60 * 1000;
const saved = (expires: number) => ({
  userId: 'user-1',
  expires: new Date(Date.now() + expires),
  user: { role: 'admin' },
});

describe('sessions', () => {
  it('starts one for 30 days, and tidies up the expired ones', async () => {
    const token = await startSession('user-1');

    const { data } = (prisma.session.create as jest.Mock).mock.calls[0][0];
    expect(data).toMatchObject({ sessionToken: token, userId: 'user-1' });
    expect((data.expires.getTime() - Date.now()) / DAY).toBeCloseTo(30, 3);
    expect(prisma.session.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'user-1', expires: { lt: expect.any(Date) } },
    });
    await expect(startSession('user-1')).resolves.not.toBe(token);
  });

  it('finds the user and their role now, until it expires or is deleted', async () => {
    find.mockResolvedValue(saved(DAY));
    await expect(findSession('t')).resolves.toEqual({ userId: 'user-1', role: 'admin' });

    find.mockResolvedValue(saved(-1));
    await expect(findSession('t')).resolves.toBeNull();

    find.mockResolvedValue(null);
    await expect(findSession('t')).resolves.toBeNull();
  });

  it('ends only the one it is given', async () => {
    await endSession('t');
    expect(prisma.session.deleteMany).toHaveBeenCalledWith({ where: { sessionToken: 't' } });
  });

  it.each([undefined, null, '', { not: 'x' }])('never asks for %p', async (token) => {
    await expect(findSession(token)).resolves.toBeNull();
    await endSession(token);
    expect(find).not.toHaveBeenCalled();
    expect(prisma.session.deleteMany).not.toHaveBeenCalled();
  });
});
