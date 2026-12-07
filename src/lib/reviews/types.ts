export type ReviewReplyDto = {
  id: string;
  authorName: string;
  body: string;
  createdAt: string;
  editedAt: string | null;
  /** True when the viewer is the masseur who owns this reply. */
  mine: boolean;
  likeCount: number;
  likedByMe: boolean;
};

export type ReviewDto = {
  id: string;
  authorName: string;
  stars: number;
  body: string;
  createdAt: string;
  editedAt: string | null;
  mine: boolean;
  likeCount: number;
  likedByMe: boolean;
  reply: ReviewReplyDto | null;
};

export type ReviewSummaryDto = {
  count: number;
  /** Exact mean to one decimal. */
  average: number;
  /** Nearest half, used only to draw the stars. */
  drawing: number;
};

export type ReviewListDto = {
  timeZone: string;
  summary: ReviewSummaryDto | null;
  items: ReviewDto[];
};

export const EMPTY_REVIEW_LIST: ReviewListDto = {
  timeZone: "Europe/Kyiv",
  summary: null,
  items: [],
};
