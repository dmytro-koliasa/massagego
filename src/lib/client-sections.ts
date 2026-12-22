import { CLIENT_MASSEURS_FOCUS_ID } from "@/lib/catalog-url";

/** Anchors of the client cabinet and the "My sessions" view parameter (#389). */
export const CLIENT_SESSIONS_ID = "client-sessions";
export const CLIENT_PROFILE_ID = "client-profile";
export const CLIENT_DASHBOARD_PATH = "/client/dashboard";
export const SESSIONS_VIEW_PARAM = "sessions";

export type SessionsView = "calendar" | "cancelled";

/** Anything but "cancelled" opens the calendar. */
export function parseSessionsView(value: string | string[] | null | undefined): SessionsView {
  const first = Array.isArray(value) ? value[0] : value;
  return first === "cancelled" ? "cancelled" : "calendar";
}

export function clientSessionsHref(view: SessionsView = "calendar"): string {
  const query = view === "cancelled" ? `?${SESSIONS_VIEW_PARAM}=cancelled` : "";
  return `${CLIENT_DASHBOARD_PATH}${query}#${CLIENT_SESSIONS_ID}`;
}

export const CLIENT_FIND_HREF = `${CLIENT_DASHBOARD_PATH}#${CLIENT_MASSEURS_FOCUS_ID}`;
