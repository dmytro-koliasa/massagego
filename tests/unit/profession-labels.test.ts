/**
 * #285 — professions are a fixed list, stored in constant order.
 */
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/language-provider";
import { ProfessionLabels } from "@/components/profession-labels";
import { PublicMasseurView } from "@/components/public-masseur-view";
import type { PublicMasseurProfile } from "@/lib/public-masseur-profile";
import {
  parseProfessionLabels,
  serializeProfessionLabels,
} from "@/lib/profession-labels";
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
  phone: "+380501112233",
  timezone: "Europe/Kyiv",
  servicePlaces: ["private_office"],
  addresses: ["1 Test Street"],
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
  acceptsChildren: false,
  servicePlaces: [],
  professionLabels: ["physiotherapist", "masseur"],
  galleryImages: [],
  communicationLanguages: [],
  socialNetworks: [],
} satisfies PublicMasseurProfile;

function renderPublic(locale: "en" | "uk") {
  return renderToStaticMarkup(
    createElement(
      LanguageProvider,
      { initialLocale: locale } as ComponentProps<typeof LanguageProvider>,
      createElement(PublicMasseurView, {
        profile: card,
        availability: {
          hasFreeTime: false,
          labels: { en: "No free time", uk: "Немає вільного часу" },
        },
      }),
    ),
  );
}

describe("profession labels (#285)", () => {
  it("keeps ids in the constant order and drops unknowns", () => {
    expect(
      serializeProfessionLabels([
        "osteopath",
        "masseur",
        "osteopath",
        "doctor",
      ]),
    ).toBe('["masseur","osteopath"]');
    expect(
      parseProfessionLabels('["manual_therapist","rehabilitation_specialist"]'),
    ).toEqual(["rehabilitation_specialist", "manual_therapist"]);
    expect(parseProfessionLabels("[]")).toEqual([]);
    expect(parseProfessionLabels("not-json")).toEqual([]);
    expect(parseProfessionLabels(["physiotherapist"])).toEqual([
      "physiotherapist",
    ]);
  });

  it("accepts a known label and rejects one the masseur typed", () => {
    expect(
      parseWithSchema(masseurProfileSchema, {
        ...profile,
        professionLabels: ["masseur"],
      }).ok,
    ).toBe(true);
    expect(
      parseWithSchema(masseurProfileSchema, {
        ...profile,
        professionLabels: ["doctor"],
      }),
    ).toEqual({ ok: false, error: "invalid_profession_label" });
  });

  it("shows every label and the unverified note on the public page", () => {
    const html = renderPublic("en");
    expect(html).toContain("Masseur");
    expect(html).toContain("Physiotherapist");
    expect(html).toContain("MassageGo does not check this profession.");
    expect(html).not.toContain("+1");
    expect(renderPublic("uk")).toContain("Фізичний терапевт");
    expect(renderPublic("uk")).toContain("цю професію не перевіряє");
  });

  it("shows the first label and a count on a compact card", () => {
    const html = renderToStaticMarkup(
      createElement(
        LanguageProvider,
        { initialLocale: "en" } as ComponentProps<typeof LanguageProvider>,
        createElement(ProfessionLabels, {
          labels: ["masseur", "osteopath"],
          compact: true,
        }),
      ),
    );
    expect(html).toContain("Masseur");
    expect(html).toContain("+1");
    expect(html).not.toContain("Osteopath");
  });
});
