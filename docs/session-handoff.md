# Session handoff

Where the work on Prostore stopped, what to do next, and the practical notes for working on the code. **Everything down to
[Workflow](#workflow) is rewritten at the end of every session.** The details of each task, and the later ones, are in
[maintenance-plan.md](maintenance-plan.md). Releasing, tasks and common problems are in [runbook.md](runbook.md).

**The repository is public.** Never describe a weakness here that isn't fixed. Those are in the maintainer's private
`security-advisory` repository, in `prostore/findings.md`.

## Start a session

Give the new session access to both repositories, `prostore` and `security-advisory`, and paste:

> Read `docs/session-handoff.md` and `docs/maintenance-plan.md` in `prostore`, and `README.md` and `prostore/findings.md` in the
> private `security-advisory` repository. Tell me which decisions block the first step, then start on it. Make one pull request
> for each area, and never describe an unfixed weakness in the public repository.

## Where it stopped (2027-01-01)

- **Merged:** the review and these documents (#3), the build fix, CI and CodeQL (#4), package updates (#5), Zod 4 (#6), checks of
  the caller in every server action (#7), prices and quantities (#11), payments (#12), accounts and sessions (#14), and data sent to the browser, uploads, browser protections and
  input (#15). That's all the security fixes in the code.
- **On the QA site** since 2026-12-31: all of it (`99ade41`, #16). Merging to `main` deploys again.
- **Merged 2027-01-01:** the database tests (#17).
- **On the branch:** F-01 and F-02. Stock is taken when an order is placed, unpaid orders are cancelled, and one cart makes one order.
  **Before merging,** the maintainer runs the migration on QA and sets `CRON_SECRET`.
- **Checks:** lint, types, 352 unit tests, 52 database tests and the build pass. `npm audit` has nothing high or critical.
- **The [UAT script](uat-script.md) has never been done.** It's the first test with Neon itself, and with PayPal, Stripe and uploads
  under the new content policy.
- **The original [implementation-plan.md](implementation-plan.md) is in** (#9), as rough notes. Parts are out of date, so don't
  follow it as instructions until [task 10](maintenance-plan.md#10-clean-up-the-implementation-plan) is done.

## What to do next

In this order, one pull request each:

1. **The [functionality issues](maintenance-plan.md#6-fix-the-functionality-issues),** F-31 and F-08 first. They need no answers.
   F-19 needs decision 2 and F-04 decision 3.
2. **More [tests](maintenance-plan.md#7-test-the-important-functionality),** with each fix.

What comes after is in the plan's [next steps](maintenance-plan.md#next-steps).

**Only the maintainer can do these:**

- Add the required checks to the [ruleset on `main`](maintenance-plan.md#2-add-ci). It blocks deletion and force pushes since 2027-01-01,
  but a failing check doesn't stop a merge yet.
- Do the [UAT script](uat-script.md) on the QA site. Only that shows whether PayPal and Stripe work with the new content policy.
- The [settings checklist](security-review.md#4-settings-outside-the-code).
- Look at the open [code scanning alerts](https://github.com/jstoops/prostore/security/code-scanning) for `main`. A cloud session isn't
  allowed to read them, only whether a pull request adds new ones. The one reported on 2026-12-25 is fixed in the code of `main`
  (S-18 in the private findings): check that GitHub closed it. Tell the session about any others.
- Answer the [decisions](maintenance-plan.md#decisions-for-the-maintainer): 2 and 3 first.

## Before ending a session

- Update the state of each task in the [maintenance plan](maintenance-plan.md#next-steps), and put new tasks and questions there.
- Update the [release notes](release-notes.md) for what was merged, and each finding in the private repository.
- Rewrite the top of this page: where it stopped, and what to do next.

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
npm run test:db             # needs TEST_DATABASE_URL, a local database whose name ends with _test
npm run build               # needs STRIPE_SECRET_KEY and RESEND_API_KEY set to anything
```

- **On Windows,** `TZ=UTC jest` in the test scripts doesn't work in Command Prompt or PowerShell. Use
  `npx jest`: `jest.setup.ts` sets the time zone too.
- **A `.env` with PayPal keys** turns on the 3 sandbox tests in `paypal.test.ts`, which use the network.

## In a cloud session

- **The hosted database can't be reached,** and its address must never be pasted into the chat.
- **To run the real shop or the database tests,** start the container's PostgreSQL 16 (`service postgresql start`) and make a user and
  database. For the shop, set `DATABASE_URL`, `DATABASE_DRIVER=postgres`, `AUTH_SECRET` and `AUTH_TRUST_HOST=true`, then
  `npx prisma migrate deploy`, load the sample data, build and `npx next start`. Set them in the shell, not in a file.
- **PayPal, Stripe, Resend and UploadThing are blocked.** A small local server can stand in for the first two: set
  `PAYPAL_API_URL`, and in a throwaway copy give `new Stripe` a `host`, `port` and `protocol`. To try the Stripe webhook, sign a made-up event with
  `stripe.webhooks.generateTestHeaderString`.
- **Only `gh api` (REST) works,** not `gh pr`.

## How the tests work

- They're in `tests/`, run in Node with ts-jest, and have shared data in `tests/fixtures.ts`.
- **Everything outside is mocked** with `jest.mock`: `@/db/prisma`, `@/auth`, `next/headers`, `next/cache`, PayPal,
  Stripe and Resend. A test shows that a query was *asked for*, not that it works.
- **`tests/db` uses a real PostgreSQL** (`npm run test:db`). Use it for queries, transactions and things that happen at the same
  moment: `together` in `tests/db/helpers.ts` makes calls really meet.
- `tests/mocks/query-string.js` stands in for `query-string`, which Jest can't load (it's an ES module).
- ts-jest uses `isolatedModules`, so **tests don't check types.** CI runs `npm run typecheck` as well.
- There's no jsdom or Testing Library yet, so no component can be tested until they're added.

## Gotchas

- **Every function exported from a `'use server'` file can become a public address.** Start it with a check from
  `lib/auth-guard.ts`, and add it to the table in `tests/access.test.ts`, which fails without it. Put helpers that
  aren't actions in another file, as in `lib/cart.ts`, `lib/orders.ts` and `lib/users.ts`.
- **A page for signed-in users starts with `requireSignIn(path)`.** The middleware only sees a cookie, and lets an ended session
  through.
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
- **Only a `UserError` shows its message to the user** (`lib/errors.ts`). `formatError` logs any other, and gives a general one.
- **A new outside service needs its hosts in `lib/security-headers.ts`,** or the browser blocks it.
- **`lib/images.ts` only allows pictures from `utfs.io`.** After an UploadThing upgrade, check the address it returns.
- **Merging to `main` deploys it,** and pushing another branch makes a preview. The build doesn't run migrations.
- **The build stops without `STRIPE_SECRET_KEY` and `RESEND_API_KEY`,** because both clients are made when their file
  loads.
- **The build warns about `CompressionStream` in `jose`** on the edge. It's harmless.
