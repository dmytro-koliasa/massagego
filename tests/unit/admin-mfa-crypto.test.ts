import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { createRecoveryCodes, decryptMfaSecret, encodeBase32, encryptMfaSecret, matchingTotpStep, mfaEncryptionKey, recoveryCodeDigest, totpAtStep } from "@/lib/admin-mfa/crypto";

describe("admin MFA cryptographic primitives", () => {
  it("matches RFC 6238 SHA-1 test vectors", () => {
    const secret = Buffer.from("12345678901234567890", "ascii");
    expect(totpAtStep(secret, Math.floor(59 / 30), 8)).toBe("94287082");
    expect(totpAtStep(secret, Math.floor(1111111109 / 30), 8)).toBe("07081804");
    expect(totpAtStep(secret, Math.floor(20000000000 / 30), 8)).toBe("65353130");
    expect(encodeBase32(Buffer.from("foobar"))).toBe("MZXW6YTBOI");
  });
  it("accepts adjacent intervals but rejects invalid or outside-window codes", () => {
    const secret = Buffer.from("12345678901234567890");
    expect(matchingTotpStep(secret, totpAtStep(secret, 99), 100 * 30_000)).toBe(99);
    expect(matchingTotpStep(secret, totpAtStep(secret, 101), 100 * 30_000)).toBe(101);
    expect(matchingTotpStep(secret, totpAtStep(secret, 98), 100 * 30_000)).toBeNull();
    expect(matchingTotpStep(secret, "bad", 0)).toBeNull();
  });
  it("authenticates encrypted secrets and rejects wrong keys and tampering", () => {
    const key = Buffer.alloc(32, 1), secret = Buffer.alloc(20, 2);
    const stored = encryptMfaSecret(secret, key);
    expect(decryptMfaSecret(stored, key)).toEqual(secret);
    expect(() => decryptMfaSecret(stored, Buffer.alloc(32, 3))).toThrow();
    const [version, nonce, tag, cipher] = stored.split(".");
    const bytes = Buffer.from(cipher, "base64url"); bytes[0] ^= 1;
    expect(() => decryptMfaSecret([version, nonce, tag, bytes.toString("base64url")].join("."), key)).toThrow();
    expect(mfaEncryptionKey(key.toString("base64"))).toEqual(key);
    expect(mfaEncryptionKey("weak")).toBeNull();
  });
  it("generates distinct high-entropy recovery codes and deterministic verifiers", () => {
    const codes = createRecoveryCodes();
    expect(codes).toHaveLength(10);
    expect(new Set(codes).size).toBe(10);
    expect(recoveryCodeDigest(codes[0])).toHaveLength(64);
    expect(recoveryCodeDigest(codes[0].toUpperCase())).toBe(recoveryCodeDigest(codes[0]));
    expect(recoveryCodeDigest("short")).toBeNull();
  });
});
