import { describe, expect, it } from "vitest";
import {
  defaultServicePlaceForMasseur,
  resolveBookingPlaceFields,
} from "@/lib/booking-place";

describe("booking place helpers (#283)", () => {
  it("defaults legacy place preferring non-home visit", () => {
    expect(
      defaultServicePlaceForMasseur('["home_visit","clinic"]'),
    ).toBe("clinic");
    expect(defaultServicePlaceForMasseur('["home_visit"]')).toBe("home_visit");
    expect(defaultServicePlaceForMasseur("[]")).toBe("private_office");
  });

  it("requires address only for home visit and checks masseur places", () => {
    const places = '["home_visit","private_office"]';
    expect(
      resolveBookingPlaceFields({
        servicePlace: "private_office",
        clientAddress: "ignored",
        masseurPlacesRaw: places,
      }),
    ).toEqual({
      ok: true,
      servicePlace: "private_office",
      clientAddress: null,
    });

    expect(
      resolveBookingPlaceFields({
        servicePlace: "home_visit",
        clientAddress: "  1 Main St  ",
        masseurPlacesRaw: places,
      }),
    ).toEqual({
      ok: true,
      servicePlace: "home_visit",
      clientAddress: "1 Main St",
    });

    expect(
      resolveBookingPlaceFields({
        servicePlace: "home_visit",
        clientAddress: "  ",
        masseurPlacesRaw: places,
      }),
    ).toEqual({ ok: false, error: "client_address_required" });

    expect(
      resolveBookingPlaceFields({
        servicePlace: "clinic",
        masseurPlacesRaw: places,
      }),
    ).toEqual({ ok: false, error: "invalid_service_place" });
  });
});
