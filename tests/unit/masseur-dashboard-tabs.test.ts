import { describe, expect, it } from "vitest";
import { dashboardTabFor, dashboardTabHref } from "@/lib/masseur-dashboard-tabs";

describe("dashboardTabFor", () => {
  it.each([
    ["", "", "today"],
    ["?tab=schedule", "", "schedule"],
    ["?tab=profile", "", "profile"],
    ["?tab=unknown", "", "today"],
    ["?slot=2026-12-21T10%3A00%3A00.000Z", "", "schedule"],
    ["", "#bulk-cancel", "schedule"],
    ["", "#masseur-availability", "schedule"],
    ["", "#reviews", "profile"],
    ["", "#complaints", "profile"],
    ["", "#massage-types", "profile"],
    // A link to an element wins over the tab the page happens to be on.
    ["?tab=profile", "#masseur-availability", "schedule"],
    // Shown on every tab, so it does not move the reader.
    ["?tab=profile", "#email-verification", "profile"],
  ])("%s %s -> %s", (search, hash, tab) => {
    expect(dashboardTabFor(search, hash)).toBe(tab);
  });

  it("leaves today out of the address", () => {
    expect(dashboardTabHref("/masseur/dashboard", "today")).toBe("/masseur/dashboard");
    expect(dashboardTabHref("/masseur/dashboard", "profile")).toBe("/masseur/dashboard?tab=profile");
  });
});
