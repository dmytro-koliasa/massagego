/**
 * #343 — a client photo URL does not open without the owner or a booked masseur.
 */
import { mkdir, writeFile, rm } from "fs/promises";
import path from "path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { completeClientData, completeMasseurData } from "./fixtures";
import { clientPhotoDiskPath } from "@/lib/uploads";
import { clientPhotoPath } from "@/lib/upload-url";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
if (TEST_DATABASE_URL) {
  process.env.DATABASE_URL = TEST_DATABASE_URL;
}

const session = vi.hoisted(() => ({ clientId: "", masseurId: "" }));

vi.mock("@/auth/client", () => ({
  auth: async () =>
    session.clientId
      ? { user: { id: session.clientId, portal: "client" } }
      : null,
}));

vi.mock("@/auth/masseur", () => ({
  auth: async () =>
    session.masseurId
      ? { user: { id: session.masseurId, portal: "masseur" } }
      : null,
}));

const describeDb = TEST_DATABASE_URL ? describe : describe.skip;
const filename = "clientphoto1-0123456789abcdef.jpg";

describeDb("client photo access (#343)", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let GET: typeof import("@/app/api/uploads/clients/[filename]/route").GET;
  const savedToken = process.env.BLOB_READ_WRITE_TOKEN;
  let ownerId = "";
  let otherClientId = "";
  let masseurId = "";
  let strangerMasseurId = "";

  beforeAll(async () => {
    delete process.env.BLOB_READ_WRITE_TOKEN;
    ({ prisma } = await import("@/lib/prisma"));
    ({ GET } = await import("@/app/api/uploads/clients/[filename]/route"));

    const owner = await prisma.user.create({
      data: completeClientData({
        email: "photo-owner@test.local",
        phone: "+380509000001",
        image: clientPhotoPath(filename),
      }),
    });
    ownerId = owner.id;
    const other = await prisma.user.create({
      data: completeClientData({
        email: "photo-other@test.local",
        phone: "+380509000002",
      }),
    });
    otherClientId = other.id;
    const masseur = await prisma.user.create({
      data: completeMasseurData({
        email: "photo-masseur@test.local",
        phone: "+380509000003",
      }),
    });
    masseurId = masseur.id;
    const stranger = await prisma.user.create({
      data: completeMasseurData({
        email: "photo-stranger@test.local",
        phone: "+380509000004",
      }),
    });
    strangerMasseurId = stranger.id;
    await prisma.booking.create({
      data: {
        masseurId,
        clientUserId: ownerId,
        clientName: "Test Client",
        clientPhone: "+380509000001",
      },
    });

    const diskPath = clientPhotoDiskPath(filename);
    await mkdir(path.dirname(diskPath), { recursive: true });
    await writeFile(diskPath, Buffer.from("client-bytes"));
  });

  afterAll(async () => {
    if (savedToken === undefined) {
      delete process.env.BLOB_READ_WRITE_TOKEN;
    } else {
      process.env.BLOB_READ_WRITE_TOKEN = savedToken;
    }
    if (prisma) {
      await prisma.user.deleteMany({
        where: {
          email: {
            in: [
              "photo-owner@test.local",
              "photo-other@test.local",
              "photo-masseur@test.local",
              "photo-stranger@test.local",
            ],
          },
        },
      });
      await prisma.$disconnect();
    }
    await rm(clientPhotoDiskPath(filename), { force: true });
    session.clientId = "";
    session.masseurId = "";
  });

  function requestPhoto(name = filename) {
    return GET(new Request("http://test/api/uploads/clients/" + name), {
      params: Promise.resolve({ filename: name }),
    });
  }

  it("does not open for an anonymous request", async () => {
    session.clientId = "";
    session.masseurId = "";
    const response = await requestPhoto();
    expect(response.status).toBe(401);
  });

  it("opens for the owner", async () => {
    session.clientId = ownerId;
    session.masseurId = "";
    const response = await requestPhoto();
    expect(response.status).toBe(200);
    expect(Buffer.from(await response.arrayBuffer()).toString()).toBe(
      "client-bytes",
    );
  });

  it("does not open for another client", async () => {
    session.clientId = otherClientId;
    session.masseurId = "";
    expect((await requestPhoto()).status).toBe(403);
  });

  it("opens for a masseur who has a booking with the client", async () => {
    session.clientId = "";
    session.masseurId = masseurId;
    const response = await requestPhoto();
    expect(response.status).toBe(200);
  });

  it("does not open for a masseur without that booking", async () => {
    session.clientId = "";
    session.masseurId = strangerMasseurId;
    expect((await requestPhoto()).status).toBe(403);
  });

  it("rejects a guessed public-uploads path", async () => {
    session.clientId = ownerId;
    session.masseurId = "";
    expect((await requestPhoto("../secrets.jpg")).status).toBe(404);
    expect((await requestPhoto("clientphoto1-123.jpg")).status).toBe(404);
  });
});
