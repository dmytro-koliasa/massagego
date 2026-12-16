# Plan #395

1. Map administrative entry points and session lifecycle; document threat boundaries and rollout constraints.
2. Implement and test encrypted TOTP, atomic replay prevention, recovery-code verifiers, bootstrap and owner recovery, with an isolated migration.
3. Integrate restricted enrollment and recovery sessions, enforce MFA and absolute session expiry for every admin access path.
4. Implement local enrollment, replacement and recovery interfaces, audit and rate limits.
5. Exercise abuse cases, concurrent requests and full browser flow; document deployment and recovery without secrets.

## Trust boundaries and abuse cases

- Password-only, recovery and enrollment credentials must never authorize admin pages or ordinary admin APIs, including through old cookies or direct API requests.
- Existing portal session cookies, stale tokens, missing encryption configuration and revoked factors must fail closed server-side, not only in the proxy or browser.
- Enrollment and owner reset must require distinct, single-use server-controlled authorization and invalidate previous sessions; concurrent attempts must not consume the same authorization twice.
- OTP steps and recovery codes must be consumed atomically. Per-account and IP limits must resist parallel guessing.
- Encryption keys, setup codes, TOTP secrets, recovery codes and personal data must never enter logs, URLs, analytics or durable plaintext storage.
- Enrollment/recovery state must expire, be bound to the admin and have narrowly scoped authorization; no recovery state may become a full session automatically.
- Production infrastructure, secret provisioning, database migration, enrollment and disaster recovery remain separate owner-authorized operations.
