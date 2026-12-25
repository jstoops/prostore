# Next session

Where the work on Prostore stopped, what to do next, and what is still to be answered. Last updated 2026-12-25.

This page is short on purpose, and is **rewritten at the end of every session**. How to work on the code is in
[session-handoff.md](session-handoff.md), and the details of each task in the [maintenance plan](maintenance-plan.md).

**The repository is public.** Never describe a weakness here that isn't fixed. Those are in the maintainer's private
`security-advisory` repository, in `prostore/findings.md`.

## Start a session

Give the new session access to both repositories, `prostore` and `security-advisory`, and paste:

> Read `docs/next-session.md` and `docs/session-handoff.md` in `prostore`, and `README.md` and `prostore/findings.md` in the private
> `security-advisory` repository. Tell me which open questions block the first step, then start on it. Make one pull request for
> each area, and never describe an unfixed weakness in the public repository.

## Where it stopped

- Merged: these documents (#3), the build fix, CI and CodeQL (#4), package updates (#5), Zod 4 (#6), and checks of the caller in
  every server action (#7). The original implementation plan was added (#9).
- Written, waiting for its pull request: prices and quantities, the second area of task 4.
- Lint, types, 206 unit tests and the build pass, and `npm audit` is clean.
- Nothing deploys from Git: `vercel.json` turns it off. The QA site doesn't have the changes above yet.
- The [UAT script](uat-script.md) has never been done.

## Next steps

In this order, one pull request each:

1. **Payments,** the next area of the [security fixes](maintenance-plan.md#4-security-review-and-fixes): PayPal, Stripe and its webhook, with F-05 to F-07. It needs no
   answers first.
2. **Accounts and sessions,** then the rest of the table in task 4.
3. **[Tests with a real PostgreSQL](maintenance-plan.md#5-test-against-a-real-postgresql),** starting with ordering and stock.
4. **[Turn deployments back on](maintenance-plan.md#1-make-main-build-and-deploy)** for the QA site once the security fixes are in, and do the UAT script there.
5. **[The functionality issues](maintenance-plan.md#6-fix-the-functionality-issues),** orders and stock first.

At any time, as it only changes documents: [clean up the implementation plan](maintenance-plan.md#10-clean-up-the-implementation-plan).

## Open questions

For the maintainer. Write the answer in the document it belongs to, and remove the row here.

| # | Question | Suggested | Blocks |
|---|---|---|---|
| 1 | Limits on guessing passwords need somewhere to count: a shared store such as Upstash, or Vercel's firewall? | Vercel's firewall, if the plan has it | step 2 |
| 2 | Take stock when an order is placed, and let unpaid orders be cancelled and expire? | Yes, after 24 hours, but not cash on delivery | F-01, in step 5 |
| 3 | Guest cart and saved cart at sign-in: merge them? | Merge | F-19 |
| 4 | Deleting an account: keep its orders without the name? | Keep them | F-04 |

The other, less urgent ones are in the plan's [decisions](maintenance-plan.md#decisions-for-the-maintainer).

## Only the maintainer can do these

- The "Do now" list at the top of the private findings.
- [A ruleset on `main`](maintenance-plan.md#2-add-ci) that requires the CI jobs. Until then, a failing check doesn't stop a merge.
- The [settings checklist](security-review.md#4-settings-outside-the-code).

## Before ending a session

- Update the state of each task in the [maintenance plan](maintenance-plan.md#next-steps), and the
  [release notes](release-notes.md) for what was merged.
- Update the state of each finding in the private repository.
- Rewrite this page: where it stopped, the next steps, and the questions still open.
