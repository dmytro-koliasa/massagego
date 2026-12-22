import { describe, expect, it } from "vitest";
import { buildIcs, buildVtimezone, escapeIcsText, foldIcsLine, hourRuns } from "@/lib/ics";

const stamp = new Date("2027-01-05T08:00:00.000Z");
const event = (start: string, end: string, extra: Partial<Parameters<typeof buildIcs>[0]["events"][number]> = {}) => ({
  uid: "group-1@massagego",
  start: new Date(start),
  end: new Date(end),
  summary: "Massage: Olena",
  description: "Classic · Private office · MassageGo",
  stamp,
  ...extra,
});

describe("calendar file (#385)", () => {
  it("escapes the characters that end a text value", () => {
    expect(escapeIcsText("a,b;c\\d\nnext")).toBe("a\\,b\\;c\\\\d\\nnext");
  });

  it("folds long lines at 75 octets without cutting a character", () => {
    const line = `SUMMARY:${"Масаж ".repeat(30)}`;
    const folded = foldIcsLine(line);
    const parts = folded.split("\r\n");
    expect(parts.length).toBeGreaterThan(1);
    for (const part of parts) expect(new TextEncoder().encode(part).length).toBeLessThanOrEqual(75);
    expect(parts.slice(1).every((part) => part.startsWith(" "))).toBe(true);
    expect(parts.map((part, i) => (i === 0 ? part : part.slice(1))).join("")).toBe(line);
  });

  it("writes local times with the masseur's zone and CRLF line ends", () => {
    const ics = buildIcs({ zone: "Europe/Kyiv", events: [event("2027-07-10T07:00:00.000Z", "2027-07-10T09:00:00.000Z")] });
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics.replace(/\r\n/g, "")).not.toMatch(/[\r\n]/);
    expect(ics).toContain("DTSTART;TZID=Europe/Kyiv:20270710T100000");
    expect(ics).toContain("DTEND;TZID=Europe/Kyiv:20270710T120000");
    expect(ics).toContain("UID:group-1@massagego");
    expect(ics).toContain("DTSTAMP:20270105T080000Z");
  });

  it("describes summer and winter offsets so daylight saving is right", () => {
    const lines = buildVtimezone("Europe/Kyiv", new Date("2027-07-10T07:00:00.000Z"), new Date("2027-07-10T09:00:00.000Z"));
    const text = lines.join("\n");
    expect(text).toContain("TZID:Europe/Kyiv");
    expect(text).toMatch(/BEGIN:DAYLIGHT[\s\S]*TZOFFSETFROM:\+0200\s+TZOFFSETTO:\+0300/);
    expect(text).toMatch(/BEGIN:STANDARD[\s\S]*TZOFFSETFROM:\+0300\s+TZOFFSETTO:\+0200/);
    // The spring change of 2027 is 28 March at 03:00 local time.
    expect(text).toContain("DTSTART:20270328T030000");
  });

  it("keeps the wall-clock time across the spring change", () => {
    const before = buildIcs({ zone: "Europe/Kyiv", events: [event("2027-03-27T10:00:00.000Z", "2027-03-27T11:00:00.000Z")] });
    const after = buildIcs({ zone: "Europe/Kyiv", events: [event("2027-03-28T10:00:00.000Z", "2027-03-28T11:00:00.000Z")] });
    expect(before).toContain("DTSTART;TZID=Europe/Kyiv:20270327T120000");
    expect(after).toContain("DTSTART;TZID=Europe/Kyiv:20270328T130000");
  });

  it("works for another zone and for two events in one file", () => {
    const ics = buildIcs({
      zone: "America/New_York",
      events: [
        event("2027-01-10T15:00:00.000Z", "2027-01-10T16:00:00.000Z"),
        event("2027-07-10T15:00:00.000Z", "2027-07-10T16:00:00.000Z", { uid: "group-2@massagego" }),
      ],
    });
    expect(ics).toContain("DTSTART;TZID=America/New_York:20270110T100000");
    expect(ics).toContain("DTSTART;TZID=America/New_York:20270710T110000");
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
  });

  it("carries no phone, address or note, only what the caller passed", () => {
    const ics = buildIcs({ zone: "Europe/Kyiv", events: [event("2027-07-10T07:00:00.000Z", "2027-07-10T08:00:00.000Z")] });
    expect(ics).not.toMatch(/\+\d{9,}/);
    expect(ics).not.toMatch(/PHONE|TEL/i);
    expect(ics).not.toMatch(/https?:/);
  });
});

describe("runs of hours", () => {
  const hour = (h: number) => new Date(Date.UTC(2027, 6, 10, h));
  it("merges adjacent hours and keeps gaps as separate events", () => {
    const runs = hourRuns([hour(12), hour(8), hour(9), hour(10)]);
    expect(runs.map((run) => [run.start.getUTCHours(), run.end.getUTCHours()])).toEqual([
      [8, 11],
      [12, 13],
    ]);
  });
});
