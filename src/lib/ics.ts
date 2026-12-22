import { DateTime } from "luxon";
import { SLOT_MS } from "@/lib/booking-constants";

const CRLF = "\r\n";

export type IcsEvent = {
  uid: string;
  start: Date;
  end: Date;
  summary: string;
  description: string;
  /** Last change of the booking: becomes DTSTAMP and drives SEQUENCE. */
  stamp: Date;
};

/** Escape a TEXT value (RFC 5545 section 3.3.11). */
export function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n|\r|\n/g, "\\n");
}

/** Fold a content line at 75 octets without splitting a UTF-8 character. */
export function foldIcsLine(line: string): string {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let current = "";
  let size = 0;
  let limit = 75;
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    if (size + bytes > limit) {
      parts.push(current);
      current = "";
      size = 0;
      limit = 74; // continuation lines start with one space
    }
    current += char;
    size += bytes;
  }
  parts.push(current);
  return parts.join(`${CRLF} `);
}

function utc(date: Date): string {
  return DateTime.fromJSDate(date, { zone: "utc" }).toFormat("yyyyMMdd'T'HHmmss'Z'");
}

function local(date: Date, zone: string): string {
  return DateTime.fromJSDate(date, { zone }).toFormat("yyyyMMdd'T'HHmmss");
}

function offsetText(minutes: number): string {
  const sign = minutes < 0 ? "-" : "+";
  const abs = Math.abs(minutes);
  return `${sign}${String(Math.floor(abs / 60)).padStart(2, "0")}${String(abs % 60).padStart(2, "0")}`;
}

/**
 * VTIMEZONE with the offsets in force around the events, written as one-off
 * observances so no recurrence rule has to be guessed. Calendars read the
 * offset in force at each event from it, so daylight saving is right.
 */
export function buildVtimezone(zone: string, from: Date, to: Date): string[] {
  const begin = DateTime.fromJSDate(from, { zone }).minus({ days: 400 });
  const stop = DateTime.fromJSDate(to, { zone }).plus({ days: 400 });
  const rows: { at: DateTime; before: number; after: number }[] = [];
  let cursor = begin.startOf("day");
  let previous = cursor.offset;
  while (cursor < stop) {
    const next = cursor.plus({ days: 1 });
    if (next.offset !== previous) {
      // The change happened inside this day: find the hour.
      let probe = cursor;
      while (probe.offset === previous && probe < next) probe = probe.plus({ minutes: 30 });
      rows.push({ at: probe, before: previous, after: probe.offset });
      previous = probe.offset;
    }
    cursor = next;
  }
  const lines = ["BEGIN:VTIMEZONE", `TZID:${zone}`];
  const first = begin.offset;
  lines.push(
    "BEGIN:STANDARD",
    "DTSTART:19700101T000000",
    `TZOFFSETFROM:${offsetText(first)}`,
    `TZOFFSETTO:${offsetText(first)}`,
    "END:STANDARD",
  );
  for (const row of rows) {
    const daylight = row.after > row.before;
    const kind = daylight ? "DAYLIGHT" : "STANDARD";
    lines.push(
      `BEGIN:${kind}`,
      // Local wall-clock time just before the change, expressed in the offset before it.
      `DTSTART:${DateTime.fromMillis(row.at.toMillis() + row.before * 60_000, { zone: "utc" }).toFormat("yyyyMMdd'T'HHmmss")}`,
      `TZOFFSETFROM:${offsetText(row.before)}`,
      `TZOFFSETTO:${offsetText(row.after)}`,
      `END:${kind}`,
    );
  }
  lines.push("END:VTIMEZONE");
  return lines;
}

/** A complete .ics file: CRLF line ends, folded lines, local times with TZID. */
export function buildIcs(input: { zone: string; events: IcsEvent[] }): string {
  const { zone, events } = input;
  const starts = events.map((event) => event.start.getTime());
  const ends = events.map((event) => event.end.getTime());
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//MassageGo//Session//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    ...buildVtimezone(zone, new Date(Math.min(...starts)), new Date(Math.max(...ends))),
  ];
  for (const event of events) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${event.uid}`,
      `DTSTAMP:${utc(event.stamp)}`,
      `SEQUENCE:${Math.floor(event.stamp.getTime() / 1000)}`,
      `DTSTART;TZID=${zone}:${local(event.start, zone)}`,
      `DTEND;TZID=${zone}:${local(event.end, zone)}`,
      `SUMMARY:${escapeIcsText(event.summary)}`,
      `DESCRIPTION:${escapeIcsText(event.description)}`,
      "TRANSP:OPAQUE",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.map(foldIcsLine).join(CRLF) + CRLF;
}

/** Adjacent hours merged into runs; each run becomes one calendar event. */
export function hourRuns(starts: Date[]): { start: Date; end: Date }[] {
  const sorted = [...starts].sort((a, b) => a.getTime() - b.getTime());
  const runs: { start: Date; end: Date }[] = [];
  for (const start of sorted) {
    const last = runs[runs.length - 1];
    if (last && last.end.getTime() === start.getTime()) {
      last.end = new Date(start.getTime() + SLOT_MS);
    } else {
      runs.push({ start, end: new Date(start.getTime() + SLOT_MS) });
    }
  }
  return runs;
}
