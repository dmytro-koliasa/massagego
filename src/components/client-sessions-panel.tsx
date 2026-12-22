"use client";

import { useState } from "react";
import { ClientCancelledSessions } from "@/components/client-cancelled-sessions";
import { ClientSessionsCalendar } from "@/components/client-sessions-calendar";
import { useLanguage } from "@/components/language-provider";
import type { SessionsView } from "@/lib/client-sections";


/** "Calendar / Cancelled" switch of "My sessions" (#388). */
export function ClientSessionsPanel({ initialView = "calendar" }: { initialView?: SessionsView }) {
  const { t } = useLanguage();
  const [view, setView] = useState<SessionsView>(initialView);
  const tab = (id: SessionsView, label: string) => <button
    type="button"
    role="tab"
    id={`client-sessions-tab-${id}`}
    aria-selected={view === id}
    aria-controls="client-sessions-tabpanel"
    tabIndex={view === id ? 0 : -1}
    onClick={() => setView(id)}
    onKeyDown={(event) => {
      if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
        event.preventDefault();
        setView(id === "calendar" ? "cancelled" : "calendar");
        requestAnimationFrame(() => document.getElementById(`client-sessions-tab-${id === "calendar" ? "cancelled" : "calendar"}`)?.focus());
      }
    }}
    className={`min-h-11 rounded-[var(--radius-control)] border px-4 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] ${view === id ? "border-accent bg-accent text-accent-foreground" : "border-surface-border bg-background text-foreground"}`}
  >{label}</button>;
  return <div>
    <div role="tablist" aria-label={t.clientSessionsTabsLabel} className="mb-4 flex gap-2">
      {tab("calendar", t.clientSessionsTabCalendar)}
      {tab("cancelled", t.clientSessionsTabCancelled)}
    </div>
    <div role="tabpanel" id="client-sessions-tabpanel" aria-labelledby={`client-sessions-tab-${view}`}>
      {view === "calendar" ? <ClientSessionsCalendar /> : <ClientCancelledSessions />}
    </div>
  </div>;
}
