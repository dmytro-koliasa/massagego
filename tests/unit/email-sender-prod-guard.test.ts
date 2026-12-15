/**
 * #125 — refuse log/console mailer in production-like environments.
 */
import { describe, expect, it, vi } from "vitest";
import {
  isEmailProductionLike,
  localInboxAvailable,
  sendEmailWithEnv,
} from "@/lib/email/sender";

const sample = {
  to: "user@example.com",
  subject: "Reset",
  text: "https://app.example/reset?token=secret",
  html: "<p>reset</p>",
};

describe("isEmailProductionLike (#125)", () => {
  it("is true for NODE_ENV=production", () => {
    expect(isEmailProductionLike({ NODE_ENV: "production" })).toBe(true);
  });

  it("is true for VERCEL_ENV production or preview", () => {
    expect(isEmailProductionLike({ VERCEL_ENV: "production" })).toBe(true);
    expect(isEmailProductionLike({ VERCEL_ENV: "preview" })).toBe(true);
  });

  it("is false for local/test", () => {
    expect(isEmailProductionLike({ NODE_ENV: "development" })).toBe(false);
    expect(isEmailProductionLike({ NODE_ENV: "test" })).toBe(false);
    expect(isEmailProductionLike({})).toBe(false);
  });
});

describe("sendEmailWithEnv log guard (#125)", () => {
  it("sends only synthetic messages to the local inbox without logging content", async () => {
    const log = { info: vi.fn(), error: vi.fn() };
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(Response.json({ service: "massagego-local-inbox", version: 1 })).mockResolvedValueOnce(new Response(null, { status: 204 }));
    const result = await sendEmailWithEnv(sample, { NODE_ENV: "development", EMAIL_PROVIDER: "log" }, log);
    expect(result).toEqual({ ok: true, mode: "log" });
    expect(fetchMock).toHaveBeenCalledWith("http://127.0.0.1:8025/api/messages", expect.anything());
    expect(JSON.stringify(log.info.mock.calls)).not.toContain(sample.text);
    fetchMock.mockRestore();
  });
  it("refuses real addresses and reports an unavailable inbox", async () => {
    const log = { info: vi.fn(), error: vi.fn() };
    expect(await sendEmailWithEnv({ ...sample, to: "user@real-company.com" }, { NODE_ENV: "development" }, log)).toEqual({ ok: false, error: "email_not_configured" });
    const fetchMock = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("private token"));
    expect(await sendEmailWithEnv(sample, { NODE_ENV: "development" }, log)).toEqual({ ok: false, error: "send_failed" });
    expect(JSON.stringify(log.error.mock.calls)).not.toContain("private token");
    fetchMock.mockRestore();
  });

  it("checks local inbox availability without consulting any account", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("private failure"));
    expect(await localInboxAvailable({ NODE_ENV: "development", EMAIL_PROVIDER: "local" })).toBe(false);
    expect(fetchMock).toHaveBeenCalledWith("http://127.0.0.1:8025/api/status", expect.anything());
    fetchMock.mockClear();
    expect(await localInboxAvailable({ NODE_ENV: "production", EMAIL_PROVIDER: "resend" })).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
    fetchMock.mockRestore();
  });
  it("refuses a local inbox when the runtime environment is not known to be development", async () => {
    const log = { info: vi.fn(), error: vi.fn() };
    expect(await sendEmailWithEnv(sample, { EMAIL_PROVIDER: "local" }, log)).toEqual({ ok: false, error: "email_not_configured" });
  });

  it("refuses empty/log/console on NODE_ENV=production without printing body", async () => {
    for (const provider of [undefined, "log", "console", "local", "mock", "  LOG  "]) {
      const log = { info: vi.fn(), error: vi.fn() };
      const result = await sendEmailWithEnv(
        sample,
        { NODE_ENV: "production", EMAIL_PROVIDER: provider },
        log,
      );
      expect(result).toEqual({ ok: false, error: "email_not_configured" });
      expect(log.info).not.toHaveBeenCalled();
      expect(log.error).toHaveBeenCalled();
    }
  });

  it("refuses log provider when VERCEL_ENV=preview", async () => {
    const log = { info: vi.fn(), error: vi.fn() };
    const result = await sendEmailWithEnv(
      sample,
      { NODE_ENV: "development", VERCEL_ENV: "preview", EMAIL_PROVIDER: "log" },
      log,
    );
    expect(result).toEqual({ ok: false, error: "email_not_configured" });
    expect(log.info).not.toHaveBeenCalled();
  });
});
