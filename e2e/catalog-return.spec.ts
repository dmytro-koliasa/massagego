import { expect, test } from "@playwright/test";
import { signInAsClient } from "./helpers/client-auth";
import { ensureBookingFixture } from "./helpers/ensure-booking-fixture";

// #391, second part: the profile remembers the catalog state and the card it was opened from.
for (const view of ["grid", "table"] as const) {
  test(`profile back link returns to the same card (#391, ${view})`, async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const fixture = await ensureBookingFixture("book");
    await signInAsClient(page, fixture.clientPhone, fixture.clientPassword);

    const start = `/client/dashboard?city=all${view === "table" ? "&view=table" : ""}`;
    await page.goto(start, { waitUntil: "domcontentloaded" });
    const links = page.locator('a[href^="/client/masseur/"]');
    await expect(links.first()).toBeVisible({ timeout: 20_000 });

    // The card link carries the catalog state as it is now.
    const href = (await links.first().getAttribute("href")) ?? "";
    expect(href).toContain("city=all");
    if (view === "table") expect(href).toContain("view=table");
    await links.first().click();
    await expect(page).toHaveURL(/\/client\/masseur\//);

    // Back link rebuilds the catalog and names the card.
    const back = page.getByRole("link", { name: /Back to masseurs|До списку масажистів/ }).first();
    const backHref = (await back.getAttribute("href")) ?? "";
    expect(backHref).toContain("city=all");
    expect(backHref).toContain("card=");
    if (view === "table") expect(backHref).toContain("view=table");
    await back.click();

    await expect(page).toHaveURL(/\/client\/dashboard\?city=all/);
    // The helper parameters leave the address once used.
    await expect(page).not.toHaveURL(/card=|focus=/);
    await expect(page.locator("[data-catalog-card]").first()).toBeInViewport();
  });
}

test("unknown parameters on the profile never reach the catalog (#391)", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const fixture = await ensureBookingFixture("book");
  await signInAsClient(page, fixture.clientPhone, fixture.clientPassword);
  await page.goto("/client/dashboard?city=all", { waitUntil: "domcontentloaded" });
  const link = page.locator('a[href^="/client/masseur/"]').first();
  await expect(link).toBeVisible({ timeout: 20_000 });
  const base = ((await link.getAttribute("href")) ?? "").split("?")[0];
  await page.goto(`${base}?city=all&evil=1&types=nope&page=-3`, {
    waitUntil: "domcontentloaded",
  });
  const backHref =
    (await page.getByRole("link", { name: /Back to masseurs|До списку масажистів/ }).first().getAttribute("href")) ?? "";
  expect(backHref).toContain("city=all");
  expect(backHref).not.toContain("evil");
  expect(backHref).not.toContain("types=");
  expect(backHref).not.toContain("page=");
});
