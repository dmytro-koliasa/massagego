/**
 * #264 — labels of the phone input: the country list name is translated and
 * Ukrainian country names come from the library locale file.
 */
import { describe, expect, it } from "vitest";
import { phoneInputLabels } from "@/lib/phone-input-labels";

describe("phoneInputLabels (#264)", () => {
  it("names only the country list in English, so the library keeps its English countries", () => {
    expect(phoneInputLabels("en", "Phone number country")).toEqual({
      country: "Phone number country",
    });
  });

  it("adds Ukrainian country names", () => {
    const labels = phoneInputLabels("uk", "Країна номера телефону");
    expect(labels.country).toBe("Країна номера телефону");
    expect(labels.UA).toBe("Україна");
    expect(labels.PL).toBe("Польща");
    expect(labels.HK).toBeTruthy();
  });

  it("returns the same object for the same input", () => {
    expect(phoneInputLabels("uk", "x")).toBe(phoneInputLabels("uk", "x"));
  });
});
