"use client";

import { useLanguage } from "@/components/language-provider";
import type { Dictionary } from "@/lib/i18n";
import type { ServicePlaceId } from "@/lib/service-places";

export function servicePlaceLabel(t: Dictionary, place: ServicePlaceId): string {
  switch (place) {
    case "home_visit":
      return t.servicePlaceHomeVisit;
    case "private_office":
      return t.servicePlacePrivateOffice;
    case "clinic":
      return t.servicePlaceClinic;
    case "sports_center":
      return t.servicePlaceSportsCenter;
  }
}

function ServicePlaceIcon({
  place,
  large = false,
}: {
  place: ServicePlaceId;
  large?: boolean;
}) {
  const px = large ? 18 : 16;
  const common = {
    width: px,
    height: px,
    viewBox: "0 0 16 16",
    fill: "none",
    "aria-hidden": true as const,
    className: large ? "size-[1.125rem] shrink-0" : "size-4 shrink-0",
  };
  switch (place) {
    case "home_visit":
      return (
        <svg {...common}>
          <path
            d="M2.5 7.2 8 2.8l5.5 4.4V13a.5.5 0 0 1-.5.5h-3.2V9.2H6.2V13.5H3a.5.5 0 0 1-.5-.5V7.2Z"
            stroke="currentColor"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "private_office":
      return (
        <svg {...common}>
          <path
            d="M3 13.5V3.8A.8.8 0 0 1 3.8 3h8.4a.8.8 0 0 1 .8.8v9.7M6.2 13.5V10h3.6v3.5M3 13.5h10"
            stroke="currentColor"
            strokeWidth="1.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "clinic":
      // Cottage with chimney + twin windows — distinct from home_visit door
      // house and private_office storefront.
      return (
        <svg {...common}>
          <path
            d="M2.2 7.3 8 2.6l5.8 4.7M11.2 4.2V2.5h1.4V5.1M3.2 7.3v6.2h9.6V7.3M5 9.3h2.2v2.2H5V9.3Zm3.8 0H11v2.2H8.8V9.3Z"
            stroke="currentColor"
            strokeWidth="1.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "sports_center":
      return (
        <svg {...common}>
          <path
            d="M4.2 5.2h1.2v5.6H4.2A1.2 1.2 0 0 1 3 9.6V6.4a1.2 1.2 0 0 1 1.2-1.2ZM10.6 5.2H11.8A1.2 1.2 0 0 1 13 6.4v3.2a1.2 1.2 0 0 1-1.2 1.2h-1.2V5.2ZM5.4 8h5.2"
            stroke="currentColor"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
        </svg>
      );
  }
}

/** Place-type labels with icons (#282). Same words on the grid and both masseur pages. */
export function ServicePlaceLabels({
  places,
  emphasis = false,
}: {
  places: readonly ServicePlaceId[];
  emphasis?: boolean;
}) {
  const { t } = useLanguage();
  if (places.length === 0) return null;
  const text = emphasis
    ? "text-base font-semibold text-foreground"
    : "text-sm text-muted";
  return (
    <ul data-testid="service-place-labels">
      {places.map((place) => (
        <li key={place} className={`mt-1 flex items-center gap-1.5 text-left ${text}`}>
          <ServicePlaceIcon place={place} large={emphasis} />
          <span>{servicePlaceLabel(t, place)}</span>
        </li>
      ))}
    </ul>
  );
}
