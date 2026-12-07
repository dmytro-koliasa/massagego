import {
  isServicePlaceId,
  parseServicePlaces,
  type ServicePlaceId,
} from "@/lib/service-places";

/**
 * Pick a legacy default place for existing bookings (#283).
 * Prefer the first non–home_visit place the masseur offers.
 */
export function defaultServicePlaceForMasseur(
  rawPlaces: string | readonly string[] | null | undefined,
): ServicePlaceId {
  const places = parseServicePlaces(rawPlaces);
  const nonHome = places.find((place) => place !== "home_visit");
  if (nonHome) return nonHome;
  if (places.includes("home_visit")) return "home_visit";
  return "private_office";
}

export function resolveBookingPlaceFields(input: {
  servicePlace: string;
  clientAddress?: string | null;
  masseurPlacesRaw: string | readonly string[] | null | undefined;
}):
  | {
      ok: true;
      servicePlace: ServicePlaceId;
      clientAddress: string | null;
    }
  | { ok: false; error: "invalid_service_place" | "client_address_required" } {
  if (!isServicePlaceId(input.servicePlace)) {
    return { ok: false, error: "invalid_service_place" };
  }

  const allowed = parseServicePlaces(input.masseurPlacesRaw);
  if (!allowed.includes(input.servicePlace)) {
    return { ok: false, error: "invalid_service_place" };
  }

  const trimmed = (input.clientAddress ?? "").trim();
  if (input.servicePlace === "home_visit") {
    if (!trimmed) {
      return { ok: false, error: "client_address_required" };
    }
    return {
      ok: true,
      servicePlace: input.servicePlace,
      clientAddress: trimmed,
    };
  }

  return {
    ok: true,
    servicePlace: input.servicePlace,
    clientAddress: null,
  };
}
