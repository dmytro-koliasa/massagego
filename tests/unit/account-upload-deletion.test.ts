import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ unlink: vi.fn(), del: vi.fn() }));
vi.mock("fs/promises", () => ({
  mkdir: vi.fn(), readFile: vi.fn(), writeFile: vi.fn(), unlink: mocks.unlink,
}));
vi.mock("@vercel/blob", () => ({
  BlobNotFoundError: class BlobNotFoundError extends Error {},
  del: mocks.del, get: vi.fn(), put: vi.fn(),
}));

import { accountUploadStorage, deleteAccountUpload } from "@/lib/uploads";

const savedToken = process.env.BLOB_READ_WRITE_TOKEN;
afterEach(() => {
  vi.resetAllMocks();
  if (savedToken === undefined) delete process.env.BLOB_READ_WRITE_TOKEN;
  else process.env.BLOB_READ_WRITE_TOKEN = savedToken;
});

describe("account upload deletion", () => {
  const privatePhoto = "/api/uploads/clients/client1-0123456789abcdef.jpg";

  it("does not guess the storage of legacy private photos", async () => {
    expect(accountUploadStorage(privatePhoto, null)).toBeNull();
    await expect(deleteAccountUpload(privatePhoto, null, "client1")).rejects.toThrow("unknown_upload_storage");
    expect(mocks.unlink).not.toHaveBeenCalled();
    expect(mocks.del).not.toHaveBeenCalled();
  });

  it("treats a missing local file as deleted but propagates real storage failures", async () => {
    mocks.unlink.mockRejectedValueOnce(Object.assign(new Error("missing"), { code: "ENOENT" }));
    await expect(deleteAccountUpload(privatePhoto, "local", "client1")).resolves.toBeUndefined();
    mocks.unlink.mockRejectedValueOnce(Object.assign(new Error("denied"), { code: "EACCES" }));
    await expect(deleteAccountUpload(privatePhoto, "local", "client1")).rejects.toThrow("denied");
  });

  it("does not claim a blob was deleted when storage is unavailable", async () => {
    delete process.env.BLOB_READ_WRITE_TOKEN;
    await expect(deleteAccountUpload(privatePhoto, "blob", "client1")).rejects.toThrow("blob_not_configured");
    process.env.BLOB_READ_WRITE_TOKEN = "test-only";
    mocks.del.mockRejectedValueOnce(new Error("network failure"));
    await expect(deleteAccountUpload(privatePhoto, "blob", "client1")).rejects.toThrow("network failure");
  });

  it("rejects traversal and misleading external URLs", async () => {
    await expect(deleteAccountUpload("/uploads/gallery/../../secret.png", "local", "client1")).rejects.toThrow("invalid_upload_path");
    await expect(deleteAccountUpload(privatePhoto, "local", "someoneelse")).rejects.toThrow("invalid_upload_path");
    expect(accountUploadStorage("https://attacker.test/?x=.blob.vercel-storage.com", null)).toBeNull();
    process.env.BLOB_READ_WRITE_TOKEN = "test-only";
    await expect(deleteAccountUpload("https://attacker.test/?x=.blob.vercel-storage.com", "blob", "client1")).rejects.toThrow("invalid_upload_path");
    expect(mocks.del).not.toHaveBeenCalled();
  });
});
