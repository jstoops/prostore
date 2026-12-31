import nextConfig from '@/next.config';
import { contentSecurityPolicy, securityHeaders } from '@/lib/security-headers';

const policy = (development = false) =>
  Object.fromEntries(
    contentSecurityPolicy(development)
      .split('; ')
      .map((part) => {
        const [name, ...values] = part.split(' ');
        return [name, values];
      })
  );

describe('security headers', () => {
  it('go with every page and route', async () => {
    await expect(nextConfig.headers!()).resolves.toEqual([
      { source: '/:path*', headers: securityHeaders(false) },
    ]);
    expect(nextConfig.poweredByHeader).toBe(false);
  });

  it('keep the shop out of frames, and types and addresses as they are', () => {
    const headers = Object.fromEntries(securityHeaders(false).map((x) => [x.key, x.value]));

    expect(headers).toMatchObject({
      'X-Frame-Options': 'DENY',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Strict-Transport-Security': expect.stringMatching(/^max-age=\d{8}/),
    });
    expect(policy()).toMatchObject({
      'default-src': ["'self'"],
      'frame-ancestors': ["'none'"],
      'form-action': ["'self'"],
      'base-uri': ["'self'"],
      'object-src': ["'none'"],
    });
  });

  it('let PayPal, Stripe and UploadThing work', () => {
    expect(policy()['script-src']).toEqual(
      expect.arrayContaining(['https://*.paypal.com', 'https://js.stripe.com'])
    );
    expect(policy()['frame-src']).toEqual(
      expect.arrayContaining(['https://*.paypal.com', 'https://js.stripe.com', 'https://hooks.stripe.com'])
    );
    expect(policy()['connect-src']).toEqual(
      expect.arrayContaining(['https://api.stripe.com', 'https://*.uploadthing.com'])
    );
    expect(policy()['img-src']).toContain('https://utfs.io');
  });

  it('allow no other site as a whole, and eval only in development', () => {
    const values = Object.values(policy()).flat();
    expect(values).not.toContain('*');
    expect(values).not.toContain('https:');
    expect(values).not.toContain("'unsafe-eval'");
    expect(policy(true)['script-src']).toContain("'unsafe-eval'");
  });
});
