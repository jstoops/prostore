# Runbook

How to run Prostore: the settings, releasing, the tasks done by hand, and the common problems. Every
run of a task goes in the [log](#log).

The [maintenance plan](maintenance-plan.md) has the work still to do, the
[release notes](release-notes.md) what changed, and the [session handoff](session-handoff.md) how to
work on the code.

**The repository is public.** Never write passwords, keys, database addresses or account emails here,
in the log included. A weakness that isn't fixed yet goes in the maintainer's private repository.

This was written from the code on 2026-12-24. Steps marked † depend on settings in Vercel or Neon
that couldn't be seen: check them the first time, and correct them here.

## Contents

- [Environments](#environments)
- [Settings](#settings)
- [Releasing](#releasing)
- [Tasks](#tasks)
- [Common problems](#common-problems)
- [Log](#log)

## Environments

| | Site | Database | Payments |
|---|---|---|---|
| Development | your computer, `npm run dev`, port 3000 | a Neon database of your own | sandbox and test keys |
| QA | https://prostore-three-steel.vercel.app, on Vercel | Neon, its own, never production's | sandbox and test keys |
| Production | not live yet | to be set up on Neon, apart from QA's | live keys |

## Settings

Set in Vercel (Settings, Environment Variables), and in `.env` for development. A name that starts
with `NEXT_PUBLIC_` is built into the pages, so anyone can read it, and changing it needs a new build.

| Setting | What it is | Needed |
|---|---|---|
| `DATABASE_URL` | the Neon database, with its password | yes |
| `DATABASE_DRIVER` | `postgres`, for a plain PostgreSQL on your own computer. Leave it out on hosted sites | no |
| `AUTH_SECRET` | encrypts the sessions; anyone who has it can sign in as anyone | yes, in production |
| `NEXT_PUBLIC_SERVER_URL` | the site's address, used in the receipt and to return from Stripe | yes; `http://localhost:3000` when unset |
| `PAYPAL_CLIENT_ID`, `PAYPAL_APP_SECRET` | the PayPal app | for PayPal |
| `PAYPAL_API_URL` | PayPal's API | in production: `https://api-m.paypal.com`. The sandbox when unset |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | Stripe, for the page | for Stripe |
| `STRIPE_SECRET_KEY` | Stripe, for the server | **always**: the build fails without it |
| `STRIPE_WEBHOOK_SECRET` | proves that a webhook is from Stripe | for Stripe; each endpoint has its own |
| `CRON_SECRET` | lets Vercel's schedule cancel unpaid orders. Any random text of 16 characters or more | yes: without it no order is cancelled |
| `RESEND_API_KEY` | sends the receipts | **always**: the build fails without it |
| `SENDER_EMAIL` | the receipts' sender | `onboarding@resend.dev` when unset, which is only for testing |
| `UPLOADTHING_TOKEN` | product pictures | for uploads |
| `NEXT_PUBLIC_APP_NAME`, `NEXT_PUBLIC_APP_DESCRIPTION` | the shop's name and description | no |
| `LATEST_PRODUCTS_LIMIT`, `PAGE_SIZE` | new products on the home page (4), and rows on a page (12) | no |
| `PAYMENT_METHODS`, `DEFAULT_PAYMENT_METHOD`, `USER_ROLES` | lists, separated by a comma and a space | leave unset until F-24 in the plan is fixed |

`AUTH_SECRET` and `UPLOADTHING_TOKEN` are read by their packages, so they don't appear in the code.

## Releasing

**Before:**

1. CI passes on the commit: Lint and types, Unit tests, and Build.

2. **The same commit is on the QA site, and the [UAT script](uat-script.md) is approved for it.** It's the only
   test of the real database, payments, uploads and email.
3. The [security review](security-review.md) is done, and nothing critical or high is open.
4. Read "Before deploying" in the [release notes](release-notes.md), and do what it says.
5. If `prisma/migrations` changed, run them first (see
   [Run a database migration](#run-a-database-migration)). The build doesn't.

**Deploy:** merge to `main`. Vercel builds and deploys it. Other branches get a preview. †

**After:** the home page shows products, a product page opens, signing in works, and an admin sees
the overview. In Stripe, the webhook's recent deliveries answer 200. **Log** the release, and rename
"Unreleased" in the release notes.

**To roll back:** in Vercel, Deployments, choose the previous one and Instant Rollback. † A migration
isn't undone by this.

## Tasks

### Run a database migration

**When:** a release changes `prisma/schema.prisma`.

1. In development, `npx prisma migrate dev --name <name>` writes it. Read the SQL.
2. Try it on a Neon branch made from production's data.
3. With `DATABASE_URL` set to the database, `npx prisma migrate status`, then
   `npx prisma migrate deploy`.
4. **Log** it. Never use `migrate dev`, `migrate reset` or `db push` on a hosted database: they can
   delete everything.

Before a migration that adds a unique index, look for duplicates, for example:

```sql
SELECT "productId", "userId", count(*) FROM "Review" GROUP BY 1, 2 HAVING count(*) > 1;
```

### Load the sample data

**When:** only on a development database.

`npx ts-node -O '{"module":"commonjs","moduleResolution":"node"}' db/seed.ts`

It **deletes every product and user first, and with them every order, cart and review**, without
asking. Check which database `DATABASE_URL` in `.env` is before running it. It prints new passwords for the two
sample accounts, which are for development only. They aren't kept anywhere else.

### Make someone an admin

An admin does it: Admin, Users, Edit, Role. For the first admin of a new database, register, then:

```sql
UPDATE "User" SET role = 'admin' WHERE email = '<their email>';
```

It works at once. Log it, without the email.

### Set up Stripe's webhook

**When:** a new site.

1. In Stripe, add an endpoint `https://<site>/api/webhooks/stripe`, for `charge.succeeded` only.
2. Set `STRIPE_WEBHOOK_SECRET` to its signing secret, and redeploy.
3. Pay for a test order, and check that it's marked paid.

In development, `stripe listen --forward-to localhost:3000/api/webhooks/stripe` prints a secret of
its own.

### Limit sign-in attempts

**When:** a new site, before anyone uses it. **Without this rule nothing is limited,** and Vercel's log says
`Sign-in limit: not-found` at each attempt. †

1. In Vercel, open the project, Firewall, Configure, New Rule. Name it `Sign-in attempts`.
2. If: `@vercel/firewall`, with the rate limit ID `sign-in`, exactly.
3. Then: Rate Limit, fixed window, **20 requests in 10 minutes**, and answer with the default (429). What it
   counts by can't be changed: it says "API controlled", since the shop's code decides.
4. Save, and **publish** the change.
5. Check it: sign in 21 times with a wrong password. The form then says "Too many attempts".

The code counts twice with this one rule: by network address, and by account. If the site has deployment protection, also turn on
Protection Bypass for Automation, or the shop can't ask the firewall (`no answer from the firewall` in the log).

### Change a secret

**When:** it may have leaked, or someone who had it has left.

| Secret | Where to make a new one | Effect |
|---|---|---|
| `AUTH_SECRET` | `npx auth secret`, or `openssl rand -base64 33` | everyone is signed out |
| Database password | Neon, Roles | the shop is down until `DATABASE_URL` has it |
| `PAYPAL_APP_SECRET` | PayPal's developer dashboard | none, once both match |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Stripe's dashboard: roll the key | payments fail until both match |
| `RESEND_API_KEY`, `UPLOADTHING_TOKEN` | each dashboard | no receipts, or uploads, until both match |

Set the new value in Vercel, **redeploy**, check the site, then revoke the old one. Log it without the
value.

### Sign people out

**When:** someone may have used an account that isn't theirs. It works at once, without a deployment.

```sql
DELETE FROM "Session" WHERE "userId" = (SELECT id FROM "User" WHERE email = '<their email>');
```

Without the `WHERE`, it signs everyone out. If `AUTH_SECRET` may have leaked, [change it](#change-a-secret) instead: that
signs everyone out as well.

### Refund an order

Refund the payment in PayPal or Stripe: its id is in the order's `paymentResult`. The shop doesn't record
refunds or put the items back in stock. Change the stock by hand, and log it.

### Keep the packages up to date, and check the indexes

See [Regular maintenance](maintenance-plan.md#regular-maintenance) in the plan.

## Common problems

### The build fails

| Message | Cause | Fix |
|---|---|---|
| `Error occurred prerendering page`, with a Prisma error | a page outside the shop's layout reads the database while building | add `export const dynamic = 'force-dynamic'` to it |
| `Neither apiKey nor config.authenticator provided` | no `STRIPE_SECRET_KEY` | set it |
| `Missing API key. Pass it to the constructor` | no `RESEND_API_KEY` | set it |
| `Cannot find module '@/assets/loader.gif'`, only from `tsc` | `next-env.d.ts` hasn't been made yet | use `npm run typecheck`, which makes it |
| Vercel doesn't deploy a push at all | `git.deploymentEnabled` is `false` in a `vercel.json`, or the project isn't connected to GitHub | remove the setting, or connect it in Vercel under Settings, Git |

### A page says that something went wrong

In production the page shows only a **digest** number. Search for it in Vercel's Logs. Known causes: an
order number in the address that isn't valid (F-14), or the database can't be reached.

### Someone can't sign in: "Too many attempts"

There were too many attempts from their network, or to their account, perhaps by someone else. It ends by itself in 10
minutes. If it keeps happening, look at who is asking under Firewall in Vercel, and block them there.

### A Stripe order stays unpaid

The shopper sees "Thanks for your purchase" when Stripe has the money, but only the webhook marks the
order paid. In Stripe, open the webhook's deliveries:

| Answer | Cause | Fix |
|---|---|---|
| none | no endpoint, or a wrong address | [set it up](#set-up-stripes-webhook), then resend the event |
| 400, and `Stripe webhook refused` in the log | a wrong `STRIPE_WEBHOOK_SECRET` | correct it, redeploy, resend |
| 200, and `Stripe charge not used` in the log | the order is deleted, already paid by another payment, or for another total | refund the charge in Stripe |
| 500 | the database is down | look at the log. Stripe sends it again by itself |

### A PayPal payment fails

`PayPal payment not used` in the log means that PayPal may have the money, but the order isn't marked
paid: it's pending, for another amount, or the order was paid already. Look the payment up in PayPal before the shopper
pays again, and refund it if it isn't needed (F-30). Errors with `invalid_client`: the id and secret aren't from the same app,
or `PAYPAL_API_URL` is for the other environment.

### Something from another site doesn't load

The browser's console says `Content Security Policy`, with the address that was blocked, for example after PayPal or Stripe
starts to use another host. Check the host in their documentation, and add it to `lib/security-headers.ts`.

### "Something went wrong. Please try again"

The shop didn't expect this error, and doesn't show its details. They're in Vercel's Logs, after `Unexpected error:`.

### No receipt arrives

Look in Resend's log. With `onboarding@resend.dev`, Resend only sends to the account's own address:
verify a domain and set `SENDER_EMAIL`. If Resend has no record of it, see F-08.

### A picture doesn't show

Only pictures from the hosts in `lib/images.ts`, now `utfs.io`, can be saved and shown. If UploadThing gives an address on
another host, add it there. A carousel product without a banner shows no picture: add one.

### A product's stock is below zero

An order from before 2027, which took its stock when it was paid, was paid after the items were gone. Refund it or restock, and
correct the number under Admin, Products.

### Unpaid orders aren't cancelled

In Vercel, Settings, Cron Jobs, the job `/api/cron/cancel-orders` must be there, and its log must show `Unpaid orders:` once a day,
with how many were cancelled and kept. †

- **Answer 401,** or `CRON_SECRET is not set`: set it, then deploy again.
- **`Unpaid order not cancelled, it has a payment`:** Stripe has the money, or it's on its way. If it stays so, see
  [A Stripe order stays unpaid](#a-stripe-order-stays-unpaid).
- **`PayPal payment not used`:** PayPal has the money, but the order couldn't be marked as paid. Look the payment up at PayPal.

**A payment arrived for a cancelled order** (`Order was cancelled` in the log): refund it at Stripe, and tell the shopper.

## Log

Newest first. One line for each run of a task, each release, and anything else done by hand to a hosted
site or a database. Never a password, key, address or email.

| Date | What | Where | Commit | Who | Result |
|---|---|---|---|---|---|
| 2027-01-01 | Deployed the database tests (#17) | QA | `160554e` | the maintainer | merged |
| 2026-12-31 | Deployed `main`, the first time since 2025-03-27 | QA | `99ade41` | the maintainer | deployed; UAT script to do |
| 2026-12-31 | Changed the keys and secrets, also the Stripe webhook's, and marked them sensitive. Revoked the old ones | QA | | the maintainer | done |
| 2026-12-31 | Loaded the sample data, with new passwords | QA database | | the maintainer | done |
| 2026-12-31 | Published the rule that limits sign-in attempts | QA, Vercel's firewall | | the maintainer | published; the 21st wrong password says "Too many attempts" |
| 2026-12-24 | Searched the Git history for secrets; checked that secret scanning and push protection are on | GitHub | `2da8b51` | a Claude Code session, for the maintainer | none found; on |
