"use client";

import { MasseurAvailabilityCalendarForClient } from "@/components/masseur-availability-calendar-for-client";
import { useLanguage } from "@/components/language-provider";
import { SectionCard } from "@/components/section-card";
import { SectionTitle } from "@/components/section-title";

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
    <SectionCard className={`mt-8${className ? ` ${className}` : ""}`}>
      <div className="mb-4 text-left">
        <SectionTitle>{t.bookingSelectSlot}</SectionTitle>
        <p className="mt-1 text-sm text-muted">{t.bookingSelectSlotSupport}</p>
      </div>

      <MasseurAvailabilityCalendarForClient
        masseurId={masseurId}
        selectedStarts={selectedStarts}
        onChangeSelected={onChangeSelected}
        refreshKey={refreshKey}
        onRulesLoaded={onRulesLoaded}
      />
    </SectionCard>
  );
}
