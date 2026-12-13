/**
 * #278 — years of experience: 0–60, empty means hidden, Ukrainian plural forms.
 */
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/language-provider";
import { PublicMasseurView } from "@/components/public-masseur-view";
import type { PublicMasseurProfile } from "@/lib/public-masseur-profile";
import { yearsOfExperienceLabel } from "@/lib/years-of-experience";
import { masseurProfileSchema, parseWithSchema } from "@/lib/validation";

vi.mock("next/image", () => ({
  default: () => null,
}));

vi.mock("next/link", () => ({
  default: ({
    children,
    href,
  }: {
    children: React.ReactNode;
    href: string;
  }) => createElement("a", { href }, children),
}));

const profile = {
  city: {
    placeId: "place-1",
    countryCode: "UA",
    nameEn: "Kyiv",
    nameUk: "Київ",
  },
  addresses: ["Khreshchatyk 1"],
  phone: "+380501112233",
  timezone: "Europe/Kyiv",
};

describe("yearsOfExperienceLabel (#278)", () => {
  it("hides an empty value", () => {
    expect(yearsOfExperienceLabel(null, "en")).toBeNull();
    expect(yearsOfExperienceLabel(undefined, "uk")).toBeNull();
  });

  it("uses the less-than-a-year phrase for zero", () => {
    expect(yearsOfExperienceLabel(0, "en")).toBe("Less than 1 year");
    expect(yearsOfExperienceLabel(0, "uk")).toBe("Менше 1 року");
  });

  it("uses English one and other forms", () => {
    expect(yearsOfExperienceLabel(1, "en")).toBe("1 year of experience");
    expect(yearsOfExperienceLabel(2, "en")).toBe("2 years of experience");
    expect(yearsOfExperienceLabel(11, "en")).toBe("11 years of experience");
  });

  it("uses Ukrainian one, few and many forms", () => {
    expect(yearsOfExperienceLabel(1, "uk")).toBe("1 рік досвіду");
    expect(yearsOfExperienceLabel(21, "uk")).toBe("21 рік досвіду");
    expect(yearsOfExperienceLabel(2, "uk")).toBe("2 роки досвіду");
    expect(yearsOfExperienceLabel(4, "uk")).toBe("4 роки досвіду");
    expect(yearsOfExperienceLabel(22, "uk")).toBe("22 роки досвіду");
    expect(yearsOfExperienceLabel(5, "uk")).toBe("5 років досвіду");
    expect(yearsOfExperienceLabel(11, "uk")).toBe("11 років досвіду");
    expect(yearsOfExperienceLabel(25, "uk")).toBe("25 років досвіду");
  });
});

const publicProfile: PublicMasseurProfile = {
  slug: "olena-kyiv",
  name: "Олена Коваленко",
  image: null,
  descriptionEn: null,
  descriptionUk: null,
  massageTypes: [],
  city: null,
  cityNameEn: "Kyiv",
  cityNameUk: "Київ",
  yearsOfExperience: 5,
  acceptsChildren: false,
  servicePlaces: [],
  professionLabels: [],
  galleryImages: [],
  communicationLanguages: [],
  socialNetworks: [],
};

describe("public page years label (#278)", () => {
  it("shows the label when set and hides it when empty", () => {
    const shown = renderToStaticMarkup(
      createElement(
        LanguageProvider,
        { initialLocale: "en" } as ComponentProps<typeof LanguageProvider>,
        createElement(PublicMasseurView, {
          profile: publicProfile,
          availability: {
            hasFreeTime: false,
            labels: { en: "No free time", uk: "Немає вільного часу" },
          },
        }),
      ),
    );
    expect(shown).toContain("5 years of experience");

    const hidden = renderToStaticMarkup(
      createElement(
        LanguageProvider,
        { initialLocale: "uk" } as ComponentProps<typeof LanguageProvider>,
        createElement(PublicMasseurView, {
          profile: { ...publicProfile, yearsOfExperience: null },
          availability: {
            hasFreeTime: false,
            labels: { en: "No free time", uk: "Немає вільного часу" },
          },
        }),
      ),
    );
    expect(hidden).not.toContain("досвіду");
    expect(hidden).not.toContain("Менше 1 року");
  });
});

describe("masseurProfileSchema yearsOfExperience (#278)", () => {
  it("accepts a missing value, null, zero and 60", () => {
    expect(parseWithSchema(masseurProfileSchema, profile).ok).toBe(true);
    for (const yearsOfExperience of [null, 0, 60] as const) {
      const parsed = parseWithSchema(masseurProfileSchema, {
        ...profile,
        yearsOfExperience,
      });
      expect(parsed.ok).toBe(true);
      if (parsed.ok) expect(parsed.data.yearsOfExperience).toBe(yearsOfExperience);
    }
  });

  it("rejects values outside 0–60 and non-integers", () => {
    for (const yearsOfExperience of [-1, 61, 1.5, "5"]) {
      expect(
        parseWithSchema(masseurProfileSchema, { ...profile, yearsOfExperience }),
      ).toEqual({ ok: false, error: "invalid_years_of_experience" });
    }
  });
});
