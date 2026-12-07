"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent, type RefObject } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { ReportReviewDialog } from "@/components/report-review-dialog";
import { ReviewSummary, StarInput, StarRow } from "@/components/reviews/star-rating";
import { useLanguage } from "@/components/language-provider";
import { displayBookingClientName } from "@/lib/deleted-user";
import { initialsFromName } from "@/lib/initials";
import { formatReviewDateTime } from "@/lib/reviews/format";
import { reviewComposerKey } from "@/lib/reviews/keys";
import { REVIEW_CAP } from "@/lib/reviews/score";
import { REVIEW_TEXT_MAX } from "@/lib/reviews/text";
import type { ReviewDto, ReviewListDto } from "@/lib/reviews/types";
import { portalRequestHeaders, type PublicPortal } from "@/lib/portals";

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

function DateLine({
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
    <time dateTime={iso} className="text-xs text-muted">
      {formatReviewDateTime(iso, locale, timeZone)}
      {edited ? ` · ${editedWord}` : null}
    </time>
  );
}

export function ReviewSection({
  mode,
  masseurId,
  initial,
  canWrite = false,
}: {
  mode: "public" | "client" | "masseur";
  masseurId: string;
  initial: ReviewListDto;
  canWrite?: boolean;
}) {
  const { t, locale } = useLanguage();
  const headingId = useId();
  const returnFocusId = useRef<string | null>(null);
  const [list, setList] = useState(initial);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [pending, setPending] = useState(false);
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

  const mineCount = list.items.filter((item) => item.mine).length;
  const showNewForm = mode === "client" && canWrite && mineCount < REVIEW_CAP;

  function fail(result: { error: string; message?: string }) {
    if (result.error === "review_cap") toast.error(t.reviewCap);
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
    if (newStars < 1) return;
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
    <section aria-labelledby={headingId} className="mt-8 text-left">
      <h2 id={headingId} className="text-xl font-bold tracking-[-0.02em] text-foreground">
        {t.reviewTitle}
      </h2>
      <ReviewSummary summary={list.summary} />
      {list.items.length === 0 ? (
        <p className="mt-3 text-sm text-muted">{t.reviewEmpty}</p>
      ) : (
        <ul className="mt-4 space-y-5">
          {list.items.map((review) => (
            <ReviewRow
              key={review.id}
              review={review}
              mode={mode}
              canWrite={canWrite}
              timeZone={list.timeZone}
              locale={locale}
              editor={editor}
              pending={pending}
              fieldRef={fieldRef}
              onEditKeyDown={onEditKeyDown}
              onClose={closeEditor}
              onStart={(next) => setEditor(next)}
              onDelete={setPendingDelete}
              onReport={setReportReviewId}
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

      {showNewForm ? (
        <form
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
          <StarInput
            name="new-review-stars"
            value={newStars}
            label={t.reviewStarsLabel}
            onChange={setNewStars}
          />
          <label className="block text-sm text-muted">
            {t.reviewTextLabel}
            <textarea
              value={newBody}
              maxLength={REVIEW_TEXT_MAX}
              rows={3}
              onChange={(event) => setNewBody(event.target.value)}
              className="mt-1 w-full resize-y rounded-lg border border-surface-border bg-background/70 px-4 py-3 text-foreground outline-none transition focus:border-accent focus:ring-2 focus:ring-[var(--ring)]"
            />
          </label>
          <p className="text-xs text-muted">{t.reviewShortcut}</p>
          <button
            type="submit"
            disabled={pending || newStars < 1}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-accent px-4 text-sm font-medium text-accent-foreground disabled:opacity-60"
          >
            <CheckIcon />
            {t.reviewSave}
          </button>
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
        portal={mode === "masseur" ? "masseur" : "client"}
        open={reportReviewId !== null}
        onClose={() => setReportReviewId(null)}
      />
    </section>
  );
}

function ReviewRow({
  review,
  mode,
  canWrite,
  timeZone,
  locale,
  editor,
  pending,
  fieldRef,
  onEditKeyDown,
  onClose,
  onStart,
  onDelete,
  onReport,
  onSaveReview,
  onSaveReply,
  labels,
}: {
  review: ReviewDto;
  mode: "public" | "client" | "masseur";
  canWrite: boolean;
  timeZone: string;
  locale: "en" | "uk";
  editor: Editor | null;
  pending: boolean;
  fieldRef: RefObject<HTMLTextAreaElement | null>;
  onEditKeyDown: (event: KeyboardEvent<HTMLFormElement>, cancel: () => void) => void;
  onClose: (focusId: string | null) => void;
  onStart: (editor: Editor) => void;
  onDelete: (target: PendingDelete) => void;
  onReport: (reviewId: string) => void;
  onSaveReview: (id: string, stars: number, body: string) => void;
  onSaveReply: (id: string, body: string, method: "POST" | "PATCH") => void;
  labels: {
    reviewEdit: string;
    reviewDelete: string;
    reviewEdited: string;
    reviewSave: string;
    reviewCancel: string;
    reviewReply: string;
    reviewReport: string;
    reviewStarsLabel: string;
    reviewTextLabel: string;
    reviewShortcut: string;
  };
}) {
  const name = displayBookingClientName(review.authorName, locale);
  const editing = editor?.kind === "review" && editor.id === review.id;
  const showOwn = mode === "client" && canWrite && review.mine && !editing;
  const editId = `review-edit-${review.id}`;

  return (
    <li className="space-y-3">
      <div className="flex gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent-soft text-sm font-medium text-accent">
          {initialsFromName(name)}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <p className="font-medium text-foreground">{name}</p>
            {showOwn ? (
              <span className="flex shrink-0 gap-1">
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
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-accent-soft hover:text-foreground"
                >
                  <PencilIcon />
                </button>
                <button
                  type="button"
                  aria-label={labels.reviewDelete}
                  onClick={() => onDelete({ kind: "review", id: review.id })}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-accent-soft hover:text-foreground"
                >
                  <TrashIcon />
                </button>
              </span>
            ) : null}
          </div>
          {editing && editor.kind === "review" ? (
            <form
              className="mt-2 space-y-3"
              onSubmit={(event) => {
                event.preventDefault();
                if (editor.stars < 1) return;
                onSaveReview(review.id, editor.stars, editor.body);
              }}
              onKeyDown={(event) =>
                onEditKeyDown(event, () => onClose(editId))
              }
            >
              <StarInput
                name={`edit-${review.id}`}
                value={editor.stars}
                label={labels.reviewStarsLabel}
                onChange={(stars) => onStart({ ...editor, stars })}
              />
              <label className="block text-sm text-muted">
                {labels.reviewTextLabel}
                <textarea
                  ref={fieldRef}
                  value={editor.body}
                  maxLength={REVIEW_TEXT_MAX}
                  rows={3}
                  onChange={(event) => onStart({ ...editor, body: event.target.value })}
                  className="mt-1 w-full resize-y rounded-lg border border-surface-border bg-background/70 px-4 py-3 text-foreground outline-none transition focus:border-accent focus:ring-2 focus:ring-[var(--ring)]"
                />
              </label>
              <p className="text-xs text-muted">{labels.reviewShortcut}</p>
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={pending || editor.stars < 1}
                  className="inline-flex h-10 items-center gap-2 rounded-lg bg-accent px-4 text-sm font-medium text-accent-foreground disabled:opacity-60"
                >
                  <CheckIcon />
                  {labels.reviewSave}
                </button>
                <button
                  type="button"
                  onClick={() => onClose(editId)}
                  className="h-10 rounded-lg border border-surface-border px-4 text-sm font-medium text-foreground"
                >
                  {labels.reviewCancel}
                </button>
              </div>
            </form>
          ) : (
            <>
              <div className="mt-1">
                <StarRow drawing={review.stars} />
              </div>
              {review.body ? (
                <p className="mt-2 whitespace-pre-wrap break-words text-sm text-foreground">
                  {review.body}
                </p>
              ) : null}
            </>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
            <DateLine
              iso={review.editedAt ?? review.createdAt}
              edited={review.editedAt !== null}
              timeZone={timeZone}
              locale={locale}
              editedWord={labels.reviewEdited}
            />
            {mode !== "public" && !review.mine ? (
              <button
                type="button"
                onClick={() => onReport(review.id)}
                className="bg-transparent p-0 text-sm font-medium text-accent"
              >
                {labels.reviewReport}
              </button>
            ) : null}
            {mode === "masseur" && !review.reply && editor?.kind !== "new-reply" ? (
              <button
                type="button"
                onClick={() => onStart({ kind: "new-reply", id: review.id, body: "" })}
                className="bg-transparent p-0 text-sm font-medium text-accent"
              >
                {labels.reviewReply}
              </button>
            ) : null}
          </div>
        </div>
      </div>
      {review.reply ? (
        <ReplyRow
          reviewId={review.id}
          reply={review.reply}
          mode={mode}
          timeZone={timeZone}
          locale={locale}
          editor={editor}
          pending={pending}
          fieldRef={fieldRef}
          onEditKeyDown={onEditKeyDown}
          onClose={onClose}
          onStart={onStart}
          onDelete={onDelete}
          onSaveReply={onSaveReply}
          labels={labels}
        />
      ) : null}
      {editor?.kind === "new-reply" && editor.id === review.id ? (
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
      ) : null}
    </li>
  );
}

function ReplyRow({
  reviewId,
  reply,
  mode,
  timeZone,
  locale,
  editor,
  pending,
  fieldRef,
  onEditKeyDown,
  onClose,
  onStart,
  onDelete,
  onSaveReply,
  labels,
}: {
  reviewId: string;
  reply: NonNullable<ReviewDto["reply"]>;
  mode: "public" | "client" | "masseur";
  timeZone: string;
  locale: "en" | "uk";
  editor: Editor | null;
  pending: boolean;
  fieldRef: RefObject<HTMLTextAreaElement | null>;
  onEditKeyDown: (event: KeyboardEvent<HTMLFormElement>, cancel: () => void) => void;
  onClose: (focusId: string | null) => void;
  onStart: (editor: Editor) => void;
  onDelete: (target: PendingDelete) => void;
  onSaveReply: (id: string, body: string, method: "POST" | "PATCH") => void;
  labels: {
    reviewEdit: string;
    reviewDelete: string;
    reviewEdited: string;
    reviewSave: string;
    reviewCancel: string;
    reviewTextLabel: string;
    reviewShortcut: string;
  };
}) {
  const name = displayBookingClientName(reply.authorName, locale);
  const editing = editor?.kind === "reply" && editor.id === reviewId;
  const editId = `reply-edit-${reviewId}`;

  return (
    <div data-review-reply="" className="ml-8 border-l border-surface-border pl-4">
      <div className="flex gap-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xs font-medium text-accent">
          {initialsFromName(name)}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <p className="text-sm font-medium text-foreground">{name}</p>
            {mode === "masseur" && !editing ? (
              <span className="flex shrink-0 gap-1">
                <button
                  type="button"
                  id={editId}
                  aria-label={labels.reviewEdit}
                  onClick={() =>
                    onStart({ kind: "reply", id: reviewId, body: reply.body })
                  }
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-accent-soft hover:text-foreground"
                >
                  <PencilIcon />
                </button>
                <button
                  type="button"
                  aria-label={labels.reviewDelete}
                  onClick={() => onDelete({ kind: "reply", id: reviewId })}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-accent-soft hover:text-foreground"
                >
                  <TrashIcon />
                </button>
              </span>
            ) : null}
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
            <p className="mt-1 whitespace-pre-wrap break-words text-sm text-foreground">
              {reply.body}
            </p>
          )}
          <div className="mt-2">
            <DateLine
              iso={reply.editedAt ?? reply.createdAt}
              edited={reply.editedAt !== null}
              timeZone={timeZone}
              locale={locale}
              editedWord={labels.reviewEdited}
            />
          </div>
        </div>
      </div>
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
      <label className="block text-sm text-muted">
        {labels.reviewTextLabel}
        <textarea
          ref={fieldRef}
          value={body}
          required
          maxLength={REVIEW_TEXT_MAX}
          rows={3}
          onChange={(event) => onChange(event.target.value)}
          className="mt-1 w-full resize-y rounded-lg border border-surface-border bg-background/70 px-4 py-3 text-foreground outline-none transition focus:border-accent focus:ring-2 focus:ring-[var(--ring)]"
        />
      </label>
      <p className="text-xs text-muted">{labels.reviewShortcut}</p>
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={pending || body.trim().length === 0}
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-accent px-4 text-sm font-medium text-accent-foreground disabled:opacity-60"
        >
          <CheckIcon />
          {labels.reviewSave}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="h-10 rounded-lg border border-surface-border px-4 text-sm font-medium text-foreground"
        >
          {labels.reviewCancel}
        </button>
      </div>
    </form>
  );
}

function PencilIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
      <path d="M4 20h4l10-10-4-4L4 16v4z" strokeLinejoin="round" />
      <path d="M13 7l4 4" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
      <path d="M5 7h14" />
      <path d="M9 7V5h6v2" />
      <path d="M8 7l1 12h6l1-12" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M5 12.5l4.5 4.5L19 7" />
    </svg>
  );
}
