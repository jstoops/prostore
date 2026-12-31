import { IMAGE_HOSTS } from './images';

// The hosts are from PayPal's and Stripe's own guides:
// https://developer.paypal.com/sdk/js/csp/
// https://docs.stripe.com/security/guide
const PAYPAL =
  'https://*.paypal.com https://*.paypalobjects.com https://*.venmo.com';
const STRIPE = 'https://js.stripe.com https://*.js.stripe.com';
const LINK = 'https://link.com https://*.link.com';

// Next.js needs inline scripts, and in development also eval
export function contentSecurityPolicy(development: boolean): string {
  const policy = {
    'default-src': "'self'",
    'script-src': `'self' 'unsafe-inline' ${PAYPAL} ${STRIPE}${
      development ? " 'unsafe-eval'" : ''
    }`,
    'style-src': "'self' 'unsafe-inline'",
    'img-src': `'self' data: blob: ${IMAGE_HOSTS.map((x) => `https://${x}`).join(
      ' '
    )} ${PAYPAL} https://*.stripe.com https://*.link.com`,
    'font-src': "'self'",
    'connect-src': `'self' ${PAYPAL} https://api.stripe.com ${LINK} https://*.uploadthing.com${
      development ? ' ws:' : ''
    }`,
    'frame-src': `${PAYPAL} ${STRIPE} https://hooks.stripe.com ${LINK}`,
    'frame-ancestors': "'none'",
    'form-action': "'self'",
    'base-uri': "'self'",
    'object-src': "'none'",
  };

  return Object.entries(policy)
    .map(([name, value]) => `${name} ${value}`)
    .join('; ');
}

export const securityHeaders = (development: boolean) => [
  {
    key: 'Content-Security-Policy',
    value: contentSecurityPolicy(development),
  },
  { key: 'X-Frame-Options', value: 'DENY' }, // for older browsers
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=()',
  },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000' },
];
