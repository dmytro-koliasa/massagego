import { expect, test, type Page } from "@playwright/test";
import { signInAsClient } from "./helpers/client-auth";
import { signInAsMasseur } from "./helpers/masseur-auth";
import { ensureBookingFixture } from "./helpers/ensure-booking-fixture";
import { createE2EPrismaClient } from "./helpers/prisma";
import { revalidatePublicMasseurCard } from "./helpers/revalidate-public-masseur";

/**
 * #235 — the public card /masseur/<slug>: who can open it, what it shows, and
 * that the phone and the address never reach the browser.
 */
test.describe.configure({ mode: "serial" });

const prisma = createE2EPrismaClient();

test.afterAll(async () => {
  await prisma.$disconnect();
});

async function setMasseur(email: string, data: Record<string, unknown>) {
  await prisma.user.update({
    where: { email_portal: { email, portal: "masseur" } },
    data,
  });
}

async function signInAfterRedirect(page: Page, phone: string, password: string) {
  // Like the sign-in helpers: wait for the auth session (CSRF) before submitting.
  const sessionReady = page.waitForResponse(
    (res) =>
      res.url().includes("/api/auth/client/session") && res.status() < 500,
  );
  await page.goto(page.url(), { waitUntil: "domcontentloaded" });
  await sessionReady;
  const loginTab = page.getByRole("tab", {
    name: /I am registered already|Я вже зареєстрований/i,
  });
  await expect(loginTab).toBeVisible({ timeout: 20_000 });
  for (let attempt = 0; attempt < 5; attempt += 1) {
    await loginTab.click();
    if ((await loginTab.getAttribute("aria-selected")) === "true") break;
    await page.waitForTimeout(250);
  }
  await expect(page.locator("form[data-hydrated='true']")).toBeVisible({
    timeout: 30_000,
  });
  const phoneInput = page.locator('input[type="tel"]').first();
  await phoneInput.fill("");
  await phoneInput.fill(phone);
  await page.locator('input[type="password"]').first().fill(password);
  await page.getByRole("button", { name: /Sign in|Увійти/i }).click();
}

test("a guest sees the card, never the phone or address, and can go on to book", async ({
  page,
  request,
}) => {
  test.setTimeout(120_000);
  const fixture = await ensureBookingFixture("publicProfile");
  await setMasseur(fixture.masseurEmail, { publicProfileEnabled: true });
  const path = `/masseur/${fixture.masseurSlug}`;
  await revalidatePublicMasseurCard(request, fixture.masseurSlug);

  await page.goto(path, { waitUntil: "domcontentloaded" });
  await expect(
    page.getByRole("heading", { level: 1, name: fixture.masseurName }),
  ).toBeVisible({ timeout: 20_000 });
  await expect(
    page.getByText(/You will see the phone after sign-in|Телефон ви побачите після входу/),
  ).toBeVisible();
  await expect(
    page.getByText(
      /You will see the address after sign-in|Адресу ви побачите після входу/,
    ),
  ).toBeVisible();
  await expect(
    page.getByText(
      /You will see free time after sign-in|Вільний час ви побачите після входу/,
    ),
  ).toBeVisible();
  await expect(
    page.getByText(/Sign-in is required to book|Для запису потрібен вхід/),
  ).toBeVisible();
  await expect(
    page
      .getByTestId("service-place-labels")
      .getByText(/Private office|Приватний кабінет/),
  ).toBeVisible();

  // The page has no `noindex` (the cabinet pages keep theirs).
  await expect(page.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(0);

  // Search and preview tags: Ukrainian, indexable, canonical, generated image.
  await expect(page).toHaveTitle(
    new RegExp("^" + fixture.masseurName + " — масажист, Київ \| MassageGo$"),
  );
  await expect(page.locator("link[rel=canonical]")).toHaveAttribute(
    "href",
    new RegExp(path + "$"),
  );
  await expect(page.locator("meta[property='og:image']")).toHaveAttribute(
    "content",
    new RegExp(path + "/preview$"),
  );
  await expect(page.locator("meta[property='og:locale']")).toHaveAttribute(
    "content",
    "uk_UA",
  );

  // The phone and the address are nowhere in what the server sent.
  const forbidden = [
    fixture.masseurPhone,
    fixture.masseurPhone.replace(/^\+38/, ""),
    fixture.masseurPhone.replace(/^\+/, ""),
    "1 E2E Street",
  ];
  const html = await (await page.request.get(path)).text();
  const flight = await (
    await page.request.get(path, { headers: { RSC: "1" } })
  ).text();
  for (const needle of forbidden) {
    expect(html, `HTML must not contain ${needle}`).not.toContain(needle);
    expect(flight, `RSC payload must not contain ${needle}`).not.toContain(needle);
  }

  // No photo: the link preview is the generated initials image, 1200x630.
  const preview = await page.request.get(`${path}/preview`);
  expect(preview.status()).toBe(200);
  expect(preview.headers()["content-type"]).toBe("image/png");
  const bytes = await preview.body();
  expect(bytes.readUInt32BE(16)).toBe(1200);
  expect(bytes.readUInt32BE(20)).toBe(630);

  // #280 — the booking link names the masseur and stays inside a phone width.
  await page.setViewportSize({ width: 390, height: 844 });
  const book = page.getByRole("link", {
    name: /^(Book a masseur|Записатися до масажиста)$/,
  });
  const availability = page.getByText(
    /^(Nearest:|Найближче:|No free time|Немає вільного часу)/,
  );
  await expect(book).toBeVisible();
  await expect(availability).toBeVisible();
  const availabilityText = (await availability.innerText()).trim();
  async function expectBookFits() {
    const box = await book.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(390);
    const labelBox = await availability.boundingBox();
    expect(labelBox).not.toBeNull();
    expect(labelBox!.x + labelBox!.width).toBeLessThanOrEqual(390);
  }
  await expectBookFits();
  // Theme toggle is in the burger drawer below `md` (#306).
  await page
    .getByRole("button", { name: /Open menu|Відкрити меню/ })
    .click();
  await page
    .getByRole("button", {
      name: /Switch to dark theme|Перейти на темну тему|Switch to light theme|Перейти на світлу тему/,
    })
    .click();
  // Escape: both the header burger and drawer close share "Close menu" when open.
  await page.keyboard.press("Escape");
  await expectBookFits();

  // Book: sign-in with `next`, then straight to this masseur's booking page.
  await book.click();
  await expect(page).toHaveURL(/\/client\/login\?next=/, { timeout: 20_000 });
  await signInAfterRedirect(page, fixture.clientPhone, fixture.clientPassword);
  await expect(page).toHaveURL(
    new RegExp(`/client/masseur/${fixture.masseurSlug}$`),
    { timeout: 30_000 },
  );
  await expect(
    page.getByRole("heading", {
      name: /^(Book a masseur|Записатися до масажиста)$/,
    }),
  ).toBeVisible();
  await expect(page.getByText(availabilityText, { exact: true })).toBeVisible();
  await expect(page.getByText("1 E2E Street")).toBeVisible();
  // Scope to the profile labels — the booking form also lists the same place
  // in a <select>, which makes a bare getByText() a strict-mode collision (#283).
  await expect(
    page
      .getByTestId("service-place-labels")
      .getByText(/Private office|Приватний кабінет/),
  ).toBeVisible();
  await expect(
    page.getByLabel(/Place of service|Місце сеансу/),
  ).toBeVisible();
});

test("public social icons stay locked without URLs; signed-in sees real links (#310)", async ({
  page,
  request,
}) => {
  test.setTimeout(120_000);
  const fixture = await ensureBookingFixture("publicProfile");
  const socialUrl = "https://instagram.com/e2e_public_profile_masseur";
  await setMasseur(fixture.masseurEmail, {
    publicProfileEnabled: true,
    socialLinks: JSON.stringify([
      { network: "instagram", url: socialUrl },
    ]),
  });
  const path = `/masseur/${fixture.masseurSlug}`;
  await revalidatePublicMasseurCard(request, fixture.masseurSlug);

  await page.goto(path, { waitUntil: "domcontentloaded" });
  await expect(
    page.getByRole("heading", { level: 1, name: fixture.masseurName }),
  ).toBeVisible({ timeout: 20_000 });
  await expect(
    page.getByText(/Available after sign-in|Доступні після входу/),
  ).toBeVisible();
  const lockedIcon = page.getByRole("button", { name: /Instagram/i });
  await expect(lockedIcon).toBeVisible();
  await expect(page.locator(`a[href="${socialUrl}"]`)).toHaveCount(0);

  const html = await (await page.request.get(path)).text();
  const flight = await (
    await page.request.get(path, { headers: { RSC: "1" } })
  ).text();
  expect(html).not.toContain(socialUrl);
  expect(flight).not.toContain(socialUrl);
  expect(html).not.toContain('href="https://instagram.com');
  expect(flight).not.toContain('href="https://instagram.com');

  await lockedIcon.click();
  await expect(
    page.getByText(
      /Social links are available after you sign in|посилання на соцмережі доступні після входу/i,
    ),
  ).toBeVisible({ timeout: 10_000 });

  await page.getByRole("link", {
    name: /^(Book a masseur|Записатися до масажиста)$/,
  }).click();
  await expect(page).toHaveURL(/\/client\/login\?next=/, { timeout: 20_000 });
  await signInAfterRedirect(page, fixture.clientPhone, fixture.clientPassword);
  await expect(page).toHaveURL(
    new RegExp(`/client/masseur/${fixture.masseurSlug}$`),
    { timeout: 30_000 },
  );
  const linked = page.locator(`a[href="${socialUrl}"]`);
  await expect(linked).toBeVisible();
  await expect(linked).toHaveAttribute("target", "_blank");
  await expect(linked).toHaveAttribute("rel", /noopener/);

  // Same client session on the public card: real links, not the locked toast.
  await page.goto(path, { waitUntil: "domcontentloaded" });
  const publicLinked = page.locator(`a[href="${socialUrl}"]`);
  await expect(publicLinked).toBeVisible({ timeout: 20_000 });
  await expect(publicLinked).toHaveAttribute("target", "_blank");
  await expect(page.getByRole("button", { name: /Instagram/i })).toHaveCount(0);
});

test("removing the last type hides a mixed profile until it is saved again (#368)", async ({ page, request }) => {
  test.setTimeout(180_000);
  const fixture = await ensureBookingFixture("profileTypes");
  const where = { email_portal: { email: fixture.masseurEmail, portal: "masseur" } };
  await setMasseur(fixture.masseurEmail, {
    publicProfileEnabled: true,
    servicePlaces: '["home_visit","private_office"]',
    homeVisitTravelNoteEn: "Call first",
    homeVisitTravelNoteUk: "Зателефонуйте",
  });
  const path = `/masseur/${fixture.masseurSlug}`;
  await revalidatePublicMasseurCard(request, fixture.masseurSlug);
  expect((await request.get(path)).status()).toBe(200);
  const booking = () => prisma.booking.findUniqueOrThrow({
    where: { id: fixture.bookingId },
    select: { status: true, slotStart: true, clientUserId: true, massageType: true },
  });
  const existing = await booking();
  expect(existing.status).toBe("confirmed");
  await signInAsMasseur(page, fixture.masseurEmail, fixture.masseurPassword);
  await page.goto("/masseur/dashboard?tab=profile");
  const classic = page.locator("#massage-types").getByRole("button", {
    name: /^(Classic|Класичний)$/,
  });
  const save = page.getByRole("button", { name: /Save changes|Зберегти зміни/ });
  await expect(classic).toHaveAttribute("aria-pressed", "true");
  await classic.click();
  for (const locale of ["uk", "en"] as const) {
    if ((await page.locator("html").getAttribute("lang")) !== locale) {
      await page.getByRole("group", { name: /Language|Мова/i })
        .getByRole("button", { name: locale === "uk" ? /^УКР$/i : /^ENG$/i }).click();
    }
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    const link = page.getByRole("link", {
      name: locale === "uk" ? "Вибрати види масажу" : "Choose massage types",
    });
    if (locale === "uk") await page.setViewportSize({ width: 390, height: 844 });
    await link.press("Enter");
    await expect(page.locator("#massage-types")).toBeFocused();
    await expect(page.locator("#massage-types")).toBeInViewport();
    if (locale === "uk") await page.setViewportSize({ width: 1280, height: 720 });
  }
  await save.click();
  await expect(page.getByText(/Your profile is hidden\./)).toBeVisible({ timeout: 20_000 });
  const gap = page.getByRole("link", { name: /at least one massage type/i });
  await expect(gap).toBeVisible();
  const stored = () => prisma.user.findUniqueOrThrow({
    where, select: { massageTypes: true, publicProfileEnabled: true },
  });
  expect(await stored()).toEqual({ massageTypes: "[]", publicProfileEnabled: true });
  expect(await booking()).toEqual(existing);
  expect((await request.get(path)).status()).toBe(404);
  const client = await page.context().newPage();
  await signInAsClient(client, fixture.clientPhone, fixture.clientPassword);
  expect((await client.request.get(`/client${path}`)).status()).toBe(404);
  await gap.click();
  await classic.click();
  await expect(gap).toBeVisible();
  await save.click();
  await expect(gap).toHaveCount(0);
  expect(await stored()).toEqual({ massageTypes: '["classic"]', publicProfileEnabled: true });
  expect(await booking()).toEqual(existing);
  expect((await request.get(path)).status()).toBe(200);
  expect((await client.request.get(`/client${path}`)).status()).toBe(200);
});

test("the card is a 404 when it must not be shown", async ({ page, request }) => {
  test.setTimeout(120_000);
  const fixture = await ensureBookingFixture("publicProfile");
  const path = `/masseur/${fixture.masseurSlug}`;

  async function expectNotFound() {
    await revalidatePublicMasseurCard(request, fixture.masseurSlug);
    const response = await page.goto(path, { waitUntil: "domcontentloaded" });
    expect(response?.status()).toBe(404);
    // The preview image of a page that is not shown is not shown either.
    expect((await page.request.get(`${path}/preview`)).status()).toBe(404);
  }

  // Off by default (the fixture resets it).
  await expectNotFound();

  await setMasseur(fixture.masseurEmail, { publicProfileEnabled: true });
  await revalidatePublicMasseurCard(request, fixture.masseurSlug);
  const shown = await page.goto(path, { waitUntil: "domcontentloaded" });
  expect(shown?.status()).toBe(200);
  // The sitemap lists it while it is shown and not after switching off.
  expect(await (await page.request.get("/sitemap.xml")).text()).toContain(path);

  // Incomplete profile: a private office with no street is not listed.
  const masseur = await prisma.user.findUniqueOrThrow({
    where: { email_portal: { email: fixture.masseurEmail, portal: "masseur" } },
    select: { id: true },
  });
  await prisma.masseurAddress.deleteMany({ where: { userId: masseur.id } });
  await expectNotFound();
  await prisma.masseurAddress.create({
    data: { userId: masseur.id, text: "1 E2E Street", sortOrder: 0 },
  });

  // Blocked by an administrator: gone at once.
  await setMasseur(fixture.masseurEmail, { blockedAt: new Date() });
  await expectNotFound();
  await setMasseur(fixture.masseurEmail, { blockedAt: null });

  // Switched off again.
  await setMasseur(fixture.masseurEmail, { publicProfileEnabled: false });
  await expectNotFound();
  expect(await (await page.request.get("/sitemap.xml")).text()).not.toContain(path);

  // The cabinet pages next to it still work and stay out of search.
  const login = await page.goto("/masseur/login", { waitUntil: "domcontentloaded" });
  expect(login?.status()).toBe(200);
  await expect(page.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(1);
});
