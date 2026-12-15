import { describe, expect, it, vi } from "vitest";
import { withSafeRoute } from "@/lib/http/safe-route";
describe("safe API route boundary", () => {
  it("hides unhandled errors from framework and response while logging a safe operation", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      const response = await withSafeRoute("POST /api/account/delete", async () => { throw Object.assign(new Error("private address and token"), { cause: { secret: "secret-marker" } }); });
      expect(response.status).toBe(500);
      expect(await response.json()).toEqual({ error: "server_error" });
      expect(JSON.stringify(spy.mock.calls)).not.toMatch(/private address|token|secret-marker/);
      expect(spy.mock.calls[0][1]).toMatchObject({ operation: "POST /api/account/delete", type: "Error", correlationId: expect.any(String) });
    } finally { spy.mockRestore(); }
  });
});
