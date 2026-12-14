import { afterEach, describe, expect, it, vi } from "vitest";
import { checkDashboardSave, type DashboardSaveSnapshot } from "@/lib/masseur-save-check";

const snapshot: DashboardSaveSnapshot = {
  profile: {
    city: { placeId: "kyiv", countryCode: "UA", nameEn: "Kyiv", nameUk: "Київ" },
    name: "Fixture", phone: "+380501234567", timezone: "Europe/Kyiv",
    servicePlaces: ["private_office"], addresses: ["Address"],
  },
  settings: { bookingLeadHours: 1, cancelCutoffHours: 24, reminderHours: 12 },
  changes: [
    { start: "2030-01-02T10:00:00.000Z", active: true },
    { start: "2030-01-02T11:00:00.000Z", active: false },
  ],
};
const user = {
  cityPlaceId: "kyiv", cityCountryCode: "UA", cityNameEn: "Kyiv", cityNameUk: "Київ",
  cityLat: null, cityLon: null, name: "Fixture", phone: "+380501234567",
  timezone: "Europe/Kyiv", servicePlaces: ["private_office"], addresses: ["Address"],
  ...snapshot.settings,
};

describe("checking an uncertain dashboard save", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("accepts only when profile, rules and every changed hour match", async () => {
    let present = true;
    const fetchMock = vi.fn(async () => Response.json({
      user, savedStarts: present ? [snapshot.changes[0].start] : [],
    }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await checkDashboardSave(snapshot)).toEqual(user);
    present = false;
    expect(await checkDashboardSave(snapshot)).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("does not treat a booked-only calendar event as an existing available hour", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ user, savedStarts: [] })));
    expect(await checkDashboardSave(snapshot)).toBeNull();
  });

  it("does not confirm when either profile or booking rules differ", async () => {
    const savedStarts = [snapshot.changes[0].start];
    const fetchMock = vi.fn(async () => Response.json({
      user: { ...user, name: "Different" }, savedStarts,
    }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await checkDashboardSave(snapshot)).toBeNull();
    fetchMock.mockResolvedValueOnce(Response.json({
      user: { ...user, bookingLeadHours: 2 }, savedStarts,
    }));
    expect(await checkDashboardSave(snapshot)).toBeNull();
  });
});
