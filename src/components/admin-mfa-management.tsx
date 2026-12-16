"use client";
import { useEffect, useState } from "react";
import { signIn, useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/form/button";
import { PasswordField, TextField } from "@/components/form-fields";
import { useLanguage } from "@/components/language-provider";
import { SectionCard } from "@/components/section-card";
import { SectionTitle } from "@/components/section-title";

export function AdminMfaManagement() {
  const { t } = useLanguage();
  const { data: session } = useSession();
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [codes, setCodes] = useState<string[] | null>(null);
  useEffect(() => {
    const clear = () => { setPassword(""); setCode(""); setCodes(null); };
    window.addEventListener("pagehide", clear);
    return () => window.removeEventListener("pagehide", clear);
  }, []);
  async function submit(mode: "replace" | "codes") {
    if (busy || !password || !/^\d{6}$/.test(code)) { setError(true); return; }
    setBusy(true); setError(false);
    try {
      if (mode === "replace") {
        if (!session?.user?.email) throw new Error("unavailable");
        const result = await signIn("credentials", { email: session.user.email, password, mfaCode: code, mfaMode: "replace", redirect: false });
        if (result?.error) throw new Error("unavailable");
        setPassword(""); setCode(""); router.push("/admin/mfa"); router.refresh();
      } else {
        const response = await fetch("/api/admin/mfa/recovery-codes", { method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password, code }) });
        if (!response.ok) throw new Error("unavailable");
        const result = await response.json() as { recoveryCodes: string[] };
        setPassword(""); setCode(""); setCodes(result.recoveryCodes);
      }
    } catch { setError(true); } finally { setBusy(false); }
  }
  return <SectionCard className="mt-6 space-y-4">
    <SectionTitle>{t.adminMfaManageTitle}</SectionTitle>
    {codes ? <><p>{t.adminMfaRecoveryHelp}</p><ul className="space-y-1 font-mono" aria-label={t.adminMfaRecoveryTitle}>{codes.map(value => <li key={value}>{value}</li>)}</ul></> : <>
      <p>{t.adminMfaManageHelp}</p>
      {error && <p role="alert">{t.adminMfaError}</p>}
      <PasswordField id="admin-mfa-manage-password" label={t.authPassword} autoComplete="current-password" value={password} onChange={setPassword} visible={visible} onToggleVisible={() => setVisible(!visible)} showLabel={t.authShowPassword} hideLabel={t.authHidePassword} />
      <TextField id="admin-mfa-manage-code" label={t.adminMfaCode} type="text" value={code} onChange={setCode} autoComplete="one-time-code" />
      <div className="flex flex-wrap gap-3"><Button loading={busy} onClick={() => void submit("replace")}>{t.adminMfaReplace}</Button><Button variant="secondary" disabled={busy} onClick={() => void submit("codes")}>{t.adminMfaNewCodes}</Button></div>
    </>}
  </SectionCard>;
}
