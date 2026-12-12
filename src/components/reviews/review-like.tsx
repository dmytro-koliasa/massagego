"use client";

type LikeLabels = {
  reviewLike: string;
  reviewUnlike: string;
  reviewLikeCount: string;
  reviewLikeCountOne: string;
};

function HeartIcon({ filled }: { filled: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`h-4 w-4 ${filled ? "text-accent" : ""}`}
      aria-hidden="true"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
    </svg>
  );
}

function countLabel(count: number, t: LikeLabels) {
  if (count === 1) return t.reviewLikeCountOne;
  return t.reviewLikeCount.replace("{n}", String(count));
}

export function ReviewLikeControl({
  likeCount,
  likedByMe,
  interactive,
  pending,
  onToggle,
  t,
}: {
  likeCount: number;
  likedByMe: boolean;
  /** Real button when the viewer may like or a guest may start sign-in. */
  interactive: boolean;
  pending?: boolean;
  onToggle?: () => void;
  t: LikeLabels;
}) {
  const label = likedByMe ? t.reviewUnlike : t.reviewLike;
  const countText = countLabel(likeCount, t);

  const pillClass =
    "inline-flex items-center gap-1.5 rounded-[var(--radius-control)] bg-accent-soft px-3 py-1.5 text-sm font-medium transition disabled:opacity-60";

  if (!interactive) {
    return (
      <span className={`${pillClass} text-foreground`} title={countText}>
        <HeartIcon filled={false} />
        <span>{likeCount}</span>
      </span>
    );
  }

  return (
    <button
      type="button"
      aria-label={`${label}. ${countText}`}
      aria-pressed={likedByMe}
      disabled={pending}
      onClick={onToggle}
      className={`${pillClass} ${
        likedByMe ? "text-accent" : "text-foreground hover:opacity-90"
      }`}
    >
      <HeartIcon filled={likedByMe} />
      <span>{likeCount}</span>
    </button>
  );
}
