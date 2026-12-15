"use client";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { useLanguage } from "@/components/language-provider";
type Upload = { id: string; userId: string; folder: string; filename: string; storage: string; status: string };
type FileTask = { id: string; ownerId: string; url: string };
export function AdminPrivacyFiles() {
  const { t } = useLanguage();
  const [uploads, setUploads] = useState<Upload[] | null>(null);
  const [files, setFiles] = useState<FileTask[] | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const [uploadsResponse, filesResponse] = await Promise.all([fetch("/api/admin/privacy/uploads"), fetch("/api/admin/privacy/files")]);
    if (!uploadsResponse.ok || !filesResponse.ok) throw new Error("load_failed");
    const uploadData: { rows: Upload[] } = await uploadsResponse.json();
    const fileData: { rows: FileTask[] } = await filesResponse.json();
    setUploads(uploadData.rows); setFiles(fileData.rows);
  }, []);
  useEffect(() => {
    let cancelled = false;
    Promise.all([fetch("/api/admin/privacy/uploads"), fetch("/api/admin/privacy/files")])
      .then(async ([a, b]) => { if (!a.ok || !b.ok) throw new Error("load_failed"); return Promise.all([a.json() as Promise<{ rows: Upload[] }>, b.json() as Promise<{ rows: FileTask[] }>]); })
      .then(([a, b]) => { if (!cancelled) { setUploads(a.rows); setFiles(b.rows); } })
      .catch(() => { if (!cancelled) toast.error(t.privacyError); });
    return () => { cancelled = true; };
  }, [t.privacyError]);
  async function verify(path: string, payload: object) {
    if (!window.confirm(t.privacyVerifiedConfirm)) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/admin/privacy/${path}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      if (!response.ok) throw new Error("update_failed");
      await load();
    } catch { toast.error(t.privacyError); } finally { setBusy(false); }
  }
  const button = "rounded border border-surface-border px-3 py-2";
  return <div className="mt-8 space-y-8">
    <section className="space-y-4"><h2 className="text-xl font-semibold">{t.privacyUploadsTitle}</h2><p className="text-sm text-muted">{t.privacyUploadsInstructions}</p>
      {uploads?.length === 0 && <p>{t.privacyNoRecords}</p>}
      {uploads?.map(row => <div key={row.id} className="rounded-lg border border-surface-border p-4 text-sm"><p className="break-all">{row.id} ? {row.folder}/{row.filename} ? {row.storage} ? {row.status}</p><button disabled={busy} className={`${button} mt-3`} onClick={() => void verify("uploads", { id: row.id, verifiedStopped: true })}>{t.privacyUploadConfirm}</button></div>)}
    </section>
    <section className="space-y-4"><h2 className="text-xl font-semibold">{t.privacyFilesTitle}</h2><p className="text-sm text-muted">{t.privacyFilesInstructions}</p>
      {files?.length === 0 && <p>{t.privacyNoRecords}</p>}
      {files?.map(row => <div key={row.id} className="rounded-lg border border-surface-border p-4 text-sm"><p className="break-all">{row.id} ? {row.url}</p><div className="mt-3 flex gap-2"><button disabled={busy} className={button} onClick={() => void verify("files", { id: row.id, storage: "local" })}>{t.privacyLocal}</button><button disabled={busy} className={button} onClick={() => void verify("files", { id: row.id, storage: "blob" })}>{t.privacyBlob}</button></div></div>)}
    </section>
  </div>;
}
