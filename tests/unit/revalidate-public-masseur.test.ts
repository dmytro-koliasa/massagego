import { beforeEach, describe, expect, it, vi } from "vitest";

const revalidatePath = vi.fn();

vi.mock("next/cache", () => ({
  revalidatePath: (...args: unknown[]) => revalidatePath(...args),
}));

describe("revalidatePublicMasseurPaths (#272)", () => {
  beforeEach(() => {
    revalidatePath.mockReset();
  });

  it("revalidates both public and internal locale paths", async () => {
    const { revalidatePublicMasseurPaths } = await import(
      "@/lib/seo/revalidate-public-masseur"
    );
    revalidatePublicMasseurPaths("olena");
    expect(revalidatePath.mock.calls.map((call) => call[0]).sort()).toEqual([
      "/en/masseur/olena",
      "/en/masseur/olena/preview",
      "/masseur/olena",
      "/masseur/olena/preview",
      "/uk/masseur/olena",
      "/uk/masseur/olena/preview",
    ]);
  });

  it("ignores the missing static-generation store error from tests", async () => {
    revalidatePath.mockImplementation(() => {
      throw new Error(
        'Invariant: static generation store missing in revalidatePath("/masseur/x")',
      );
    });
    vi.resetModules();
    vi.doMock("next/cache", () => ({
      revalidatePath: (...args: unknown[]) => revalidatePath(...args),
    }));
    const { revalidatePublicMasseurPaths } = await import(
      "@/lib/seo/revalidate-public-masseur"
    );
    expect(() => revalidatePublicMasseurPaths("x")).not.toThrow();
  });

  it("does nothing without a slug", async () => {
    const { revalidatePublicMasseurPaths } = await import(
      "@/lib/seo/revalidate-public-masseur"
    );
    revalidatePublicMasseurPaths(null);
    revalidatePublicMasseurPaths("  ");
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
