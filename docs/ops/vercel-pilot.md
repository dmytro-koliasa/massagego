# Vercel Hobby pilot runbook (#173, #461)

A closed pilot with **one masseur and test data only**. Vercel Hobby is for personal,
non-commercial use, so the pilot must not take real clients or real personal data. Before the
first real client, move to Vercel Pro and finish the gates at the end of this file.

Decision record: [specs/068-production-host-vercel/spec.md](../../specs/068-production-host-vercel/spec.md).
The code and configuration changes (cron, upload limit, region, `vercel.json`) are tracked in #461
and must be merged before step 5.

**Owner does the steps below.** They need the owner's accounts, secrets and, for the domain, money.
Never put a secret value in the repository, an issue, a pull request, a log or a chat message.
Limits of the free plans were checked on 2026-12-23; check the vendor pages again on the day.

## Pilot limits (accepted)

| Area | Pilot behaviour |
|---|---|
| Notifications and reminders | `vercel.json` has daily schedules only. Reminders and retries can be up to a day late. Pro restores every 5 minutes. |
| Photos | Up to 4 MB (Vercel Functions accept request bodies up to 4.5 MB). |
| Database | Neon Free: 1 GB, scale to zero after 5 minutes (first request after a pause is slow). |
| Email | Resend Free: 100 emails a day, 3,000 a month, verified own domain needed for real recipients. |
| Files | Vercel Blob Hobby: about 1 GB; over the limit, uploads stop for 30 days. |
| Backups | Not verified (#459). Test data only. |

## 1. Domain and email (owner pays)

1. Buy a domain at a registrar of your choice (about $10-15 a year). Keep registrar access to yourself.
2. In Resend, add the domain and create the DNS records it shows (SPF, DKIM). Wait until it shows as verified.
3. Choose the site address, for example `app.<your-domain>`.

## 2. Database (Neon Free)

1. Create a Neon project in region `eu-central-1` (Frankfurt). Use the **direct** connection string for migrations. The pooled one is for the running app if Neon recommends it.
2. Keep the connection string in the host's secret store only.

## 3. Vercel project

1. Create the project from the GitHub repository on the Hobby plan. Set the function region to `fra1` (see #461; if Hobby does not allow it, note that here and accept the latency).
2. Add the site address as the project domain and create the DNS record Vercel shows.
3. Create a Blob store (Storage → Blob) and attach it to the project; this provides `BLOB_READ_WRITE_TOKEN`.
4. Set these environment variables for Production in the Vercel dashboard (names only; generate every secret yourself, `.env.example` lists them):

| Variable | Notes |
|---|---|
| `DATABASE_URL` | Neon string |
| `AUTH_SECRET` | `npx auth secret` |
| `AUTH_URL` | `https://app.<your-domain>` (no path) |
| `SITE_URL` | Same origin while there is no separate marketing site |
| `CRON_SECRET` | Long random value; the cron calls send it as a Bearer token |
| `EMAIL_PROVIDER` | `resend` |
| `RESEND_API_KEY` | From Resend |
| `EMAIL_FROM` | An address on the verified domain |
| `BLOB_READ_WRITE_TOKEN` | Created with the Blob store |
| `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | Only if Google sign-in is used in the pilot; add the two redirect URIs from `.env.example` for the new domain |
| `ADMIN_MFA_ENCRYPTION_KEY`, `ADMIN_MFA_SETUP_CODE` | Rules in [admin-mfa.md](admin-mfa.md); never in commands or tickets |
| `ADMIN_BOOTSTRAP_EMAIL`, `ADMIN_BOOTSTRAP_PASSWORD` | Only to create the first admin; remove both afterwards |
| `TELEGRAM_*` | Leave unset in the pilot unless Telegram is part of the test |

## 4. Migrate (explicit, never in the build)

Run once from a trusted machine with the Neon **direct** string in the shell environment (not on the command line):

```bash
npx prisma migrate deploy
npm run db:verify-constraints
```

`db:verify-constraints` must exit 0. Add a line to the verification log in
[pre-release.md](pre-release.md) (date, target "pilot database on Neon", result). Never add the
connection string to the log.

## 5. First deploy

1. Merge #461 (daily-only schedules, 4 MB upload limit, `deploymentEnabled` removed).
2. Deploy. Confirm in the function log that functions run in `fra1`.
3. Create the first admin as described in the admin docs, then remove the bootstrap variables.

## 6. Pilot checks

- Register the test masseur on an address the owner controls; confirm the verification email arrives from the verified domain.
- Upload a profile photo and a gallery photo under 4 MB; a larger file shows the size message.
- Create a test client and a booking; confirm the notification email arrives. Trigger processing by hand if the daily schedule has not run yet:

```bash
CRON_BASE_URL=https://app.<your-domain> npm run cron:notifications
```

(`CRON_SECRET` is read from the shell environment.)

## Before the first real client (move to Vercel Pro)

- [ ] Vercel Pro is active (owner approves and pays; one deploying seat, about $20 a month); `*/5` restored in `vercel.json`.
- [ ] Legal review done (#176).
- [ ] Email sender and domain settled (#174).
- [ ] Real backups and restore verified on this infrastructure (#459).
- [ ] `npm run db:verify-constraints` repeated on the production database and logged.
- [ ] Test accounts and test data removed.
