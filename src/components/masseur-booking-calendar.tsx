"use client";

import { MasseurAvailabilityCalendarForClient } from "@/components/masseur-availability-calendar-for-client";
import { useLanguage } from "@/components/language-provider";

type MasseurBookingCalendarProps = {
  masseurId: string;
  selectedStarts: string[];
  onChangeSelected: (starts: string[]) => void;
  refreshKey?: number;
  onRulesLoaded?: (rules: {
    cancelCutoffHours: number;
    masseurPhone: string | null;
  }) => void;
  className?: string;
};

/** Slot-picker card for the signed-in client masseur page. */
export function MasseurBookingCalendar({
  masseurId,
  selectedStarts,
  onChangeSelected,
  refreshKey = 0,
  onRulesLoaded,
  className = "",
}: MasseurBookingCalendarProps) {
  const { t } = useLanguage();

  return (
    <section
      className={`mt-8 rounded-2xl border border-surface-border bg-surface p-4 sm:p-6${className ? ` ${className}` : ""}`}
    >
      <div className="mb-4 text-left">
        <h2 className="text-xl font-bold tracking-[-0.02em] text-foreground">
          {t.bookingSelectSlot}
        </h2>
        <p className="mt-1 text-sm text-muted">{t.bookingSelectSlotSupport}</p>
      </div>

      <MasseurAvailabilityCalendarForClient
        masseurId={masseurId}
        selectedStarts={selectedStarts}
        onChangeSelected={onChangeSelected}
        refreshKey={refreshKey}
        onRulesLoaded={onRulesLoaded}
      />
    </section>
  );
}
