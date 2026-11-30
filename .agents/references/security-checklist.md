# Security Checklist

> Adapted for MassageGo on 2026-11-30 from addyosmani/agent-skills (MIT, see `LICENSE`). Where this file and `AGENTS.md` or `specs/constitution.md` disagree, they win.

Quick reference for web application security. Use alongside the `security-and-hardening` skill.

## Table of Contents

- [Threat Modeling (Start Here)](#threat-modeling-start-here)
- [Pre-Commit Checks](#pre-commit-checks)
- [Authentication](#authentication)
- [Authorization](#authorization)
- [Input Validation](#input-validation)
- [Security Headers](#security-headers)
- [CORS Configuration](#cors-configuration)
- [Data Protection](#data-protection)
- [Dependency Security](#dependency-security)
- [AI / LLM Security](#ai--llm-security)
- [Error Handling](#error-handling)
- [OWASP Top 10 Quick Reference](#owasp-top-10-quick-reference)

## Threat Modeling (Start Here)

Before reaching for controls, spend five minutes thinking like an attacker:

- [ ] Trust boundaries mapped (requests, uploads, the Telegram webhook, cron routes, third-party APIs, and local values written by processes you don't control)
- [ ] Assets named (credentials, session cookies, phone and email, bookings, admin actions)
- [ ] STRIDE run per boundary (Spoofing, Tampering, Repudiation, Info disclosure, DoS, Elevation)
- [ ] Abuse cases written next to use cases ("how would I misuse this?")

## Pre-Commit Checks

- [ ] No secrets in code (`git diff --cached | grep -i "password\|secret\|api_key\|token"`)
- [ ] `.gitignore` covers: `.env`, `.env.local`, `*.pem`, `*.key`
- [ ] `.env.example` uses placeholder values (not real secrets)

## Authentication

- [ ] Passwords hashed with `bcryptjs`, 12 rounds
- [ ] Each portal (client, masseur, admin) keeps its own cookies from `createPortalCookies` (`src/auth/portal-config.ts`): `httpOnly` where set there, `sameSite: 'lax'`, `secure` in production
- [ ] JWT sessions are invalidated after a password change or admin block (credential version)
- [ ] New auth-sensitive endpoints use a limit from `RATE_LIMITS` (`src/lib/rate-limit.ts`; sign-in: 10 per 15 minutes per IP)
- [ ] Password reset tokens: single-use, expire per `PASSWORD_RESET_TTL_MS` (1 hour)

## Authorization

- [ ] Every protected route and page uses the server guard of its portal (`src/lib/*-session.server.ts`, `admin-guard.server.ts`); `src/proxy.ts` redirects are not the only check
- [ ] Every resource access checks ownership and portal role (prevents IDOR)
- [ ] Blocked and deleted users are refused
- [ ] Dual-session APIs require `X-Portal` or fail closed (`ambiguous_portal`)
- [ ] Cron routes require `Authorization: Bearer <CRON_SECRET>` (`src/lib/cron-auth.ts`)
- [ ] The Telegram webhook authenticates the caller before acting

## Input Validation

- [ ] All user input validated at system boundaries with Zod schemas (`src/lib/validation/`)
- [ ] Validation uses allowlists (not denylists)
- [ ] String lengths constrained (min/max)
- [ ] Numeric ranges validated
- [ ] Email, phone (`libphonenumber-js`), URL and date formats validated with proper libraries
- [ ] File uploads: type restricted, size limited (`MAX_UPLOAD_BYTES`), re-processed with `sharp`
- [ ] Database access through Prisma; raw SQL parameterized, never `$queryRawUnsafe` with input
- [ ] HTML output encoded (React escaping); `dangerouslySetInnerHTML` only with escaped data
- [ ] Redirect targets validated (`src/lib/safe-internal-path.ts`)
- [ ] Server-side URL fetches allowlisted; private/reserved IPs blocked (prevent SSRF)
- [ ] Destructive path operations (delete/move/overwrite, e.g. local uploads): symlinks resolved, allowlisted root, minimum depth, ownership evidence read before the call

### Destructive Path Operations

Containment for a target named by data. Resolve first, then decide — and treat the
result as a candidate, not as authorization:

```typescript
import { realpath, readFile } from 'node:fs/promises';
import { resolve, relative, isAbsolute, join, sep } from 'node:path';

const ALLOWED_ROOTS = ['/var/lib/myapp/sessions']; // an allowlist, not a pattern
const MIN_DEPTH = 1;                               // so a root is never the target

async function resolveDeletable(candidate: string, expectedOwner: string) {
  const target = await realpath(resolve(candidate)); // symlinks resolved BEFORE the check
  const inRoot = ALLOWED_ROOTS.some((root) => {
    const rel = relative(root, target);
    // `rel === '..'` / `'../'` only — a plain `startsWith('..')` would also
    // reject a legitimate child named `..cache`.
    if (rel === '' || rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)) return false;
    return rel.split(sep).length >= MIN_DEPTH;
  });
  if (!inRoot) throw new Error(`refusing: outside allowed roots (${target})`);

  const owner = await readFile(join(target, '.owner'), 'utf8').catch(() => null);
  if (owner?.trim() !== expectedOwner) throw new Error(`refusing: unproven owner (${target})`);
  return target;
}
```

What this does not do, and must be said where the snippet is copied from:

- **The marker is self-attestation.** Anything that can write inside the root can write
  `.owner`. `expectedOwner` has to come from authenticated state, and the marker needs
  integrity protection (restrictive ownership, or a MAC) before it is authorization
  rather than a consistency check against a misderived target.
- **Returning a path leaves a check/use race.** Where an untrusted process can swap an
  ancestor between the check and the call, operate on a descriptor with no-follow,
  beneath-the-root semantics, or guarantee the hierarchy is immutable for the duration.

## Security Headers

No security headers were found in `next.config.ts`, `src/proxy.ts` or `vercel.json` on 2026-11-30. The block below is a target, not the current state: adding headers is a separate change, tested against images, Blob uploads and geolocation use.

```
Content-Security-Policy: default-src 'self'; script-src 'self'
Strict-Transport-Security: max-age=31536000; includeSubDomains
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
X-XSS-Protection: 0  (disabled, rely on CSP)
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=()
```

## CORS Configuration

The app serves its own front end, so route handlers need no CORS headers.

- [ ] No `Access-Control-Allow-Origin` added without a named external client
- [ ] Never `*` together with credentials

## Data Protection

- [ ] Sensitive fields excluded from API responses (`passwordHash`, tokens, etc.)
- [ ] No passwords, reset/verify tokens, secrets, or full phone/email in logs; route errors go through `logRouteError` (`src/lib/http/route-error.ts`)
- [ ] Rate-limit keys store hashed subjects (`rateLimitKey`)
- [ ] HTTPS for all external communication
- [ ] Database backups encrypted
- [ ] Personal data is classified, collected against a stated purpose, and minimized
- [ ] Personal data has a retention limit and a working deletion path (account deletion, cleanup cron, uploaded images)
- [ ] Export/delete (data-subject) requests are supported where required
- [ ] Tests use fixtures, never production data

## Dependency Security

This project uses npm with one lockfile, `package-lock.json`. CI installs with `npm ci`; advisories are checked with `npm audit`. Do not add another package manager.

### Install-Script Gate

Never discover dependency lifecycle scripts by first executing an ordinary install on a client whose defaults have not been verified. Check `npm --version` and the current npm documentation first.

1. Bootstrap with `npm ci --ignore-scripts`, or with a documented default-deny policy plus fail-closed enforcement. The project's own `postinstall` (`prisma generate`) is then run by hand.
2. Inspect the exact script source and package version before approval.
3. Record the narrowest native npm allow/deny policy and commit it.
4. Run a clean `npm ci` with that policy and verify the required packages (for example `sharp`, Prisma) still work.

Authoritative checks: [npm install-scripts](https://docs.npmjs.com/cli/v11/commands/npm-install-scripts/), [install policy](https://docs.npmjs.com/cli/v11/commands/npm-install/), [CLI releases](https://github.com/npm/cli/releases).

**Supply-chain hygiene** (advisory audits do not catch newly malicious packages):
- [ ] `package-lock.json` is committed and CI never rewrites it
- [ ] Critical/high findings are triaged for reachability; deferrals have a reason and review date
- [ ] `npm audit fix --force` is never automatic; remediation diffs and changelogs are reviewed
- [ ] Registry signatures/provenance verified (`npm audit signatures`)
- [ ] New dependencies have the owner's approval and are reviewed for ownership, maintenance, release age, provenance, transitive graph and typosquatting

## AI / LLM Security

MassageGo has no LLM features. If one is added, review it against the [OWASP GenAI Security Project](https://genai.owasp.org/llm-top-10/) before shipping.

## Error Handling

```typescript
// Route handler: log a redacted summary, return a generic error
try {
  // ...
} catch (error) {
  logRouteError('api/bookings', error);
  return NextResponse.json({ error: 'internal_error' }, { status: 500 });
}

// NEVER: error.message, stack or query details in the response
```

## OWASP Top 10 Quick Reference

| # | Vulnerability | Prevention |
|---|---|---|
| 1 | Broken Access Control | Auth checks on every endpoint, ownership verification |
| 2 | Cryptographic Failures | HTTPS, strong hashing, no secrets in code |
| 3 | Injection | Parameterized queries, input validation |
| 4 | Insecure Design | Threat modeling, spec-driven development |
| 5 | Security Misconfiguration | Security headers, minimal permissions, audit deps |
| 6 | Vulnerable Components | The ecosystem's dependency audit (`npm audit`), keep deps updated, minimal deps |
| 7 | Auth Failures | Strong passwords, rate limiting, session management |
| 8 | Data Integrity Failures | Verify updates/dependencies, signed artifacts |
| 9 | Logging Failures | Log security events, don't log secrets |
| 10 | SSRF | Validate/allowlist URLs, restrict outbound requests |
