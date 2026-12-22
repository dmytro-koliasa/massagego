import { describe, expect, it } from "vitest";
import { buildRebookHref, resolveRebookPreset } from "@/lib/rebook";

const offers = {
  massageTypes: ["classic", "thai", "custom:Hot stones"],
  servicePlaces: ["private_office", "home_visit"],
};

describe("buildRebookHref (#382)", () => {
  it("carries the earlier standard type and place only", () => {
    expect(
      buildRebookHref("/client/masseur/anna", {
        massageType: "thai",
        servicePlace: "home_visit",
      }),
    ).toBe("/client/masseur/anna?type=thai&place=home_visit");
  });

  it("leaves out a custom type, an unknown place and empty values", () => {
    expect(
      buildRebookHref("/client/masseur/anna", {
        massageType: "custom:Hot stones",
        servicePlace: "moon",
      }),
    ).toBe("/client/masseur/anna");
    expect(
      buildRebookHref("/client/masseur/anna", { massageType: null, servicePlace: "clinic" }),
    ).toBe("/client/masseur/anna?place=clinic");
  });
});

describe("resolveRebookPreset (#382)", () => {
  it("keeps what is offered and reports nothing dropped", () => {
    expect(resolveRebookPreset({ type: "thai", place: "home_visit" }, offers)).toEqual({
      massageType: "thai",
      servicePlace: "home_visit",
      typeDropped: false,
      placeDropped: false,
    });
  });

  it("drops a type or place that is no longer offered and says so", () => {
    expect(resolveRebookPreset({ type: "sports", place: "clinic" }, offers)).toEqual({
      massageType: "",
      servicePlace: "",
      typeDropped: true,
      placeDropped: true,
    });
  });

  it("reports nothing when the link carried nothing", () => {
    expect(resolveRebookPreset({}, offers)).toEqual({
      massageType: "",
      servicePlace: "",
      typeDropped: false,
      placeDropped: false,
    });
  });

  it("ignores lists, odd values and a custom type", () => {
    const preset = resolveRebookPreset(
      { type: ["thai", "classic"], place: "x".repeat(200) },
      offers,
    );
    expect(preset.massageType).toBe("thai");
    expect(preset.servicePlace).toBe("");
    expect(resolveRebookPreset({ type: "custom:Hot stones" }, offers).massageType).toBe("");
  });
});
