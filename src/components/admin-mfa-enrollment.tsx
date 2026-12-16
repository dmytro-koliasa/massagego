"use client";
import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { signOut } from "next-auth/react";
import { Button } from "@/components/form/button";
import { TextField } from "@/components/form-fields";
import { useLanguage } from "@/components/language-provider";
import { mainContentProps } from "@/lib/main-content";

export function AdminMfaEnrollment() {
  const { t } = useLanguage();
  const [setup, setSetup] = useState<{ uri: string; secret: string } | null>(null);
  const [code, setCode] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    const clear = () => { setSetup(null); setCode(""); setCodes(null); };
    window.addEventListener("pagehide", clear);
    return () => window.removeEventListener("pagehide", clear);
  }, []);
  async function submit(action: "start" | "confirm") {
    setBusy(true); setError(false);
    try {
      const response = await fetch("/api/admin/mfa/enrollment", { method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, ...(action === "confirm" ? { code } : {}) }) });
      if (!response.ok) throw new Error("setup_failed");
      if (action === "start") setSetup(await response.json() as { uri: string; secret: string });
      else { const result = await response.json() as { recoveryCodes: string[] }; setSetup(null); setCode(""); setCodes(result.recoveryCodes); }
    } catch { setError(true); } finally { setBusy(false); }
  }
  return <main {...mainContentProps} className="mx-auto w-full max-w-xl flex-1 px-4 py-10">
    <h1 className="text-2xl font-semibold">{codes ? t.adminMfaRecoveryTitle : t.adminMfaTitle}</h1>
    {error && <p role="alert" className="mt-4">{t.adminMfaError}</p>}
    {codes ? <div className="mt-4 space-y-4">
      <p>{t.adminMfaRecoveryHelp}</p>
      <ul className="space-y-1 font-mono" aria-label={t.adminMfaRecoveryTitle}>{codes.map(value => <li key={value}>{value}</li>)}</ul>
      <Button onClick={() => void signOut({ callbackUrl: "/admin/login" })}>{t.adminMfaSignInAgain}</Button>
    </div> : <div className="mt-4 space-y-4">
      <p>{t.adminMfaHelp}</p>
      {!setup ? <Button loading={busy} onClick={() => void submit("start")}>{t.adminMfaStart}</Button> : <>
        <div className="inline-block rounded bg-white p-3"><QRCodeSVG value={setup.uri} size={200} title={t.adminMfaTitle} /></div>
        <p><strong>{t.adminMfaSecret}:</strong> <span className="break-all font-mono">{setup.secret}</span></p>
        <form method="post" onSubmit={event => { event.preventDefault(); void submit("confirm"); }} className="space-y-4">
          <TextField id="admin-mfa-confirm" label={t.adminMfaCode} type="text" value={code} onChange={setCode} autoComplete="one-time-code" required />
          <Button type="submit" loading={busy}>{t.adminMfaConfirm}</Button>
        </form>
      </>}
    </div>}
  </main>;
}
