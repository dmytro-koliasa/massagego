import type { GalleryPhoto } from "@/components/masseur-gallery";
import { PublicGalleryClient } from "@/components/public-gallery-client";
import { SectionCard } from "@/components/section-card";
import { SectionTitle } from "@/components/section-title";
import { dictionaries } from "@/lib/i18n";
import type { Locale } from "@/lib/i18n/types";

type PublicMasseurGalleryProps = {
  images: GalleryPhoto[];
  locale: Locale;
};

/**
 * Public / client read-only gallery shell (#332): server-rendered section
 * chrome; grid + lightbox stay a small client island with stable aspect tiles.
 */
export function PublicMasseurGallery({
  images,
  locale,
}: PublicMasseurGalleryProps) {
  if (images.length === 0) return null;

  const t = dictionaries[locale];

  return (
    <SectionCard className="mt-8" aria-labelledby="public-gallery-title">
      <div className="mb-4 text-left">
        <SectionTitle id="public-gallery-title">{t.galleryTitle}</SectionTitle>
      </div>
      <PublicGalleryClient
        images={images}
        photoLabelTemplate={t.galleryPhotoLabel}
      />
    </SectionCard>
  );
}
