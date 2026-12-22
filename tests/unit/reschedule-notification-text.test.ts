import { describe, expect, it } from "vitest";
import { renderInAppNotification, renderNotificationEmail } from "@/lib/notifications/templates";
import type { NotificationPayload } from "@/lib/notifications/types";

const payload: NotificationPayload = {
  locale: "en",
  slotStartIso: "2027-02-10T12:00:00.000Z",
  timeZone: "Europe/Kyiv",
  timeZoneLabel: "UTC+2",
  massageType: "classic",
  otherPartyName: "Olena",
  appPath: "/client/sessions/x",
  rescheduledFromIso: "2027-02-08T09:00:00.000Z",
  hourCount: 2,
};

describe("moved session notices (#387)", () => {
  it("tell the masseur the old and the new time in one message", () => {
    const mail = renderNotificationEmail("booking_created", payload, "https://app.test");
    expect(mail.subject).toBe("Booking rescheduled");
    expect(mail.text).toContain("Was: 08 Feb 2027, 11:00 (UTC+2)");
    expect(mail.text).toContain("Now: 10 Feb 2027, 14:00 (UTC+2)");
    expect(mail.text).toContain("Hours in a row: 2");
    expect(mail.subject).not.toBe("New booking");
  });

  it("tell the client in Ukrainian", () => {
    const item = renderInAppNotification("booking_confirmed", { ...payload, locale: "uk", hourCount: 1 });
    expect(item.title).toBe("Сеанс перенесено");
    expect(item.body).toContain("Було:");
    expect(item.body).toContain("Стало:");
    expect(item.body).not.toContain("поспіль");
  });

  it("leave an ordinary booking notice unchanged", () => {
    const plain = { ...payload, rescheduledFromIso: undefined, hourCount: undefined };
    expect(renderNotificationEmail("booking_created", plain, "https://app.test").subject).toBe("New booking");
    expect(renderNotificationEmail("booking_confirmed", plain, "https://app.test").text).not.toContain("Was:");
  });
});
