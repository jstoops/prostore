# UAT script

A smoke test that a person does on a preview or QA site before a release is approved. (UAT is user acceptance
testing.) It covers what the shop can't do without, and what the automated tests can't check: PayPal's window,
Stripe's form, the hosted site itself, and other browsers and phones.

You don't need to know the code. Allow about an hour, and do it in order: later steps use what earlier ones made.

It was written from the code on 2026-12-24 and hasn't been tried yet. It says what **should** happen, so some steps
fail until the plan's [known problems](maintenance-plan.md#6-fix-the-functionality-issues) are fixed.

**The repository is public.** Make a private copy of this page to fill in. Never put passwords, card numbers or
accounts in it, or in a screenshot.

## Details

| | |
|---|---|
| Date | |
| Tester | |
| Site address | |
| Version (commit) | |
| Main browser and version | |
| Phone, and its browser | |

## Before you start

Ask the maintainer for:

- [ ] the site's address, and confirmation that it runs the version being released, with sandbox and test payments
- [ ] an **admin account** for it
- [ ] a **PayPal sandbox buyer account**
- [ ] whether receipts can be sent to your address, or who will look in Resend's log

And have ready: a second browser, a phone, and a product picture smaller than 4 MB.

**Rules:**

- **Only use the test site.** Never pay with a real card or PayPal account.
- **Use two windows:** a normal one for the shopper, and a private one for the admin.
- **Only change the product and orders you make.**

Tick **Pass** if everything under "What should happen" did, or **Fail** and note what you saw. **P1** marks a priority 1
step: if one fails, the release isn't approved. Mark steps you couldn't do as Fail, and say why.

## 1. The site

In the **shopper** window, signed out.

| # | P1 | What to do | What should happen | Pass | Fail |
|---|---|---|---|---|---|
| 1 | P1 | Open the site's address, starting with `http://` | It changes to `https://` with no warning. The home page shows a carousel and new products with pictures and prices | ☐ | ☐ |
| 2 | | Select the sun or moon at the top, then Dark, then Light | The colours change each time, and everything can be read | ☐ | ☐ |
| 3 | P1 | Type part of a product's name in the search box, and select the magnifying glass | Only products with that in their name show | ☐ | ☐ |
| 4 | | Select **Clear**, then a department, a price and a sort order on the left and top | The products match each choice | ☐ | ☐ |
| 5 | P1 | Open a product | Its page shows the pictures, price, description, reviews and whether it's in stock. Selecting a small picture shows it large | ☐ | ☐ |

## 2. Make a test product

In the **admin** window. Choose a name nobody has used, such as `UAT` and today's date: "the test product" below.

| # | P1 | What to do | What should happen | Pass | Fail |
|---|---|---|---|---|---|
| 6 | P1 | Select **Sign In**, and sign in as the admin | The admin's initial shows at the top, and its menu has **Admin** | ☐ | ☐ |
| 7 | P1 | Open **Admin**, **Products**, **Create Product**. Enter the name, select **Generate** for the slug, and enter a category, a brand, the price `20`, the stock `6` and a description. Upload your picture | The slug is made from the name, and the picture shows | ☐ | ☐ |
| 8 | P1 | Select **Create Product** | "Product created successfully" shows, and the list has it at $20.00 | ☐ | ☐ |

## 3. Register and order

In the **shopper** window.

| # | P1 | What to do | What should happen | Pass | Fail |
|---|---|---|---|---|---|
| 9 | P1 | Search for the test product, and open it. Select **Add To Cart** | It shows **your picture** and $20.00. A message says it was added, and plus and minus buttons show the number 1 | ☐ | ☐ |
| 10 | P1 | Select plus, then open **Cart** | 2 of the test product, and "Subtotal (2)" with $40.00 | ☐ | ☐ |
| 11 | P1 | Select **Proceed to Checkout**, then **Sign Up**. Use the name `UAT Shopper`, an email with today's date such as `uat-20270115@example.com` (or your own, to get the receipt), and a new password used nowhere else | You're signed in, and the cart still has the 2 items. Go back to checkout if you aren't there | ☐ | ☐ |
| 12 | P1 | Enter a made-up address with the country `US`, and select **Continue**. Choose **PayPal**, and **Continue** | The Place Order page shows the address, PayPal, Items $40.00, Tax $6.00, Shipping $10.00 and Total $56.00 | ☐ | ☐ |
| 13 | P1 | Select **Place Order** | An order page shows the same amounts and "Not paid", with PayPal's buttons. The cart is empty | ☐ | ☐ |

## 4. Pay

Still the **shopper**.

| # | P1 | What to do | What should happen | Pass | Fail |
|---|---|---|---|---|---|
| 14 | P1 | Select PayPal's button, then close its window without paying | The order still says "Not paid", and the button still works | ☐ | ☐ |
| 15 | P1 | Select it again, and pay with the sandbox account | PayPal shows $56.00. The order then says "Paid at" with today's date. A receipt with the same amounts is sent | ☐ | ☐ |
| 16 | | In the admin window, look at the test product's stock | 4 | ☐ | ☐ |
| 17 | P1 | Open the menu with your initial, and select **Sign Out** | **Sign In** shows at the top | ☐ | ☐ |
| 18 | P1 | Sign in again, and open **Order History** | The $56.00 order is there, with the date it was paid | ☐ | ☐ |
| 19 | P1 | Order 1 of the test product as in steps 9 to 13, but choose **Stripe**. Pay with the test card `4242 4242 4242 4242`, any future date and any CVC | The total is $33.00. "Thanks for your purchase" shows. **View Order** says "Paid at", perhaps after reloading | ☐ | ☐ |

Then order 1 more, choosing **CashOnDelivery**. The order says "Not paid", with no way to pay online.

## 5. Run the shop

In the **admin** window.

| # | P1 | What to do | What should happen | Pass | Fail |
|---|---|---|---|---|---|
| 20 | P1 | Open **Admin**, **Orders**, and search for `UAT Shopper` | Their three orders: $56.00 and one $33.00 with a date under PAID, and one $33.00 "Not Paid" | ☐ | ☐ |
| 21 | P1 | In the shopper window, type the admin page's address | "Unauthorized Access" shows | ☐ | ☐ |
| 22 | P1 | As the admin, open the $56.00 order, and select **Mark as Delivered** | It says "Delivered at" with today's date | ☐ | ☐ |
| 23 | P1 | Open the cash on delivery order, and select **Mark as Paid** | It says "Paid at", and **Mark as Delivered** shows | ☐ | ☐ |
| 24 | | Open **Admin**, **Overview** | The three orders are among the recent sales | ☐ | ☐ |

## 6. Other browsers and a phone

In each, as the **shopper**: look at the home page, search and the test product; add it to the cart and remove it; and open
an order. Nothing overlaps or is cut off, and every button works.

| # | P1 | Browser | What should happen | Pass | Fail | Not tested |
|---|---|---|---|---|---|---|
| 25 | P1 | Phone (Safari on an iPhone, or Chrome on Android) | all of it works | ☐ | ☐ | ☐ |
| 26 | P1 | Safari on a Mac | all of it works | ☐ | ☐ | ☐ |
| 27 | | Firefox, and Edge | all of it works | ☐ | ☐ | ☐ |

## 7. Put things back

Do this even if steps failed.

| # | P1 | What to do | What should happen | Pass | Fail |
|---|---|---|---|---|---|
| 28 | | As the admin, delete the shopper's three orders, **then** the test product. Check that each is the right one before confirming | A message says each was deleted | ☐ | ☐ |
| 29 | | Under Users, delete `UAT Shopper` | It's gone from the list | ☐ | ☐ |
| 30 | | Sign out in both windows | **Sign In** shows in each | ☐ | ☐ |

## Reporting a problem

Tell the maintainer, privately, as soon as a P1 step fails, and at the end for the rest. Don't open a GitHub issue: anyone
can read those, and the problem may be a security one. Say the step, what you did, what happened with the exact message, the
time, the page's address and the browser, with a screenshot.

| Step | What happened | Fixed, or accepted and why |
|---|---|---|
| | | |
| | | |

## Result

**Approved** only if every P1 step passed. After a failed P1 step is fixed, do the whole script again on the new version.

| | |
|---|---|
| Result (approved or not approved) | |
| P1 steps failed or not tested | |
| Approved by | |
| Date | |

The maintainer then adds a line to the [runbook's log](runbook.md#log), without any account's email.
