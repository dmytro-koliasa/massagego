"use client";

import { FormEvent, useCallback, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { BookingResult, type BookingResultState } from "@/components/booking-result";
import { confirmedResult, type BookingAttempt, type Confirmation } from "@/lib/booking-confirmation";
import { toast } from "sonner";
import type { RebookPreset } from "@/lib/rebook";
import { BackNavLink } from "@/components/back-nav-link";
import { FavoriteButton, useFavorites } from "@/components/favorite-button";
import { Button } from "@/components/form/button";
import { FieldLabel } from "@/components/form/field-label";
import { Input } from "@/components/form/input";
import { Select } from "@/components/form/select";
import { Textarea } from "@/components/form/textarea";
import { MasseurAvailabilityCalendarForClient } from "@/components/masseur-availability-calendar-for-client";
import { CommunicationLanguageList } from "@/components/communication-language-list";
import type { CommunicationLanguageValue } from "@/lib/communication-languages";
import { MasseurInfo } from "@/components/masseur-info";
import { SocialLinksRow } from "@/components/social-links-row";
import type { SocialLink } from "@/lib/social-links";
import { MasseurMassageTypes } from "@/components/masseur-massage-types";
import {
  DEFAULT_CANCEL_CUTOFF_HOURS,
  DEFAULT_MASSEUR_TIME_ZONE,
} from "@/lib/booking-constants";
import { SelectedHoursList } from "@/components/selected-hours-list";
import { sortHourStarts } from "@/lib/selected-hours";
import { findLostHours } from "@/lib/selected-hours-check";
import { isNonCancellableAtBookingTime } from "@/lib/client-booking-rules";
import {
  hasConsecutiveHourRun,
  parseHomeVisitMinHours,
  type HomeVisitMinHours,
} from "@/lib/home-visit-rules";
import {
  hasConsecutiveHourPair,
  showPersistentThaiHint,
  THAI_MASSAGE_TYPE,
} from "@/lib/thai-hints";
import {
  ADDRESS_MAX,
  bookingCreateSchema,
  NOTE_MAX,
  zodErrorCode,
} from "@/lib/validation";
import { useLanguage } from "@/components/language-provider";
import {
  getMassageTypeLabel,
  type MassageTypeValue,
} from "@/lib/massage-types";
import { CLIENT_MASSEURS_FOCUS_ID } from "@/lib/catalog-url";
import { mainContentProps } from "@/lib/main-content";
import { NearestFreeTime } from "@/components/nearest-free-time";
import { ClientReviewSection } from "@/components/reviews/review-section";
import type { ReviewListDto } from "@/lib/reviews/types";
import { SectionCard } from "@/components/section-card";
import { SectionTitle } from "@/components/section-title";
import { FreeTimeSubscribeCard } from "@/components/free-time-subscribe-card";
import { servicePlaceLabel } from "@/components/service-place-labels";
import type { ProfessionLabelId } from "@/lib/profession-labels";
import type { ServicePlaceId } from "@/lib/service-places";

type MasseurProfile = {
  id: string;
  name: string | null;
  image: string | null;
  descriptionEn: string | null;
  descriptionUk: string | null;
  city: string | null;
  cityNameEn?: string | null;
  cityNameUk?: string | null;
  yearsOfExperience?: number | null;
  acceptsChildren?: boolean;
  addresses: string[];
  servicePlaces: ServicePlaceId[];
  professionLabels: ProfessionLabelId[];
  /** Shown to signed-in clients on listed profiles (BR-004, #134); never on the public page (#235). */
  phone: string | null;
  massageTypes: MassageTypeValue[];
  homeVisitMinHours?: number;
  homeVisitTravelNoteEn?: string | null;
  homeVisitTravelNoteUk?: string | null;
  /** Real links for signed-in clients (#310). */
  communicationLanguages: CommunicationLanguageValue[];
  socialLinks?: SocialLink[];
  galleryImages: {
    id: string;
    url: string;
    width: number;
    height: number;
  }[];
};

type NearestAvailability = {
  hasFreeTime: boolean;
  labels: { en: string; uk: string };
};

type ClientBookingProfile = {
  name: string | null;
  phone: string | null;
};

export function MasseurBookingView({
  masseur,
  listed = true,
  clientProfile,
  availability,
  homeVisitAvailability = null,
  reviews,
  canWrite = false,
  gallery = null,
  backHref,
  favorite = false,
  preset,
  initialWeek = null,
  weekTaken = false,
}: {
  /** Week to open, from a free-time notice (#386); already validated on the server. */
  initialWeek?: string | null;
  /** The notified time is gone: show a neutral line (#386). */
  weekTaken?: boolean;
  masseur: MasseurProfile;
  /** Back to the catalog with its filters and the card this profile was opened from (#391). */
  backHref?: string;
  /** The signed-in client saved this masseur (#381); read on the server. */
  favorite?: boolean;
  /** Earlier massage type and place from "Book again" (#382), already checked on the server. */
  preset?: RebookPreset;
  listed?: boolean;
  clientProfile?: ClientBookingProfile;
  availability: NearestAvailability;
  homeVisitAvailability?: NearestAvailability | null;
  reviews: ReviewListDto;
  canWrite?: boolean;
  /** Server-rendered read-only gallery (passed from the page as a Server Component). */
  gallery?: ReactNode;
}) {
  const { t, locale } = useLanguage();
  const router = useRouter();
  const favorites = useFavorites();
  const accountName = clientProfile?.name?.trim() || "";
  const accountPhone = clientProfile?.phone?.trim() || "";
  const profileComplete = Boolean(accountName && accountPhone);
  const bookingEnabled = listed && profileComplete;
  const [massageType, setMassageType] = useState(preset?.massageType ?? "");
  const [servicePlace, setServicePlace] = useState<ServicePlaceId | "">(
    (preset?.servicePlace as ServicePlaceId | undefined) ||
      (masseur.servicePlaces.length === 1 ? masseur.servicePlaces[0] : ""),
  );
  const [clientAddress, setClientAddress] = useState("");
  const [selectedSlotStarts, setSelectedSlotStarts] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);
  const [calendarRefreshKey, setCalendarRefreshKey] = useState(0);
  const [calendarZone, setCalendarZone] = useState<string>(DEFAULT_MASSEUR_TIME_ZONE);
  const [jumpTo, setJumpTo] = useState<{ start: string; nonce: number } | null>(
    initialWeek ? { start: initialWeek, nonce: 1 } : null,
  );
  const [lostStarts, setLostStarts] = useState<string[]>([]);
  const [result, setResult] = useState<BookingResultState | null>(null);
  const showConfirmation = useCallback((booking: Confirmation) => {
    setResult({ status: "confirmed", booking });
    setMassageType("");
    setSelectedSlotStarts([]);
    setNote("");
    setCalendarRefreshKey(key => key + 1);
    if (booking.groupId) router.push(`/client/booking-results/${encodeURIComponent(booking.groupId)}`);
  }, [router]);
  const [cancelCutoffHours, setCancelCutoffHours] = useState<number>(
    DEFAULT_CANCEL_CUTOFF_HOURS,
  );

  const hasMassageTypes = masseur.massageTypes.length > 0;
  const hasServicePlaces = masseur.servicePlaces.length > 0;
  const homeVisitSelected = servicePlace === "home_visit";
  // The earlier choice is gone from the masseur's offer: say so until another is chosen.
  const presetNotice =
    (preset?.typeDropped && !massageType) || (preset?.placeDropped && !servicePlace);
  const homeVisitMinHours: HomeVisitMinHours = parseHomeVisitMinHours(
    masseur.homeVisitMinHours,
  );
  const homeVisitTravelNote =
    (locale === "uk"
      ? masseur.homeVisitTravelNoteUk
      : masseur.homeVisitTravelNoteEn
    )?.trim() ||
    (locale === "uk"
      ? masseur.homeVisitTravelNoteEn
      : masseur.homeVisitTravelNoteUk
    )?.trim() ||
    "";
  const plaque =
    homeVisitSelected && homeVisitAvailability
      ? homeVisitAvailability
      : availability;

  const showNonCancellableNotice = useMemo(() => {
    if (selectedSlotStarts.length === 0) return false;
    const now = new Date();
    return selectedSlotStarts.some((start) =>
      isNonCancellableAtBookingTime(new Date(start), cancelCutoffHours, now),
    );
  }, [selectedSlotStarts, cancelCutoffHours]);

  function handleMassageTypeChange(next: string) {
    setMassageType(next);
    if (next === THAI_MASSAGE_TYPE) {
      showPersistentThaiHint(t.bookingThaiMultiSlotHint);
    }
  }

  const sortedSelected = useMemo(
    () => sortHourStarts(selectedSlotStarts),
    [selectedSlotStarts],
  );

  /** After a refused booking: keep only the chosen hours that are still free and name the rest. */
  async function dropUnavailableHours(chosen: string[]) {
    setCalendarRefreshKey((key) => key + 1);
    // When the answer cannot be read the refreshed calendar still shows what is free.
    const checked = await findLostHours(masseur.id, chosen);
    if (!checked || checked.lost.length === 0) return;
    setSelectedSlotStarts(checked.kept);
    setLostStarts(checked.lost);
  }

  function removeHour(start: string) {
    setSelectedSlotStarts((current) => current.filter((item) => item !== start));
    setLostStarts([]);
  }

  function handleSelectedSlotsChange(next: string[]) {
    if (pending || result?.status === "unknown") return;
    if (next.length > selectedSlotStarts.length) setLostStarts([]);
    if (result && next.length) setResult(null);
    const previous = selectedSlotStarts;
    setSelectedSlotStarts(next);
    if (massageType !== THAI_MASSAGE_TYPE) return;
    // Slot-selection hint only when the selection grew and still has no pair.
    if (next.length <= previous.length) return;
    if (hasConsecutiveHourPair(next)) return;
    showPersistentThaiHint(t.bookingThaiMultiSlotHint);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || result) return;
    if (!listed) {
      toast.error(t.masseurProfileNotReady);
      return;
    }
    if (!profileComplete) {
      toast.error(t.bookingProfileIncomplete);
      return;
    }
    setPending(true);
    setLostStarts([]);

    const parsed = bookingCreateSchema.safeParse({
      masseurId: masseur.id,
      massageType: hasMassageTypes ? massageType : undefined,
      slotStarts: selectedSlotStarts,
      servicePlace,
      clientAddress: homeVisitSelected ? clientAddress : undefined,
      note,
    });

    if (!parsed.success) {
      const code = zodErrorCode(parsed.error);
      if (code === "invalid_slot" || parsed.error.issues.some((i) => i.path[0] === "slotStarts")) {
        toast.error(t.bookingSlotRequired);
      } else if (
        code === "invalid_massage_type" ||
        parsed.error.issues.some((i) => i.path[0] === "massageType")
      ) {
        toast.error(t.bookingMassageTypeRequired);
      } else if (
        code === "client_address_required" ||
        parsed.error.issues.some((i) => i.path[0] === "clientAddress")
      ) {
        toast.error(t.bookingClientAddressRequired);
      } else if (parsed.error.issues.some((i) => i.path[0] === "servicePlace")) {
        toast.error(t.bookingServicePlaceRequired);
      } else {
        toast.error(t.bookingMissingFields);
      }
      setPending(false);
      return;
    }

    if (
      (hasMassageTypes || homeVisitSelected) &&
      !parsed.data.massageType
    ) {
      toast.error(t.bookingMassageTypeRequired);
      setPending(false);
      return;
    }

    if (
      homeVisitSelected &&
      !hasConsecutiveHourRun(parsed.data.slotStarts, homeVisitMinHours)
    ) {
      toast.error(
        t.bookingHomeVisitMinHoursError.replace(
          "{n}",
          String(homeVisitMinHours),
        ),
      );
      setPending(false);
      return;
    }

    const attempt: BookingAttempt = {
      masseurId: parsed.data.masseurId,
      servicePlace: parsed.data.servicePlace,
      clientAddress: parsed.data.clientAddress,
      massageType: parsed.data.massageType,
      slotStarts: parsed.data.slotStarts,
    };
    try {
      const response = await fetch("/api/bookings", {
        method: "POST",
        signal: AbortSignal.timeout(30_000),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...attempt, note: parsed.data.note }),
      });

      if (response.status >= 500 || response.status === 408) {
        setResult({ status: "unknown", booking: attempt });
        return;
      }
      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as {
          error?: string;
          message?: string;
        };
        if (response.status === 429 || data.error === "rate_limited") {
          toast.error(data.message || t.authRateLimited.replace("{n}", "1"));
        } else if (data.error === "missing_fields") {
          toast.error(t.bookingMissingFields);
        } else if (data.error === "client_address_required") {
          toast.error(t.bookingClientAddressRequired);
        } else if (data.error === "invalid_service_place") {
          toast.error(t.bookingServicePlaceRequired);
        } else if (data.error === "CLIENT_PROFILE_INCOMPLETE") {
          toast.error(t.bookingProfileIncomplete);
        } else if (data.error === "MASSEUR_NOT_READY") {
          toast.error(t.masseurProfileNotReady);
        } else if (
          data.error === "invalid_massage_type" ||
          data.error === "massage_type_required"
        ) {
          toast.error(t.bookingMassageTypeRequired);
        } else if (data.error === "HOME_VISIT_MIN_HOURS") {
          toast.error(
            t.bookingHomeVisitMinHoursError.replace(
              "{n}",
              String(homeVisitMinHours),
            ),
          );
        } else if (data.error === "unauthorized" || data.error === "forbidden") {
          toast.error(t.bookingUnauthorized);
        } else if (data.error === "slot_unavailable") {
          toast.error(t.bookingSlotUnavailable);
          void dropUnavailableHours(attempt.slotStarts);
        } else if (data.error === "slot_taken") {
          toast.error(t.bookingSlotTaken);
          void dropUnavailableHours(attempt.slotStarts);
        } else if (data.error === "CLIENT_SLOT_OVERLAP") {
          toast.error(t.bookingClientOverlap);
        } else if (data.error === "CLIENT_BOOKING_LIMIT") {
          toast.error(t.bookingClientLimit);
        } else if (
          data.error === "BOOKING_LEAD_TIME" ||
          data.error === "BOOKING_WINDOW_EXCEEDED"
        ) {
          toast.error(t.bookingSlotUnavailable);
        } else {
          toast.error(t.bookingError);
        }
        return;
      }

      const confirmed = confirmedResult(attempt, await response.json());
      if (confirmed) showConfirmation(confirmed);
      else setResult({ status: "unknown", booking: attempt });
    } catch {
      setResult({ status: "unknown", booking: attempt });
    } finally {
      setPending(false);
    }
  }

  return (
    <main {...mainContentProps} className="flex flex-1 flex-col bg-background py-10">
      <div className="mx-auto w-full max-w-page px-[15px]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <BackNavLink
            href={
              backHref ??
              `/client/dashboard?focus=${encodeURIComponent(CLIENT_MASSEURS_FOCUS_ID)}`
            }
            scroll={false}
          >
            {t.bookingBackToList}
          </BackNavLink>
          <FavoriteButton
            showLabel
            masseurName={masseur.name ?? t.masseurFallbackName}
            favorite={favorites.isFavorite(masseur.id, favorite)}
            pending={favorites.pending[masseur.id]}
            onToggle={() =>
              favorites.toggle(masseur.id, favorites.isFavorite(masseur.id, favorite))
            }
          />
        </div>

        <MasseurInfo
          className="mt-8"
          contacts="revealed"
          profile={{
            name: masseur.name,
            image: masseur.image,
            descriptionEn: masseur.descriptionEn,
            descriptionUk: masseur.descriptionUk,
            city: masseur.city,
            cityNameEn: masseur.cityNameEn,
            cityNameUk: masseur.cityNameUk,
            yearsOfExperience: masseur.yearsOfExperience ?? null,
            acceptsChildren: masseur.acceptsChildren ?? false,
            servicePlaces: masseur.servicePlaces,
            professionLabels: masseur.professionLabels,
            addresses: listed ? masseur.addresses : [],
            phone: listed ? masseur.phone : null,
          }}
        />

        <CommunicationLanguageList languages={masseur.communicationLanguages} />

        {listed ? (
          <SocialLinksRow
            mode="linked"
            links={masseur.socialLinks ?? []}
          />
        ) : null}

        <MasseurMassageTypes types={masseur.massageTypes} />

        {gallery}

        {!listed ? (
          <section className="mt-8 rounded-2xl border border-dashed border-surface-border bg-surface p-6 sm:p-8">
            <p className="text-base text-muted">{t.masseurProfileNotReady}</p>
          </section>
        ) : (
          <>
            <SectionCard id="booking-calendar" className="mt-8 scroll-mt-24">
              <div className="mb-4 text-left">
                <SectionTitle>{t.bookingSelectSlot}</SectionTitle>
                <p className="mt-1 text-sm text-muted">
                  {t.bookingSelectSlotSupport}
                </p>
              </div>
              {weekTaken ? (
                <p className="mb-3 text-sm text-muted" role="status" data-testid="free-time-taken">
                  {t.freeTimeTaken}
                </p>
              ) : null}
              <MasseurAvailabilityCalendarForClient
                masseurId={masseur.id}
                selectedStarts={selectedSlotStarts}
                onChangeSelected={handleSelectedSlotsChange}
                refreshKey={calendarRefreshKey}
                onCancelled={() => setResult(null)}
                jumpTo={jumpTo}
                onRulesLoaded={(rules) => {
                  setCancelCutoffHours(rules.cancelCutoffHours);
                  setCalendarZone(rules.timeZone);
                }}
              />
              <SelectedHoursList
                starts={sortedSelected}
                timeZone={calendarZone}
                lost={lostStarts}
                onRemove={removeHour}
                onGoToWeek={(start) =>
                  setJumpTo((current) => ({ start, nonce: (current?.nonce ?? 0) + 1 }))
                }
                onClear={() => {
                  setSelectedSlotStarts([]);
                  setLostStarts([]);
                }}
              />
            </SectionCard>

            <FreeTimeSubscribeCard
              masseurId={masseur.id}
              timeZone={calendarZone}
              homeVisitMinHours={masseur.homeVisitMinHours ?? 1}
              offersHomeVisit={masseur.servicePlaces.includes("home_visit")}
            />

            {result ? (
              <BookingResult
                result={result}
                addresses={masseur.addresses}
                onConfirmed={showConfirmation}
                onRestart={() => {
                  setResult(null);
                  document.getElementById("booking-calendar")?.scrollIntoView();
                }}
              />
            ) : (
            <SectionCard
              as="form"
              onSubmit={handleSubmit}
              noValidate
              autoComplete="on"
              className="mt-8"
            >
              <div className="mb-4 text-left">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <SectionTitle>{t.bookingTitle}</SectionTitle>
                  <NearestFreeTime
                    hasFreeTime={plaque.hasFreeTime}
                    label={plaque.labels[locale]}
                  />
                </div>
                <p className="mt-1 text-sm text-muted">{t.bookingSupport}</p>
              </div>

              <div className="space-y-4">
                {presetNotice ? (
                  <p
                    role="status"
                    className="rounded-lg border border-accent/40 bg-accent-soft/40 px-4 py-3 text-left text-sm text-foreground"
                  >
                    {t.bookingRebookDropped}
                  </p>
                ) : null}
                {hasMassageTypes || homeVisitSelected ? (
                  <label className="block text-left">
                    <FieldLabel>{t.bookingMassageType}</FieldLabel>
                    <Select
                      required
                      fullWidth
                      value={massageType}
                      onChange={(event) =>
                        handleMassageTypeChange(event.target.value)
                      }
                    >
                      <option value="">{t.bookingMassageTypePlaceholder}</option>
                      {masseur.massageTypes.map((id) => (
                        <option key={id} value={id}>
                          {getMassageTypeLabel(id, locale)}
                        </option>
                      ))}
                    </Select>
                  </label>
                ) : null}

                {hasServicePlaces ? (
                  <label className="block text-left">
                    <FieldLabel>{t.bookingServicePlace}</FieldLabel>
                    <Select
                      required
                      fullWidth
                      value={servicePlace}
                      onChange={(event) =>
                        setServicePlace(
                          event.target.value as ServicePlaceId | "",
                        )
                      }
                    >
                      <option value="">
                        {t.bookingServicePlacePlaceholder}
                      </option>
                      {masseur.servicePlaces.map((id) => (
                        <option key={id} value={id}>
                          {servicePlaceLabel(t, id)}
                        </option>
                      ))}
                    </Select>
                  </label>
                ) : null}

                {homeVisitSelected ? (
                  <div className="space-y-3 text-left">
                    <p
                      role="status"
                      className="rounded-lg border border-accent/40 bg-accent-soft/40 px-4 py-3 text-sm text-foreground"
                    >
                      {t.bookingHomeVisitCallNotice}
                    </p>
                    <p className="text-sm text-muted">
                      {t.bookingHomeVisitMinHoursLabel.replace(
                        "{n}",
                        String(homeVisitMinHours),
                      )}
                    </p>
                    {homeVisitTravelNote ? (
                      <div>
                        <p className="mb-1 text-sm text-muted">
                          {t.bookingHomeVisitTravelNoteLabel}
                        </p>
                        <p className="text-sm text-foreground">
                          {homeVisitTravelNote}
                        </p>
                      </div>
                    ) : null}
                    <label className="block">
                      <FieldLabel>{t.bookingClientAddress}</FieldLabel>
                      <Input
                        required
                        type="text"
                        value={clientAddress}
                        maxLength={ADDRESS_MAX}
                        onChange={(event) =>
                          setClientAddress(event.target.value)
                        }
                        placeholder={t.bookingClientAddressPlaceholder}
                        fullWidth
                      />
                    </label>
                  </div>
                ) : null}

                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block text-left">
                    <FieldLabel>{t.bookingClientName}</FieldLabel>
                    <Input
                      type="text"
                      name="name"
                      value={accountName}
                      readOnly
                      fullWidth
                      className="bg-background/50!"
                    />
                  </label>

                  <label className="block text-left">
                    <FieldLabel>{t.bookingClientPhone}</FieldLabel>
                    <Input
                      type="tel"
                      name="tel"
                      value={accountPhone}
                      readOnly
                      fullWidth
                      className="bg-background/50!"
                    />
                  </label>
                </div>

                {!profileComplete ? (
                  <p className="text-sm text-accent">
                    {t.bookingProfileIncomplete}
                  </p>
                ) : null}

                <label className="block text-left">
                  <FieldLabel>{t.bookingNote}</FieldLabel>
                  <Textarea
                    value={note}
                    aria-describedby="booking-note-visibility"
                    onChange={(event) => setNote(event.target.value)}
                    rows={4}
                    maxLength={NOTE_MAX}
                    placeholder={t.bookingNotePlaceholder}
                    fullWidth
                    className="resize-y"
                  />
                </label>

                <p id="booking-note-visibility" className="text-left text-sm text-muted">
                  {t.bookingNoteVisibility}
                </p>

                {homeVisitSelected &&
                selectedSlotStarts.length > 0 &&
                !hasConsecutiveHourRun(selectedSlotStarts, homeVisitMinHours) ? (
                  <p role="status" className="text-sm text-accent">
                    {t.bookingHomeVisitShortRun.replace(
                      "{n}",
                      String(homeVisitMinHours),
                    )}
                  </p>
                ) : null}

                {showNonCancellableNotice ? (
                  <p className="text-sm text-accent">
                    {t.bookingCancelNonCancellableNotice.replaceAll(
                      "{n}",
                      String(cancelCutoffHours),
                    )}
                  </p>
                ) : null}

                <Button
                  type="submit"
                  disabled={!bookingEnabled}
                  loading={pending}
                  loadingLabel={t.authPleaseWait}
                >
                  {t.bookingSubmit}
                </Button>
              </div>
            </SectionCard>
            )}
          </>
        )}
        <ClientReviewSection
          masseurId={masseur.id}
          initial={reviews}
          canWrite={canWrite}
        />
      </div>
    </main>
  );
}

