# Specification

What Prostore is for, what it must do, and how each requirement is tested. Written from the code and
the tests on 2026-12-24 (`2da8b51`).

How the shop fits together is in the [architecture](architecture.md), how it's run in the
[runbook](runbook.md), and what's next in the [maintenance plan](maintenance-plan.md).

**The repository is public.** A security requirement that isn't met yet goes to the maintainer, not here.

## Contents

- [The problem](#the-problem)
- [Out of scope](#out-of-scope)
- [How to read and change this](#how-to-read-and-change-this)
- [Business requirements](#business-requirements)
- [Functional requirements](#functional-requirements)
- [Non-functional requirements](#non-functional-requirements)
- [Traceability](#traceability)
- [Gaps](#gaps)

## The problem

A small shop wants to sell its products online: show what it sells, keep count of stock, take orders and
payments, and tell each customer how their order is going. Mistakes cost money: an item sold twice, a wrong
price, or goods sent for a payment that never arrived.

| Who | What they need |
|---|---|
| **Shoppers** | to find a product, trust what they're told about it, pay the way they prefer, and know when it comes |
| **Admins,** who run the shop | to keep products, prices and stock right, see what sells, and which orders to send |
| **The maintainer** | to change, release and look after the site alone, without breaking it |

This was worked out from the code, and waits for the maintainer to
[confirm it](maintenance-plan.md#decisions-for-the-maintainer).

## Out of scope

The shop doesn't do these today:

- **Refunds and returns.** Refunds are made in PayPal or Stripe.
- **Cancelling an order.** An admin can only delete it.
- **Changing an email or password,** resetting a forgotten one, or checking that an email is real.
- **Shipping:** couriers, tracking, and parts of an order.
- **Other currencies, languages, and tax or shipping prices by country.**
- **Product options** such as sizes, and discounts or vouchers.
- **Limiting reviews to buyers.** Any signed-in shopper can review any product.

## How to read and change this

- **IDs** are `BR` for business, `FR` for functional and `NFR` for non-functional. An ID never changes and
  is never used again. For a requirement that's dropped, keep the row and say so.
- **Tested by** names a test to search for in that file. All of these are unit tests with stand-ins for the
  database and the outside services. "UAT" is a step in the [UAT script](uat-script.md), which hasn't been
  done yet.
- **Gap** points to the problem in the
  [maintenance plan](maintenance-plan.md#6-fix-the-functionality-issues) (`F-..`), where the shop doesn't
  meet the requirement.
- **A pull request that changes what the shop does** changes this page too.

## Business requirements

| ID | Requirement |
|---|---|
| BR-01 | Shoppers can find products, and learn enough about them to choose |
| BR-02 | Shoppers can have an account that only they control |
| BR-03 | Shoppers can order, and know the full cost before they commit |
| BR-04 | Shoppers can pay the way they prefer, and an order counts as paid only when the money has arrived |
| BR-05 | The shop never sells more than it has |
| BR-06 | Shoppers and the shop can see where each order stands |
| BR-07 | Admins can run the shop themselves: products, orders, accounts and sales |
| BR-08 | Customers and the shop are protected from misuse of their data and accounts |
| BR-09 | The shop is dependable, and easy to use on the devices people have |
| BR-10 | One maintainer can change and release the shop safely |

## Functional requirements

### Products

| ID | Requirement | For | Tested by | Gap |
|---|---|---|---|---|
| FR-01 | The home page shows the 4 newest products (`LATEST_PRODUCTS_LIMIT`), and up to 4 featured ones in a carousel | BR-01 | [products]: “returns the latest products as plain objects”<br>[products]: “returns featured products and category counts”<br>UAT 1 | |
| FR-02 | Shoppers can search by any part of a name, in any letter case, filter by category, price and rating, and sort | BR-01 | [products]: “filters, sorts, and paginates the catalog”<br>UAT 3, 4 | |
| FR-03 | Search shows 12 products at a time (`PAGE_SIZE`), with a way to see the rest | BR-01 | None | F-11, F-12 |
| FR-04 | Each product has a page with its pictures, description, price, rating, reviews, and whether it's in stock | BR-01 | [products]: “finds a product by slug or id”<br>UAT 5 | |
| FR-05 | A signed-in shopper can review a product once, with a rating from 1 to 5, a title and a description, and change it later. The product shows the average | BR-01 | [reviews]: “creates a review for the signed-in user and refreshes the product rating”<br>[reviews]: “updates an existing review and stores a zero rating when none can be averaged”<br>[validators]: “limits ratings to integers from 1 through 5” | F-16 |
| FR-06 | The home page can count down to the end of a deal | BR-01 | None | F-18 |

### Accounts

| ID | Requirement | For | Tested by | Gap |
|---|---|---|---|---|
| FR-10 | Anyone can register with a name, email and password, and is then signed in | BR-02 | [users]: “registers a user with a hashed password and signs them in”<br>[validators]: “requires matching passwords on sign up”<br>UAT 11 | |
| FR-11 | An email belongs to one account only, whatever its letter case | BR-02 | [users]: “returns validation and unique-constraint errors from sign up” | F-15 |
| FR-12 | Users can sign in, and return to the page they came from. A session lasts 30 days | BR-02 | [sign-in]: “returns the public user when the password matches”<br>[users]: “hides credential failures behind one message”<br>[sign-in]: “configures the credentials session”<br>[sessions]: “starts one for 30 days, and tidies up the expired ones”<br>UAT 18 | |
| FR-13 | Signing out ends the session in that browser, and empties the cart | BR-02 | [users]: “deletes the current cart before signing out”<br>[sign-in]: “ends the session when the user signs out”<br>UAT 17 | |
| FR-14 | Users can change their own name | BR-02 | [users]: “updates only the profile name” | |

### Cart and checkout

| ID | Requirement | For | Tested by | Gap |
|---|---|---|---|---|
| FR-20 | Anyone, signed in or not, can add products to a cart, up to the number in stock, and remove them | BR-03 | [cart]: “creates a cart for a guest”<br>[cart]: “refuses to increment past available stock”<br>[cart]: “refuses a product that is out of stock as the first in a cart”<br>[cart]: “decrements quantity when more than one is in the cart”<br>UAT 9, 10 | |
| FR-21 | A guest's cart becomes theirs when they sign in | BR-03 | [sign-in]: “names a NO_NAME user from their email and merges the session cart”<br>UAT 11 | F-19 |
| FR-22 | Checkout takes a shipping address and a payment method, and remembers both | BR-03 | [users]: “updates the shipping address for the current user”<br>[users]: “updates the payment method and rejects unknown methods”<br>UAT 12 | F-10, F-24 |
| FR-23 | The shopper sees the items, shipping, tax and total before placing the order. If a price or the stock has changed since, the cart is updated and shown again, and no order is made | BR-03 | [orders]: “updates the cart and makes no order for a price”<br>UAT 12 | F-13 |
| FR-24 | Shipping costs $10, or nothing when the items come to more than $100. Tax is 15% of the items | BR-03 | [cart]: “charges shipping below or at $100 and tax of 15%”<br>[cart]: “drops shipping once the items total is over $100” | |
| FR-25 | Placing an order records its items and address, and empties the cart, all or nothing. It makes one order, and a failure is shown | BR-03 | [orders]: “creates the order, copies cart lines, and clears the cart”<br>[orders]: “sends shoppers back when checkout data is incomplete”<br>UAT 13 | F-02 |
| FR-26 | Placing an order takes its items out of stock. An order for more than is in stock is refused | BR-05 | [orders]: “updates the cart and makes no order for a quantity above the stock”<br>[placing orders, database]: “takes the items out of stock”<br>[placing orders, database]: “sells the last one only once, also at the same moment”<br>UAT 16 | |

### Payment

| ID | Requirement | For | Tested by | Gap |
|---|---|---|---|---|
| FR-30 | The shopper can pay with PayPal from the order page, in US dollars, for the order's total | BR-04 | [orders]: “creates a PayPal order and stores the id”<br>[orders]: “captures a completed PayPal payment and marks the order paid”<br>[orders]: “takes no money unless the payment is the one kept on an unpaid PayPal order”<br>[PayPal]: “creates a capture order for the given price”<br>UAT 14, 15 | F-30 |
| FR-31 | The shopper can pay by card with Stripe from the order page. Stripe's webhook marks the order paid | BR-04 | [webhook]: “marks the order paid when a charge succeeds”<br>[webhook]: “ignores other event types”<br>[Stripe]: “uses the same payment again when the page is opened again”<br>UAT 19 | |
| FR-32 | With cash on delivery, an admin records the payment. Other orders can't be marked paid by hand | BR-04 | [orders]: “only lets an admin mark cash orders as paid”<br>[orders]: “marks a cash order paid without a payment result”<br>UAT 23 | |
| FR-33 | An order that is paid online must be paid within 24 hours. Otherwise it's cancelled, and its items are put back in stock. Cash on delivery orders stay | BR-05 | [unpaid orders, database]: “leaves new, paid and cash on delivery orders”<br>[unpaid orders, database]: “keeps an order with a Stripe payment, or when Stripe does not answer”<br>[orders]: “takes no PayPal payment after 24 hours, or for a cancelled order” | Stock can be held for up to 2 days |
| FR-34 | The shopper gets a receipt by email when the order is paid | BR-06 | [email]: “sends an order confirmation to the buyer”<br>UAT 15 | F-08 |

### Orders

| ID | Requirement | For | Tested by | Gap |
|---|---|---|---|---|
| FR-40 | Shoppers can list their own orders, newest first, and open each one | BR-06 | [orders]: “returns the current user orders”<br>UAT 18 | |
| FR-41 | An order shows its items, address and costs, and whether and when it was paid and delivered | BR-06 | [orders]: “loads an order with its items and buyer”<br>UAT 15, 22 | F-13, F-17 |

### Admin

| ID | Requirement | For | Tested by | Gap |
|---|---|---|---|---|
| FR-50 | Admins see the number of orders, products and customers, the revenue, sales by month and the latest orders | BR-07 | [orders]: “summarizes sales for the admin overview”<br>UAT 24 | F-20, F-21 |
| FR-51 | Admins can list, search, create, change and delete products, with pictures, and feature one with a banner | BR-07 | [products]: “creates a product and returns validation errors”<br>[products]: “updates an existing product and reports a missing one”<br>[products]: “deletes an existing product and reports a missing one”<br>UAT 6 to 8, 28 | F-12, F-22 |
| FR-52 | Admins can list all orders, search them by customer, open any, and delete one | BR-07 | [orders]: “searches and pages all orders”<br>[orders]: “deletes an order”<br>UAT 20 | F-12 |
| FR-53 | Admins can mark a paid order as delivered | BR-06, BR-07 | [orders]: “marks a paid order delivered”<br>UAT 22 | |
| FR-54 | Admins can list and search accounts, change a name or role, and delete an account | BR-07 | [users]: “lists, deletes, and updates users” | F-12, F-23 |
| FR-55 | Orders stay on record when a product or account in them is deleted | BR-06, BR-07 | None | F-04 |

## Non-functional requirements

### Security

What the shop **must** do. Whether each is met isn't stated here, whichever it is: that's for the
[security review](security-review.md), which isn't finished. The tests for all of them are
[task 4 of the plan](maintenance-plan.md#4-security-review-and-fixes). Who may use each action is the
table in [`access.test.ts`](../tests/access.test.ts), and UAT 25 to 28.

| ID | Requirement | For |
|---|---|---|
| NFR-01 | The session is in a cookie that scripts can't read, and that is sent only over HTTPS in production | BR-08 |
| NFR-02 | Passwords are stored only as bcrypt hashes, and never sent to the browser | BR-08 |
| NFR-03 | Guessing passwords is limited, and new passwords follow NIST SP 800-63B | BR-08 |
| NFR-04 | Every server action and route checks for itself who may do what. The pages only hide what a user can't do | BR-08 |
| NFR-05 | Only its shopper and the admins can see or pay an order | BR-08 |
| NFR-06 | Prices, names, totals and quantities in an order are worked out by the server from the database | BR-03, BR-04 |
| NFR-07 | An order is marked paid only for a completed payment, for that order, of the right amount and currency, that hasn't paid another one | BR-04 |
| NFR-08 | A changed role, a deleted account or a changed password takes effect at once | BR-08 |
| NFR-09 | Input is checked on the server: type, range and length. Only admins can upload, and only images | BR-08 |
| NFR-10 | The browser gets only the data the page needs, and no details of unexpected errors | BR-08 |
| NFR-11 | Pages send security headers, and signing in only leads back to the shop's own pages | BR-08 |
| NFR-12 | Code, packages, secrets and settings are reviewed before a release, and no secret is in the repository | BR-08, BR-10 |

### Reliability

| ID | Requirement | For | Tested by | Gap |
|---|---|---|---|---|
| NFR-20 | Money is rounded to the cent | BR-03 | [utils]: “rounds numbers and numeric strings to two decimal places” | |
| NFR-21 | Orders and payments at the same moment never oversell, order twice or pay twice | BR-04, BR-05 | [orders]: “accepts the same payment twice, and refuses a second one”<br>[orders]: “takes no stock when another payment arrives first”<br>[payments, database]: “accepts one of two payments at the same moment”<br>[payments, database]: “accepts two orders of the same products, listed the other way round, at the same moment”<br>[placing orders, database]: “makes one order when Place Order is sent twice” | F-31 |
| NFR-22 | If PayPal, Stripe or Resend can't be reached, the shopper is told and no order is lost | BR-09 | [orders]: “reports a missing order or a PayPal failure”<br>[webhook]: “fails when the order could not be saved, so that Stripe sends it again” | F-08, F-30 |
| NFR-23 | An address that isn't valid shows "not found", not an error | BR-09 | None | F-14 |
| NFR-25 | Orders and accounts can be restored after a failure | BR-09 | **Not tested.** No target yet | |

### Ease of use

| ID | Requirement | For | Tested by | Gap |
|---|---|---|---|---|
| NFR-30 | When something fails, the page says what went wrong in plain words | BR-09 | [utils]: “joins Zod field messages”<br>[utils]: “describes a Prisma unique constraint” | F-16, F-23 |
| NFR-31 | Dates and prices look the same on every page | BR-09 | [utils]: “formats date, time, and date-time in en-US”<br>[utils]: “formats numbers and numeric strings as USD” | |
| NFR-32 | The shop works in Chrome, Edge, Firefox and Safari, on a computer and a phone | BR-09 | UAT 29 to 31 | |
| NFR-33 | People who use a screen reader or only a keyboard can use the shop | BR-09 | **Not tested** | Icon-only buttons have no name |
| NFR-34 | Pages can be light, dark, or follow the device | BR-09 | UAT 2 | |

### Performance

| ID | Requirement | For | Tested by | Gap |
|---|---|---|---|---|
| NFR-40 | Frequent queries use an index, and long lists come in pages | BR-09 | [Index check](maintenance-plan.md#check-the-databases-indexes) | Foreign keys have no index |
| NFR-41 | Pages open quickly, with the products, orders and shoppers the shop expects | BR-09 | **Not tested.** No target yet | |

### Maintenance

| ID | Requirement | For | How | Gap |
|---|---|---|---|---|
| NFR-50 | A change can only be merged when lint, types, tests and build pass, and coverage hasn't dropped | BR-10 | [CI](../.github/workflows/ci.yml), on every push | Not required to merge yet ([task 2](maintenance-plan.md#2-add-ci)) |
| NFR-51 | A release is checked first against a real database, and by a person | BR-10 | [Releasing](runbook.md#releasing) | The database tests don't use Neon |
| NFR-52 | Tests never touch a hosted database | BR-10 | Prisma is replaced in every test | |
| NFR-53 | The packages and Node.js are supported versions without known weaknesses | BR-08, BR-10 | [Monthly package run](maintenance-plan.md#keep-the-packages-up-to-date) | [Task 3](maintenance-plan.md#3-first-package-run) |
| NFR-54 | Everything that differs between environments is a setting, not code | BR-10 | [Settings](runbook.md#settings) | F-24 |

## Traceability

| Business requirement | Functional | Non-functional |
|---|---|---|
| BR-01 | FR-01 to FR-06 | |
| BR-02 | FR-10 to FR-14 | |
| BR-03 | FR-20 to FR-25 | NFR-06, NFR-20 |
| BR-04 | FR-30 to FR-32 | NFR-06, NFR-07, NFR-21 |
| BR-05 | FR-26, FR-33 | NFR-21 |
| BR-06 | FR-34, FR-40, FR-41, FR-53, FR-55 | |
| BR-07 | FR-50 to FR-55 | |
| BR-08 | | NFR-01 to NFR-05, NFR-08 to NFR-12, NFR-53 |
| BR-09 | | NFR-22 to NFR-41 |
| BR-10 | | NFR-12, NFR-50 to NFR-54 |

## Gaps

Requirements with **no test at all**: FR-03, FR-06, FR-55, NFR-23, NFR-25, NFR-33 and
NFR-41. NFR-32 is only in the UAT script.

What the shop does wrong is in the Gap columns above, and the order to fix it in the
[maintenance plan](maintenance-plan.md#next-steps). Update this page as each one closes.

[cart]: ../tests/cart.actions.test.ts
[email]: ../tests/email.test.ts
[orders]: ../tests/order.actions.test.ts
[payments, database]: ../tests/db/payments.test.ts
[placing orders, database]: ../tests/db/orders.test.ts
[unpaid orders, database]: ../tests/db/unpaid-orders.test.ts
[PayPal]: ../tests/paypal.unit.test.ts
[products]: ../tests/product.actions.test.ts
[reviews]: ../tests/review.actions.test.ts
[sign-in]: ../tests/auth.test.ts
[Stripe]: ../tests/stripe.test.ts
[sessions]: ../tests/sessions.test.ts
[users]: ../tests/user.actions.test.ts
[utils]: ../tests/utils.test.ts
[validators]: ../tests/validators.test.ts
[webhook]: ../tests/stripe-webhook.test.ts
