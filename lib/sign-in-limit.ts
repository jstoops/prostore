import { createHash } from 'crypto';
import { checkRateLimit } from '@vercel/firewall';
import { headers } from 'next/headers';

// The rule with this ID in Vercel's firewall says how many are allowed, and in
// how long. See "Limit sign-in attempts" in docs/runbook.md
const RULE_ID = 'sign-in';

// Whether there were too many attempts to sign in, from this network address
// or to this account. If the firewall can't say, people can still sign in
export async function tooManySignIns(email: string): Promise<boolean> {
  if (process.env.VERCEL !== '1') return false;

  // The package sends on every header it gets, so not the cookies
  const received = await headers();
  const sent = {
    host: received.get('host') ?? '',
    'x-real-ip': received.get('x-real-ip') ?? '',
    'x-forwarded-for': received.get('x-forwarded-for') ?? '',
  };
  const account = createHash('sha256').update(email.toLowerCase()).digest('hex');

  // Without a key, the package counts by network address
  const results = await Promise.all(
    [undefined, `account-${account}`].map(async (rateLimitKey) => {
      try {
        const { rateLimited, error } = await checkRateLimit(RULE_ID, {
          headers: sent,
          rateLimitKey,
          timeout: 1000,
        });
        if (error) console.error(`Sign-in limit: ${error}`);

        return rateLimited;
      } catch (error) {
        console.error('Sign-in limit: no answer from the firewall', error);
        return false;
      }
    })
  );

  return results.includes(true);
}
