import "server-only";
import { resolveTrustedAppOrigin } from "@/lib/auth/trusted-origin";

/** Reject cross-origin requests and cap the body even when Content-Length is absent. */
export async function readMfaJson(request: Request): Promise<Record<string, unknown> | null> {
  const trusted = resolveTrustedAppOrigin();
  if (!trusted.ok || request.headers.get("origin") !== trusted.origin || !/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type") ?? "") || !request.body) return null;
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const item = await reader.read();
      if (item.done) break;
      size += item.value.byteLength;
      if (size > 4096) { await reader.cancel(); return null; }
      chunks.push(item.value);
    }
    const body = JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
    return body && typeof body === "object" && !Array.isArray(body) ? body as Record<string, unknown> : null;
  } catch { return null; } finally { reader.releaseLock(); }
}
