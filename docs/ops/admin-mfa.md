# Administrator MFA operations

Administrative access requires a password and a locally verified TOTP code. Recovery codes are single-use and grant only access to re-enroll an authenticator. This procedure does not itself authorize a production migration, deployment, secret update or reset.

## Before enabling

- Choose and approve the production host and secret store separately (#173). Verify TLS and restrict access to administrative and database infrastructure.
- Back up the database and rehearse restoring it on an isolated system. Preserve the MFA encryption key separately from the database backup, with the same access and retention controls as other authentication secrets. Losing the key prevents decrypting enrolled authenticators.
- Generate an independent random 32-byte encryption key encoded as standard base64, and an independent random setup code of at least 32 characters. Provision them as `ADMIN_MFA_ENCRYPTION_KEY` and `ADMIN_MFA_SETUP_CODE` in the protected server environment. Never commit, email, log, or put their values in commands or issue comments.
- A trusted operator can generate each value in a private terminal with `node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('base64'))"` for the encryption key and `node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('base64url'))"` for the setup code. Do not run these where terminal output is recorded or shared.
- Set `AUTH_URL` to the canonical application origin. MFA mutation endpoints reject missing or mismatched origins.
- Coordinate the schema migration before enabling application code that depends on it. Run and verify the migration only with separate production authorization. Application builds do not run migrations.
- Verify a test administrator's complete setup, login, replay rejection and recovery in an isolated environment before handling real data. There is no password-only administrative fallback if the key is missing or invalid.

## Initial enrollment

1. Use a protected channel to give the administrator the one-time setup code. Sign in with the admin email, password and setup code. The resulting session can access only MFA setup.
2. Create the setup key, scan the locally generated QR code or enter the key in an authenticator, then confirm with a current six-digit code.
3. Save the ten recovery codes in a protected store before leaving the page. They are displayed once. The enrollment session is revoked and the administrator must sign in again; if the same TOTP time step was just used, wait for a new code.
4. Remove the setup code from the application environment once it is no longer needed. Never remove or rotate the encryption key without planning migration or owner recovery.

The server records used setup-code digests, so an interrupted setup requires a fresh, independently generated code. Setup/recovery sessions expire after 15 minutes; normal verified sessions expire after at most 12 hours.

## Replace an authenticator or recovery codes

From the admin password/security page, confirm the password and a fresh authenticator code. Replacing the authenticator revokes existing sessions and requires confirmation of a new factor before access is restored. Replacing it or regenerating recovery codes invalidates all previously issued recovery codes. Save the new set immediately.

If the authenticator is lost, sign in with the password and one recovery code. The code is consumed, prior sessions are revoked, and the restricted session can only set up a replacement. After confirmation, save the new recovery codes and sign in again.

## Owner recovery when all factors are lost

Only a person authorized to operate the protected server and database may perform this procedure. It invalidates the existing factor, recovery codes and sessions. An audit event records that the reset came from the owner-controlled server procedure; it does not identify the individual operator, so retain the infrastructure access record separately under the approved audit policy.

1. Verify the administrator's identity through the owner's established out-of-band process. Take and verify an appropriate backup.
2. Generate a fresh random setup code that has never been used. Provision that same code in the application environment and the short-lived administrative shell. Keep the existing `ADMIN_MFA_ENCRYPTION_KEY`, unless intentionally recovering from its loss.
3. In the protected shell, set `DATABASE_URL`, `ADMIN_MFA_RESET_ADMIN_ID`, `ADMIN_MFA_SETUP_CODE` and `ADMIN_MFA_RESET_CONFIRM=RESET` without putting secret values on the command line. Run `npx tsx scripts/admin-mfa-owner-reset.ts` against the explicitly verified target database.
4. Verify the audit event `admin_mfa_owner_reset`, remove the shell confirmation and follow initial enrollment with the new code. Remove the setup code from the application environment after enrollment.

Do not share recovery codes, QR images, setup keys, encryption keys, cookies or complete session logs in issue trackers, support messages or diagnostic artifacts. Repeated MFA failures are rate-limited by account and IP; wait for the temporary limit to expire instead of weakening it.

## Known dependency audit baseline

At implementation time, `npm audit --omit=dev` reported seven high-severity advisory entries in existing Prisma and Vercel dependency chains, also present in the unchanged baseline lockfile. The QR component is not among those entries. Assess reachability and remediation separately before a release; do not interpret the count as seven independently exploitable vulnerabilities or downgrade major dependencies without review.
