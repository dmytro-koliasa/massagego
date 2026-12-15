"use client";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { useLanguage } from "@/components/language-provider";

type Delivery = { id: string; channel: string; status: string; eventType: string; createdAt: string };
export function AdminPrivacyPanel() {
  const { t } = useLanguage();
  const [rows, setRows] = useState<Delivery[] | null>(null);
  const [source, setSource] = useState("provider_dashboard");
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const response = await fetch("/api/admin/privacy/deliveries", { cache: "no-store" });
    if (!response.ok) throw new Error("load_failed");
    const data: { rows: Delivery[] } = await response.json();
    setRows(data.rows);
  }, []);
  useEffect(() => {
    let cancelled = false;
    fetch("/api/admin/privacy/deliveries", { cache: "no-store" })
      .then(response => { if (!response.ok) throw new Error("load_failed"); return response.json() as Promise<{ rows: Delivery[] }>; })
      .then(data => { if (!cancelled) setRows(data.rows); })
      .catch(() => { if (!cancelled) toast.error(t.privacyError); });
    return () => { cancelled = true; };
  }, [t.privacyError]);
  async function decide(id: string, decision: "sent" | "not_sent") {
    if (!window.confirm(t.privacyConfirm)) return;
    setBusy(true);
    try {
      const response = await fetch("/api/admin/privacy/deliveries", {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, decision, source }),
      });
      if (!response.ok) throw new Error("update_failed");
      await load();
    } catch { toast.error(t.privacyError); } finally { setBusy(false); }
  }
  return <section className="mt-8 space-y-4">
    <h2 className="text-xl font-semibold">{t.privacyDeliveryTitle}</h2>
    <p className="text-sm text-muted">{t.privacyDeliveryInstructions}</p>
    <label className="block text-sm"><span className="sr-only">{t.privacyDeliveryTitle}</span>
      <select className="rounded border border-surface-border bg-background p-2" value={source} onChange={event => setSource(event.target.value)}>
        <option value="provider_dashboard">{t.privacySourceDashboard}</option><option value="provider_support">{t.privacySourceSupport}</option><option value="server_logs">{t.privacySourceLogs}</option>
      </select>
    </label>
    {rows?.length === 0 && <p className="text-sm text-muted">{t.privacyEmpty}</p>}
    {rows?.map(row => <div key={row.id} className="rounded-lg border border-surface-border p-4 text-sm">
      <p>{row.id} ? {row.channel} ? {row.eventType} ? {row.status}</p><p>{new Date(row.createdAt).toLocaleString()}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button disabled={busy} className="rounded border border-surface-border px-3 py-2" onClick={() => void decide(row.id, "sent")}>{t.privacySent}</button>
        <button disabled={busy} className="rounded border border-surface-border px-3 py-2" onClick={() => void decide(row.id, "not_sent")}>{t.privacyNotSent}</button>
      </div>
    </div>)}
  </section>;
}
