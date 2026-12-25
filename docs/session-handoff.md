# Session handoff

Practical notes for picking up the work in [maintenance-plan.md](maintenance-plan.md) in a new session. Read
the plan first. Releasing, tasks and common problems are in [runbook.md](runbook.md).

**What to do next, and the open questions,** are in [next-session.md](next-session.md).

## Where things stand (2026-12-24)

The code was reviewed and these documents written (#3). The build is fixed, CI and CodeQL run (#4),
the packages are up to date within their major versions, and Zod is on 4. `npm audit` is clean.

**Start here:** the security fixes ([task 4](maintenance-plan.md#4-security-review-and-fixes)), before the functionality ones.
Who may do what, prices and quantities, and payments are done; accounts and sessions come next.

**The maintainer's original [implementation-plan.md](implementation-plan.md) is in** (#9), as rough notes. Parts are out of date, so don't follow
it as instructions. Tidying it, and moving its reasons to the specification and the architecture, is
[task 10](maintenance-plan.md#10-clean-up-the-implementation-plan).

**The security findings aren't in this repository.** They're in the maintainer's private security repository.

**Only the maintainer can do these:**

- Require the CI jobs on `main` ([task 2](maintenance-plan.md#2-add-ci)).
- Go through [the settings](security-review.md#4-settings-outside-the-code).
- Answer the [decisions](maintenance-plan.md#decisions-for-the-maintainer), first 1.

## Workflow

Taken from the maintainer's ProShop project, and to be confirmed for this one:

- **One area per pull request,** on its own branch from the latest `main`. Open one only when asked. The
  maintainer reviews and merges.
- **Pull requests say** what changed, the bugs found, how the tests were checked against the old code, and changes
  in behaviour.
- **Update with the change:** the [specification](specification.md) when the shop does something new, the
  [decision log](architecture.md#design-decision-log) for a design decision, and the
  [release notes](release-notes.md) once the pull request has a number.
- **The repository is public.** Never commit keys or database addresses, or describe a weakness that isn't fixed.

## Commands

```bash
npm ci                      # also runs prisma generate
npm run dev                 # port 3000; needs .env with a Neon database
npm run lint
npm run typecheck
npm test                    # all unit tests, about 5 seconds
npm test -- cart            # one file
npm run test:coverage       # enforces the minimums in jest.config.ts
npm run build               # needs STRIPE_SECRET_KEY and RESEND_API_KEY set to anything
```

- **On Windows,** `TZ=UTC jest` in the test scripts doesn't work in Command Prompt or PowerShell. Use
  `npx jest`: `jest.setup.ts` sets the time zone too.
- **A `.env` with PayPal keys** turns on the 3 sandbox tests in `paypal.test.ts`, which use the network.

## In a cloud session

- **The hosted database can't be reached,** and its address must never be pasted into the chat.
- **To run the real shop,** use the container's PostgreSQL 16. `db/prisma.ts` only speaks to Neon, so in a
  **throwaway copy** (with its own `node_modules`, not a link) replace the adapter with a plain `new PrismaClient()`, then `npx prisma migrate deploy`, load
  the seed, build and `npx next start`. Set `AUTH_SECRET` and `AUTH_TRUST_HOST=true`. This is how the "Seen"
  problems in the plan were reproduced. Task 5 makes the copy unnecessary.
- **PayPal, Stripe, Resend and UploadThing are blocked.** A small local server can stand in for the first two: set
  `PAYPAL_API_URL`, and in the copy give `new Stripe` a `host`, `port` and `protocol`. To try the Stripe webhook, sign a made-up event with
  `stripe.webhooks.generateTestHeaderString`.
- **Only `gh api` (REST) works,** not `gh pr`.

## How the tests work

- They're in `tests/`, run in Node with ts-jest, and have shared data in `tests/fixtures.ts`.
- **Everything outside is mocked** with `jest.mock`: `@/db/prisma`, `@/auth`, `next/headers`, `next/cache`, PayPal,
  Stripe and Resend. A test shows that a query was *asked for*, not that it works.
- `tests/mocks/query-string.js` stands in for `query-string`, which Jest can't load (it's an ES module).
- ts-jest uses `isolatedModules`, so **tests don't check types.** CI runs `npm run typecheck` as well.
- There's no jsdom or Testing Library yet, so no component can be tested until they're added.

## Gotchas

- **Every function exported from a `'use server'` file can become a public address.** Start it with a check from
  `lib/auth-guard.ts`, and add it to the table in `tests/access.test.ts`, which fails without it. Put helpers that
  aren't actions in another file, as in `lib/cart.ts`, `lib/orders.ts` and `lib/users.ts`.
- **Never pass Prisma an id that may be `undefined`.** It leaves the condition out, and matches every row. Use
  `requireUserId()`.
- **Don't import `auth.ts` in the middleware.** It uses Prisma and bcrypt, which the edge can't run. Shared parts go in
  `auth.config.ts`.
- **`getMyCart` throws without the `sessionCartId` cookie.** The middleware sets it on the first request, so code that
  runs without the middleware, such as a webhook, can't use it.
- **`cookies()` and `auth()` make a page dynamic.** The header uses `auth()`, so every shop page is, and the
  shop's layout says so. A page elsewhere that reads the database must say so too, or the build needs the database.
- **Prices are text.** `db/prisma.ts` turns Prisma's decimals into strings for products, carts, orders and items, but
  not in `aggregate` or raw queries.
- **`z.coerce` needs its input type in forms,** as in `z.coerce.number<number>()`. Zod 4 makes it `unknown` otherwise,
  and the form doesn't compile.
- **`overrides` pins `next`.** Change it with the dependency, or the new version isn't installed.
- **`next.config.ts` only allows pictures from `utfs.io`.** After an UploadThing upgrade, check the address it returns.
- **Nothing deploys from Git:** `vercel.json` turns it off until the security fixes are in (task 1).
- **The build stops without `STRIPE_SECRET_KEY` and `RESEND_API_KEY`,** because both clients are made when their file
  loads.
- **The build warns about `CompressionStream` in `jose`** on the edge. It's harmless.
