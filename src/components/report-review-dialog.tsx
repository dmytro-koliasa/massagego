"use client";

import { FormEvent, useState } from "react";
import { toast } from "sonner";
import { COMPLAINT_CREATED_EVENT, ComplaintSent } from "@/components/complaint-sent";
import { Button } from "@/components/form/button";
import { FieldLabel } from "@/components/form/field-label";
import { Select } from "@/components/form/select";
import { Textarea } from "@/components/form/textarea";
import { useLanguage } from "@/components/language-provider";
import { ModalDialog } from "@/components/modal-dialog";
import { REVIEW_REPORT_CATEGORIES } from "@/lib/complaints-shared";
import {
  portalRequestHeaders,
  type PublicPortal,
} from "@/lib/portals";

type ReportReviewDialogProps = {
  reviewId: string | null;
  portal: PublicPortal;
  open: boolean;
  onClose: () => void;
};

export function ReportReviewDialog({
  reviewId,
  portal,
  open,
  onClose,
}: ReportReviewDialogProps) {
  const { t } = useLanguage();
  const [category, setCategory] =
    useState<(typeof REVIEW_REPORT_CATEGORIES)[number]>("spam");
  const [body, setBody] = useState("");
  const [pending, setPending] = useState(false);
  const [sentId, setSentId] = useState<string | null>(null);

  if (!open || !reviewId) return null;

  function close() {
    setSentId(null);
    onClose();
  }

  function categoryLabel(value: (typeof REVIEW_REPORT_CATEGORIES)[number]) {
    if (value === "rude") return t.complaintCategoryRude;
    if (value === "spam") return t.complaintCategorySpam;
    return t.complaintCategoryOther;
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (pending || !reviewId) return;
    const trimmed = body.trim();
    if (!trimmed) {
      toast.error(t.complaintBodyRequired);
      return;
    }
    setPending(true);
    try {
      const response = await fetch("/api/complaints", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...portalRequestHeaders(portal),
        },
        body: JSON.stringify({
          reviewId,
          category,
          body: trimmed,
        }),
      });
      const data = (await response.json().catch(() => null)) as {
        error?: string;
        message?: string;
        id?: string;
      } | null;
      if (!response.ok) {
        if (response.status === 429 || data?.error === "rate_limited") {
          toast.error(data?.message || t.authRateLimited.replace("{n}", "1"));
        } else if (data?.error === "already_reported") {
          toast.error(t.reviewReportDuplicate);
        } else {
          toast.error(t.complaintSubmitError);
        }
        return;
      }
      setBody("");
      setCategory("spam");
      window.dispatchEvent(new Event(COMPLAINT_CREATED_EVENT));
      setSentId(data?.id ?? "");
    } catch {
      toast.error(t.complaintSubmitError);
    } finally {
      setPending(false);
    }
  }

  return (
    <ModalDialog
      open={open}
      onClose={close}
      closeDisabled={pending}
      labelledBy="report-review-title"
      overlayClassName="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4"
      panelClassName="w-full max-w-sm rounded-xl border border-surface-border bg-background p-5 shadow-[0_24px_60px_rgba(0,0,0,0.18)]"
    >
      {sentId !== null ? (
        <ComplaintSent complaintId={sentId} portal={portal} titleId="report-review-title" onClose={close} />
      ) : (
      <>
      <h2
        id="report-review-title"
        className="text-base font-medium text-foreground"
      >
        {t.reviewReportTitle}
      </h2>
      <p className="mt-1 text-sm text-muted">{t.complaintDialogSupport}</p>
      <form className="mt-4 space-y-3" onSubmit={onSubmit} noValidate>
        <label className="block text-left">
          <FieldLabel>{t.complaintCategoryLabel}</FieldLabel>
          <Select
            fullWidth
            value={category}
            onChange={(event) =>
              setCategory(
                event.target.value as (typeof REVIEW_REPORT_CATEGORIES)[number],
              )
            }
            disabled={pending}
          >
            {REVIEW_REPORT_CATEGORIES.map((value) => (
              <option key={value} value={value}>
                {categoryLabel(value)}
              </option>
            ))}
          </Select>
        </label>
        <label className="block text-left">
          <FieldLabel>{t.complaintBodyLabel}</FieldLabel>
          <Textarea
            value={body}
            onChange={(event) => setBody(event.target.value)}
            maxLength={500}
            rows={4}
            required
            disabled={pending}
            fullWidth
            className="!bg-background !px-3 !py-2 text-sm focus:!border-surface-border focus:!ring-0"
            placeholder={t.complaintBodyPlaceholder}
          />
        </label>
        <div className="flex flex-col gap-2 pt-1">
          <Button
            type="submit"
            fullWidth
            loading={pending}
            loadingLabel={t.authPleaseWait}
          >
            {t.complaintSubmit}
          </Button>
          <Button
            variant="ghost"
            fullWidth
            disabled={pending}
            onClick={close}
          >
            {t.complaintCancel}
          </Button>
        </div>
      </form>
      </>
      )}
    </ModalDialog>
  );
}
