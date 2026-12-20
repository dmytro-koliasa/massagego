"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent, type RefObject } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Button } from "@/components/form/button";
import { Textarea } from "@/components/form/textarea";
import { CheckIcon } from "@/components/icons/check-icon";
import { ReportReviewDialog } from "@/components/report-review-dialog";
import { ReviewLikeControl } from "@/components/reviews/review-like";
import { ReviewSummary, StarInput, StarRow } from "@/components/reviews/star-rating";
import { useLanguage } from "@/components/language-provider";
import { displayBookingClientName } from "@/lib/deleted-user";
import { initialsFromName } from "@/lib/initials";
import { formatReviewDateTime } from "@/lib/reviews/format";
import { reviewComposerKey } from "@/lib/reviews/keys";
import {
  clearPendingLike,
  elementIdForLike,
  focusParamForLike,
  readPendingLike,
  writePendingLike,
  type PendingLike,
} from "@/lib/reviews/pending-like";
import { REVIEW_CAP } from "@/lib/reviews/score";
import { SectionCard } from "@/components/section-card";
import { SectionTitle } from "@/components/section-title";
import { REVIEW_TEXT_MAX } from "@/lib/reviews/text";
import type { ReviewDto, ReviewListDto } from "@/lib/reviews/types";
import {
  portalRequestHeaders,
  type PublicPortal,
} from "@/lib/portals";

/** Client return target after guest “Add a review” (#306). */
const NEW_REVIEW_FOCUS_ID = "new-review";

type Editor =
  | { kind: "review"; id: string; stars: number; body: string }
  | { kind: "reply"; id: string; body: string }
  | { kind: "new-reply"; id: string; body: string };

type PendingDelete = { kind: "review" | "reply"; id: string };

async function sendReview(
  url: string,
  method: string,
  portal: PublicPortal,
  body?: unknown,
): Promise<
  | { ok: true; list: ReviewListDto }
  | { ok: false; error: string; message?: string }
> {
  const response = await fetch(url, {
    method,
    headers: {
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      ...portalRequestHeaders(portal),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = (await response.json().catch(() => null)) as {
    list?: ReviewListDto;
    error?: string;
    message?: string;
  } | null;
  if (!response.ok || !data?.list) {
    return {
      ok: false,
      error: data?.error || "save_failed",
      message: data?.message,
    };
  }
  return { ok: true, list: data.list };
}

function CalendarIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-4 w-4 shrink-0"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
      <path d="M8 3.5v3.5M16 3.5v3.5M3.5 10h17" />
    </svg>
  );
}

function DatePill({
  iso,
  edited,
  timeZone,
  locale,
  editedWord,
}: {
  iso: string;
  edited: boolean;
  timeZone: string;
  locale: "en" | "uk";
  editedWord: string;
}) {
  return (
    <time
      dateTime={iso}
      className="inline-flex max-w-full items-center gap-1.5 rounded-[var(--radius-control)] bg-accent-soft px-3 py-1.5 text-sm text-foreground"
    >
      <CalendarIcon />
      <span className="min-w-0 truncate">
        {formatReviewDateTime(iso, locale, timeZone)}
        {edited ? ` · ${editedWord}` : null}
      </span>
    </time>
  );
}

type ReviewCapabilities = {
  /** Guest like sends the reader to the client card. Null when likes post in place. */
  redirectLikesToSlug: string | null;
  likePortal: PublicPortal | null;
  resumePendingLike: boolean;
  compose: boolean;
  /** Guest "add a review" link. Null when the composer is on this page. */
  publicAddSlug: string | null;
  reportPortal: PublicPortal | null;
  editOwnReview: boolean;
  reply: boolean;
  editOwnReply: boolean;
  /** Public cards can like a review even when it is the viewer's. */
  likeOwn: boolean;
};

function ReviewList({
  masseurId,
  initial,
  capabilities,
}: {
  masseurId: string;
  initial: ReviewListDto;
  capabilities: ReviewCapabilities;
}) {
  const { t, locale } = useLanguage();
  const headingId = useId();
  const returnFocusId = useRef<string | null>(null);
  const pendingLikeStarted = useRef(false);
  const [list, setList] = useState(initial);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [pending, setPending] = useState(false);
  const [likePendingKey, setLikePendingKey] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null);
  const [reportReviewId, setReportReviewId] = useState<string | null>(null);
  const [newStars, setNewStars] = useState(0);
  const [newBody, setNewBody] = useState("");
  const fieldRef = useRef<HTMLTextAreaElement | null>(null);

  const editorKey = editor ? `${editor.kind}:${editor.id}` : "";
  useEffect(() => {
    if (!editorKey) return;
    fieldRef.current?.focus();
  }, [editorKey]);

  useEffect(() => {
    const id = returnFocusId.current;
    if (!id || editor) return;
    returnFocusId.current = null;
    document.getElementById(id)?.focus();
  }, [editor]);

  function patchLike(
    target: PendingLike,
    likeCount: number,
    likedByMe: boolean,
  ) {
    setList((current) => ({
      ...current,
      items: current.items.map((item) => {
        if (target.kind === "review" && item.id === target.id) {
          return { ...item, likeCount, likedByMe };
        }
        if (target.kind === "reply" && item.reply?.id === target.id) {
          return {
            ...item,
            reply: { ...item.reply, likeCount, likedByMe },
          };
        }
        return item;
      }),
    }));
  }

  async function sendLike(target: PendingLike, portal: PublicPortal) {
    const response = await fetch("/api/reviews/like", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...portalRequestHeaders(portal),
      },
      body: JSON.stringify(target),
    });
    const data = (await response.json().catch(() => null)) as {
      likeCount?: number;
      likedByMe?: boolean;
    } | null;
    if (
      !response.ok ||
      typeof data?.likeCount !== "number" ||
      typeof data.likedByMe !== "boolean"
    ) {
      return false;
    }
    patchLike(target, data.likeCount, data.likedByMe);
    return true;
  }

  async function onLike(target: PendingLike) {
    if (capabilities.redirectLikesToSlug) {
      writePendingLike(target);
      const focus = focusParamForLike(target);
      // Always the client target (#332); proxy sends guests to login with `next`.
      window.location.assign(
        `/client/masseur/${encodeURIComponent(capabilities.redirectLikesToSlug)}?focus=${encodeURIComponent(focus)}`,
      );
      return;
    }
    if (!capabilities.likePortal) return;
    const key = `${target.kind}:${target.id}`;
    setLikePendingKey(key);
    try {
      await sendLike(target, capabilities.likePortal);
    } finally {
      setLikePendingKey(null);
    }
  }

  useEffect(() => {
    if (!capabilities.resumePendingLike || pendingLikeStarted.current) return;
    pendingLikeStarted.current = true;

    const params = new URLSearchParams(window.location.search);
    const focus = params.get("focus");
    if (focus) {
      document.getElementById(focus)?.scrollIntoView({ block: "center" });
      const url = new URL(window.location.href);
      url.searchParams.delete("focus");
      const next = `${url.pathname}${url.search}${url.hash}`;
      window.history.replaceState({}, "", next);
    }

    const pendingLike = readPendingLike();
    if (!pendingLike) return;
    clearPendingLike();
    void (async () => {
      const ok = await sendLike(pendingLike, "client");
      if (ok) {
        document
          .getElementById(elementIdForLike(pendingLike))
          ?.scrollIntoView({ block: "center" });
      }
    })();
    // Apply once on the client page after guest sign-in.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount-only intent
  }, [capabilities.resumePendingLike]);

  const mineCount = list.items.filter((item) => item.mine).length;
  const showNewForm = capabilities.compose && mineCount < REVIEW_CAP;

  function fail(result: { error: string; message?: string }) {
    if (result.error === "review_cap") toast.error(t.reviewCap);
    else if (result.error === "review_under_complaint") toast.error(t.reviewUnderComplaint);
    else if (result.message) toast.error(result.message);
    else toast.error(t.reviewSaveError);
  }

  function saved(next: ReviewListDto) {
    setList(next);
    setEditor(null);
  }

  async function run(
    url: string,
    method: string,
    portal: PublicPortal,
    body?: unknown,
  ) {
    setPending(true);
    try {
      const result = await sendReview(url, method, portal, body);
      if (!result.ok) {
        fail(result);
        return;
      }
      saved(result.list);
    } catch {
      toast.error(t.reviewSaveError);
    } finally {
      setPending(false);
    }
  }

  function onEditKeyDown(
    event: KeyboardEvent<HTMLFormElement>,
    cancel: () => void,
  ) {
    const action = reviewComposerKey(event);
    if (action === "save") {
      event.preventDefault();
      event.currentTarget.requestSubmit();
    } else if (action === "cancel") {
      event.preventDefault();
      cancel();
    }
  }

  function closeEditor(focusId: string | null) {
    returnFocusId.current = focusId;
    setEditor(null);
  }

  async function submitNew(event: FormEvent) {
    event.preventDefault();
    if (newStars < 1) {
      toast.error(t.reviewStarsRequired);
      return;
    }
    setPending(true);
    try {
      const result = await sendReview("/api/client/reviews", "POST", "client", {
        masseurId,
        stars: newStars,
        body: newBody,
      });
      if (!result.ok) {
        fail(result);
        return;
      }
      setNewStars(0);
      setNewBody("");
      saved(result.list);
    } catch {
      toast.error(t.reviewSaveError);
    } finally {
      setPending(false);
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    const target = pendingDelete;
    const url =
      target.kind === "review"
        ? `/api/client/reviews/${target.id}`
        : `/api/masseur/reviews/${target.id}/reply`;
    const portal = target.kind === "review" ? "client" : "masseur";
    setPendingDelete(null);
    await run(url, "DELETE", portal);
  }

  return (
    <SectionCard
      aria-labelledby={headingId}
      className="mt-8 text-left"
    >
      <SectionTitle id={headingId}>{t.reviewTitle}</SectionTitle>
      <ReviewSummary summary={list.summary} />
      {list.items.length === 0 ? (
        <p className="mt-3 text-base leading-relaxed text-muted">{t.reviewEmpty}</p>
      ) : (
        <ul className="mt-4 space-y-5">
          {list.items.map((review) => (
            <ReviewRow
              key={review.id}
              review={review}
              editOwnReview={capabilities.editOwnReview}
              likeOwn={capabilities.likeOwn}
              canReport={capabilities.reportPortal !== null}
              canReply={capabilities.reply}
              editOwnReply={capabilities.editOwnReply}
              timeZone={list.timeZone}
              locale={locale}
              editor={editor}
              pending={pending}
              likePendingKey={likePendingKey}
              fieldRef={fieldRef}
              onEditKeyDown={onEditKeyDown}
              onClose={closeEditor}
              onStart={(next) => setEditor(next)}
              onDelete={setPendingDelete}
              onReport={setReportReviewId}
              onLike={onLike}
              onSaveReview={(id, stars, body) =>
                run(`/api/client/reviews/${id}`, "PATCH", "client", { stars, body })
              }
              onSaveReply={(id, body, method) =>
                run(`/api/masseur/reviews/${id}/reply`, method, "masseur", { body })
              }
              labels={t}
            />
          ))}
        </ul>
      )}
      {capabilities.publicAddSlug ? (
        <div className="mt-6">
          <Link
            href={`/client/masseur/${encodeURIComponent(capabilities.publicAddSlug)}?focus=${encodeURIComponent(NEW_REVIEW_FOCUS_ID)}`}
            className="inline-flex h-11 items-center rounded-lg bg-accent px-6 text-sm font-medium text-accent-foreground transition hover:opacity-90"
          >
            {t.reviewAdd}
          </Link>
        </div>
      ) : null}

      {showNewForm ? (
        <form
          id={NEW_REVIEW_FOCUS_ID}
          className="mt-6 space-y-3"
          onSubmit={(event) => void submitNew(event)}
          onKeyDown={(event) => {
            const action = reviewComposerKey(event);
            if (action === "save") {
              event.preventDefault();
              event.currentTarget.requestSubmit();
            }
          }}
        >
          <label className="block text-base font-semibold text-muted">
            {t.reviewTextLabel}
            <Textarea
              value={newBody}
              maxLength={REVIEW_TEXT_MAX}
              rows={3}
              onChange={(event) => setNewBody(event.target.value)}
              fullWidth
              className="mt-1 resize-y text-[18px] font-normal"
            />
          </label>
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <p className="text-sm text-muted">{t.reviewShortcut}</p>
            <div className="flex items-center gap-2">
              <StarInput
                name="new-review-stars"
                value={newStars}
                label={t.reviewStarsLabel}
                onChange={setNewStars}
              />
              <span className="flex items-center text-sm leading-none text-muted">
                {t.reviewRateMe}
              </span>
            </div>
          </div>
          <Button
            type="submit"
            loading={pending}
            loadingLabel={t.authPleaseWait}
            className="gap-2"
          >
            <CheckIcon />
            {t.reviewSave}
          </Button>
        </form>
      ) : null}

      <ConfirmDialog
        open={pendingDelete !== null}
        title={
          pendingDelete?.kind === "reply" ? t.reviewDeleteReplyTitle : t.reviewDeleteTitle
        }
        message={
          pendingDelete?.kind === "reply"
            ? t.reviewDeleteReplyMessage
            : t.reviewDeleteMessage
        }
        confirmLabel={t.reviewDelete}
        cancelLabel={t.reviewCancel}
        pending={pending}
        danger
        onConfirm={() => void confirmDelete()}
        onCancel={() => setPendingDelete(null)}
      />
      <ReportReviewDialog
        reviewId={reportReviewId}
        portal={capabilities.reportPortal ?? "client"}
        open={reportReviewId !== null}
        onClose={() => setReportReviewId(null)}
      />
    </SectionCard>
  );
}

function ReviewRow({
  review,
  editOwnReview,
  likeOwn,
  canReport,
  canReply,
  editOwnReply,
  timeZone,
  locale,
  editor,
  pending,
  likePendingKey,
  fieldRef,
  onEditKeyDown,
  onClose,
  onStart,
  onDelete,
  onReport,
  onLike,
  onSaveReview,
  onSaveReply,
  labels,
}: {
  review: ReviewDto;
  editOwnReview: boolean;
  likeOwn: boolean;
  canReport: boolean;
  canReply: boolean;
  editOwnReply: boolean;
  timeZone: string;
  locale: "en" | "uk";
  editor: Editor | null;
  pending: boolean;
  likePendingKey: string | null;
  fieldRef: RefObject<HTMLTextAreaElement | null>;
  onEditKeyDown: (event: KeyboardEvent<HTMLFormElement>, cancel: () => void) => void;
  onClose: (focusId: string | null) => void;
  onStart: (editor: Editor) => void;
  onDelete: (target: PendingDelete) => void;
  onReport: (reviewId: string) => void;
  onLike: (target: PendingLike) => void;
  onSaveReview: (id: string, stars: number, body: string) => void;
  onSaveReply: (id: string, body: string, method: "POST" | "PATCH") => void;
  labels: {
    authPleaseWait: string;
    reviewEdit: string;
    reviewDelete: string;
    reviewEdited: string;
    reviewSave: string;
    reviewCancel: string;
    reviewReply: string;
    reviewReport: string;
    reviewLike: string;
    reviewUnlike: string;
    reviewLikeCount: string;
    reviewLikeCountOne: string;
    reviewStarsLabel: string;
    reviewStarsRequired: string;
    reviewTextLabel: string;
    reviewShortcut: string;
  };
}) {
  const name = displayBookingClientName(review.authorName, locale);
  const editing = editor?.kind === "review" && editor.id === review.id;
  const showOwn = editOwnReview && review.mine && !editing;
  const editId = `review-edit-${review.id}`;
  const likeInteractive = likeOwn || !review.mine;

  return (
    <li
      id={`review-${review.id}`}
      className="space-y-3 rounded-[var(--radius-control)] bg-background p-[11px] shadow-[0_10px_28px_color-mix(in_srgb,var(--accent)_14%,transparent)]"
    >
      <div className="flex items-start gap-3">
        <span className="flex size-[49px] shrink-0 items-center justify-center rounded-lg bg-accent-soft text-sm font-medium text-accent">
          {initialsFromName(name)}
        </span>
        <div className="flex min-w-0 flex-1 items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-semibold text-foreground">{name}</p>
            <div className="mt-0.5">
              {editing && editor.kind === "review" ? (
                <StarInput
                  name={`edit-${review.id}`}
                  value={editor.stars}
                  label={labels.reviewStarsLabel}
                  compact
                  onChange={(stars) => onStart({ ...editor, stars })}
                />
              ) : (
                <StarRow drawing={review.stars} compact />
              )}
            </div>
          </div>
          {showOwn && !editing ? (
            <span className="flex shrink-0 gap-2.5">
              <button
                type="button"
                id={editId}
                aria-label={labels.reviewEdit}
                onClick={() =>
                  onStart({
                    kind: "review",
                    id: review.id,
                    stars: review.stars,
                    body: review.body,
                  })
                }
                className="inline-flex size-[38px] items-center justify-center rounded-lg border border-surface-border bg-background text-muted transition hover:border-accent hover:bg-accent-soft hover:text-foreground"
              >
                <PencilIcon />
              </button>
              <button
                type="button"
                aria-label={labels.reviewDelete}
                onClick={() => onDelete({ kind: "review", id: review.id })}
                className="inline-flex size-[38px] items-center justify-center rounded-lg border border-surface-border bg-background text-muted transition hover:border-accent hover:bg-accent-soft hover:text-foreground"
              >
                <TrashIcon />
              </button>
            </span>
          ) : null}
        </div>
      </div>
      {editing && editor.kind === "review" ? (
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (editor.stars < 1) {
              toast.error(labels.reviewStarsRequired);
              return;
            }
            onSaveReview(review.id, editor.stars, editor.body);
          }}
          onKeyDown={(event) =>
            onEditKeyDown(event, () => onClose(editId))
          }
        >
          <label className="block text-base font-semibold text-muted">
            {labels.reviewTextLabel}
            <Textarea
              ref={fieldRef}
              value={editor.body}
              maxLength={REVIEW_TEXT_MAX}
              rows={3}
              onChange={(event) =>
                onStart({ ...editor, body: event.target.value })
              }
              fullWidth
              className="mt-1 resize-y text-base font-normal"
            />
          </label>
          <p className="text-sm text-muted">{labels.reviewShortcut}</p>
          <div className="flex gap-2">
            <Button
              type="submit"
              loading={pending}
              loadingLabel={labels.authPleaseWait}
              className="gap-2"
            >
              <CheckIcon />
              {labels.reviewSave}
            </Button>
            <Button variant="secondary" onClick={() => onClose(editId)}>
              {labels.reviewCancel}
            </Button>
          </div>
        </form>
      ) : (
        <div className="space-y-3">
          {review.body ? (
            <p className="whitespace-pre-wrap break-words text-base leading-relaxed text-foreground">
              {review.body}
            </p>
          ) : null}
          <div className="flex flex-wrap items-center gap-2">
            <DatePill
              iso={review.editedAt ?? review.createdAt}
              edited={review.editedAt !== null}
              timeZone={timeZone}
              locale={locale}
              editedWord={labels.reviewEdited}
            />
            <ReviewLikeControl
              likeCount={review.likeCount}
              likedByMe={review.likedByMe}
              interactive={likeInteractive}
              pending={likePendingKey === `review:${review.id}`}
              onToggle={() => onLike({ kind: "review", id: review.id })}
              t={labels}
            />
            {canReport && !review.mine ? (
              <button
                type="button"
                onClick={() => onReport(review.id)}
                className="bg-transparent p-0 text-sm font-medium text-accent"
              >
                {labels.reviewReport}
              </button>
            ) : null}
            {canReply &&
            !review.reply &&
            editor?.kind !== "new-reply" ? (
              <button
                type="button"
                onClick={() =>
                  onStart({ kind: "new-reply", id: review.id, body: "" })
                }
                className="bg-transparent p-0 text-sm font-medium text-accent"
              >
                {labels.reviewReply}
              </button>
            ) : null}
          </div>
        </div>
      )}
      {review.reply ? (
        <ReplyRow
          reviewId={review.id}
          reply={review.reply}
          likeOwn={likeOwn}
          editOwnReply={editOwnReply}
          timeZone={timeZone}
          locale={locale}
          editor={editor}
          pending={pending}
          likePendingKey={likePendingKey}
          fieldRef={fieldRef}
          onEditKeyDown={onEditKeyDown}
          onClose={onClose}
          onStart={onStart}
          onDelete={onDelete}
          onLike={onLike}
          onSaveReply={onSaveReply}
          labels={labels}
        />
      ) : null}
      {editor?.kind === "new-reply" && editor.id === review.id ? (
        <div className="ml-[calc(49px+0.75rem)]">
          <ReplyForm
            body={editor.body}
            pending={pending}
            fieldRef={fieldRef}
            onChange={(body) => onStart({ ...editor, body })}
            onCancel={() => onClose(null)}
            onKeyDown={(event) => onEditKeyDown(event, () => onClose(null))}
            onSubmit={() => onSaveReply(review.id, editor.body, "POST")}
            labels={labels}
          />
        </div>
      ) : null}
    </li>
  );
}

function ReplyRow({
  reviewId,
  reply,
  likeOwn,
  editOwnReply,
  timeZone,
  locale,
  editor,
  pending,
  likePendingKey,
  fieldRef,
  onEditKeyDown,
  onClose,
  onStart,
  onDelete,
  onLike,
  onSaveReply,
  labels,
}: {
  reviewId: string;
  reply: NonNullable<ReviewDto["reply"]>;
  likeOwn: boolean;
  editOwnReply: boolean;
  timeZone: string;
  locale: "en" | "uk";
  editor: Editor | null;
  pending: boolean;
  likePendingKey: string | null;
  fieldRef: RefObject<HTMLTextAreaElement | null>;
  onEditKeyDown: (event: KeyboardEvent<HTMLFormElement>, cancel: () => void) => void;
  onClose: (focusId: string | null) => void;
  onStart: (editor: Editor) => void;
  onDelete: (target: PendingDelete) => void;
  onLike: (target: PendingLike) => void;
  onSaveReply: (id: string, body: string, method: "POST" | "PATCH") => void;
  labels: {
    authPleaseWait: string;
    reviewEdit: string;
    reviewDelete: string;
    reviewEdited: string;
    reviewSave: string;
    reviewCancel: string;
    reviewLike: string;
    reviewUnlike: string;
    reviewLikeCount: string;
    reviewLikeCountOne: string;
    reviewTextLabel: string;
    reviewShortcut: string;
  };
}) {
  const name = displayBookingClientName(reply.authorName, locale);
  const editing = editor?.kind === "reply" && editor.id === reviewId;
  const editId = `reply-edit-${reviewId}`;
  const likeInteractive = likeOwn || !reply.mine;

  return (
    <div
      id={`reply-${reply.id}`}
      data-review-reply=""
      className="ml-[calc(49px+0.75rem)] space-y-3 rounded-[var(--radius-control)] border-l-[3px] border-accent bg-accent-soft p-[7px] sm:p-[11px]"
    >
      <div className="flex items-start gap-3">
        <span className="flex size-[49px] shrink-0 items-center justify-center rounded-lg bg-accent-soft text-sm font-medium text-accent">
          {initialsFromName(name)}
        </span>
        <div className="flex min-w-0 flex-1 items-start justify-between gap-3">
          <p className="font-semibold text-foreground">{name}</p>
          {editOwnReply && !editing ? (
            <span className="flex shrink-0 gap-2.5">
              <button
                type="button"
                id={editId}
                aria-label={labels.reviewEdit}
                onClick={() =>
                  onStart({ kind: "reply", id: reviewId, body: reply.body })
                }
                className="inline-flex size-[38px] items-center justify-center rounded-lg border border-surface-border bg-background text-muted transition hover:border-accent hover:bg-accent-soft hover:text-foreground"
              >
                <PencilIcon />
              </button>
              <button
                type="button"
                aria-label={labels.reviewDelete}
                onClick={() => onDelete({ kind: "reply", id: reviewId })}
                className="inline-flex size-[38px] items-center justify-center rounded-lg border border-surface-border bg-background text-muted transition hover:border-accent hover:bg-accent-soft hover:text-foreground"
              >
                <TrashIcon />
              </button>
            </span>
          ) : null}
        </div>
      </div>
      {editing && editor.kind === "reply" ? (
        <ReplyForm
          body={editor.body}
          pending={pending}
          fieldRef={fieldRef}
          onChange={(body) => onStart({ ...editor, body })}
          onCancel={() => onClose(editId)}
          onKeyDown={(event) => onEditKeyDown(event, () => onClose(editId))}
          onSubmit={() => onSaveReply(reviewId, editor.body, "PATCH")}
          labels={labels}
        />
      ) : (
        <div className="space-y-3">
          <p className="whitespace-pre-wrap break-words text-base leading-relaxed text-foreground">
            {reply.body}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <DatePill
              iso={reply.editedAt ?? reply.createdAt}
              edited={reply.editedAt !== null}
              timeZone={timeZone}
              locale={locale}
              editedWord={labels.reviewEdited}
            />
            <ReviewLikeControl
              likeCount={reply.likeCount}
              likedByMe={reply.likedByMe}
              interactive={likeInteractive}
              pending={likePendingKey === `reply:${reply.id}`}
              onToggle={() => onLike({ kind: "reply", id: reply.id })}
              t={labels}
            />
          </div>
        </div>
      )}
    </div>
  );
}

function ReplyForm({
  body,
  pending,
  fieldRef,
  onChange,
  onCancel,
  onKeyDown,
  onSubmit,
  labels,
}: {
  body: string;
  pending: boolean;
  fieldRef: RefObject<HTMLTextAreaElement | null>;
  onChange: (body: string) => void;
  onCancel: () => void;
  onKeyDown: (event: KeyboardEvent<HTMLFormElement>) => void;
  onSubmit: () => void;
  labels: {
    authPleaseWait: string;
    reviewTextLabel: string;
    reviewShortcut: string;
    reviewSave: string;
    reviewCancel: string;
  };
}) {
  return (
    <form
      className="mt-2 space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (body.trim().length === 0) return;
        onSubmit();
      }}
      onKeyDown={onKeyDown}
    >
      <label className="block text-base font-semibold text-muted">
        {labels.reviewTextLabel}
        <Textarea
          ref={fieldRef}
          value={body}
          required
          maxLength={REVIEW_TEXT_MAX}
          rows={3}
          onChange={(event) => onChange(event.target.value)}
          fullWidth
          className="mt-1 resize-y text-[18px] font-normal"
        />
      </label>
      <p className="text-sm text-muted">{labels.reviewShortcut}</p>
      <div className="flex gap-2">
        <Button
          type="submit"
          disabled={body.trim().length === 0}
          loading={pending}
          loadingLabel={labels.authPleaseWait}
          className="gap-2"
        >
          <CheckIcon />
          {labels.reviewSave}
        </Button>
        <Button variant="secondary" onClick={onCancel}>
          {labels.reviewCancel}
        </Button>
      </div>
    </form>
  );
}

function PencilIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-[calc(1.6rem-1px)] translate-x-[2px] -translate-y-[2px]"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.25"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 20h4l10-10-4-4L4 16v4z" />
      <path d="M13 7l4 4" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-[calc(1.6rem-1px)]"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.25"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 7h14" />
      <path d="M9 7V5h6v2" />
      <path d="M8 7l1 12h6l1-12" />
    </svg>
  );
}

/** Guest card: list and likes, no composer (#339). */
export function PublicReviewList({
  slug,
  initial,
  preview = false,
}: {
  slug: string;
  initial: ReviewListDto;
  preview?: boolean;
}) {
  return (
    <ReviewList
      masseurId=""
      initial={initial}
      capabilities={{
        redirectLikesToSlug: preview ? null : slug,
        likePortal: null,
        resumePendingLike: false,
        compose: false,
        publicAddSlug: preview ? null : slug,
        reportPortal: null,
        editOwnReview: false,
        reply: false,
        editOwnReply: false,
        likeOwn: true,
      }}
    />
  );
}

/** Signed-in client: write, edit, and delete their own review. */
export function ClientReviewSection({
  masseurId,
  initial,
  canWrite = false,
}: {
  masseurId: string;
  initial: ReviewListDto;
  canWrite?: boolean;
}) {
  return (
    <ReviewList
      masseurId={masseurId}
      initial={initial}
      capabilities={{
        redirectLikesToSlug: null,
        likePortal: "client",
        resumePendingLike: true,
        compose: canWrite,
        publicAddSlug: null,
        reportPortal: "client",
        editOwnReview: canWrite,
        reply: false,
        editOwnReply: false,
        likeOwn: false,
      }}
    />
  );
}

/** Masseur dashboard: reply to reviews. */
export function MasseurReviewSection({
  initial,
}: {
  initial: ReviewListDto;
}) {
  return (
    <ReviewList
      masseurId=""
      initial={initial}
      capabilities={{
        redirectLikesToSlug: null,
        likePortal: "masseur",
        resumePendingLike: false,
        compose: false,
        publicAddSlug: null,
        reportPortal: "masseur",
        editOwnReview: false,
        reply: true,
        editOwnReply: true,
        likeOwn: false,
      }}
    />
  );
}
