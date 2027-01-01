# Release notes

What changed in Prostore, newest first, one entry per merged pull request. Pull requests that
only changed documentation aren't listed. The [maintenance plan](maintenance-plan.md) has
what's next.

**Adding to them:** when a pull request is merged, add its entries under "Unreleased", in the
section that fits, with a link to it. When a release goes to production, rename "Unreleased" to
its version, date and commit, and start a new "Unreleased" above it.

## Unreleased

Merged 2026-10-05 ([#1](https://github.com/jstoops/prostore/pull/1) and
[#2](https://github.com/jstoops/prostore/pull/2)) and from 2026-12-24.

### Before deploying

- **Merging to `main` deploys again.** It was off from 2026-12-24, in `vercel.json`. ([#16](https://github.com/jstoops/prostore/pull/16))
- **Make the rule that [limits sign-in attempts](runbook.md#limit-sign-in-attempts)** in Vercel's firewall. Without it, nothing
  is limited. ([#14](https://github.com/jstoops/prostore/pull/14))
- **Everyone must sign in again** after the deployment, since older sessions have no row in the database.
  ([#14](https://github.com/jstoops/prostore/pull/14))

### Security

- **Pages send security headers,** among them a content policy that names the outside sites a page may use.
  ([#15](https://github.com/jstoops/prostore/pull/15))
- **The cart's cookie** can't be read by scripts, and is sent only over HTTPS on the live site.
  ([#15](https://github.com/jstoops/prostore/pull/15))
- **The browser gets only the data that a page needs.** Unexpected errors show a general message, with the details in the log.
  ([#15](https://github.com/jstoops/prostore/pull/15))
- **Everything that is stored has a limit** on its length or range, and a product's pictures must be the shop's own.
  ([#15](https://github.com/jstoops/prostore/pull/15))
- **Uploads** take one JPEG, PNG, WebP, AVIF or GIF picture at a time, up to 4 MB.
  ([#15](https://github.com/jstoops/prostore/pull/15))
- **Sessions can be ended.** Signing out, deleting an account or changing a role works at once, also for a copied cookie.
  ([#14](https://github.com/jstoops/prostore/pull/14))
- **New passwords** need at least 15 characters, and ones that are easy to guess are refused. Older accounts keep theirs.
  ([#14](https://github.com/jstoops/prostore/pull/14))
- **Attempts to sign in are limited,** for each account and each network address. ([#14](https://github.com/jstoops/prostore/pull/14))
- **The sign-in form starts empty,** and the sample accounts get new passwords each time the sample data is loaded.
  ([#14](https://github.com/jstoops/prostore/pull/14))
- **Signing in only leads back to the shop's own pages.** ([#14](https://github.com/jstoops/prostore/pull/14))
- **An order is marked paid only once, by a completed payment of its exact total in US dollars.** PayPal payments are
  checked before the money is taken, and only cash on delivery orders can be marked paid by hand.
  ([#12](https://github.com/jstoops/prostore/pull/12))
- **Prices, names and quantities in a cart and an order come from the database.** They are checked again when the order is
  placed. If a price or the stock has changed, the shopper is shown the updated cart first.
  ([#11](https://github.com/jstoops/prostore/pull/11))
- **Every server action checks who is calling it.** Admin actions and uploads need an admin, whose role is read from
  the database each time, and an order is only for its shopper and admins. Password hashes stay on the server.
  ([#7](https://github.com/jstoops/prostore/pull/7))
- **Zod 4,** which fixes the last `npm audit` finding. ([#6](https://github.com/jstoops/prostore/pull/6))
- **Packages:** the `npm audit` findings of 2026-12-24 fixed, all but one, including Next.js 15.5.27 →
  15.5.31. ([#5](https://github.com/jstoops/prostore/pull/5))
- **Packages:** the `npm audit` findings of 2026-10-05 fixed, including Next.js 15.1.5 → 15.5.27
  and `next-auth` beta 25 → beta 32. Nested packages are pinned with `overrides`, and `braces`
  is replaced by a copy in `vendor/braces` that limits nesting.
  ([#2](https://github.com/jstoops/prostore/pull/2))

### Added

- **Database tests:** `npm run test:db` calls the real actions with a real PostgreSQL, also in CI. ([#17](https://github.com/jstoops/prostore/pull/17))
- **`DATABASE_DRIVER=postgres`** runs the shop on a plain PostgreSQL, without Neon. Hosted sites must not set it.
  ([#17](https://github.com/jstoops/prostore/pull/17))
- **CI** on every push: lint, types, unit tests and build. CodeQL on pull requests, `main` and weekly.
  ([#4](https://github.com/jstoops/prostore/pull/4))
- **Unit tests** for prices, validation, sign-in, checkout, payments, products, users, reviews,
  the Stripe webhook and the receipt email, with coverage minimums. The PayPal sandbox tests are
  skipped without its keys. ([#1](https://github.com/jstoops/prostore/pull/1))

### Fixed

- **Two orders for the same products, paid at the same moment,** no longer block each other, which left one of them unpaid.
  ([#17](https://github.com/jstoops/prostore/pull/17))
- **Stripe:** opening an order again uses the same payment, the amount paid is kept with its cents, and the webhook no
  longer fails when Stripe repeats an event. ([#12](https://github.com/jstoops/prostore/pull/12))
- **A failed Place Order says why,** in place of doing nothing. ([#11](https://github.com/jstoops/prostore/pull/11))
- **The shop didn't build or connect to its database** after the package updates in
  [#2](https://github.com/jstoops/prostore/pull/2). ([#4](https://github.com/jstoops/prostore/pull/4))
- **The build no longer needs the database.** ([#4](https://github.com/jstoops/prostore/pull/4))

### Changed

- **Node.js 24** is set in `package.json`, for CI and Vercel.
  ([#5](https://github.com/jstoops/prostore/pull/5))
- **Prisma 6.19,** which no longer needs the `driverAdapters` preview setting.
  ([#2](https://github.com/jstoops/prostore/pull/2))

## First version

Built 2025-01-21 to 2025-03-26, before changes went through pull requests.

- **Shop:** home page with a carousel, newest products and a deal countdown; product pages with
  pictures and reviews; search with filters by category, price and rating; dark and light mode
- **Accounts:** register, sign in and out, profile, order history
- **Cart and checkout:** a cart for guests that follows them when they sign in, shipping address,
  payment method, place order
- **Payment:** PayPal, Stripe with a webhook, and cash on delivery; a receipt by email
- **Admin:** overview with sales chart, and pages for products, orders and users, with search
- **Fixed on the way:** admin pages check the role, and the cart no longer stays after signing out
