import { describe, expect, it } from "vitest";
import {
  isPortalLoginPath,
  portalDefaultCallback,
  portalHomePath,
} from "@/lib/portals";

describe("portal entry paths (#332)", () => {
  it("portalHomePath is the login URL for each portal", () => {
    expect(portalHomePath("client")).toBe("/client/login");
    expect(portalHomePath("masseur")).toBe("/masseur/login");
    expect(portalHomePath("admin")).toBe("/admin/login");
  });

  it("portalDefaultCallback is the dashboard, not login", () => {
    expect(portalDefaultCallback("client")).toBe("/client/dashboard");
    expect(portalDefaultCallback("masseur")).toBe("/masseur/dashboard");
    expect(portalDefaultCallback("admin")).toBe("/admin");
  });

  it("login and dashboard paths stay distinct", () => {
    for (const portal of ["client", "masseur", "admin"] as const) {
      expect(portalHomePath(portal)).not.toBe(portalDefaultCallback(portal));
    }
  });

  it("isPortalLoginPath matches the login route and subpaths only", () => {
    expect(isPortalLoginPath("/client/login", "client")).toBe(true);
    expect(isPortalLoginPath("/client/login/", "client")).toBe(true);
    expect(isPortalLoginPath("/client/dashboard", "client")).toBe(false);
    expect(isPortalLoginPath("/masseur/login", "masseur")).toBe(true);
    expect(isPortalLoginPath("/masseur/dashboard", "masseur")).toBe(false);
    expect(isPortalLoginPath("/admin/login", "admin")).toBe(true);
    expect(isPortalLoginPath("/admin", "admin")).toBe(false);
  });
});
