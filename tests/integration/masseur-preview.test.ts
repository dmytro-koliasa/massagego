import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const dbUrl = process.env.TEST_DATABASE_URL;
if (dbUrl) process.env.DATABASE_URL = dbUrl;
vi.mock("next/cache", () => ({ unstable_cache: <T>(fn: T) => fn, revalidatePath: () => {}, revalidateTag: () => {} }));

const describeDb = dbUrl ? describe : describe.skip;
describeDb("own public profile preview", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let lib: typeof import("@/lib/public-masseur-profile");
  const ids: string[] = [];
  const tag = `${Date.now()}-${Math.random().toString(36).slice(2)}`;

  async function masseur(data: Record<string, unknown> = {}) {
    const row = await prisma.user.create({
      data: {
        portal: "masseur",
        name: "Preview",
        email: `preview-${ids.length}-${tag}@test.local`,
        phone: `+38050111${String(7777 + ids.length)}`,
        ...data,
      },
    });
    ids.push(row.id);
    return row;
  }

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    lib = await import("@/lib/public-masseur-profile");
  });
  afterAll(async () => {
    if (!prisma) return;
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    await prisma.$disconnect();
  });

  it("shows an incomplete, unpublished card without contacts or social URLs", async () => {
    const row = await masseur({
      addresses: { create: { text: "Secret street 1", sortOrder: 0 } },
      socialLinks: JSON.stringify([{ network: "instagram", url: "https://instagram.com/secret_handle" }]),
    });

    const preview = await lib.getOwnPreview(row.id);

    expect(preview?.profile).toMatchObject({ name: "Preview", slug: "", massageTypes: [] });
    expect(preview?.profile.socialNetworks).toEqual(["instagram"]);
    expect(JSON.stringify(preview)).not.toMatch(/38050111|Secret street|secret_handle|test\.local/);
    expect(JSON.stringify(preview)).not.toContain(row.id);
  });

  it.each([{ blockedAt: new Date() }, { deletedAt: new Date() }, { portal: "client" }])(
    "gives nothing for %o",
    async (data) => {
      const row = await masseur(data);
      expect(await lib.getOwnPreview(row.id)).toBeNull();
    },
  );
});
