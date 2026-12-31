jest.mock('next/headers', () => ({ headers: jest.fn() }));
jest.mock('@vercel/firewall', () => ({ checkRateLimit: jest.fn() }));

import { checkRateLimit } from '@vercel/firewall';
import { headers } from 'next/headers';
import { tooManySignIns } from '@/lib/sign-in-limit';

const check = checkRateLimit as jest.Mock;
const keys = () => check.mock.calls.map(([, options]) => options.rateLimitKey);

describe('tooManySignIns', () => {
  const vercel = process.env.VERCEL;
  let logged: jest.SpyInstance;

  beforeEach(() => {
    process.env.VERCEL = '1';
    logged = jest.spyOn(console, 'error').mockImplementation(() => {});
    check.mockReset().mockResolvedValue({ rateLimited: false });
    (headers as jest.Mock).mockResolvedValue(
      new Headers({
        host: 'shop.example',
        'x-real-ip': '192.0.2.1',
        'x-forwarded-for': '192.0.2.1',
        cookie: 'authjs.session-token=secret',
      })
    );
  });

  afterEach(() => {
    logged.mockRestore();
    if (vercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = vercel;
  });

  it('counts by network address and by account, whatever the letter case', async () => {
    await expect(tooManySignIns('Jane@Example.com')).resolves.toBe(false);
    await tooManySignIns('jane@example.com');
    await tooManySignIns('other@example.com');

    expect(check.mock.calls.every(([id]) => id === 'sign-in')).toBe(true);
    const [address, jane, , sameJane, , other] = keys();
    expect(address).toBeUndefined(); // the package uses the network address
    expect(jane).toBe(sameJane);
    expect(jane).not.toBe(other);
  });

  it('sends neither the email nor the cookies', async () => {
    await tooManySignIns('jane@example.com');

    expect(keys().join()).not.toContain('jane');
    for (const [, options] of check.mock.calls) {
      expect(Object.keys(options.headers).sort()).toEqual([
        'host',
        'x-forwarded-for',
        'x-real-ip',
      ]);
    }
  });

  it.each([
    ['the network address', [true, false]],
    ['the account', [false, true]],
  ])('is true when %s has had too many', async (_which, answers) => {
    for (const rateLimited of answers) check.mockResolvedValueOnce({ rateLimited });
    await expect(tooManySignIns('jane@example.com')).resolves.toBe(true);
  });

  it('still counts one when the other gets no answer', async () => {
    check.mockRejectedValueOnce(new Error('timeout')).mockResolvedValueOnce({ rateLimited: true });
    await expect(tooManySignIns('jane@example.com')).resolves.toBe(true);
  });

  it.each([
    ['the firewall does not answer', () => check.mockRejectedValue(new Error('timeout'))],
    ['the rule is missing', () => check.mockResolvedValue({ rateLimited: false, error: 'not-found' })],
  ])('lets people sign in, and logs it, when %s', async (_when, set) => {
    set();
    await expect(tooManySignIns('jane@example.com')).resolves.toBe(false);
    expect(logged).toHaveBeenCalled();
  });

  it('sends empty headers when Vercel gives none', async () => {
    (headers as jest.Mock).mockResolvedValue(new Headers());
    await expect(tooManySignIns('jane@example.com')).resolves.toBe(false);
  });

  it('does nothing outside Vercel', async () => {
    delete process.env.VERCEL;
    await expect(tooManySignIns('jane@example.com')).resolves.toBe(false);
    expect(check).not.toHaveBeenCalled();
  });
});
