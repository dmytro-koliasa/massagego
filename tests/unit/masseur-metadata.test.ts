import { describe, expect, it } from "vitest";
import type { PublicMasseurProfile } from "@/lib/public-masseur-profile";
import {
  masseurDisplayName,
  publicMasseurMetadata,
} from "@/lib/seo/masseur-metadata";

const profile: PublicMasseurProfile = {
  slug: "olena-kovalenko",
  name: "Олена Коваленко",
  image: null,
  descriptionEn: "Classic and thai massage.",
  descriptionUk: "Класичний і тайський масаж.",
  massageTypes: ["thai"],
  yearsOfExperience: null,
  acceptsChildren: false,
  servicePlaces: [],
  professionLabels: [],
  city: null,
  cityNameEn: "Kyiv",
  cityNameUk: "Київ",
  galleryImages: [],
  communicationLanguages: [],
  socialNetworks: [],
};

const withOrigin = { SITE_URL: "https://massage.example" };
const noOrigin = {};

type Image = { url: string; width?: number; height?: number; alt: string };
function images(metadata: ReturnType<typeof publicMasseurMetadata>) {
  return metadata.openGraph?.images as Image[] | undefined;
}

describe("publicMasseurMetadata (#235)", () => {
  it("is Ukrainian for the Ukrainian locale", () => {
    const meta = publicMasseurMetadata(profile, "uk", withOrigin);
    expect(meta.title).toBe("Олена Коваленко — масажист, Київ | MassageGo");
    expect(meta.description).toBe("Класичний і тайський масаж.");
    expect(meta.openGraph).toMatchObject({ locale: "uk_UA", siteName: "MassageGo" });
  });

  it("has an English version ready for #272 with the same person name (#315)", () => {
    const meta = publicMasseurMetadata(profile, "en", withOrigin);
    expect(meta.title).toBe(
      "Олена Коваленко — massage therapist, Kyiv | MassageGo",
    );
    expect(meta.description).toBe("Classic and thai massage.");
    expect(meta.openGraph).toMatchObject({ locale: "en_US" });
  });

  it("is indexable and has an absolute canonical URL", () => {
    const meta = publicMasseurMetadata(profile, "uk", withOrigin);
    expect(meta.robots).toEqual({ index: true, follow: true });
    expect(meta.alternates?.canonical).toBe(
      "https://massage.example/masseur/olena-kovalenko",
    );
    expect(meta.alternates?.languages).toEqual({
      uk: "https://massage.example/masseur/olena-kovalenko",
      en: "https://massage.example/en/masseur/olena-kovalenko",
      "x-default": "https://massage.example/masseur/olena-kovalenko",
    });
    expect(meta.openGraph).toMatchObject({
      url: "https://massage.example/masseur/olena-kovalenko",
    });
  });

  it("uses the /en canonical for the English locale (#272)", () => {
    const meta = publicMasseurMetadata(profile, "en", withOrigin);
    expect(meta.alternates?.canonical).toBe(
      "https://massage.example/en/masseur/olena-kovalenko",
    );
  });

  it("uses the generated preview when there is no photo", () => {
    const meta = publicMasseurMetadata(profile, "uk", withOrigin);
    expect(images(meta)).toEqual([
      {
        url: "https://massage.example/masseur/olena-kovalenko/preview",
        width: 1200,
        height: 630,
        alt: "Олена Коваленко",
      },
    ]);
    expect(meta.twitter).toMatchObject({ card: "summary_large_image" });
  });

  it("makes a local photo absolute and keeps a Blob URL as is", () => {
    const local = publicMasseurMetadata(
      { ...profile, image: "/uploads/masseurs/a.jpg" },
      "uk",
      withOrigin,
    );
    expect(images(local)?.[0].url).toBe(
      "https://massage.example/uploads/masseurs/a.jpg",
    );

    const blob = "https://abc.public.blob.vercel-storage.com/masseurs/a.jpg";
    const remote = publicMasseurMetadata({ ...profile, image: blob }, "uk", withOrigin);
    expect(images(remote)?.[0].url).toBe(blob);
  });

  it("has a relative canonical and no image without an origin", () => {
    const meta = publicMasseurMetadata(profile, "uk", noOrigin);
    expect(meta.alternates?.canonical).toBe("/masseur/olena-kovalenko");
    expect(images(meta)).toBeUndefined();
    expect(meta.twitter).toMatchObject({ card: "summary" });
    expect(JSON.stringify(meta)).not.toContain("http");
  });

  it("falls back to the other description language and to a generic description", () => {
    const onlyEnglish = publicMasseurMetadata(
      { ...profile, descriptionUk: null },
      "uk",
      noOrigin,
    );
    expect(onlyEnglish.title).toBe("Олена Коваленко — масажист, Київ | MassageGo");
    expect(onlyEnglish.description).toBe("Classic and thai massage.");

    const bare = publicMasseurMetadata(
      { ...profile, descriptionEn: null, descriptionUk: null },
      "uk",
      noOrigin,
    );
    expect(bare.description).toContain("Олена Коваленко");
    expect(bare.description).toContain("Київ");
    expect(bare.description).not.toContain("{");
  });

  it("clips a long description at a word", () => {
    const long = "слово ".repeat(60);
    const meta = publicMasseurMetadata(
      { ...profile, descriptionUk: long },
      "uk",
      noOrigin,
    );
    expect(String(meta.description).length).toBeLessThanOrEqual(160);
    expect(String(meta.description).endsWith("…")).toBe(true);
  });

  it("omits the city when there is none", () => {
    const meta = publicMasseurMetadata(
      { ...profile, cityNameEn: null, cityNameUk: null, city: null },
      "uk",
      noOrigin,
    );
    expect(meta.title).toBe("Олена Коваленко — масажист | MassageGo");
  });

  it("falls back to a generic name", () => {
    expect(masseurDisplayName({ name: " " }, "uk")).toBe("Масажист");
    expect(masseurDisplayName({ name: null }, "en")).toBe("Masseur");
  });
});
