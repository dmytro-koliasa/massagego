export type AdminMfaScope = "full" | "enroll" | "recovery";

/** Validate signed claims against current database state. The caller also checks the encryption key. */
export function validAdminMfaSession(input: {
  scope: unknown; version: unknown; issuedAt: unknown;
  stateVersion: number; hasSecret: boolean; now: number;
}): boolean {
  const { scope, version, issuedAt, stateVersion, hasSecret, now } = input;
  if (scope !== "full" && scope !== "enroll" && scope !== "recovery") return false;
  if (typeof version !== "number" || !Number.isSafeInteger(version) || version !== stateVersion) return false;
  if (typeof issuedAt !== "number" || !Number.isSafeInteger(issuedAt) || issuedAt > now) return false;
  if (now - issuedAt >= (scope === "full" ? 12 * 60 * 60_000 : 15 * 60_000)) return false;
  return scope === "enroll" ? !hasSecret : hasSecret;
}
