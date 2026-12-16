import "server-only";
import { Resend } from "resend";
import { technicalCorrelationId } from "@/lib/http/route-error";

export type SendEmailInput = {
  to: string;
  subject: string;
  text: string;
  html: string;
};

export type EmailSendResult =
  | { ok: true; mode: "provider" | "log" }
  | { ok: false; error: "email_not_configured" | "send_failed"; definitelyNotSent?: boolean };

export type EmailSenderEnv = {
  EMAIL_PROVIDER?: string;
  NODE_ENV?: string;
  VERCEL_ENV?: string;
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
};

/**
 * Production-like hosts must not use the log/console adapter (#125).
 * Matches Telegram webhook production-like detection.
 */
export function isEmailProductionLike(
  env: Pick<EmailSenderEnv, "NODE_ENV" | "VERCEL_ENV">,
): boolean {
  if (env.NODE_ENV === "production") return true;
  const vercel = env.VERCEL_ENV?.trim();
  return vercel === "production" || vercel === "preview";
}

function isTestAddress(value: string): boolean {
  return /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@(?:[a-z0-9-]+\.)*(?:example\.(?:com|org|net)|test|test\.local)$/i.test(value);
}
function safeLog(log: Pick<Console, "info" | "error">, level: "info" | "error", message: string) {
  try { log[level](message, { correlationId: technicalCorrelationId() }); } catch { /* Logging must not affect delivery. */ }
}

/** Local health is checked independently of account existence to avoid enumeration. */
async function probeLocalInbox(): Promise<boolean> {
  try {
    const response = await fetch("http://127.0.0.1:8025/api/status", { signal: AbortSignal.timeout(1500), redirect: "error" });
    if (!response.ok) return false;
    const data: unknown = await response.json();
    return !!data && typeof data === "object" && "service" in data && data.service === "massagego-local-inbox" && "version" in data && data.version === 1;
  } catch { return false; }
}
export async function localInboxAvailable(env: EmailSenderEnv = process.env): Promise<boolean> {
  const provider = env.EMAIL_PROVIDER?.trim().toLowerCase();
  if (env.NODE_ENV !== "development" || isEmailProductionLike(env) || (provider && !["log", "console", "local"].includes(provider))) return true;
  return probeLocalInbox();
}

/** Local messages go only to the loopback test inbox; no email content is logged. */
export async function sendEmailWithEnv(
  input: SendEmailInput,
  env: EmailSenderEnv,
  log: Pick<Console, "info" | "error"> = console,
): Promise<EmailSendResult> {
  const provider = env.EMAIL_PROVIDER?.trim().toLowerCase();
  if (provider === "mock" && env.NODE_ENV === "test" && !isEmailProductionLike(env)) {
    return { ok: true, mode: "log" };
  }
  if (!provider || provider === "log" || provider === "console" || provider === "local") {
    if (env.NODE_ENV !== "development" || isEmailProductionLike(env)) {
      safeLog(log, "error", "[email] local inbox unavailable outside development");
      return { ok: false, error: "email_not_configured" };
    }
    if (!isTestAddress(input.to)) {
      safeLog(log, "error", "[email] local inbox rejected non-test recipient");
      return { ok: false, error: "email_not_configured" };
    }
    try {
      if (!(await probeLocalInbox())) return { ok: false, error: "send_failed" };
      const response = await fetch("http://127.0.0.1:8025/api/messages", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to: input.to, subject: input.subject, text: input.text }),
        signal: AbortSignal.timeout(3000), redirect: "error",
      });
      if (!response.ok) return { ok: false, error: "send_failed" };
      safeLog(log, "info", "[email] local test message delivered");
      return { ok: true, mode: "log" };
    } catch {
      safeLog(log, "error", "[email] local test inbox unavailable");
      return { ok: false, error: "send_failed" };
    }
  }
  if (provider === "resend") {
    const apiKey = env.RESEND_API_KEY?.trim();
    const from = env.EMAIL_FROM?.trim();
    if (!apiKey || !from) {
      safeLog(log, "error", "[email] provider not configured");
      return { ok: false, error: "email_not_configured" };
    }
    try {
      const result = await new Resend(apiKey).emails.send({ from, to: input.to, subject: input.subject, text: input.text, html: input.html });
      if (result.error) {
        safeLog(log, "error", "[email] provider send failed");
        const status = result.error.statusCode;
        return { ok: false, error: "send_failed", ...([400, 401, 403, 404, 422, 429].includes(status ?? 0) ? { definitelyNotSent: true } : {}) };
      }
      return { ok: true, mode: "provider" };
    } catch {
      safeLog(log, "error", "[email] provider send failed");
      return { ok: false, error: "send_failed" };
    }
  }
  safeLog(log, "error", "[email] provider not configured");
  return { ok: false, error: "email_not_configured" };
}

export async function sendEmail(
  input: SendEmailInput,
): Promise<EmailSendResult> {
  return sendEmailWithEnv(input, process.env);
}
