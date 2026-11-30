import Link from "next/link";
import { cookies } from "next/headers";
import { StatusScreen, statusPrimaryClass } from "@/components/status-screen";
import { dictionaries } from "@/lib/i18n";
import { readLocaleCookie } from "@/lib/seo/public-metadata";

/** Unknown URLs (#226). */
export default async function NotFound() {
  const cookieStore = await cookies();
  const locale = readLocaleCookie(cookieStore.get("serein-locale")?.value);
  const t = dictionaries[locale];

  return (
    <StatusScreen
      eyebrow="MassageGo"
      title={t.notFoundTitle}
      message={t.notFoundText}
    >
      <Link href="/" className={statusPrimaryClass}>
        {t.statusHomeLink}
      </Link>
    </StatusScreen>
  );
}
