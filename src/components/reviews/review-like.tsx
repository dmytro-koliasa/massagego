"use client";

type LikeLabels = {
  reviewLike: string;
  reviewUnlike: string;
  reviewLikeCount: string;
  reviewLikeCountOne: string;
};

function ThumbIcon({ filled }: { filled: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-4 w-4"
      aria-hidden="true"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="1.8"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M7 22V11m0 0H5.2A1.2 1.2 0 0 0 4 12.2v7.6A1.2 1.2 0 0 0 5.2 21H7m0-10 3.4-6.2A1.8 1.8 0 0 1 12 4c.9 0 1.6.7 1.6 1.6V9h4.7c1.4 0 2.4 1.3 2.1 2.6l-1.3 6.2A2 2 0 0 1 17.2 19H7"
      />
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

  if (!interactive) {
    return (
      <span
        className="inline-flex items-center gap-1.5 text-xs text-muted"
        title={countText}
      >
        <ThumbIcon filled={false} />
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
      className={`inline-flex items-center gap-1.5 bg-transparent p-0 text-xs font-medium transition disabled:opacity-60 ${
        likedByMe ? "text-accent" : "text-muted hover:text-foreground"
      }`}
    >
      <ThumbIcon filled={likedByMe} />
      <span>{likeCount}</span>
    </button>
  );
}
