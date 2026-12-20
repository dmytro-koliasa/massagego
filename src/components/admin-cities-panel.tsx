"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useLanguage } from "@/components/language-provider";
import { Preloader } from "@/components/preloader";

type CityEntry = {
  ids: string[];
  countryCode: string;
  names: string[];
  coordinates: string[];
  clients: number;
  masseurs: number;
};

type CityReport = { merged: CityEntry[]; suspicious: Array<[CityEntry, CityEntry]> };

export function AdminCitiesPanel() {
  const { t } = useLanguage();
  const [report, setReport] = useState<CityReport | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const response = await fetch("/api/admin/cities", { cache: "no-store" });
        if (cancelled) return;
        if (!response.ok) {
          toast.error(t.adminLoadError);
          return;
        }
        const data = (await response.json()) as CityReport;
        if (!cancelled) setReport(data);
      } catch {
        if (!cancelled) toast.error(t.adminLoadError);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [t.adminLoadError]);

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-lg font-semibold text-foreground">{t.adminCitiesTitle}</h2>
        <p className="text-sm text-muted">{t.adminCitiesIntro}</p>
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <Preloader label={t.authPleaseWait} />
        </div>
      ) : !report ? (
        <p role="alert" className="py-10 text-sm text-muted">{t.adminLoadError}</p>
      ) : (
        <>
          <section className="space-y-3">
            <h3 className="font-semibold text-foreground">{t.adminCitiesMerged}</h3>
            {report.merged.length === 0 ? (
              <p className="text-sm text-muted">{t.adminCitiesNoMerged}</p>
            ) : (
              <ul className="space-y-3">
                {report.merged.map((city) => (
                  <li key={city.ids.join()} className="rounded-lg border border-surface-border p-4">
                    <CityDetails city={city} />
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="space-y-3">
            <h3 className="font-semibold text-foreground">{t.adminCitiesSuspicious}</h3>
            {report.suspicious.length === 0 ? (
              <p className="text-sm text-muted">{t.adminCitiesNoSuspicious}</p>
            ) : (
              <ul className="space-y-3">
                {report.suspicious.map((pair) => (
                  <li
                    key={pair.map((city) => city.ids.join()).join("|")}
                    className="grid gap-4 rounded-lg border border-surface-border p-4 sm:grid-cols-2"
                  >
                    {pair.map((city) => (
                      <CityDetails key={city.ids.join()} city={city} />
                    ))}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}

function CityDetails({ city }: { city: CityEntry }) {
  const { t } = useLanguage();
  const rows: Array<[string, string | number]> = [
    [t.adminCitiesIds, city.ids.join(", ")],
    [t.adminCitiesCoordinates, city.coordinates.join("; ") || "—"],
    [t.adminCitiesClients, city.clients],
    [t.adminCitiesMasseurs, city.masseurs],
  ];
  return (
    <div className="min-w-0 space-y-2 text-sm">
      <p className="break-words font-medium text-foreground">
        {city.names.join(" / ")}
        {city.countryCode ? ` (${city.countryCode})` : ""}
      </p>
      <dl className="space-y-1">
        {rows.map(([label, value]) => (
          <div key={label} className="flex flex-wrap gap-x-2">
            <dt className="text-muted">{label}:</dt>
            <dd className="min-w-0 break-all text-foreground">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
