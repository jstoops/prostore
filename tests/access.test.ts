// Who may use each server action and route. The browser can call any function
// exported from a 'use server' file, whatever the pages show. Adding one
// without deciding here who may use it fails the first test.

import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

// Records every query, except the one that reads the user's role
const queries: { name: string; args: unknown }[] = [];
let role: string | null = null;

const model = (name: string) =>
  new Proxy(
    {},
    {
      get: (_target, method: string) => async (args: unknown) => {
        const select = (args as { select?: { role?: boolean } })?.select;
        if (name === 'user' && method === 'findUnique' && select?.role) {
          return role && { role };
        }
        queries.push({ name: `${name}.${method}`, args });
        return method === 'findMany' ? [] : null;
      },
    }
  );

jest.mock('@/db/prisma', () => ({
  prisma: new Proxy(
    {},
    {
      get: (_target, name: string) =>
        name.startsWith('$')
          ? async () => {
              queries.push({ name, args: undefined });
              return [];
            }
          : model(name),
    }
  ),
}));

jest.mock('@/auth', () => ({
  auth: jest.fn(),
  signIn: jest.fn(),
  signOut: jest.fn(),
}));
jest.mock('@/lib/paypal', () => ({
  paypal: { createOrder: jest.fn(), capturePayment: jest.fn() },
}));
jest.mock('@/email', () => ({ sendPurchaseReceipt: jest.fn() }));
jest.mock('next/cache', () => ({ revalidatePath: jest.fn() }));
jest.mock('next/navigation', () => ({ redirect: jest.fn() }));
jest.mock('next/headers', () => ({
  cookies: async () => ({ get: () => ({ value: 'cart-session' }) }),
}));
jest.mock('next/dist/client/components/redirect-error', () => ({
  isRedirectError: () => false,
}));
jest.mock('bcrypt-ts-edge', () => ({ hashSync: () => 'hashed' }));

import { auth } from '@/auth';
import { paypal } from '@/lib/paypal';
import * as cart from '@/lib/actions/cart.actions';
import * as orders from '@/lib/actions/order.actions';
import * as products from '@/lib/actions/product.actions';
import * as reviews from '@/lib/actions/review.actions';
import * as users from '@/lib/actions/user.actions';
import { address, validProductInput } from './fixtures';

const root = join(__dirname, '..');

type Action = () => Promise<unknown>;
const page = { page: 1, query: 'all' };
const review = { title: 'Good', description: 'Fits', productId: 'p', rating: 5 };

const admin: Record<string, Action> = {
  createProduct: () => products.createProduct(validProductInput),
  updateProduct: () => products.updateProduct({ ...validProductInput, id: 'p' }),
  deleteProduct: () => products.deleteProduct('p'),
  getAllUsers: () => users.getAllUsers(page),
  updateUser: () =>
    users.updateUser({ id: 'u', name: 'Jane', email: 'j@x.co', role: 'admin' }),
  deleteUser: () => users.deleteUser('u'),
  getAllOrders: () => orders.getAllOrders(page),
  getOrderSummary: () => orders.getOrderSummary(),
  deleteOrder: () => orders.deleteOrder('o'),
  updateOrderToPaidCOD: () => orders.updateOrderToPaidCOD('o'),
  deliverOrder: () => orders.deliverOrder('o'),
};

// The order's shopper, or an admin
const ownOrder: Record<string, Action> = {
  getOrderById: () => orders.getOrderById('o'),
  createPayPalOrder: () => orders.createPayPalOrder('o'),
  approvePayPalOrder: () => orders.approvePayPalOrder('o', { orderID: 'P' }),
};

// Any signed-in user, for themselves
const signedIn: Record<string, Action> = {
  updaterUserAddress: () => users.updaterUserAddress(address),
  updateUserPaymentMethod: () => users.updateUserPaymentMethod({ type: 'Stripe' }),
  updateProfile: () => users.updateProfile({ name: 'Jane', email: 'j@x.co' }),
  createOrder: () => orders.createOrder(),
  getMyOrders: () => orders.getMyOrders({ page: 1 }),
  createUpdateReview: () =>
    reviews.createUpdateReview({ ...review, userId: 'someone-else' }),
  getReviewByProductId: () => reviews.getReviewByProductId({ productId: 'p' }),
};

const everyone: Record<string, Action> = {
  signInWithCredentials: () => users.signInWithCredentials(null, new FormData()),
  signUpUser: () => users.signUpUser(null, new FormData()),
  signOutUser: () => users.signOutUser(),
  getMyCart: () => cart.getMyCart(),
  addItemToCart: () => cart.addItemToCart('p'),
  removeItemFromCart: () => cart.removeItemFromCart('p'),
  getLatestProducts: () => products.getLatestProducts(),
  getProductBySlug: () => products.getProductBySlug('s'),
  getProductById: () => products.getProductById('p'),
  getAllProducts: () => products.getAllProducts(page),
  getAllCategories: () => products.getAllCategories(),
  getFeaturedProducts: () => products.getFeaturedProducts(),
  getReviews: () => reviews.getReviews({ productId: 'p' }),
};

function as(who: 'guest' | 'shopper' | 'admin') {
  role = who === 'guest' ? null : who === 'admin' ? 'admin' : 'user';
  (auth as jest.Mock).mockResolvedValue(
    who === 'guest' ? null : { user: { id: 'me', role } }
  );
}

// The message of a refused action, whether it returns or throws it
async function refusal(action: Action) {
  const result = await action().catch((error: Error) => ({
    success: false,
    message: error.message,
  }));
  const { success, message } = (result ?? {}) as Record<string, unknown>;
  return success === false ? message : undefined;
}

function filesUnder(folder: string): string[] {
  return readdirSync(join(root, folder), { withFileTypes: true }).flatMap(
    (entry) => {
      const path = join(folder, entry.name);
      if (entry.isDirectory()) return filesUnder(path);
      return /\.tsx?$/.test(path) ? [path] : [];
    }
  );
}

beforeEach(() => {
  queries.length = 0;
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
});

describe('the list', () => {
  const files = ['app', 'components', 'email', 'hooks', 'lib'].flatMap(filesUnder);

  it('has every server action', () => {
    const actionFiles = files.filter((file) =>
      /['"]use server['"]/.test(readFileSync(join(root, file), 'utf8'))
    );
    expect(actionFiles.sort()).toEqual(
      ['cart', 'order', 'product', 'review', 'user'].map((name) =>
        join('lib', 'actions', `${name}.actions.ts`)
      )
    );

    const exported = [cart, orders, products, reviews, users]
      .flatMap((file) => Object.keys(file))
      .filter((name) => name !== '__esModule');
    const listed = [admin, ownOrder, signedIn, everyone].flatMap(Object.keys);
    expect(listed.sort()).toEqual(exported.sort());
  });

  it('has every route', () => {
    // Each checks its caller: NextAuth's own, uploads (uploadthing-core.test.ts),
    // Stripe's signature (stripe-webhook.test.ts), and the secret of Vercel's
    // schedule (cancel-orders.test.ts)
    expect(files.filter((file) => /route\.tsx?$/.test(file)).sort()).toEqual([
      join('app', 'api', 'auth', '[...nextauth]', 'route.ts'),
      join('app', 'api', 'cron', 'cancel-orders', 'route.ts'),
      join('app', 'api', 'uploadthing', 'route.ts'),
      join('app', 'api', 'webhooks', 'stripe', 'route.ts'),
    ]);
  });

  it('has an admin check in every admin page', () => {
    const pages = files.filter((file) => /^app.admin.*page\.tsx$/.test(file));
    expect(pages.length).toBeGreaterThan(0);
    for (const file of pages) {
      expect([file, readFileSync(join(root, file), 'utf8')]).toEqual([
        file,
        expect.stringContaining('await requireAdmin()'),
      ]);
    }
  });
});

describe('actions for admins', () => {
  it.each(Object.entries(admin))('%s', async (_name, action) => {
    for (const who of ['guest', 'shopper'] as const) {
      as(who);
      await expect(refusal(action)).resolves.toBe('Not authorized');
      expect(queries).toEqual([]);
    }

    as('admin');
    await expect(refusal(action)).resolves.not.toBe('Not authorized');
    expect(queries).not.toEqual([]);
  });
});

describe('actions for an order’s shopper and admins', () => {
  it.each(Object.entries(ownOrder))('%s', async (_name, action) => {
    as('guest');
    await expect(refusal(action)).resolves.toBe('User is not authenticated');
    expect(queries).toEqual([]);

    // Someone else's order isn't found, because of the condition on the user
    as('shopper');
    await action();
    expect(queries).toEqual([
      {
        name: 'order.findFirst',
        args: expect.objectContaining({ where: { id: 'o', userId: 'me' } }),
      },
    ]);
    expect(paypal.createOrder).not.toHaveBeenCalled();
    expect(paypal.capturePayment).not.toHaveBeenCalled();

    queries.length = 0;
    as('admin');
    await action();
    expect(queries[0].args).toMatchObject({ where: { id: 'o' } });
    expect(queries[0].args).not.toHaveProperty('where.userId');
  });
});

describe('actions for signed-in users', () => {
  it.each(Object.entries(signedIn))('%s', async (_name, action) => {
    as('guest');
    await expect(refusal(action)).resolves.toBe('User is not authenticated');
    expect(queries).toEqual([]);

    as('shopper');
    await expect(refusal(action)).resolves.not.toBe('User is not authenticated');
    expect(queries).not.toEqual([]);
  });

  it.each(['updaterUserAddress', 'updateUserPaymentMethod', 'updateProfile'])(
    '%s only looks up the user themselves',
    async (name) => {
      as('shopper');
      await signedIn[name]();
      expect(queries).toEqual([
        { name: 'user.findUnique', args: { where: { id: 'me' } } },
      ]);
    }
  );
});

describe('actions for everyone', () => {
  it.each(Object.entries(everyone))('%s', async (_name, action) => {
    as('guest');
    const message = await refusal(action);
    expect(message).not.toBe('Not authorized');
    expect(message).not.toBe('User is not authenticated');
  });
});
