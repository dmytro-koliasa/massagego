import { describe, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({ send: vi.fn() }));
vi.mock("resend", () => ({ Resend: class { emails = { send: mock.send }; } }));
import { sendEmailWithEnv } from "@/lib/email/sender";
describe("provider error logging", () => {
  it("never writes nested provider responses, payloads, or thrown errors on retries", async () => {
    const log = { info: vi.fn(), error: vi.fn() };
    const message = { to: "person@example.com", subject: "private subject", text: "secret-token private-address", html: "secret-token" };
    mock.send.mockResolvedValueOnce({ error: { message: "secret-token", data: { email: "person@example.com" } } }).mockRejectedValueOnce(new Error("private-address secret-token"));
    const env = { NODE_ENV: "production", EMAIL_PROVIDER: "resend", RESEND_API_KEY: "secret-key", EMAIL_FROM: "sender@example.com" };
    expect(await sendEmailWithEnv(message, env, log)).toEqual({ ok: false, error: "send_failed" });
    expect(await sendEmailWithEnv(message, env, log)).toEqual({ ok: false, error: "send_failed" });
    expect(JSON.stringify(log.error.mock.calls)).not.toMatch(/secret|private|example\.com/);
  });
  it("distinguishes a provider rejection from an ambiguous server failure", async () => {
    const log = { info: vi.fn(), error: vi.fn() };
    const message = { to: "person@example.com", subject: "test", text: "test", html: "test" };
    const env = { NODE_ENV: "production", EMAIL_PROVIDER: "resend", RESEND_API_KEY: "test", EMAIL_FROM: "sender@example.com" };
    mock.send.mockResolvedValueOnce({ error: { statusCode: 429 } }).mockResolvedValueOnce({ error: { statusCode: 500 } });
    expect(await sendEmailWithEnv(message, env, log)).toEqual({ ok: false, error: "send_failed", definitelyNotSent: true });
    expect(await sendEmailWithEnv(message, env, log)).toEqual({ ok: false, error: "send_failed" });
  });

});
