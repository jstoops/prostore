# Security review

The record of each security review: what was checked, when, on which commit, by whom, and what
was fixed, so that the next review can repeat it. What a review covers is in
[Security review before any release](maintenance-plan.md#security-review-before-any-release)
in the maintenance plan.

**The repository is public.** A weakness that isn't fixed yet goes in the maintainer's private
security repository, never here, in a commit or in a pull request. List it here once it's
fixed.

## Reviews

| Started | Finished | Commit | Reviewer | Scope | Result |
|---|---|---|---|---|---|
| 2026-12-24 | | `2da8b51` | a Claude Code session, for jstoops | first review: code, packages and secrets | in progress |

## First review

| Part | Status |
|---|---|
| [1. The code](#1-the-code) | read 2026-12-24; all findings fixed, and on the QA site since 2026-12-31 |
| [2. Packages and versions](#2-packages-and-versions) | done; nothing high or critical on 2026-12-31 |
| [3. Secrets](#3-secrets) | history searched 2026-12-24; alerts to be checked by jstoops |
| [4. Settings outside the code](#4-settings-outside-the-code) | to do: jstoops |
| [5. Decisions](#5-decisions) | to do: jstoops |

### 1. The code

All the server actions, routes, pages, middleware, sign-in, schema and email code was read, and
parts were tried in a throwaway copy with a local PostgreSQL. The hosted site wasn't touched.

What the review covered, and what each fix must prove, is the table in
[task 4 of the plan](maintenance-plan.md#4-security-review-and-fixes).

**Findings fixed,** and on the QA site since 2026-12-31 (`99ade41`). Add each later one here once it's merged and deployed:

| What the shop now does | Pull request |
|---|---|
| Every action checks who is calling it, and password hashes stay on the server | [#7](https://github.com/jstoops/prostore/pull/7) |
| Prices, names and quantities come from the database | [#11](https://github.com/jstoops/prostore/pull/11) |
| An order is marked paid once, by a completed payment of its exact total | [#12](https://github.com/jstoops/prostore/pull/12) |
| Sessions can be ended, new passwords follow NIST's rules, attempts to sign in are limited, and signing in leads only to the shop's own pages | [#14](https://github.com/jstoops/prostore/pull/14) |
| The browser gets only the data it needs. Headers, cookies, uploads and input have limits | [#15](https://github.com/jstoops/prostore/pull/15) |
| Packages without high or critical advisories | [#5](https://github.com/jstoops/prostore/pull/5), [#6](https://github.com/jstoops/prostore/pull/6), [#14](https://github.com/jstoops/prostore/pull/14) |

### 2. Packages and versions

`npm audit` wasn't clean on 2026-12-24. The updates were
[task 3 of the plan](maintenance-plan.md#3-first-package-run). Fixed before this review: the
advisories open on 2026-10-05 ([#2](https://github.com/jstoops/prostore/pull/2)).

### 3. Secrets

- **GitHub's secret scanning and push protection are on** (checked with the API, 2026-12-24).
  Whether there are alerts wasn't checked.
- **The Git history has no secrets that the search below could find.** All 53 commits on `main`
  were searched, and no `.env` file was ever committed. Only made-up values in tests were found.

**To repeat it:**

```bash
gh api repos/jstoops/prostore --jq '.security_and_analysis'
gh api repos/jstoops/prostore/secret-scanning/alerts \
  --jq '.[] | "\(.number) \(.secret_type_display_name) \(.state)"'

# Files like .env ever committed: expect none
git log --all --format='%h %ad' --date=short --name-status -- '.env' '*.env' '.env.*'

# Lines ever added that look like secrets
git log --all -p --format='COMMIT %h' \
  -G'(sk_live|sk_test|whsec_|postgres(ql)?://|npg_|SECRET *=|TOKEN *=|re_[A-Za-z0-9]{12})' \
  -- . ':!package-lock.json' \
  | grep -E '^COMMIT|^\+.*(sk_live|sk_test|whsec_|postgres(ql)?://|npg_|SECRET *=|TOKEN *=)'
```

Run them on your own computer, and don't paste the output anywhere public.

### 4. Settings outside the code

Only the maintainer can see most of these. Tick each one that matches, and add a note.

**Vercel:**

- [ ] **People:** two-factor authentication on, and only those who need it in the team.
- [ ] **GitHub access:** Vercel's GitHub app can only see the repositories it deploys.
- [ ] **Settings** match the runbook's [Settings](runbook.md#settings). Each secret is marked
  sensitive, and previews don't have production's.
- [ ] **Firewall:** the rule that [limits sign-in attempts](runbook.md#limit-sign-in-attempts) is published, and works.
- [x] **Previews:** deployment protection is on, so previews aren't public (Standard Protection, 2026-12-31).
- [ ] **Old deployments** that are still reachable are deleted.
- [ ] **Logs** show no passwords, tokens or database addresses.

**Neon (PostgreSQL):**

- [ ] **People:** only those who need it, with two-factor authentication.
- [ ] **The app's role** can read and write the shop's own database only. Migrations use another.
- [ ] **One database and role per environment.**
- [ ] **Backups:** how far back Neon can restore on this plan, and one restore tried.

**Accounts in the shop:**

- [ ] **Admins:** only known people have the `admin` role, each with a strong password of their
  own: `SELECT email, role FROM "User" WHERE role <> 'user';`

**PayPal, Stripe, UploadThing and Resend:**

- [ ] **People:** two-factor authentication on each account.
- [ ] **Keys:** sandbox or test keys everywhere but production, and unused keys removed.
- [ ] **Stripe webhook:** one endpoint for each environment, which sends only
  `charge.succeeded`, with its own signing secret.
- [ ] **Resend:** the sending domain is verified (SPF and DKIM).

**GitHub:**

- [ ] **Account:** two-factor authentication on, and unused tokens, keys and apps removed.
- [ ] **A ruleset for `main`:** block force pushes and deletion, and require CI. The first two are
  on, but no check is required yet (checked 2027-01-01).
- [x] **Secret scanning and push protection:** on (checked 2026-12-24).
- [ ] **Dependabot alerts:** on, and looked at. (Its automatic updates are off.)
- [x] **Code scanning:** CodeQL, on pull requests, `main` and weekly (added 2026-12-24).
- [ ] **Actions:** read-only token by default in Settings. The workflows already ask for read only,
  and CodeQL to upload its results.
- [ ] **Private vulnerability reporting:** decide whether to turn it on, with a `SECURITY.md`.

### 5. Decisions

One line for each finding or setting that is accepted, or fixed later, with why.

| Item | Decision | Why | By | Date |
|---|---|---|---|---|
| | | | | |

The review is finished when every part is done and nothing critical or high is open. Then add
the date and commit to the [Reviews](#reviews) table.
