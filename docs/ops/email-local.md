# Local email (Resend)

Send real transactional email from your machine **without** Vercel deploy or a custom domain. Production domain, Vercel Cron, Telegram webhook, and paid hosting stay deferred.

The default local adapter sends **only synthetic addresses** to an in-memory
inbox on this computer. It never prints email contents or tokens to technical
logs and cannot send mail to the internet.

Start the inbox separately with `npm run email:inbox` and open
`http://127.0.0.1:8025`. It keeps at most 100 messages, allows manual clearing,
and discards messages when stopped. Use addresses such as `user@example.com`
or `user@test.local`. If the inbox is stopped, sending fails. Password-reset
responses remain generic to avoid disclosing whether an account exists; an
interrupted delivery may therefore require checking the inbox and retrying. The listener accepts only loopback connections and
rejects untrusted Host and Origin headers.

For an explicitly configured real Resend delivery, use the steps below. Do not
use real addresses with the local test inbox. Production and preview do not
permit the local inbox adapter.

## 1. Resend account (free tier)

1. Sign up at [resend.com](https://resend.com) (free tier is enough for development).
2. Create an API key.
3. Until you verify your own domain, send only to **the email address of your Resend account**, using the shared sender `onboarding@resend.dev`.

Do not commit the API key. Keep it in local `.env` only.

## 2. Local `.env`

```env
EMAIL_PROVIDER=resend
RESEND_API_KEY=re_xxxxxxxx
EMAIL_FROM=MassageGo <onboarding@resend.dev>
AUTH_URL=http://localhost:3000
# Required for local cron scripts (#116 fail-closed).
CRON_SECRET=dev-cron-secret
```

Restart `npm run dev` after changing env.

With `EMAIL_PROVIDER` unset, `log`, `console`, or `local`, messages go to the local test inbox; only a delivery status is logged. On production-like hosts the local adapter is refused.

Outbox delivery uses an exclusive `processing` lease (`leaseExpiresAt`, #80 / #136). Concurrent immediate send + cron claim the same row with `updateMany`; only the winner calls the provider. Completion writes (`sent` / `failed` / `dead`) are fenced to the lease this worker wrote, so a stale worker cannot overwrite a newer claim. An uncertain delivery is not retried until an administrator verifies its outcome (#393).

## 3. Drain the outbox (local cron)

Vercel Cron is not used locally. With the app running:

```bash
npm run cron:notifications
# optional: repeat every 5 min (override with CRON_POLL_MS)
npm run cron:notifications:loop
```

That calls `GET http://localhost:3000/api/cron/notifications` (override base with `CRON_BASE_URL` or `AUTH_URL`). `CRON_SECRET` is **required** in `.env` (#116); the script sends `Authorization: Bearer …`.

Plan limits and production deferral for host cron: [cron.md](cron.md) (#89).

## 4. Manual checklist

1. `npm run db:up` and `npm run dev`.
2. Use a **verified** client/masseur email that matches your Resend account inbox (required with `onboarding@resend.dev`).
3. Trigger a notification (for example book a slot, or cancel a booking).
4. Confirm a row appears in `NotificationOutbox` (Prisma Studio: `npm run db:studio`) if the immediate send failed, or that email arrived if the immediate send succeeded.
5. If status is `pending` / `failed`, run `npm run cron:notifications` and check the inbox again.

Verification and password-reset emails use the same `sendEmail` adapter — they also need `EMAIL_PROVIDER=resend` and a reachable recipient under the free sender limits.

## Deferred (separate tasks)

- Vercel project, production env, and billing
- Custom Resend domain / production `EMAIL_FROM`
- Telegram bot + public webhook
- Paid CI runners (free GitHub Actions CI is separate — see [testing.md](../testing.md))
