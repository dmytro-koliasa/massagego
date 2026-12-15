"use client";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useLanguage } from "@/components/language-provider";
type Review = { id: string; createdAt: string; _count: { complaints: number } };
export function AdminPrivacyReviews() {
  const { t } = useLanguage();
  const [rows, setRows] = useState<Review[] | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let cancelled = false;
    fetch("/api/admin/privacy/reviews").then(response => { if (!response.ok) throw new Error("load_failed"); return response.json() as Promise<{ rows: Review[] }>; })
      .then(data => { if (!cancelled) setRows(data.rows); }).catch(() => { if (!cancelled) toast.error(t.privacyError); });
    return () => { cancelled = true; };
  }, [t.privacyError]);
  async function remove(id: string) {
    if (!window.confirm(t.privacyNoHoldConfirm)) return;
    setBusy(true);
    try {
      const response = await fetch("/api/admin/privacy/reviews", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, verifiedNoHold: true }) });
      if (!response.ok) throw new Error("delete_failed");
      setRows(current => current?.filter(row => row.id !== id) ?? null);
    } catch { toast.error(t.privacyError); } finally { setBusy(false); }
  }
  return <section className="mt-8 space-y-4"><h2 className="text-xl font-semibold">{t.privacyReviewsTitle}</h2><p className="text-sm text-muted">{t.privacyReviewsInstructions}</p>
    {rows?.length === 0 && <p>{t.privacyNoRecords}</p>}
    {rows?.map(row => <div key={row.id} className="rounded-lg border border-surface-border p-4 text-sm"><p>{row.id} ? {t.privacyOpenComplaints}: {row._count.complaints}</p><button disabled={busy || row._count.complaints > 0} className="mt-3 rounded border border-surface-border px-3 py-2 disabled:opacity-50" onClick={() => void remove(row.id)}>{t.privacyDeleteVerified}</button></div>)}
  </section>;
}
