"use client";

import { useLanguage } from "@/components/language-provider";
import { formatSlotDateTime } from "@/lib/calendar-time";

const ROW_BUTTON =
  "inline-flex min-h-11 items-center rounded-lg border border-surface-border px-3 text-sm font-medium text-foreground hover:bg-accent-soft/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

/** Hours the client has chosen, with a way to drop one or jump to its week. */
export function SelectedHoursList({
  starts,
  timeZone,
  lost,
  onRemove,
  onGoToWeek,
  onClear,
}: {
  /** Sorted hour starts. */
  starts: string[];
  timeZone: string;
  /** Hours that were just removed because they are no longer free. */
  lost: string[];
  onRemove: (start: string) => void;
  onGoToWeek: (start: string) => void;
  onClear: () => void;
}) {
  const { t, locale } = useLanguage();
  const label = (start: string) => formatSlotDateTime(start, locale, timeZone);
  if (starts.length === 0 && lost.length === 0) return null;

  return (
    <div className="mt-6 text-left" data-testid="selected-hours">
      {lost.length > 0 ? (
        <p
          role="status"
          data-testid="selected-hours-lost"
          className="mb-3 rounded-lg border border-accent/40 bg-accent-soft/40 px-4 py-3 text-sm text-foreground"
        >
          {t.bookingChosenLost.replace("{times}", lost.map(label).join("; "))}
        </p>
      ) : null}
      {starts.length > 0 ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p
              aria-live="polite"
              className="text-base font-medium text-accent"
              data-testid="selected-hours-count"
            >
              {t.bookingChosenCount.replace("{n}", String(starts.length))}
            </p>
            <button type="button" onClick={onClear} className={ROW_BUTTON}>
              {t.bookingChosenClearAll}
            </button>
          </div>
          <ul className="mt-3 space-y-2">
            {starts.map((start) => (
              <li
                key={start}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-surface-border px-3 py-2"
              >
                <span className="text-sm font-medium text-foreground">
                  {label(start)}
                </span>
                <span className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => onGoToWeek(start)}
                    aria-label={t.bookingChosenGoToWeekLabel.replace("{time}", label(start))}
                    className={ROW_BUTTON}
                  >
                    {t.bookingChosenGoToWeek}
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemove(start)}
                    aria-label={t.bookingChosenRemoveLabel.replace("{time}", label(start))}
                    className={ROW_BUTTON}
                  >
                    {t.bookingChosenRemove}
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  );
}
