import { dictionaries, type Dictionary, type Locale } from "@/lib/i18n";

/** Strings the home landing needs — keep this list tight for the server shell (#302 A2). */
export type HomeLandingCopy = {
  heroAlt: string;
  headlineLine1: string;
  headlineLine2: string;
  heroSupport: string;
  roleGroupLabel: string;
  masseurTitle: string;
  masseurDescription: string;
  clientTitle: string;
  clientDescription: string;
  pathCardEnter: string;
  authPleaseWait: string;
};

const HOME_COPY_KEYS = [
  "heroAlt",
  "headlineLine1",
  "headlineLine2",
  "heroSupport",
  "roleGroupLabel",
  "masseurTitle",
  "masseurDescription",
  "clientTitle",
  "clientDescription",
  "pathCardEnter",
  "authPleaseWait",
] as const satisfies readonly (keyof Dictionary)[];

export function homeLandingCopy(locale: Locale): HomeLandingCopy {
  const dict = dictionaries[locale];
  const copy = {} as HomeLandingCopy;
  for (const key of HOME_COPY_KEYS) {
    copy[key] = dict[key];
  }
  return copy;
}
