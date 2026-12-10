import { describe, expect, it } from "vitest";
import {
  canonicalizePersonName,
  displayPersonName,
  storedPersonName,
} from "@/lib/person-name";
import {
  clientProfileSchema,
  masseurProfileSchema,
  parseWithSchema,
} from "@/lib/validation";

describe("profile write schemas (#315)", () => {
  const city = {
    placeId: "place-1",
    countryCode: "UA",
    nameEn: "Kyiv",
    nameUk: "Київ",
    lat: 50.45,
    lon: 30.52,
  };
  const masseur = {
    city,
    servicePlaces: ["private_office"],
    addresses: ["Khreshchatyk 1"],
    phone: "+380501112233",
    timezone: "Europe/Kyiv",
  };

  it("accepts a single name in any script", () => {
    expect(
      parseWithSchema(masseurProfileSchema, { ...masseur, name: "Олена Smith" }).ok,
    ).toBe(true);
    expect(parseWithSchema(clientProfileSchema, { name: "Ada" }).ok).toBe(true);
  });

  it.each(["nameEn", "nameUk"])("rejects %s on write", (key) => {
    expect(
      parseWithSchema(masseurProfileSchema, { ...masseur, [key]: "Olena" }).ok,
    ).toBe(false);
    expect(parseWithSchema(clientProfileSchema, { [key]: "Olena" }).ok).toBe(
      false,
    );
  });
});

describe("canonicalizePersonName (#315)", () => {
  it("keeps an existing name", () => {
    expect(
      canonicalizePersonName({
        name: " Ada ",
        nameEn: "Other",
        nameUk: "Інше",
      }),
    ).toBe("Ada");
  });

  it("uses the only non-empty bilingual field", () => {
    expect(
      canonicalizePersonName({ name: null, nameEn: "Ada", nameUk: "" }),
    ).toBe("Ada");
    expect(
      canonicalizePersonName({ name: " ", nameEn: null, nameUk: "Олена" }),
    ).toBe("Олена");
  });

  it("prefers nameUk when both differ", () => {
    expect(
      canonicalizePersonName({
        name: null,
        nameEn: "Olena",
        nameUk: "Олена",
      }),
    ).toBe("Олена");
  });

  it("returns null when nothing is set", () => {
    expect(
      canonicalizePersonName({ name: null, nameEn: " ", nameUk: null }),
    ).toBeNull();
  });
});

describe("displayPersonName / storedPersonName (#315)", () => {
  it("reads canonical name without locale branching", () => {
    expect(
      displayPersonName(
        { name: "Ada", nameEn: "En", nameUk: "Uk", deletedAt: null },
        "uk",
      ),
    ).toBe("Ada");
  });

  it("stores the deleted-user key when deleted", () => {
    expect(
      storedPersonName({
        name: "Ada",
        deletedAt: new Date("2030-01-01T00:00:00Z"),
      }),
    ).toBe("deleted_user");
  });
});
