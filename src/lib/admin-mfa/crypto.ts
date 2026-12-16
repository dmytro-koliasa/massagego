import "server-only";
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const STEP_SECONDS = 30;

export function mfaEncryptionKey(raw: string | undefined): Buffer | null {
  if (!raw || !/^[A-Za-z0-9+/]{43}=$/.test(raw)) return null;
  const key = Buffer.from(raw, "base64");
  return key.length === 32 && key.toString("base64") === raw ? key : null;
}

export function encryptMfaSecret(secret: Buffer, key: Buffer): string {
  if (key.length !== 32) throw new Error("invalid_mfa_key");
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, nonce);
  const ciphertext = Buffer.concat([cipher.update(secret), cipher.final()]);
  return ["v1", nonce.toString("base64url"), cipher.getAuthTag().toString("base64url"), ciphertext.toString("base64url")].join(".");
}

export function decryptMfaSecret(value: string, key: Buffer): Buffer {
  if (key.length !== 32) throw new Error("invalid_mfa_key");
  const parts = value.split(".");
  if (parts.length !== 4 || parts[0] !== "v1") throw new Error("invalid_mfa_secret");
  const nonce = Buffer.from(parts[1], "base64url");
  const tag = Buffer.from(parts[2], "base64url");
  const ciphertext = Buffer.from(parts[3], "base64url");
  if (nonce.length !== 12 || tag.length !== 16 || ciphertext.length !== 20) throw new Error("invalid_mfa_secret");
  const decipher = createDecipheriv("aes-256-gcm", key, nonce);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

export function encodeBase32(bytes: Buffer): string {
  let bits = 0, value = 0, result = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) { result += ALPHABET[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits) result += ALPHABET[(value << (5 - bits)) & 31];
  return result;
}

export function newMfaSecret(): Buffer { return randomBytes(20); }

export function totpAtStep(secret: Buffer, step: number, digits = 6): string {
  if (!Number.isSafeInteger(step) || step < 0 || ![6, 8].includes(digits)) throw new Error("invalid_totp_input");
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const digest = createHmac("sha1", secret).update(counter).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  return String((digest.readUInt32BE(offset) & 0x7fffffff) % 10 ** digits).padStart(digits, "0");
}

/** Find a matching interval; callers must atomically consume it in shared storage. */
export function matchingTotpStep(secret: Buffer, code: string, nowMs: number): number | null {
  if (!/^\d{6}$/.test(code) || !Number.isFinite(nowMs) || nowMs < 0) return null;
  const current = Math.floor(nowMs / 1000 / STEP_SECONDS);
  for (const step of [current, current - 1, current + 1]) {
    if (step < 0) continue;
    const expected = Buffer.from(totpAtStep(secret, step));
    if (timingSafeEqual(expected, Buffer.from(code))) return step;
  }
  return null;
}

export function createRecoveryCodes(): string[] {
  return Array.from({ length: 10 }, () => randomBytes(16).toString("hex"));
}

/** Recovery codes contain 128 random bits; their SHA-256 digest is a verifier, not a password hash. */
export function recoveryCodeDigest(code: string): string | null {
  if (!/^[a-f0-9]{32}$/i.test(code)) return null;
  return createHash("sha256").update(code.toLowerCase(), "utf8").digest("hex");
}

export function enrollmentUri(secret: Buffer, email: string): string {
  const label = encodeURIComponent(`MassageGo:${email}`);
  const query = new URLSearchParams({ secret: encodeBase32(secret), issuer: "MassageGo", algorithm: "SHA1", digits: "6", period: "30" });
  return `otpauth://totp/${label}?${query}`;
}
