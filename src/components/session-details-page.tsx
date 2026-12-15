"use client";
import Link from "next/link";
import { SessionDetailsCard } from "@/components/session-details-card";
import { useLanguage } from "@/components/language-provider";
import { mainContentProps } from "@/lib/main-content";
import type { PublicPortal } from "@/lib/portals";
export function SessionDetailsPage({ id, portal }: { id: string; portal: PublicPortal }) {
  const { t } = useLanguage();
  return <main {...mainContentProps} className="mx-auto w-full max-w-2xl flex-1 px-4 py-10"><Link className="underline" href={`/${portal}/dashboard`}>{t.sessionDetailBackDashboard}</Link><div className="mt-6 rounded-xl border border-surface-border bg-background p-6"><SessionDetailsCard id={id} portal={portal} /></div></main>;
}
