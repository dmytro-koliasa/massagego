/** #337: self-deletion clears social profile URLs for both portals. */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { completeClientData, completeMasseurData } from "./fixtures";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
if (TEST_DATABASE_URL) {
  process.env.DATABASE_URL = TEST_DATABASE_URL;
}

vi.mock("@/lib/uploads", () => ({
  deleteUpload: vi.fn(async () => undefined),
}));

const describeDb = TEST_DATABASE_URL ? describe : describe.skip;

const SOCIAL = JSON.stringify([
  { network: "instagram", url: "https://instagram.com/still-there" },
]);

describeDb("account deletion clears social links (#337)", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let deleteOwnAccount: typeof import("@/lib/account-deletion").deleteOwnAccount;
  let getClientBookableMasseur: typeof import("@/lib/client-bookable-masseur").getClientBookableMasseur;
  let masseurId = "";
  let clientId = "";

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    ({ deleteOwnAccount } = await import("@/lib/account-deletion"));
    ({ getClientBookableMasseur } = await import(
      "@/lib/client-bookable-masseur"
    ));
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const masseur = await prisma.user.create({
      data: completeMasseurData({
        email: `del-social-m-${suffix}@test.local`,
        phone: `+38050${String(Date.now()).slice(-7)}`,
        socialLinks: SOCIAL,
      }),
    });
    const client = await prisma.user.create({
      data: completeClientData({
        email: `del-social-c-${suffix}@test.local`,
        phone: `+38067${String(Date.now()).slice(-7)}`,
        socialLinks: SOCIAL,
      }),
    });
    masseurId = masseur.id;
    clientId = client.id;
  });

  afterAll(async () => {
    if (!prisma) return;
    await prisma.user.deleteMany({
      where: { id: { in: [masseurId, clientId].filter(Boolean) } },
    });
    await prisma.$disconnect();
  });

  it("clears a masseur's social URLs and hides the id from the booking loader", async () => {
    const result = await deleteOwnAccount({
      userId: masseurId,
      portal: "masseur",
    });
    expect(result).toEqual({ ok: true, fileCleanupPending: false });

    const row = await prisma.user.findUniqueOrThrow({
      where: { id: masseurId },
      select: { socialLinks: true, slug: true, deletedAt: true, phone: true },
    });
    expect(row.deletedAt).toBeInstanceOf(Date);
    expect(row.slug).toBeNull();
    expect(row.phone).toBeNull();
    expect(row.socialLinks).toBe("[]");
    expect(JSON.stringify(row)).not.toContain("still-there");
    expect(await getClientBookableMasseur(masseurId)).toBeNull();
  });

  it("clears a client's social URLs", async () => {
    const result = await deleteOwnAccount({
      userId: clientId,
      portal: "client",
    });
    expect(result).toEqual({ ok: true, fileCleanupPending: false });

    const row = await prisma.user.findUniqueOrThrow({
      where: { id: clientId },
      select: { socialLinks: true, deletedAt: true },
    });
    expect(row.deletedAt).toBeInstanceOf(Date);
    expect(row.socialLinks).toBe("[]");
    expect(row.socialLinks).not.toContain("still-there");
  });
});
