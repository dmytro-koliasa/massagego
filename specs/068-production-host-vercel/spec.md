---
grilled: true
issue: 173
---

# Production host: can MassageGo run fully on Vercel for free?

## Goal

Decide the production host and plan (#173) and write down whether the whole app fits a free
setup (Vercel Hobby + free database + free email), feature by feature. This spec is analysis and
documentation only. No code, project setting or account is changed.

## Findings (limits checked 2026-12-23; vendors change them, re-check before signing up)

| Area | How the app uses it | Free-tier limit | Fits? |
|---|---|---|---|
| Hosting terms | Public booking service used by masseurs who sell massages | Vercel Hobby is for **personal, non-commercial use**; commercial use needs Pro ([fair use](https://vercel.com/docs/limits/fair-use-guidelines)). No payments run through the app (BR-015 deferred), but masseurs use it for business. Vercel gives no explicit rule for this case. | **Unclear: ask Vercel or accept the risk** |
| Cron: notifications | `*/5 * * * *` in `vercel.json` (`/api/cron/notifications`: outbox retries, reminders) | Hobby Cron Jobs: once per day; sub-daily schedules fail at deploy. Schedules (beta): at best every 15 min with jitter (`docs/ops/cron.md`) | **No as declared.** Use an external free poller (docs/ops/cron.md option A) or accept 15 min |
| Cron: cleanup | `0 3 * * *` | Daily is allowed | Yes |
| Uploads | `MAX_UPLOAD_BYTES = 5 MiB` in `src/lib/image-process.ts`, file goes through a route (sharp), then `put` to Blob | Vercel Function request body limit is 4.5 MB (20 MiB beta, opt-in env var) | **Risk:** photos between 4.5 and 5 MB fail with 413. Lower the limit to 4 MB, opt in to the beta, or compress in the browser |
| Image processing | `sharp` | Works on Vercel (Node runtime); Hobby function max duration 300 s | Yes |
| File storage | `@vercel/blob` | Hobby: about 1 GB storage and a small number of operations; over the limit, Blob stops working for 30 days. Sources disagree on exact numbers | Yes for a pilot; the gallery can outgrow 1 GB |
| Database | PostgreSQL with `btree_gist`, Prisma 7 + `pg` adapter | Neon Free: 1 GB storage per project, 100 CU-hours a month, scale to zero after 5 minutes (cold start on first request). `btree_gist` + constraints verified on Neon Free (#175) | Yes for a pilot |
| Backups | Needed before real data (#459) | Free plans have short point-in-time history only. Real restore not verified | **Open (#459)** |
| Email | Resend (`src/lib/email/sender.ts`) | Free: 100 emails/day, 3,000/month, up to 3 verified domains. Own domain is needed to mail real users (#174) | Yes for a pilot; the 100/day cap includes verification and reminder mail |
| Telegram | Webhook `/api/telegram/webhook`, bot token | Free | Yes (needs the public HTTPS origin) |
| Auth.js, Google login | `AUTH_URL`, `AUTH_SECRET`, Google OAuth | Free | Yes |
| Preview deployments | `deploymentEnabled: false` (#258) | n/a | Remove the setting when the host is chosen |
| Region | Data of users in Ukraine/EU (XR-1, #176) | Vercel functions region must be set near the database (e.g. `fra1`) | Needs a setting, not a cost |

## Conclusion

The code runs on Vercel Hobby with two forced changes (cron cadence, upload size) and one
unresolved question (non-commercial terms). Everything else fits free tiers for a pilot with few
users. Free tiers are not enough for a launch with real customers if the terms say "commercial".

## Options considered (decision below)

- A. Vercel Hobby + Neon Free + Resend Free + external poller for notifications. Free, but the terms risk remains.
- B. Same, but ask Vercel in writing whether the project counts as commercial before launch.
- C. Another free host without a non-commercial clause for the app, keeping Neon and Resend.
- D. Vercel Pro (paid, needs owner approval).

## Assumptions

- A-1: No account, project, secret or paid service is created by the agent. The owner follows `docs/ops/vercel-pilot.md`.
- A-2: Secrets never go into the repository, logs, tickets or chat (constitution).
- A-3: Vendor limits come from public vendor pages checked on 2026-12-23; re-check on the day of sign-up.
- A-4: The Vercel chat answer is not a legal ruling. It does not replace the legal review (#176) before real clients.
- A-5: Code, `vercel.json` and tests change in #461, not here. The pull request for #173 holds documentation only and uses `Refs #173`.
- A-6: Skipped as not applicable (no code change here): contract, authority, permissions, conflicts, states, freshness, time, i18n.

## Decisions

1. Two phases. Phase 1: closed pilot on Vercel Hobby with one masseur, test data only, no real clients (Hobby is non-commercial). Phase 2: Vercel Pro (about $20 a month, one deploying seat) before the first real client and real data. The owner pays; the agent does not subscribe.
   - Vercel answered (chat, 2026-12-23) that Pro is the safer choice because therapists use the app for business and free access alone does not make use non-commercial; it gave no legal ruling.
   - Conditions for phase 2: #176 legal review, #174 email domain, #459 backups, constraint check repeated on the production database.
2. Technical preparation for the pilot is a separate issue: #461 (cron, upload limit, config, runbook). #173 keeps the decision and the runbook docs.
3. Cron in the pilot: only daily schedules in `vercel.json` (notifications too). Reminders and retries can be up to a day late; this is a stated pilot limit. Pro restores `*/5`. Notification processing is checked by hand with `npm run cron:notifications`.
4. Upload limit: lower `MAX_UPLOAD_BYTES` to 4 MiB (below the 4.5 MB Vercel request body limit) and change the four texts (`profilePhotoTooLarge`, `galleryTooLarge`, en and uk) to 4 MB. A test fails if the constant and the texts disagree; a file over the limit gets the clear error, not a 413.
5. Region: Neon `eu-central-1` and Vercel functions `fra1` (`regions` in `vercel.json`). If Hobby does not allow choosing a region, record it in the runbook and accept the latency in the pilot.
6. Pilot email: the owner buys a domain (about $10-15 a year, owner pays and registers it) and verifies it in Resend, so mail reaches any address and the pilot checks real delivery. This also covers the domain part of #174. The agent does not buy domains or hold registrar access.
7. Pilot origin: the pilot site runs on the owner's domain from the start (for example `app.<domain>`), not on `*.vercel.app`. `AUTH_URL`, Google OAuth redirects, email links and the Telegram webhook are set once. DNS records for the site and for Resend (SPF, DKIM) go in the runbook.
