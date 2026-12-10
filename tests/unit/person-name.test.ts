import { describe, expect, it } from "vitest";
import { displayPersonName, storedPersonName } from "@/lib/person-name";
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

describe("displayPersonName / storedPersonName (#315)", () => {
  it("reads canonical name without locale branching", () => {
    expect(displayPersonName({ name: " Ada ", deletedAt: null }, "uk")).toBe(
      "Ada",
    );
  });

  it("falls back to the deleted-user label when name is blank", () => {
    expect(displayPersonName({ name: " ", deletedAt: null }, "en")).toBe(
      "Deleted user",
    );
    expect(storedPersonName({ name: null })).toBe("deleted_user");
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
