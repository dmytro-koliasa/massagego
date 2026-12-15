import { describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ available: vi.fn(), send: vi.fn(), check: vi.fn() }));
vi.mock("@/lib/email/sender", () => ({ localInboxAvailable: mocks.available }));
vi.mock("@/lib/email/password-reset", () => ({ createAndSendResetLink: mocks.send }));
vi.mock("@/lib/rate-limit", () => ({
  RATE_LIMITS: { signIn: {}, signInPasswordFail: {}, passwordReset: { limit: 10, windowMs: 1000 }, passwordResetIdentifier: { limit: 10, windowMs: 1000 } },
  checkRateLimit: mocks.check, rateLimitKey: () => "key", formatRateLimitMessage: () => "", minutesFromRetryAfter: () => 1,
}));
import { POST } from "@/app/api/auth/password-reset/request/route";
describe("local password reset availability", () => {
  it("returns the same error before account lookup for any address when inbox is offline", async () => {
    mocks.available.mockResolvedValue(false); mocks.check.mockResolvedValue({ ok: true }); mocks.send.mockClear();
    const call = (email: string) => POST(new Request("http://localhost/api/auth/password-reset/request", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ portal: "masseur", email }) }));
    const first = await call("one@example.com");
    const second = await call("two@example.com");
    expect(first.status).toBe(503); expect(second.status).toBe(503);
    expect(await first.json()).toEqual(await second.json());
    expect(mocks.send).not.toHaveBeenCalled();
  });
});
