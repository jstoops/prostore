jest.mock('@/lib/unpaid-orders', () => ({ cancelUnpaidOrders: jest.fn() }));

import { readFileSync } from 'fs';
import { join } from 'path';
import { NextRequest } from 'next/server';
import { GET } from '@/app/api/cron/cancel-orders/route';
import { cancelUnpaidOrders } from '@/lib/unpaid-orders';

const SECRET = 'only-for-tests-123';
const call = (authorization?: string) =>
  GET(
    new NextRequest('http://localhost/api/cron/cancel-orders', {
      headers: authorization ? { authorization } : {},
    })
  );

describe('the schedule that cancels unpaid orders', () => {
  const original = process.env.CRON_SECRET;

  beforeEach(() => {
    process.env.CRON_SECRET = SECRET;
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  afterAll(() => {
    if (original === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = original;
  });

  it('runs for a caller with the secret', async () => {
    (cancelUnpaidOrders as jest.Mock).mockResolvedValue({
      cancelled: 2,
      kept: 1,
    });
    const answer = await call(`Bearer ${SECRET}`);
    expect(answer.status).toBe(200);
    await expect(answer.json()).resolves.toEqual({ cancelled: 2, kept: 1 });
  });

  it('refuses everyone else, and everyone when no secret is set', async () => {
    for (const sent of [undefined, 'Bearer wrong', SECRET, 'Bearer ']) {
      expect((await call(sent)).status).toBe(401);
    }
    for (const unset of ['', undefined]) {
      if (unset === undefined) delete process.env.CRON_SECRET;
      else process.env.CRON_SECRET = unset;
      for (const sent of [undefined, 'Bearer ', 'Bearer undefined']) {
        expect((await call(sent)).status).toBe(401);
      }
    }
    expect(cancelUnpaidOrders).not.toHaveBeenCalled();
  });

  it('is in vercel.json', () => {
    const { crons } = JSON.parse(
      readFileSync(join(__dirname, '../vercel.json'), 'utf8')
    );
    expect(crons.map((cron: { path: string }) => cron.path)).toEqual([
      '/api/cron/cancel-orders',
    ]);
  });
});
