/**
 * #279 — "Accepts children" is a public boolean, shown only when turned on.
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
  addresses: ["Khreshchatyk 1"],
  phone: "+380501112233",
  timezone: "Europe/Kyiv",
};

const card = {
  slug: "olena-kyiv",
  name: "Олена Коваленко",
  image: null,
  descriptionEn: null,
  descriptionUk: null,
  massageTypes: [],
  city: null,
  cityNameEn: "Kyiv",
  cityNameUk: "Київ",
  yearsOfExperience: null,
  acceptsChildren: true,
  servicePlaces: [],
  professionLabels: [],
  galleryImages: [],
  communicationLanguages: [],
  socialNetworks: [],
} satisfies PublicMasseurProfile;

function renderCard(next: PublicMasseurProfile, locale: "en" | "uk") {
  return renderToStaticMarkup(
    createElement(
      LanguageProvider,
      { initialLocale: locale } as ComponentProps<typeof LanguageProvider>,
      createElement(PublicMasseurView, {
        profile: next,
        availability: {
          hasFreeTime: false,
          labels: { en: "No free time", uk: "Немає вільного часу" },
        },
      }),
    ),
  );
}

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

describe("public page accepts-children label (#279)", () => {
  it("shows the label only when the flag is on", () => {
    expect(renderCard(card, "en")).toContain("Accepts children");
    expect(renderCard(card, "uk")).toContain("Приймає дітей");
    const hidden = renderCard({ ...card, acceptsChildren: false }, "en");
    expect(hidden).not.toContain("Accepts children");
    expect(hidden).not.toContain("Приймає дітей");
  });
});
