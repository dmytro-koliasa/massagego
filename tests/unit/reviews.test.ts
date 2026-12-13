/**
 * #284 — review text, star drawing, keyboard, and plain-text rendering.
 */
import { createElement, type ComponentProps, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/language-provider";
import { PublicMasseurView } from "@/components/public-masseur-view";
import {
  ClientReviewSection,
  MasseurReviewSection,
  PublicReviewList,
} from "@/components/reviews/review-section";
import type { PublicMasseurProfile } from "@/lib/public-masseur-profile";
import { reviewComposerKey } from "@/lib/reviews/keys";
import { averageToOneDecimal, roundAverageToHalf, starFills } from "@/lib/reviews/score";
import { plainReviewText } from "@/lib/reviews/text";
import type { ReviewListDto } from "@/lib/reviews/types";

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
  professionLabels: ["masseur"],
  galleryImages: [],
  communicationLanguages: [],
  socialNetworks: [],
} satisfies PublicMasseurProfile;

const scriptReview: ReviewListDto = {
  timeZone: "Europe/Kyiv",
  summary: { count: 1, average: 5, drawing: 5 },
  items: [
    {
      id: "review-1",
      authorName: "Ada Lovelace",
      stars: 5,
      body: "<script>alert(1)</script>",
      createdAt: "2026-12-06T10:00:00.000Z",
      editedAt: null,
      mine: false,
      likeCount: 0,
      likedByMe: false,
      reply: null,
    },
  ],
};

function page(reviews?: ReviewListDto) {
  return renderToStaticMarkup(
    createElement(
      LanguageProvider,
      { initialLocale: "en" } as ComponentProps<typeof LanguageProvider>,
      createElement(PublicMasseurView, {
        profile,
        availability: {
          hasFreeTime: false,
          labels: { en: "No free time", uk: "Немає вільного часу" },
        },
        reviews,
      }),
    ),
  );
}

describe("review rules (#284)", () => {
  it("rounds the average to the nearest half and keeps one decimal", () => {
    expect(roundAverageToHalf(4.24)).toBe(4);
    expect(roundAverageToHalf(4.25)).toBe(4.5);
    expect(roundAverageToHalf(4.74)).toBe(4.5);
    expect(roundAverageToHalf(4.75)).toBe(5);
    expect(averageToOneDecimal(17, 4)).toBe(4.3);
    expect(starFills(4.5)).toEqual(["full", "full", "full", "full", "half"]);
  });

  it("keeps tags as text and drops other control characters", () => {
    const kept = plainReviewText("  <script>alert(1)</script>  ", {
      required: false,
    });
    expect(kept).toEqual({ ok: true, text: "<script>alert(1)</script>" });
    const stripped = plainReviewText("a\u0000b\nc", { required: false });
    expect(stripped).toEqual({ ok: true, text: "ab\nc" });
    expect(plainReviewText("   ", { required: true })).toEqual({
      ok: false,
      error: "text_required",
    });
  });

  it("saves with Ctrl+Enter or Cmd+Enter and cancels with Escape", () => {
    expect(reviewComposerKey({ key: "Enter", ctrlKey: false, metaKey: false })).toBeNull();
    expect(reviewComposerKey({ key: "Enter", ctrlKey: true, metaKey: false })).toBe("save");
    expect(reviewComposerKey({ key: "Enter", ctrlKey: false, metaKey: true })).toBe("save");
    expect(reviewComposerKey({ key: "Escape", ctrlKey: false, metaKey: false })).toBe("cancel");
  });

  it("renders a script in a review as text", () => {
    const html = page(scriptReview);
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("<script");
  });

  it("shows an empty line and no zero when there are no reviews", () => {
    const html = page();
    expect(html).toContain("No reviews yet");
    expect(html).not.toContain("(0)");
  });

  it("shows Reply only for the masseur, and only before a reply exists", () => {
    const bare = scriptReview;
    const answered: ReviewListDto = {
      ...scriptReview,
      items: [
        {
          ...scriptReview.items[0],
          reply: {
            id: "reply-1",
            authorName: "Olena",
            body: "Thank you",
            createdAt: "2026-12-06T11:00:00.000Z",
            editedAt: null,
            mine: false,
            likeCount: 0,
            likedByMe: false,
          },
        },
      ],
    };
    const markup = (node: ReactNode) =>
      renderToStaticMarkup(
        createElement(
          LanguageProvider,
          { initialLocale: "en" } as ComponentProps<typeof LanguageProvider>,
          node,
        ),
      );
    const publicMarkup = markup(
      createElement(PublicReviewList, { slug: "olena", initial: bare }),
    );
    expect(publicMarkup).not.toContain(">Reply<");
    expect(publicMarkup).not.toContain(">Report<");
    expect(publicMarkup).toContain('aria-label="Like. 0 likes"');
    const masseurMarkup = markup(
      createElement(MasseurReviewSection, { initial: bare }),
    );
    expect(masseurMarkup).toContain(">Reply<");
    expect(masseurMarkup).toContain(">Report<");
    const own = markup(
      createElement(ClientReviewSection, {
        masseurId: "masseur-1",
        initial: { ...bare, items: [{ ...bare.items[0], mine: true }] },
      }),
    );
    expect(own).not.toContain(">Report<");
    expect(own).not.toContain('aria-label="Like');
    expect(own).toContain(">0<");
    const withReply = markup(
      createElement(MasseurReviewSection, { initial: answered }),
    );
    expect(withReply).not.toContain(">Reply<");
    expect(withReply).toContain("data-review-reply");
    expect(withReply).toContain("Thank you");
  });
});
