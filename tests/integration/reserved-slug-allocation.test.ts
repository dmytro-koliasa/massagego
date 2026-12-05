/** #235: a name that is also a /masseur page is never handed out as a slug. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
if (TEST_DATABASE_URL) {
  process.env.DATABASE_URL = TEST_DATABASE_URL;
}

const describeDb = TEST_DATABASE_URL ? describe : describe.skip;

describeDb("reserved slug allocation (#235)", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let allocateUniqueSlug: typeof import("@/lib/slug").allocateUniqueSlug;

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    ({ allocateUniqueSlug } = await import("@/lib/slug"));
  });

  afterAll(async () => {
    await prisma?.$disconnect();
  });

  it.each(["login", "dashboard", "notifications"])(
    "does not return %s",
    async (name) => {
      const slug = await allocateUniqueSlug(name);
      expect(slug).toBe(`${name}-2`);
    },
  );

  it("returns an ordinary name unchanged", async () => {
    const slug = await allocateUniqueSlug("reserved-slug-test-masseur");
    expect(slug).toBe("reserved-slug-test-masseur");
  });
});
