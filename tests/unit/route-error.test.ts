import { describe, expect, it, vi } from "vitest";
import { logRouteError, sanitizeErrorForLog, withLogOperation } from "@/lib/http/route-error";
describe("safe technical logging", () => {
  it("keeps only an allowed error type and code, never message or nested data", () => {
    const error = Object.assign(new Error("private address token-secret"), { code: "P2002", cause: { phone: "+380501112233" } });
    expect(sanitizeErrorForLog(error)).toEqual({ type: "Error", code: "P2002" });
    expect(sanitizeErrorForLog(Object.assign(new Error("secret"), { code: "private-code" }))).toEqual({ type: "Error" });
  });
  it("logs a reviewed operation and fresh correlation id without exposing data", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    logRouteError("bookings/cancel", new Error("token-secret a@b.co"));
    expect(spy).toHaveBeenCalledWith("[operation]", { operation: "bookings/cancel", correlationId: expect.any(String), type: "Error" });
    expect(JSON.stringify(spy.mock.calls)).not.toContain("token-secret");
    spy.mockRestore();
  });
  it("shares a random correlation id within one operation", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await withLogOperation(async () => { logRouteError("cron/cleanup", new Error("one")); await Promise.resolve(); logRouteError("cron/cleanup", new Error("two")); });
    const first = spy.mock.calls[0][1] as { correlationId: string };
    const second = spy.mock.calls[1][1] as { correlationId: string };
    expect(first.correlationId).toBe(second.correlationId);
    expect(first.correlationId).toMatch(/^[a-f0-9-]{36}$/);
    spy.mockRestore();
  });
  it("does not interrupt the caller when logging fails", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => { throw new Error("log failed"); });
    expect(() => logRouteError("bookings", new Error("secret"))).not.toThrow();
    spy.mockRestore();
  });
});
