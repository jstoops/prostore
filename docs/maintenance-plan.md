# Maintenance plan

How Prostore is being tested, secured and fixed, and what to do next. What has been
done is in the [release notes](release-notes.md), and how to release and run the
shop in the [runbook](runbook.md). For the practical details needed to pick the
work up in a new session, and what to do next, see [session-handoff.md](session-handoff.md).

**The repository is public.** A security weakness that isn't fixed yet is never
described here, in a commit or in a pull request. See
[Security work](#4-security-review-and-fixes).

## Where things stand

Checked 2026-12-24, with the build fix and CI in place.

| Check | Result |
|---|---|
| Unit tests (`npm run test:coverage`) | 342 pass, 3 skipped (they need PayPal sandbox keys) |
| Database tests (`npm run test:db`) | 34 pass, of which 2 are for known problems (F-01, F-02) |
| Coverage of the files it measures | 99.2% lines and statements, 98.6% branches, 97.9% functions. Minimums: 98 / 98 / 90 / 95 |
| Lint (`npm run lint`) | clean |
| Types (`npm run typecheck`) | clean |
| Build (`npm run build`) | works, without a database |
| Packages (`npm audit`) | nothing high or critical. Since 2026-12-31 a few low and moderate ones, mostly in the test and email tools: they need `glob` and `minimatch` updated under `overrides` |
| CI (`.github/workflows/ci.yml`) | lint, types, unit tests, build and `npm audit`, on every push. CodeQL on pull requests, `main` and weekly |
| Browser and real-database tests | none |

**What the coverage number leaves out.** It measures `lib/`, sign-in, the middleware,
the Stripe webhook, the upload rules, the email sender and `use-toast`. It doesn't measure
any page or component, or `db/prisma.ts`. Prisma is replaced by a stand-in in every test, so no query, transaction
or migration has ever been tested against PostgreSQL.

## Approach

The same loop for every area:

1. **Read the code first, then write tests for what it *should* do**, not for what it
   does now. When a test locks in one of today's bugs, correct it
   with the fix.
2. **Prove each test catches its bug.** Run it against the old code and see it fail, then
   apply the fix.
3. **Fix the smallest thing that makes the test pass.** List anything else found as a
   follow-up.
4. **Ratchet coverage:** when an area is done, add its files to `collectCoverageFrom` and
   raise the minimums in `jest.config.ts`, rounded down.
5. **One pull request per area,** which says what changed, which bugs were found, how the
   tests were checked, and any change in behaviour.

Principles behind the fixes:

- **Trust only the database for money.** Prices, names, images and stock come from it.
- **Every server action checks for itself** who is asking and what they may do. A page
  or a menu that hides something doesn't protect it.
- **Check before acting.** Ownership, "already paid" and amounts come before a payment
  provider is asked to do anything.
- **Never lose a record of money.** Orders outlive the products and accounts in them.
- **Say what went wrong.** A failed action shows a message in plain words.

## Next steps

In priority order, except that the UAT script (task 8) can be done on the QA site as soon as it has the latest version.

| # | Task | State |
|---|---|---|
| 1 | [Make `main` build and deploy](#1-make-main-build-and-deploy) | done, but for trying it with Neon itself |
| 2 | [Add CI](#2-add-ci) | done, but for the ruleset on `main` |
| 3 | [First package run](#3-first-package-run) | done |
| 4 | [Security review and fixes](#4-security-review-and-fixes) | code reviewed 2026-12-24; all eight areas of the code done. The parts outside the code are to do |
| 5 | [Test against a real PostgreSQL](#5-test-against-a-real-postgresql) | done |
| 6 | [Fix the functionality issues](#6-fix-the-functionality-issues) | five fixed with task 4; orders and stock next |
| 7 | [Test the important functionality](#7-test-the-important-functionality) | to do, with tasks 4 to 6 |
| 8 | [Do the UAT script once](#8-do-the-uat-script-once) | to do on the QA site; required before production |
| 9 | [Clean up](#9-clean-up) | to do |
| 10 | [Clean up the implementation plan](#10-clean-up-the-implementation-plan) | to do; documents only, so at any time |

### 1. Make `main` build and deploy

**Done: the build.**

- **`db/prisma.ts`** passed a `Pool` to `PrismaNeon`, which takes the connection settings since
  version 6.6. It didn't compile, and couldn't have connected either. Checked through Neon's
  driver against a local PostgreSQL, reading and in a transaction. `tests/prisma.test.ts` fails
  with the old code.
- **The build needed the database,** because it tried the home page first. The shop's pages now
  say that they're made for each request, as they already were.

**Left:**

- **Try it with Neon itself** on the first preview deployment: sign in and place an order.

**Done: the deployments.** Vercel deploys from Git again: `main` to the site, and other branches to previews.

### 2. Add CI

**Done.** [`ci.yml`](../.github/workflows/ci.yml) has five jobs, on every push and on pull
requests to `main`: **Lint and types**, **Unit tests** (with the coverage minimums), **Database tests**,
**Build** and **Packages** (`npm audit`). [`codeql.yml`](../.github/workflows/codeql.yml) looks for security problems in the
code and the workflows.

**Left:**

- **For the maintainer:** a ruleset on `main` (Settings, Rules) that requires the first four CI jobs
  and blocks force pushes and deletion. Without it, a failing check doesn't stop a merge.
- **More jobs** as their tests are written: component and browser jobs (task 7).
- **`next lint` is deprecated** and goes away in Next.js 16: move to the ESLint command with
  `npx @next/codemod@canary next-lint-to-eslint-cli .`

### 3. First package run

**Done 2026-12-24:** `npm audit` went from 47 findings, 2 of them critical, to none.

- **Next.js** 15.5.27 → 15.5.31, and every other package to its newest minor or patch version.
- **Pins:** `postcss` and `postcss-selector-parser` moved up. `glob`, `minimatch` (for
  `test-exclude`), `@effect/platform`, `htmlparser2` and `domutils` are pinned to fixed versions
  that the packages using them don't ask for yet.
- **Node.js 24** is set in `package.json`, for CI and Vercel.
- **Checked** with lint, types, tests and the build, an email rendered before and after (the same),
  and a purchase and the admin pages in a browser. Uploads, PayPal, Stripe and Resend weren't tried.

- **Zod 3 → 4** and `@hookform/resolvers` 3 → 7, in their own pull request. 4,073 inputs were tried
  on the old and new schemas: only infinite and extremely large numbers are now refused as well.
  All the forms were tried in a browser.
- **CI** runs `npm audit`, and fails on a high or critical finding.

### 4. Security review and fixes

The code was reviewed on 2026-12-24. **What was found is with the maintainer, not here.**
Keep it in a private repository until each one is fixed, then list it in
[security-review.md](security-review.md) and the release notes.

Work through these areas, one pull request each, in this order. Each is done when its
tests pass, and fail without the change:

| Area | What the tests must show |
|---|---|
| Who may do what (**done**, in `access.test.ts` and `auth-guard.test.ts`) | For **every** exported server action and route: a guest, a shopper, another shopper and an admin each get exactly what the [specification](specification.md#security) says. Make the list from the code, so a new action without a test fails |
| Prices and quantities (**done**, in `cart.actions.test.ts` and `order.actions.test.ts`) | An order's names, prices and totals come from the database whatever the browser sends. Quantities are whole, above zero and within stock |
| Payments (**done**, in `order.actions.test.ts`, `stripe.test.ts` and `stripe-webhook.test.ts`) | An order is marked paid only for a completed payment, for that order, of the right amount and currency, once |
| Accounts and sessions (**done**, in `auth.test.ts`, `sessions.test.ts`, `password.test.ts`, `sign-in-limit.test.ts` and `utils.test.ts`) | Rules for passwords, limits on guessing them, and what ends a session: signing out, a changed role, a deleted account |
| Data sent to the browser (**done**, in the tests of each action and in `utils.test.ts`) | Each action and page returns only the fields it needs, and unexpected errors only a general message |
| Uploads (**done**, in `uploadthing-core.test.ts` and `validators.test.ts`) | Who may upload, what, and how much |
| Browser protections (**done**, in `security-headers.test.ts`, `auth.config.test.ts` and `utils.test.ts`) | Security headers and cookie settings, and where sign-in may lead |
| Input (**done**, in `validators.test.ts`) | Lengths and ranges for every field that is stored |

Then finish the parts that aren't code: secrets, settings and decisions, in
[security-review.md](security-review.md). See also
[Security review before any release](#security-review-before-any-release).

### 5. Test against a real PostgreSQL

**Done.** `npm run test:db` runs the migrations on an empty PostgreSQL and calls the real actions, with only the
sign-in, PayPal and email replaced. CI does it on every push, in **Database tests**. The tests are in `tests/db`.

- **They found two problems.** Two payments at the same moment for the same products could block each other, so one failed: fixed.
  Two first requests at the same moment make two carts: F-31.
- **F-01 and F-02 have tests that are expected to fail** (`it.failing`). When one is fixed, CI fails until its test is changed to `it`.
- **They only run on a local database** whose name ends with `_test`, from `TEST_DATABASE_URL`. They empty every table.
- **Not covered:** Neon's own connection, which only the QA site uses.

### 6. Fix the functionality issues

Found 2026-12-24. "Seen" means it was reproduced in a running copy of the shop with a local
PostgreSQL. "Read" means it was found in the code and still needs reproducing.

**Orders, stock and payments**

| ID | Problem | How it was found | Fix |
|---|---|---|---|
| F-01 | Stock is checked when an order is placed, but only taken when it's paid. Two shoppers can still order the last one, and stock goes to -1 | Seen | Take the stock in the order's transaction, with an update that only matches when there is enough. Then unpaid orders must be cancellable and expire (see [decision 1](#decisions-for-the-maintainer)) |
| F-02 | Sending Place Order twice makes two orders from one cart. The button never shows that it's busy, because `useFormStatus` doesn't work with `onSubmit` | Seen | Claim the cart in the transaction, and disable the button |
| F-03 | **Fixed** with prices and quantities. If placing the order failed, the shopper saw nothing | Read | It's shown as a toast |
| F-04 | Deleting a product removes its lines from past orders, and deleting an account removes its orders | Seen | Keep the orders: `onDelete: SetNull` or `Restrict`, with a migration |
| F-05 | **Fixed** with payments. The webhook answered 500 to repeated events, charges without an order and bad signatures | Seen | 200 for what a retry can't help, 400 for a bad signature |
| F-06 | **Fixed** with payments. The webhook recorded the amount paid in whole dollars | Seen | Dollars and cents |
| F-07 | **Fixed** with payments. Each visit to an unpaid Stripe order started a new Stripe payment | Read | The payment's id is kept on the order, and used again |
| F-08 | The receipt email isn't waited for. A failure is lost, and Vercel may stop the function before it's sent | Read | Wait for it, or use `after()`, and log a failure without failing the payment |
| F-30 | If PayPal has the money but it's still pending, or the shop fails just then, the order stays unpaid and nothing corrects it later. It's only in the log | Read | A PayPal webhook for completed captures, which marks the order paid as Stripe's does |

**Shopping and accounts**

| ID | Problem | How it was found | Fix |
|---|---|---|---|
| F-10 | The country "US" is refused at checkout, as is any country or city under 3 characters | Seen | Minimum 2, or a list of countries |
| F-11 | Search shows 12 products and no way to see the rest | Seen, with 26 products | Add `Pagination`, and go back to page 1 when a filter changes |
| F-12 | The number of pages ignores the filter, so a search with 3 results offers a Next page | Seen for products; the same code is in orders and users | Count with the same `where` |
| F-13 | Product links on the order and Place Order pages go to `/product/{item.slug}` | Seen | Add the missing `$` |
| F-14 | An order number or product id that isn't valid shows an error page. **Page numbers are fixed:** page 1 is shown | Seen for `/order/abc` | 404 |
| F-15 | The same email in another letter case makes a second account | Seen | Store emails in lowercase, with a migration that lists clashes |
| F-16 | The review form doesn't say why a title or description is refused | Seen | Add `FormMessage`, and correct `reviewFormDefaultValues` (`comment` should be `description`) |
| F-17 | The order page runs the city and postal code together ("Town99999") | Seen | Add the space |
| F-18 | The deal countdown ended on 2025-02-28, so the home page always says "Deal Has Ended". Its timer also isn't stopped when leaving the page | Read | Make the date a setting, hide the section without one, and return the clean-up from the effect |
| F-19 | Signing in with something in the guest cart deletes the account's saved cart | Read | Decide whether to merge them ([decision 2](#decisions-for-the-maintainer)) |
| F-31 | Two first Add to Cart requests at the same moment make two carts for one visitor, and one of the items isn't shown | Seen, 9 times in 10 with two requests sent together | One cart for each `sessionCartId`: a unique index, with a migration that first removes doubles |
| F-26 | Continue on the payment method page sometimes saves the choice but stays on the page: 11 times in 50 | Seen | Find out why `router.push` in the transition is lost, then check the other forms that do the same |
| F-29 | Plus and minus on the cart page sometimes save the change, but the page keeps its spinner and the old number until it's reloaded: 87 times in 265, in a production build | Seen | Probably the same cause as F-26, so look at them together |
| F-27 | No payment method is shown as chosen when the page opens, though one is | Seen | Give `RadioGroup` the field's `value` |
| F-28 | The sample products' banners don't load on the home page | Seen | Use `/images/banner-1.jpg` and `/images/banner-2.jpg` in `db/sample-data.ts` |

**Admin and settings**

| ID | Problem | How it was found | Fix |
|---|---|---|---|
| F-20 | Total Revenue and the sales chart count unpaid orders | Seen | Count paid orders only |
| F-21 | The chart's months are in no fixed order | Read | Order by month |
| F-22 | **Fixed** with the limits on input. A product could be saved with a negative stock | Seen | A whole number from 0 |
| F-23 | Editing a user says it worked, and leaves the page, when it failed | Read | Stop after the error |
| F-24 | `PAYMENT_METHODS`, `DEFAULT_PAYMENT_METHOD` and `USER_ROLES` don't reach the forms, which run in the browser, so changing them makes the forms and the server disagree | Read | Pass them from the page |
| F-25 | **Fixed** with prices and quantities. The product page's cache was cleared for a path that doesn't exist | Read | The real path is used |

### 7. Test the important functionality

In order of what a mistake would cost. Each row is done with the task that touches it.

| Priority | Functionality | Tested now | To add |
|---|---|---|---|
| 1 | Placing an order | The steps, with a stand-in for the database | Database tests: prices, stock, two orders at once, a failure part-way that leaves nothing behind |
| 1 | Paying: PayPal, Stripe, cash | The expected path, every refusal, and repeated events | PayPal's sandbox and Stripe's test mode, and two payments at once in the database tests |
| 1 | Who may do what | Admin pages' guard, protected paths | The table of every action by every kind of user (task 4) |
| 2 | Registering, signing in and out | The actions and callbacks | Browser test, email case, return to the page they came from |
| 2 | Cart | Prices, adding, removing | Changed prices, a deleted product, guest cart to account |
| 2 | A full purchase | Nothing | One Playwright test: browse, register, order, pay with stand-ins for PayPal and Stripe, deliver |
| 3 | Admin: products, orders, users | The actions | Component tests for `product-form`, `update-user-form` and `delete-dialog`, including failures |
| 3 | Search, filters and pages | The query that is built | Database tests of the results, and the page's links |
| 3 | Order page | Nothing | Component tests: unpaid, paid and delivered, as shopper and as admin |
| 4 | Receipt email | That it's sent | What it says: items, totals, address of pictures |
| 4 | Accessibility | Nothing | Names for icon-only buttons (cart plus and minus, menus, search), then an automated check |

Component tests need `jest-environment-jsdom` and Testing Library. Aim to have every file
under `app/` and `components/` that has logic in `collectCoverageFrom` by the end; leave
out `components/ui`, which is generated.

### 8. Do the UAT script once

[uat-script.md](uat-script.md) was written from the code and hasn't been tried. Do it on a
QA site (see the [runbook](runbook.md#environments)) before going to production, and correct any step that isn't clear.

### 9. Clean up

- Remove `console.log` from `product-form.tsx`.
- Add `.env.example`, with an exception in `.gitignore`, which ignores `.env*`. The settings
  are in the [runbook](runbook.md#settings).
- The `email` script only works in PowerShell. The seed has no script: add `db:seed`.
- The README lists React Toastify, which the shop doesn't use.
- Check for packages that nothing uses.
- Add indexes, see [below](#check-the-databases-indexes).

### 10. Clean up the implementation plan

[implementation-plan.md](implementation-plan.md) is the maintainer's original build notes (#9), about 550 lines. Tidy it into a
short record of how the site was built, and move the reasons in it to the documents that need them. It only changes
documents, so it can be done at any time, in its own pull request.

1. **Collect the reasons first,** before anything is cut:

   | In the notes | Goes to |
   |---|---|
   | Neon has a generous free tier through Vercel. Prisma suits TypeScript, and works with most databases | DD-02 |
   | Neon's adapter is there because serverless functions can't easily keep a database connection open | DD-02 |
   | A JWT identifies the user without asking the database again | DD-04 |
   | The cookie ties a shopper to their cart, signed in or not | DD-06 |
   | TypeScript only checks when the code is compiled; Zod checks while it runs | DD-07 |
   | The webhook tells the app that a Stripe payment was made. It needs a public address, so it can't reach `localhost` | DD-09 |
   | Stripe.js must be loaded from Stripe, never bundled or hosted, for PCI compliance | a new security requirement, and a new decision |
   | `bcrypt-ts-edge` was chosen because it works in serverless functions | a new decision |

   Look for others while editing. In the [decision log](architecture.md#design-decision-log), replace "Not recorded" only where
   the notes give a reason: they give none for DD-01, DD-08, DD-10 or DD-11. Check each against the code, as some have changed
   since (DD-17 reads an admin's role from the database). In the [specification](specification.md), add only what the shop must
   do, with new IDs, and update its traceability and gaps.
2. **Fix the Markdown:** one title, a space after each `#`, real heading levels and nested lists, tables for the tools and
   packages, code blocks with a language, links in place of bare addresses, and the spelling.
3. **Make the build steps concise:** for each stage, what was built, the main commands and files, and a link to the official
   guide. Leave out code that is now in the repository, click-by-click setup of outside services, and general notes on
   VS Code, Git and snippets.
4. **Don't repeat other documents.** Settings, Stripe's webhook and problems that can still happen belong in the
   [runbook](runbook.md): move what it lacks, and link to it.
5. **Mark or remove what is out of date,** so nobody follows it: `NEXTAUTH_*` (now `AUTH_SECRET`), `UPLOADTHING_SECRET` and
   `UPLOADTHING_APPID` (now `UPLOADTHING_TOKEN`), the `driverAdapters` preview, `--legacy-peer-deps`, deploying on every push,
   and turning off type or lint errors to get a build through.
6. **Link to it** from the specification and the architecture.

**Done when** it reads correctly on GitHub, every link works, and each reason in the notes is in the specification or the
architecture, or was left out on purpose and the pull request says why.

## Security review before any release

Review all the code before the next release, and for later ones what changed since.
Check it against the latest edition of each:

- [OWASP Top 10](https://owasp.org/www-project-top-ten/)
- [OWASP API Security Top 10](https://owasp.org/www-project-api-security/)
- [Database Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Database_Security_Cheat_Sheet.html)
- [Next.js: data security](https://nextjs.org/docs/app/guides/data-security), above all what it
  says about server actions: each is a public address, whichever page uses it

Look hardest at server actions, sign-in and sessions, who can see or change which records,
what is sent to the browser, prices, stock, payments and uploads.

**Record the result** in [security-review.md](security-review.md). Critical and high findings
block the release. Give each of the others a decision: fix it by a date, or accept it and say
why. Fix each with a test that fails without the fix.

## Regular maintenance

### Keep the packages up to date

**Monthly, and before each release.** Each run is its own pull request.

- **Security patches:** `npm audit`, and GitHub's Dependabot alerts.
- **Pinned versions:** `overrides` in `package.json` pins `next`, `postcss`, `effect`,
  `esbuild`, `@babel/core`, `deepmerge-ts`, `postcss-selector-parser`, `glob`, `minimatch`,
  `@effect/platform`, `htmlparser2`, `domutils`, `brace-expansion` and `js-yaml`. A pin also blocks later fixes, so check each one every
  time, and remove those no longer needed.
- **`vendor/braces`** is a copy of `braces` 3.0.3 with a limit on nesting, for
  GHSA-vfj7-8cjw-p6xm. Drop it and its override when a fixed version is published.
- **Versions:** `npm outdated`. Take minor and patch updates. Give each new major version its
  own pull request.
- **Languages and platforms:** Node.js, PostgreSQL on Neon, Next.js. `engines` in
  `package.json` sets the Node.js version for CI and Vercel.
- **Afterwards:** lint, types, tests **and the build**. The first upgrade (#2) passed the
  tests and broke the build.

Behind by a major version on 2026-12-24:

| Package | Now → latest | Note |
|---|---|---|
| `next`, `eslint-config-next` | 15.5 → 16.5 | 15.5 still gets fixes. Next 16 removes `next lint` |
| `prisma` | 6 → 8 (`@prisma/client` 7) | The queries are now tested (task 5) |
| `stripe`, `@stripe/*` | 17 → 23, and others | Needs a test payment |
| `@paypal/react-paypal-js` | 8 → 11 | Needs a sandbox payment |
| `resend`, `react-email` | 4 → 6, 3 → 6 | Together. `@react-email/components` is no longer supported: replace it. Then try dropping the `htmlparser2` and `domutils` pins |
| `tailwindcss`, `tailwind-merge` | 3 → 4, 2 → 3 | Together. Changes how styles are configured |
| `recharts`, `lucide-react`, `query-string`, `dotenv`, `@neondatabase/serverless`, `eslint`, `typescript` | see `npm outdated` | One at a time |

`next-auth` 5 is a beta (`5.0.0-beta.32`); npm's `latest` is version 4. Pin the exact beta, as
now, and read the changes before each move.

### Check the database's indexes

**Every few months, and whenever a change adds a query.** PostgreSQL doesn't index foreign keys
by itself. Beyond the primary keys, the schema has indexes only on `Product.slug` and
`User.email`.

1. List the queries in `lib/actions` and `auth.ts`, with what each filters and sorts by.
2. Compare them with `@@index` and `@unique` in `prisma/schema.prisma`.
3. Run `EXPLAIN ANALYZE` on a copy with a realistic amount of data. `Seq Scan` on a large
   table means no index was used.
4. Find unused ones in `pg_stat_user_indexes`.

Suggested first ones, from reading the code: `Order(userId, createdAt)`, `Cart(userId)`,
`Cart(sessionCartId)`, `OrderItem(productId)`, `Product(category)`, and a unique
`Review(productId, userId)`, which also stops a double review. Check for duplicates before
adding a unique one.

## Decisions for the maintainer

When one is decided, move the answer to the document it belongs to.

| # | Decision | Suggested | Needed for |
|---|---|---|---|
| 1 | Take stock when an order is placed, and let unpaid orders be cancelled and expire? Cash on delivery orders shouldn't expire | Yes, after 24 hours | F-01 |
| 2 | Guest cart and saved cart at sign-in: merge, or keep the guest cart as now? | Merge | F-19 |
| 3 | Deleting an account: keep its orders without the name, or refuse to delete? | Keep them | F-04 |
| 5 | Are the problem and business requirements in the [specification](specification.md) right? They were worked out from the code | | the specification |
| 6 | Tax of 15% and $10 shipping: right for where the shop sells? | | a release |
| 7 | Speed, how long the shop may be down, and how much data may be lost? | | NFR-25, NFR-41 |
| 8 | Accessibility standard, and how old a browser must work? | WCAG 2.2 AA | NFR-32, NFR-33 |
| 9 | How long are accounts and orders kept, and how does a shopper get or delete theirs? | | a release |
| 10 | The home page promises a 30-day money back guarantee and 24/7 support, which nothing in the shop handles. Keep them? | | a release |
