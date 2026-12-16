---
issue: 395
grilled: true
---

# Administrator multi-factor protection

## Current state

The existing administrator portal uses email and password; the documented initial admin implementation explicitly excluded a second factor. Production hosting and infrastructure protection are not yet selected (#173). No unauthorized access is known.

## Goal

Require an additional factor for administrative access, establish safe recovery, review access scope and audit events, and validate the agreed approach with a test account without disclosing secrets.

## Owner decisions

- Enforce the second factor in the application using an authenticator app, independently of the hosting provider. Evaluate infrastructure protection separately once hosting is selected.
- Generate single-use recovery codes during enrollment; an administrator using a recovery code can replace a lost authenticator. Codes must be stored and handled securely.
- Issue ten recovery codes per set; display them only once and persist only secure verifiers, never plaintext codes.
- Initial enrollment requires the administrator password and a separate single-use enrollment code supplied by the owner through protected server configuration; password alone must not authorize enrollment.
- A recovery-code login grants only a restricted recovery session. Administrative data and mutations stay inaccessible until a new authenticator is confirmed and the old factor is revoked.
- Replacing the authenticator revokes every previous recovery code and issues a new set.
- If the authenticator and all recovery codes are lost, only the owner may initiate a separate protected server-side recovery procedure. Revoke old sessions and factors, and audit the event without recording secrets.
- Require the authenticator on every new administrator login; do not request it again for navigation during an already verified session or introduce trusted-device bypasses.
- Enrollment and replacement revoke all prior administrator sessions, requiring a new login with the active factor.
- Encrypt authenticator secrets using a key from protected server configuration; never store plaintext secrets in the database or logs. The owner must preserve the key separately for disaster recovery.
- Apply persistent account and IP rate limits to failed authenticator and recovery-code attempts, with temporary lockouts and no retry bypass. Align limits with existing login protection.
- Fail closed for all administrative data and mutations if MFA is not enrolled or the encryption key is missing; expose only the authorized enrollment or recovery flow and a safe explanatory message.
- Atomically prevent reuse of an already accepted authenticator time step, including concurrent submissions.
- Audit enrollment, successful and failed MFA login, recovery-code use, factor replacement and owner recovery without codes, secrets or keys in logs.
- A voluntary factor replacement requires the current password and a fresh code from the existing authenticator, followed by confirmation of the new authenticator.
- Owner approves the necessary database schema change and migration for encrypted MFA secrets, recovery-code verifiers, replay prevention and session revocation. Test on an isolated database; production migration requires separate authorization.
- Show a locally generated enrollment QR code and manual setup key. Activate the factor only after validating its first code; never send enrollment material to third-party services.
- Regenerating recovery codes requires the current password and a fresh authenticator code; invalidate all previous recovery codes when issuing the new set.
- Limit verified administrator sessions to an absolute maximum of 12 hours, after which a fresh password and second factor are required.
- Accept authenticator codes from the current 30-second interval and one adjacent interval on either side; reject any previously accepted interval atomically.

## Security and verification

- Enforce verified or restricted session scopes server-side for every administrator page and API, including previously issued cookies.
- Test concurrent OTP and recovery-code replay, partial enrollment, missing keys, revocation, absolute expiry, fail-closed paths, rate limits and audit redaction.
- Test enrollment and recovery only against isolated test data. Production changes and secrets require separate authorization.
- TOTP verification must follow [RFC 6238](https://www.rfc-editor.org/rfc/rfc6238) and recovery throttling must align with [NIST SP 800-63B](https://pages.nist.gov/800-63-4/sp800-63b.html).
