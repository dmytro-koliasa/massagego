import { expect, test } from "@playwright/test";

const kyiv = {
  id: "kyiv",
  placeId: "fixture-kyiv",
  countryCode: "UA",
  label: "Київ",
  detail: "Україна",
  nameUk: "Київ",
  nameEn: "Kyiv",
  lat: 50.45,
  lon: 30.52,
};

for (const { locale, theme, width, copy } of [
  { locale: "uk", theme: "dark", width: 390, copy: "Дані пошуку:" },
  { locale: "en", theme: "light", width: 1280, copy: "Search data:" },
]) {
  test(`city search credits OpenStreetMap in ${locale} on a ${theme} screen`, async ({ page, baseURL, context }) => {
    await page.setViewportSize({ width, height: 850 });
    await context.addCookies([
      { name: "serein-locale", value: locale, url: baseURL! },
      { name: "serein-theme", value: theme, url: baseURL! },
    ]);
    await page.addInitScript(({ locale, theme }) => {
      localStorage.setItem("serein-locale", locale);
      localStorage.setItem("serein-theme", theme);
    }, { locale, theme });

    const queries: string[] = [];
    await page.route("**/api/geocode/city?*", async route => {
      const query = new URL(route.request().url()).searchParams.get("q") ?? "";
      queries.push(query);
      if (query === "Error city") {
        await route.fulfill({ status: 502, json: { error: "test failure" } });
      } else {
        await route.fulfill({ json: { results: query === "Kyiv" ? [kyiv] : [] } });
      }
    });

    await page.goto("/client/login");
    const root = page.getByTestId("city-autocomplete");
    await expect(root).toHaveAttribute("data-hydrated", "true");
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    if (theme === "dark") await expect(page.locator("html")).toHaveClass(/\bdark\b/);
    else await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);
    const input = root.getByTestId("city-search-input");
    const search = root.getByTestId("city-search-button");
    const credit = root.getByRole("link", { name: "© OpenStreetMap" });
    const results = root.getByRole("listbox");
    await expect(credit).toBeVisible();
    await expect(credit).toHaveAttribute("href", "https://www.openstreetmap.org/copyright");
    await expect(root.getByText(copy, { exact: false })).toBeVisible();

    await input.pressSequentially("Kyiv");
    await expect(results).toHaveCount(0);
    expect(queries).toEqual([]);
    await input.press("Enter");
    await expect(results.getByRole("button", { name: /Київ/ })).toBeVisible();
    await credit.click({ trial: true });
    await search.focus();
    await page.keyboard.press("Tab");
    await expect(credit).toBeFocused();
    expect(await credit.evaluate(link => getComputedStyle(link).outlineWidth)).toBe("2px");
    await results.getByRole("button", { name: /Київ/ }).click();
    await expect(results).toHaveCount(0);
    await expect(credit).toBeVisible();

    for (const [query, message] of [
      ["Empty city", /No cities found|Міст не знайдено/],
      ["Error city", /Could not search cities|Не вдалося знайти міста/],
    ] as const) {
      await input.fill(query);
      await search.click();
      await expect(results.getByText(message)).toBeVisible();
      await expect(input).toHaveValue(query);
      await credit.click({ trial: true });
    }
    expect(queries).toEqual(["Kyiv", "Empty city", "Error city"]);
  });
}
