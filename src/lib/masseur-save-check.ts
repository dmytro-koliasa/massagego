import type { MasseurProfileInput } from "@/lib/validation/profile";
import type { Profile } from "@/components/masseur-dashboard/types";

export type DashboardSaveSnapshot = {
  profile: MasseurProfileInput;
  settings: { bookingLeadHours: number; cancelCutoffHours: number; reminderHours: number | null };
  changes: { start: string; active: boolean }[];
};

/** A failed check is inconclusive. Another device may have changed the profile. */
export async function checkDashboardSave(snapshot: DashboardSaveSnapshot): Promise<Profile | null> {
  const params = new URLSearchParams();
  for (const change of snapshot.changes) params.append("start", change.start);
  const response = await fetch(`/api/masseur/profile?${params}`, {
    cache: "no-store", signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) return null;
  const { user, savedStarts } = await response.json();
  const p = snapshot.profile;
  if (!user || user.cityPlaceId !== p.city.placeId ||
      user.cityCountryCode !== p.city.countryCode || user.cityNameEn !== p.city.nameEn ||
      user.cityNameUk !== p.city.nameUk || user.cityLat !== (p.city.lat ?? null) ||
      user.cityLon !== (p.city.lon ?? null)) return null;
  const fields = [
    "name", "descriptionEn", "descriptionUk", "homeVisitMinHours", "homeVisitTravelNoteEn",
    "homeVisitTravelNoteUk", "servicePlaces", "addresses", "phone", "timezone", "preferredLocale",
    "massageTypes", "yearsOfExperience", "acceptsChildren", "professionLabels",
    "communicationLanguages", "socialLinks",
  ] as const;
  if (fields.some(field => p[field] !== undefined &&
      JSON.stringify(user[field]) !== JSON.stringify(p[field]))) return null;
  if (user.bookingLeadHours !== snapshot.settings.bookingLeadHours ||
      user.reminderHours !== snapshot.settings.reminderHours ||
      user.cancelCutoffHours !== Math.max(snapshot.settings.cancelCutoffHours, snapshot.settings.bookingLeadHours)) return null;
  if (snapshot.changes.length && !Array.isArray(savedStarts)) return null;
  for (const change of snapshot.changes) {
    const instant = Date.parse(change.start);
    if (!Number.isFinite(instant)) return null;
    const present = savedStarts.some((value: string) => Date.parse(value) === instant);
    if (present !== change.active) return null;
  }
  return user as Profile;
}
