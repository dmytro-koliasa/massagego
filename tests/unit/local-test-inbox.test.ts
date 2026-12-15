import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { AddressInfo } from "node:net";
import { get } from "node:http";
import { sendEmailWithEnv } from "@/lib/email/sender";
import { createLocalInbox } from "../../scripts/local-test-inbox.mjs";

describe("ephemeral local test inbox", () => {
  const server = createLocalInbox();
  let base = "";
  beforeAll(async () => {
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(async () => { await new Promise<void>(resolve => server.close(() => resolve())); });
  const send = (to: string, subject = "Test") => fetch(`${base}/api/messages`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ to, subject, text: "link token-secret" }) });
  it("accepts only test addresses and never accepts a browser origin for delivery", async () => {
    expect((await send("person@actual-company.com")).status).toBe(400);
    expect((await send("person@test.local")).status).toBe(204);
    expect((await fetch(`${base}/api/messages`, { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://attacker.example" }, body: "{}" })).status).toBe(403);
    const status = await new Promise<number | undefined>((resolve, reject) => {
      get(`${base}/api/messages`, { headers: { host: "attacker.example" } }, response => { response.resume(); resolve(response.statusCode); }).on("error", reject);
    });
    expect(status).toBe(403);
  });
  it("receives a development email without writing its contents to logs", async () => {
    const nativeFetch = globalThis.fetch;
    const request = vi.spyOn(globalThis, "fetch").mockImplementation((url, options) => nativeFetch(`${base}${new URL(String(url)).pathname}`, options));
    const log = { info: vi.fn(), error: vi.fn() };
    try {
      const result = await sendEmailWithEnv({ to: "user@example.com", subject: "Verify", text: "token-secret", html: "" }, { NODE_ENV: "development", EMAIL_PROVIDER: "local" }, log);
      expect(result.ok).toBe(true);
      expect(JSON.stringify(log.info.mock.calls)).not.toContain("token-secret");
      const data = await (await nativeFetch(`${base}/api/messages`)).json() as { messages: { text: string }[] };
      expect(data.messages[0].text).toBe("token-secret");
    } finally { request.mockRestore(); }
  });
  it("starts a fresh inbox without messages from an earlier instance", async () => {
    const fresh = createLocalInbox();
    await new Promise<void>(resolve => fresh.listen(0, "127.0.0.1", resolve));
    try {
      const address = fresh.address() as AddressInfo;
      const data = await (await fetch(`http://127.0.0.1:${address.port}/api/messages`)).json() as { messages: unknown[] };
      expect(data.messages).toEqual([]);
    } finally { await new Promise<void>(resolve => fresh.close(() => resolve())); }
  });
  it("keeps the latest 100 messages and allows clearing", async () => {
    for (let index = 0; index < 101; index++) expect((await send("person@example.com", `message-${index}`)).status).toBe(204);
    const body = await (await fetch(`${base}/api/messages`)).json() as { messages: { subject: string }[] };
    expect(body.messages).toHaveLength(100);
    expect(body.messages[0].subject).toBe("message-100");
    expect(body.messages.some(item => item.subject === "message-0")).toBe(false);
    expect((await fetch(`${base}/api/messages`, { method: "DELETE" })).status).toBe(204);
    expect((await (await fetch(`${base}/api/messages`)).json()).messages).toEqual([]);
  });
});
