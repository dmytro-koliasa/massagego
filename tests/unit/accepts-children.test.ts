/**
 * #279 — "Accepts children" is off by default and the label appears only when on.
 */
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/language-provider";
import { PublicMasseurView } from "@/components/public-masseur-view";
import type { PublicMasseurProfile } from "@/lib/public-masseur-profile";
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
  address: "Khreshchatyk 1",
  phone: "+380501112233",
  timezone: "Europe/Kyiv",
};

const publicProfile: PublicMasseurProfile = {
  slug: "olena-kyiv",
  nameEn: "Olena Kovalenko",
  nameUk: "Олена Коваленко",
  image: null,
  descriptionEn: null,
  descriptionUk: null,
  massageTypes: [],
  city: null,
  cityNameEn: "Kyiv",
  cityNameUk: "Київ",
  yearsOfExperience: null,
  acceptsChildren: true,
  galleryImages: [],
};

describe("public page accepts-children label (#279)", () => {
  it("shows the label only when the flag is on", () => {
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
    expect(shown).toContain("Accepts children");

    const hidden = renderToStaticMarkup(
      createElement(
        LanguageProvider,
        { initialLocale: "uk" } as ComponentProps<typeof LanguageProvider>,
        createElement(PublicMasseurView, {
          profile: { ...publicProfile, acceptsChildren: false },
          availability: {
            hasFreeTime: false,
            labels: { en: "No free time", uk: "Немає вільного часу" },
          },
        }),
      ),
    );
    expect(hidden).not.toContain("Приймає дітей");
    expect(hidden).not.toContain("Accepts children");
  });
});

describe("masseurProfileSchema acceptsChildren (#279)", () => {
  it("accepts a missing value and both booleans", () => {
    expect(parseWithSchema(masseurProfileSchema, profile).ok).toBe(true);
    for (const acceptsChildren of [true, false]) {
      const parsed = parseWithSchema(masseurProfileSchema, {
        ...profile,
        acceptsChildren,
      });
      expect(parsed.ok).toBe(true);
      if (parsed.ok) expect(parsed.data.acceptsChildren).toBe(acceptsChildren);
    }
  });

  it("rejects a non-boolean", () => {
    expect(
      parseWithSchema(masseurProfileSchema, { ...profile, acceptsChildren: "yes" }),
    ).toEqual({ ok: false, error: "invalid_accepts_children" });
  });
});
