import { describe, expect, it } from "vitest";
import { validAdminMfaSession } from "@/lib/admin-mfa/session-policy";

describe("administrator MFA session policy", () => {
  const full = { scope: "full", version: 3, issuedAt: 1000, stateVersion: 3, hasSecret: true, now: 1001 };
  it("accepts only a verified current session", () => {
    expect(validAdminMfaSession(full)).toBe(true);
    expect(validAdminMfaSession({ ...full, scope: undefined })).toBe(false);
    expect(validAdminMfaSession({ ...full, scope: "unexpected" })).toBe(false);
    expect(validAdminMfaSession({ ...full, stateVersion: 4 })).toBe(false);
    expect(validAdminMfaSession({ ...full, hasSecret: false })).toBe(false);
    expect(validAdminMfaSession({ ...full, issuedAt: 1002 })).toBe(false);
    expect(validAdminMfaSession({ ...full, now: 1000 + 12 * 60 * 60_000 })).toBe(false);
  });
  it("constrains short-lived setup and recovery scopes to the correct factor state", () => {
    expect(validAdminMfaSession({ ...full, scope: "enroll", hasSecret: false })).toBe(true);
    expect(validAdminMfaSession({ ...full, scope: "enroll", hasSecret: true })).toBe(false);
    expect(validAdminMfaSession({ ...full, scope: "recovery", hasSecret: true })).toBe(true);
    expect(validAdminMfaSession({ ...full, scope: "recovery", hasSecret: false })).toBe(false);
    expect(validAdminMfaSession({ ...full, scope: "recovery", now: 1000 + 15 * 60_000 })).toBe(false);
  });
});
