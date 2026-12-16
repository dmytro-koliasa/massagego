import { beforeEach, describe, expect, it, vi } from "vitest";

const redirectMock = vi.fn((url: string) => {
  const error = new Error(`NEXT_REDIRECT:${url}`);
  throw error;
});
const clientAuth = vi.fn();
const masseurAuth = vi.fn();
const adminAuth = vi.fn();
const userHasPortal = vi.fn();

vi.mock("next/navigation", () => ({
  redirect: (url: string) => redirectMock(url),
}));

vi.mock("@/auth/client", () => ({
  auth: () => clientAuth(),
}));

vi.mock("@/auth/masseur", () => ({
  auth: () => masseurAuth(),
}));

vi.mock("@/auth/admin", () => ({
  auth: () => adminAuth(),
}));

vi.mock("@/lib/portals.server", () => ({
  userHasPortal: (...args: unknown[]) => userHasPortal(...args),
}));

import { redirectAuthenticatedPortalVisitor } from "@/lib/portal-login-gate.server";

describe("redirectAuthenticatedPortalVisitor (#332)", () => {
  beforeEach(() => {
    redirectMock.mockClear();
    clientAuth.mockReset();
    masseurAuth.mockReset();
    adminAuth.mockReset();
    userHasPortal.mockReset();
    clientAuth.mockResolvedValue(null);
    masseurAuth.mockResolvedValue(null);
    adminAuth.mockResolvedValue(null);
    userHasPortal.mockResolvedValue(true);
  });

  it("does nothing for guests", async () => {
    await redirectAuthenticatedPortalVisitor("client", {});
    expect(redirectMock).not.toHaveBeenCalled();
  });

  it("does nothing when session portal does not match", async () => {
    clientAuth.mockResolvedValue({
      user: { id: "u1", portal: "masseur" },
    });
    await redirectAuthenticatedPortalVisitor("client", {});
    expect(redirectMock).not.toHaveBeenCalled();
  });

  it("does nothing when the user lost portal access", async () => {
    clientAuth.mockResolvedValue({
      user: { id: "u1", portal: "client" },
    });
    userHasPortal.mockResolvedValue(false);
    await redirectAuthenticatedPortalVisitor("client", {});
    expect(redirectMock).not.toHaveBeenCalled();
  });

  it("sends a signed-in client to the default dashboard", async () => {
    clientAuth.mockResolvedValue({
      user: { id: "u1", portal: "client" },
    });
    await expect(
      redirectAuthenticatedPortalVisitor("client", {}),
    ).rejects.toThrow("NEXT_REDIRECT:/client/dashboard");
    expect(redirectMock).toHaveBeenCalledWith("/client/dashboard");
  });

  it("honors a safe ?next= for a signed-in client", async () => {
    clientAuth.mockResolvedValue({
      user: { id: "u1", portal: "client" },
    });
    await expect(
      redirectAuthenticatedPortalVisitor("client", {
        next: "/client/notifications",
      }),
    ).rejects.toThrow("NEXT_REDIRECT:/client/notifications");
  });

  it("rejects unsafe ?next= and falls back to the dashboard", async () => {
    clientAuth.mockResolvedValue({
      user: { id: "u1", portal: "client" },
    });
    await expect(
      redirectAuthenticatedPortalVisitor("client", {
        next: "https://evil.example/phish",
      }),
    ).rejects.toThrow("NEXT_REDIRECT:/client/dashboard");
  });

  it("sends a signed-in masseur to notifications when next is safe", async () => {
    masseurAuth.mockResolvedValue({
      user: { id: "m1", portal: "masseur" },
    });
    await expect(
      redirectAuthenticatedPortalVisitor("masseur", {
        next: "/masseur/notifications",
      }),
    ).rejects.toThrow("NEXT_REDIRECT:/masseur/notifications");
  });

  it("skips userHasPortal for admin and redirects to /admin", async () => {
    adminAuth.mockResolvedValue({
      user: { id: "a1", portal: "admin", adminMfaScope: "full" },
    });
    await expect(
      redirectAuthenticatedPortalVisitor("admin", {}),
    ).rejects.toThrow("NEXT_REDIRECT:/admin");
    expect(userHasPortal).not.toHaveBeenCalled();
  });
});
