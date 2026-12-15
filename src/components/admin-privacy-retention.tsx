"use client";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useLanguage } from "@/components/language-provider";
type Entry = { id: string; status?: string; action?: string; resolvedAt?: string; createdAt?: string };
type Data = { complaints: Entry[]; audits: Entry[] };
export function AdminPrivacyRetention() {
  const { t } = useLanguage();
  const [data, setData] = useState<Data | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let cancelled = false;
    fetch("/api/admin/privacy/retention").then(response => { if (!response.ok) throw new Error("load_failed"); return response.json() as Promise<Data>; })
      .then(result => { if (!cancelled) setData(result); }).catch(() => { if (!cancelled) toast.error(t.privacyError); });
    return () => { cancelled = true; };
  }, [t.privacyError]);
  async function remove(kind: "complaint" | "audit", id: string) {
    if (!window.confirm(t.privacyNoHoldConfirm)) return;
    setBusy(true);
    try {
      const response = await fetch("/api/admin/privacy/retention", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, id, verifiedNoHold: true }) });
      if (!response.ok) throw new Error("delete_failed");
      setData(current => current ? { ...current, [kind === "complaint" ? "complaints" : "audits"]: current[kind === "complaint" ? "complaints" : "audits"].filter(row => row.id !== id) } : null);
    } catch { toast.error(t.privacyError); } finally { setBusy(false); }
  }
  return <section className="mt-8 space-y-4"><h2 className="text-xl font-semibold">{t.privacyRetentionTitle}</h2><p className="text-sm text-muted">{t.privacyRetentionInstructions}</p>
    {([ ["complaint", t.privacyComplaints, data?.complaints], ["audit", t.privacyAudits, data?.audits] ] as const).map(([kind, title, rows]) => <div key={kind} className="space-y-3"><h3 className="font-semibold">{title}</h3>{rows?.length === 0 && <p>{t.privacyNoRecords}</p>}{rows?.map(row => <div key={row.id} className="rounded-lg border border-surface-border p-4 text-sm"><p className="break-all">{row.id} ? {row.action ?? row.status} ? {row.resolvedAt ?? row.createdAt}</p><button disabled={busy} className="mt-3 rounded border border-surface-border px-3 py-2" onClick={() => void remove(kind, row.id)}>{t.privacyDeleteVerified}</button></div>)}</div>)}
  </section>;
}
