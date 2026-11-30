/**
 * #224 — security headers and Content Security Policy.
 */
import { describe, expect, it } from "vitest";
import {
  REMOTE_IMAGE_HOSTS,
  buildSecurityHeaders,
} from "@/lib/security-headers";

function headerMap(isDev: boolean) {
  return new Map(
    buildSecurityHeaders({ isDev }).map(({ key, value }) => [key, value]),
  );
}

function directives(isDev: boolean) {
  return new Map(
    headerMap(isDev)
      .get("Content-Security-Policy")!
      .split(";")
      .map((part) => part.trim().split(" "))
      .map(([name, ...values]) => [name, values]),
  );
}

describe("security headers (#224)", () => {
  it("sends the baseline headers", () => {
    const headers = headerMap(false);

    expect(headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(headers.get("X-Frame-Options")).toBe("DENY");
    expect(headers.get("Referrer-Policy")).toBe(
      "strict-origin-when-cross-origin",
    );
    expect(headers.get("Permissions-Policy")).toContain("camera=()");
    expect(headers.get("Permissions-Policy")).toContain("geolocation=()");
  });

  it("sends HSTS for one year without subdomains in production", () => {
    expect(headerMap(false).get("Strict-Transport-Security")).toBe(
      "max-age=31536000",
    );
  });

  it("omits HTTPS enforcement in development", () => {
    expect(headerMap(true).has("Strict-Transport-Security")).toBe(false);
    expect(directives(true).has("upgrade-insecure-requests")).toBe(false);
    expect(directives(false).has("upgrade-insecure-requests")).toBe(true);
  });

  it("locks down framing, plugins, base URL and defaults", () => {
    const csp = directives(false);

    expect(csp.get("default-src")).toEqual(["'self'"]);
    expect(csp.get("frame-ancestors")).toEqual(["'none'"]);
    expect(csp.get("object-src")).toEqual(["'none'"]);
    expect(csp.get("base-uri")).toEqual(["'self'"]);
  });

  it("allows eval and WebSockets only in development", () => {
    expect(directives(false).get("script-src")).toEqual([
      "'self'",
      "'unsafe-inline'",
    ]);
    expect(directives(false).get("connect-src")).toEqual(["'self'"]);
    expect(directives(true).get("script-src")).toContain("'unsafe-eval'");
    expect(directives(true).get("connect-src")).toContain("ws:");
  });

  it("allows every remote image host and local previews", () => {
    const img = directives(false).get("img-src")!;

    expect(img).toEqual(expect.arrayContaining(["'self'", "data:", "blob:"]));
    for (const host of REMOTE_IMAGE_HOSTS) {
      expect(img).toContain(`https://${host}`);
    }
  });
});
