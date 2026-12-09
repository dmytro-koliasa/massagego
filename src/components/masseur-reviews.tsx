"use client";

import { ReviewSection } from "@/components/reviews/review-section";
import type { ReviewListDto } from "@/lib/reviews/types";

/** Reviews card on the signed-in client masseur page. */
export function MasseurReviews({
  masseurId,
  initial,
  canWrite = false,
}: {
  masseurId: string;
  initial: ReviewListDto;
  canWrite?: boolean;
}) {
  return (
    <ReviewSection
      mode="client"
      masseurId={masseurId}
      initial={initial}
      canWrite={canWrite}
    />
  );
}
