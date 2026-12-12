"use client";

import Image from "next/image";
import { useState } from "react";
import Lightbox from "yet-another-react-lightbox";
import type { GalleryPhoto } from "@/components/masseur-gallery";
import { shouldSkipImageOptimization } from "@/lib/upload-url";
import "yet-another-react-lightbox/styles.css";

type PublicGalleryClientProps = {
  images: GalleryPhoto[];
  photoLabelTemplate: string;
};

/**
 * Read-only gallery grid + lightbox (#332).
 * CSS grid (not JS masonry) so tiles reserve height in SSR HTML and avoid CLS.
 */
export function PublicGalleryClient({
  images,
  photoLabelTemplate,
}: PublicGalleryClientProps) {
  const [lightboxIndex, setLightboxIndex] = useState(-1);
  const slides = images.map((image) => ({ src: image.url }));

  return (
    <>
      <ul className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 md:grid-cols-3">
        {images.map((image, index) => {
          const label = photoLabelTemplate.replace("{n}", String(index + 1));
          return (
            <li
              key={image.id}
              className="relative aspect-square overflow-hidden rounded-lg border border-surface-border bg-accent-soft"
            >
              <button
                type="button"
                className="absolute inset-0 block h-full w-full cursor-pointer border-0 bg-transparent p-0"
                onClick={() => setLightboxIndex(index)}
                aria-label={label}
              >
                <Image
                  src={image.url}
                  alt={label}
                  fill
                  sizes="(max-width: 479px) 100vw, (max-width: 767px) 50vw, 33vw"
                  className="object-cover"
                  unoptimized={shouldSkipImageOptimization(image.url)}
                />
              </button>
            </li>
          );
        })}
      </ul>

      <Lightbox
        open={lightboxIndex >= 0}
        close={() => setLightboxIndex(-1)}
        index={lightboxIndex}
        slides={slides}
      />
    </>
  );
}
