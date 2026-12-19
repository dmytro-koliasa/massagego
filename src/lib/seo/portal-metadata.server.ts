import type { Metadata } from "next";
import { cookies } from "next/headers";
import { dictionaries } from "@/lib/i18n";
import { readLocaleCookie } from "@/lib/i18n/routing";
import { portalRobots } from "@/lib/seo/public-metadata";

type PortalTitleKey =
  | "titleClient"
  | "titleClientLogin"
  | "titleMasseur"
  | "titleMasseurLogin";

/** Tab title in the saved interface language; portal URLs carry no locale (#401). */
export async function portalMetadata(key: PortalTitleKey): Promise<Metadata> {
  const cookieStore = await cookies();
  const locale = readLocaleCookie(cookieStore.get("serein-locale")?.value);
  return { title: dictionaries[locale][key], robots: portalRobots };
}
