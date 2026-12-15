import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { completeClientData } from "./fixtures";

const storage = vi.hoisted(() => ({ prepare: vi.fn(), write: vi.fn() }));
vi.mock("@/lib/uploads", () => ({
  prepareAccountUpload: storage.prepare,
  writePreparedUpload: storage.write,
}));

const databaseUrl = process.env.TEST_DATABASE_URL;
if (databaseUrl) process.env.DATABASE_URL = databaseUrl;

describe.skipIf(!databaseUrl)("account upload tracking", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let tracked: typeof import("@/lib/account-upload").withTrackedAccountUpload;
  let userId = "";
  const url = "/api/uploads/clients/test-0123456789abcdef.jpg";

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    ({ withTrackedAccountUpload: tracked } = await import("@/lib/account-upload"));
    const user = await prisma.user.create({ data: completeClientData({ email: `upload-393-${Date.now()}@test.local` }) });
    userId = user.id;
  });
  beforeEach(async () => {
    storage.prepare.mockReset();
    storage.write.mockReset();
    storage.prepare.mockResolvedValue({ folder: "clients", filename: `${userId}-0123456789abcdef.jpg`, storage: "local", processed: {} });
    await prisma.accountUploadAttempt.deleteMany({ where: { userId } });
    await prisma.user.update({ where: { id: userId }, data: { deletedAt: null, image: null } });
  });
  afterAll(async () => {
    await prisma.accountUploadAttempt.deleteMany({ where: { userId } });
    await prisma.user.deleteMany({ where: { id: userId } });
    await prisma.$disconnect();
  });

  it("persists the attempt before storage I/O and removes it atomically with the profile update", async () => {
    let release!: () => void;
    let started!: () => void;
    const blocked = new Promise<void>(resolve => { release = resolve; });
    const writing = new Promise<void>(resolve => { started = resolve; });
    storage.write.mockImplementationOnce(async () => { started(); await blocked; return { url, storage: "local", width: 1, height: 1 }; });
    const result = tracked({ userId, portal: "client", folder: "clients", file: new File(["x"], "x.png") },
      (tx, upload) => tx.user.update({ where: { id: userId }, data: { image: upload.url, imageStorage: upload.storage } }));
    await writing;
    expect(await prisma.accountUploadAttempt.count({ where: { userId, status: "processing" } })).toBe(1);
    release();
    await result;
    expect(await prisma.accountUploadAttempt.count({ where: { userId } })).toBe(0);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: userId } })).image).toBe(url);
  });

  it("leaves an uncertain attempt after an ambiguous storage failure", async () => {
    storage.write.mockRejectedValueOnce(new Error("connection lost"));
    await expect(tracked({ userId, portal: "client", folder: "clients", file: new File(["x"], "x.png") },
      (tx, upload) => tx.user.update({ where: { id: userId }, data: { image: upload.url } }))).rejects.toThrow("connection lost");
    expect(await prisma.accountUploadAttempt.count({ where: { userId, status: "uncertain" } })).toBe(1);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: userId } })).image).toBeNull();
    const { waitForAccountIO } = await import("@/lib/account-deletion-io");
    expect(await prisma.$transaction(tx => waitForAccountIO(tx, userId, 0))).toBe("upload_unresolved");
  });

  it("refuses storage I/O if the account was already deleted", async () => {
    await prisma.user.update({ where: { id: userId }, data: { deletedAt: new Date() } });
    await expect(tracked({ userId, portal: "client", folder: "clients", file: new File(["x"], "x.png") },
      (tx, upload) => tx.user.update({ where: { id: userId }, data: { image: upload.url } }))).rejects.toThrow();
    expect(storage.write).not.toHaveBeenCalled();
    expect(await prisma.accountUploadAttempt.count({ where: { userId } })).toBe(0);
  });

  it("allows an already-started upload to finish while deletion holds the barrier", async () => {
    let release!: () => void;
    let started!: () => void;
    const blocked = new Promise<void>(resolve => { release = resolve; });
    const writing = new Promise<void>(resolve => { started = resolve; });
    storage.write.mockImplementationOnce(async () => { started(); await blocked; return { url, storage: "local", width: 1, height: 1 }; });
    const upload = tracked({ userId, portal: "client", folder: "clients", file: new File(["x"], "x.png") },
      (tx, file) => tx.user.update({ where: { id: userId }, data: { image: file.url } }));
    await writing;
    const { waitForAccountIO } = await import("@/lib/account-deletion-io");
    const { lockNotificationPrivacy } = await import("@/lib/notifications/privacy-barrier");
    const waiting = prisma.$transaction(async tx => {
      await lockNotificationPrivacy(tx);
      return waitForAccountIO(tx, userId, 2_000);
    }, { timeout: 4_000 });
    setTimeout(release, 100);
    expect(await waiting).toBeNull();
    await upload;
    expect(await prisma.accountUploadAttempt.count({ where: { userId } })).toBe(0);
  });
});
