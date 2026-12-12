import type { SocialNetworkId } from "@/lib/social-links";

type Props = {
  network: SocialNetworkId;
  className?: string;
};

const BRAND_SRC: Partial<Record<SocialNetworkId, string>> = {
  instagram: "/media/social/instagram.png",
  facebook: "/media/social/facebook.png",
  telegram: "/media/social/telegram.png",
  tiktok: "/media/social/tiktok.png",
  youtube: "/media/social/youtube.png",
};

/**
 * Brand social marks (#310). Five networks use official color assets;
 * website stays a simple line-art glyph. Default size ~70% of the square.
 */
export function SocialNetworkIcon({
  network,
  className = "h-[70%] w-[70%] object-contain",
}: Props) {
  const src = BRAND_SRC[network];
  if (src) {
    return (
      // Decorative: parent control has the accessible name.
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} alt="" className={className} aria-hidden draggable={false} />
    );
  }

  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3a14 14 0 010 18M12 3a14 14 0 000 18" />
    </svg>
  );
}
