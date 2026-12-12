/**
 * #332 — internal CTAs target dashboards; proxy sends guests to login?next=.
 */
import { expect, test, type APIRequestContext } from "@playwright/test";
import { signInAsClient } from "./helpers/client-auth";
import { ensureBookingFixture } from "./helpers/ensure-booking-fixture";
import { signInAsMasseur } from "./helpers/masseur-auth";
import { createE2EPrismaClient } from "./helpers/prisma";
import { revalidatePublicMasseurCard } from "./helpers/revalidate-public-masseur";

function locationPath(response: { headers: () => Record<string, string> }) {
  const raw = response.headers().location;
  expect(raw, "expected Location header").toBeTruthy();
  const url = new URL(raw!, "http://127.0.0.1");
  return url.pathname + url.search;
}

async function expectGuestLoginRedirect(
  request: APIRequestContext,
  path: string,
  loginPath: string,
  next: string,
) {
  const response = await request.get(path, { maxRedirects: 0 });
  expect(response.status(), path).toBeGreaterThanOrEqual(300);
  expect(response.status(), path).toBeLessThan(400);
  const target = locationPath(response);
  expect(target.startsWith(loginPath), `${path} → ${target}`).toBe(true);
  const nextParam = new URL(target, "http://127.0.0.1").searchParams.get("next");
  expect(nextParam).toBe(next);
}

test.describe("portal entry redirects (#332)", () => {
  // Signed-in cases share the `book` fixture; parallel workers race password upserts.
  test.describe.configure({ mode: "serial" });

  test("guest protected routes bounce to the matching login with ?next=", async ({
    request,
  }) => {
    await expectGuestLoginRedirect(
      request,
      "/client/dashboard",
      "/client/login",
      "/client/dashboard",
    );
    await expectGuestLoginRedirect(
      request,
      "/client/dashboard?city=all&page=1",
      "/client/login",
      "/client/dashboard?city=all&page=1",
    );
    await expectGuestLoginRedirect(
      request,
      "/client/notifications",
      "/client/login",
      "/client/notifications",
    );
    await expectGuestLoginRedirect(
      request,
      "/client/masseur/demo-iryna-savchuk",
      "/client/login",
      "/client/masseur/demo-iryna-savchuk",
    );
    await expectGuestLoginRedirect(
      request,
      "/client/masseur/demo-iryna-savchuk?focus=new-review",
      "/client/login",
      "/client/masseur/demo-iryna-savchuk?focus=new-review",
    );
    await expectGuestLoginRedirect(
      request,
      "/masseur/dashboard",
      "/masseur/login",
      "/masseur/dashboard",
    );
    await expectGuestLoginRedirect(
      request,
      "/masseur/notifications",
      "/masseur/login",
      "/masseur/notifications",
    );
    await expectGuestLoginRedirect(
      request,
      "/admin",
      "/admin/login",
      "/admin",
    );
  });

  test("bare /client and /masseur first hop to the dashboard", async ({
    request,
  }) => {
    const client = await request.get("/client", { maxRedirects: 0 });
    expect(client.status()).toBeGreaterThanOrEqual(300);
    expect(locationPath(client)).toBe("/client/dashboard");

    const masseur = await request.get("/masseur", { maxRedirects: 0 });
    expect(masseur.status()).toBeGreaterThanOrEqual(300);
    expect(locationPath(masseur)).toBe("/masseur/dashboard");
  });

  test("login routes stay open for guests", async ({ request }) => {
    for (const path of [
      "/client/login",
      "/masseur/login",
      "/admin/login",
    ]) {
      const response = await request.get(path, { maxRedirects: 0 });
      expect(response.status(), path).toBe(200);
    }
  });

  test("home and header CTAs point at dashboards, not login", async ({
    request,
  }) => {
    const home = await request.get("/");
    expect(home.status()).toBe(200);
    const html = await home.text();
    expect(html).toContain('href="/client/dashboard"');
    expect(html).toContain('href="/masseur/dashboard"');
    expect(html).not.toMatch(/href="\/client\/login"/);
    expect(html).not.toMatch(/href="\/masseur\/login"/);
  });

  test("public Add a review targets client masseur with focus, not login", async ({
    request,
  }) => {
    const fixture = await ensureBookingFixture("publicProfile");
    const prisma = createE2EPrismaClient();
    try {
      await prisma.user.update({
        where: {
          email_portal: {
            email: fixture.masseurEmail,
            portal: "masseur",
          },
        },
        data: { publicProfileEnabled: true },
      });
    } finally {
      await prisma.$disconnect();
    }
    await revalidatePublicMasseurCard(request, fixture.masseurSlug);

    const path = `/masseur/${fixture.masseurSlug}`;
    const response = await request.get(path);
    expect(response.status()).toBe(200);
    const html = await response.text();
    const expected = `/client/masseur/${encodeURIComponent(fixture.masseurSlug)}?focus=new-review`;
    expect(html).toContain(`href="${expected}"`);
    expect(html).not.toContain("/client/login?next=");
  });

  test("signed-in client skips /client/login and lands on the dashboard", async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const fixture = await ensureBookingFixture("book");
    await signInAsClient(page, fixture.clientPhone, fixture.clientPassword);
    await page.goto("/client/login", { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/client\/dashboard/, { timeout: 30_000 });
  });

  test("signed-in masseur skips /masseur/login and lands on the dashboard", async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const fixture = await ensureBookingFixture("book");
    await signInAsMasseur(
      page,
      fixture.masseurEmail,
      fixture.masseurPassword,
    );
    await page.goto("/masseur/login", { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/masseur\/dashboard/, { timeout: 30_000 });
  });

  test("signed-in client honors safe ?next= on the login URL", async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const fixture = await ensureBookingFixture("book");
    await signInAsClient(page, fixture.clientPhone, fixture.clientPassword);
    await page.goto("/client/login?next=/client/notifications", {
      waitUntil: "domcontentloaded",
    });
    await expect(page).toHaveURL(/\/client\/notifications/, {
      timeout: 30_000,
    });
  });
});
