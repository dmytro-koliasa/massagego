import { expect, type Page } from "@playwright/test";

async function waitForMasseurSession(page: Page) {
  const sessionReady = page.waitForResponse(
    (res) =>
      res.url().includes("/api/auth/masseur/session") && res.status() < 500,
  );
  await page.goto("/masseur/login", { waitUntil: "domcontentloaded" });
  await sessionReady;
}

export async function signInAsMasseur(
  page: Page,
  email: string,
  password: string,
  options?: { skipChrome?: boolean },
) {
  await waitForMasseurSession(page);

  const loginTab = page.getByRole("tab", {
    name: /I am registered already|Я вже зареєстрований/i,
  });
  if ((await loginTab.getAttribute("aria-selected")) !== "true") {
    await loginTab.click();
  }

  await expect(
    page.getByRole("button", { name: /Sign in|Увійти/i }),
  ).toBeVisible();
  // The login form is a real GET/POST form in the server HTML. Clicking Sign in
  // before hydration submits it natively (credentials end up in the URL).
  await expect(page.locator("form[data-hydrated='true']")).toBeVisible({
    timeout: 30_000,
  });

  await page.locator('input[type="email"]').first().fill(email);
  await page.locator('input[type="password"]').first().fill(password);
  await page.getByRole("button", { name: /Sign in|Увійти/i }).click();

  // SiteHeader hides Sign out on portal login routes (#161). Wait until auth
  // navigation leaves /masseur/login, then assert session chrome (#216).
  await expect(page).toHaveURL(/\/masseur(?!\/login)/, { timeout: 30_000 });
  if (options?.skipChrome) return;
  await expect(
    page.getByRole("button", { name: /Account menu|Меню акаунта/ }),
  ).toBeVisible({ timeout: 15_000 });
  await page.goto("/masseur/dashboard", { waitUntil: "domcontentloaded" });
  await expect(page).toHaveURL(/\/masseur\/dashboard\/?$/, { timeout: 30_000 });
  // The dashboard HTML is server-rendered from the cookie. Account chrome waits
  // on the client session fetch, which lags while `next dev` compiles the route.
  await expect(
    page.getByRole("button", { name: /Account menu|Меню акаунта/ }),
  ).toBeVisible({ timeout: 30_000 });
}
