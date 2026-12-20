export const DASHBOARD_TABS = ["today", "schedule", "profile"] as const;
export type DashboardTab = (typeof DASHBOARD_TABS)[number];

/** Elements of the dashboard that links point at (#390). `#email-verification` shows on every tab. */
const HASH_TABS: Record<string, DashboardTab> = {
  "masseur-availability": "schedule",
  "time-off": "schedule",
  "bulk-cancel": "schedule",
  "public-profile": "profile",
  "profile-general": "profile",
  "profile-phone": "profile",
  "profile-services": "profile",
  "massage-types": "profile",
  "profile-address": "profile",
  reviews: "profile",
  complaints: "profile",
};

export function dashboardTabFor(search: string, hash: string): DashboardTab {
  const params = new URLSearchParams(search);
  if (params.has("slot")) return "schedule";
  const linked = HASH_TABS[hash.replace(/^#/, "")];
  if (linked) return linked;
  const tab = params.get("tab");
  return DASHBOARD_TABS.find((item) => item === tab) ?? "today";
}

export function dashboardTabHref(pathname: string, tab: DashboardTab): string {
  return tab === "today" ? pathname : `${pathname}?tab=${tab}`;
}
