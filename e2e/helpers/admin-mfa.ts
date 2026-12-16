import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";

// Test-only deterministic secret. Each fixture uses a separate administrator.
const secret = Buffer.from("mfa-test-secret-0001");
export const testMfaKey = Buffer.alloc(32, 7).toString("base64");

export function testEncryptedMfaSecret(): string {
  const key = Buffer.from(process.env.ADMIN_MFA_ENCRYPTION_KEY ?? testMfaKey, "base64");
  if (key.length !== 32) throw new Error("Invalid test MFA key");
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, nonce);
  const encrypted = Buffer.concat([cipher.update(secret), cipher.final()]);
  return ["v1", nonce.toString("base64url"), cipher.getAuthTag().toString("base64url"), encrypted.toString("base64url")].join(".");
}

export function testMfaCode(value: Buffer = secret, offset = 0): string {
  const step = BigInt(Math.floor(Date.now() / 30_000) + offset);
  const counter = Buffer.alloc(8); counter.writeBigUInt64BE(step);
  const digest = createHmac("sha1", value).update(counter).digest();
  const position = digest[digest.length - 1] & 15;
  return String((digest.readUInt32BE(position) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

export function testDecryptMfaSecret(value: string): Buffer {
  const [, nonce, tag, cipher] = value.split(".");
  const key = Buffer.from(process.env.ADMIN_MFA_ENCRYPTION_KEY ?? testMfaKey, "base64");
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(nonce, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(cipher, "base64url")), decipher.final()]);
}
