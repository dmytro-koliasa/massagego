"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { useLanguage } from "@/components/language-provider";

type Contact = { bookingId: string; status: "needs_contact" | "contact_failed"; name: string | null; phone: string | null; slotStart: string | null; timeZone: string };
type Delivery = { id: string; channel: string; status: string };
export function AdminBlockFollowups() {
  const { t, locale } = useLanguage();
  const [contacts, setContacts] = useState<Contact[] | null>(null);
  const [deliveries, setDeliveries] = useState<Delivery[] | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const response = await fetch("/api/admin/block-followups", { cache: "no-store" });
    if (!response.ok) throw new Error("load_failed");
    const data = await response.json() as { rows: Contact[]; deliveries: Delivery[] };
    setContacts(data.rows); setDeliveries(data.deliveries);
  }, []);
  useEffect(() => {
    let cancelled = false;
    fetch("/api/admin/block-followups", { cache: "no-store" })
      .then(response => { if (!response.ok) throw new Error("load_failed"); return response.json() as Promise<{ rows: Contact[]; deliveries: Delivery[] }>; })
      .then(data => { if (!cancelled) { setContacts(data.rows); setDeliveries(data.deliveries); } })
      .catch(() => { if (!cancelled) toast.error(t.adminActionError); });
    return () => { cancelled = true; };
  }, [t.adminActionError]);
  async function update(bookingId: string, status: "contacted" | "contact_failed") {
    setBusy(true);
    try {
      const response = await fetch("/api/admin/block-followups", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ bookingId, status }) });
      if (!response.ok) throw new Error("update_failed");
      await load();
    } catch { toast.error(t.adminActionError); } finally { setBusy(false); }
  }
  return <div className="space-y-8">
    <section className="space-y-4"><h2 className="text-xl font-semibold">{t.adminBlockFollowups}</h2>
      {contacts?.length === 0 && <p>{t.adminBlockFollowupsEmpty}</p>}
      {contacts?.map(row => <div key={row.bookingId} className="space-y-2 rounded-lg border border-surface-border p-4">
        <p>{row.name || "—"} · {row.phone || t.adminBlockNoPhone}</p>
        <p>{row.slotStart ? new Intl.DateTimeFormat(locale === "uk" ? "uk-UA" : "en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: row.timeZone }).format(new Date(row.slotStart)) : "—"} ({row.timeZone})</p>
        <p>{row.status === "contact_failed" ? t.adminBlockContactFailed : t.adminBlockNeedsContact}</p>
        <div className="flex flex-wrap gap-2"><button disabled={busy} className="rounded border border-surface-border px-3 py-2" onClick={() => void update(row.bookingId, "contacted")}>{t.adminBlockContacted}</button>
          <button disabled={busy} className="rounded border border-surface-border px-3 py-2" onClick={() => void update(row.bookingId, "contact_failed")}>{t.adminBlockContactFailed}</button></div>
      </div>)}
    </section>
    <section className="space-y-4"><h2 className="text-xl font-semibold">{t.adminBlockDeliveryProblems}</h2>
      {deliveries?.length === 0 && <p>{t.adminBlockDeliveryEmpty}</p>}
      {deliveries?.map(row => <p key={row.id} className="break-all text-sm">{row.id} · {row.channel} · {row.status}</p>)}
      {Boolean(deliveries?.length) && <Link className="text-accent underline" href="/admin/privacy">{t.adminBlockDeliveryReview}</Link>}
    </section>
  </div>;
}
