import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const storage = vi.hoisted(() => ({ remove: vi.fn() }));
vi.mock("@/lib/uploads", () => ({ deleteAccountUpload: storage.remove }));

const databaseUrl = process.env.TEST_DATABASE_URL;
if (databaseUrl) process.env.DATABASE_URL = databaseUrl;

describe.skipIf(!databaseUrl)("account file cleanup", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let enqueue: typeof import("@/lib/account-file-cleanup").enqueueAccountFileDeletions;
  let process: typeof import("@/lib/account-file-cleanup").processAccountFileDeletions;
  const urls = ["test-account-file-393-local", "test-account-file-393-unknown"];

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    ({ enqueueAccountFileDeletions: enqueue, processAccountFileDeletions: process } = await import("@/lib/account-file-cleanup"));
  });
  beforeEach(async () => {
    storage.remove.mockReset();
    await prisma.accountFileDeletionTask.deleteMany({ where: { url: { in: urls } } });
  });
  afterAll(async () => {
    await prisma.accountFileDeletionTask.deleteMany({ where: { url: { in: urls } } });
    await prisma.$disconnect();
  });

  it("rolls back file intents with the account transaction", async () => {
    await expect(prisma.$transaction(async tx => {
      await enqueue(tx, [{ ownerId: "fixture393", url: urls[0], storage: "local" }]);
      throw new Error("abort");
    })).rejects.toThrow("abort");
    expect(await prisma.accountFileDeletionTask.count({ where: { url: urls[0] } })).toBe(0);
  });

  it("retries real failures, keeps unknown provenance, and removes only confirmed deletions", async () => {
    await prisma.$transaction(tx => enqueue(tx, [
      { ownerId: "fixture393", url: urls[0], storage: "local" },
      { ownerId: "fixture393", url: urls[1], storage: null },
    ]));
    storage.remove.mockRejectedValueOnce(new Error("storage unavailable"));
    const now = new Date();
    expect(await process({ urls, now })).toEqual({ deleted: 0, pending: 2 });
    expect((await prisma.accountFileDeletionTask.findFirstOrThrow({ where: { url: urls[0] } })).attemptCount).toBe(1);
    expect(storage.remove).toHaveBeenCalledTimes(1);
    expect(await process({ urls, now: new Date(now.getTime() + 61_000) })).toEqual({ deleted: 1, pending: 1 });
    expect(await prisma.accountFileDeletionTask.findFirst({ where: { url: urls[1] } })).not.toBeNull();
    expect(storage.remove).toHaveBeenCalledTimes(2);
  });
});
