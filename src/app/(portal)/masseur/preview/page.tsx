import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/auth/masseur";
import { PublicMasseurGallery } from "@/components/public-masseur-gallery";
import { PublicMasseurView } from "@/components/public-masseur-view";
import { dictionaries } from "@/lib/i18n";
import { readLocaleCookie } from "@/lib/i18n/routing";
import { portalHomePath } from "@/lib/portals";
import { userHasPortal } from "@/lib/portals.server";
import { getOwnPreview } from "@/lib/public-masseur-profile";

/** The signed-in masseur's own public card from saved data (#384). */
export default async function MasseurPreviewPage() {
  const session = await auth();
  const loginPath = portalHomePath("masseur");
  if (!session?.user?.id || session.user.portal !== "masseur") redirect(loginPath);
  if (!(await userHasPortal(session.user.id, "masseur"))) redirect(loginPath);

  const preview = await getOwnPreview(session.user.id);
  if (!preview) redirect(loginPath);

  const cookieStore = await cookies();
  const locale = readLocaleCookie(cookieStore.get("serein-locale")?.value);
  const t = dictionaries[locale];
  const profile = { ...preview.profile, name: preview.profile.name?.trim() || t.publicProfileNoName };

  return (
    <>
      <div role="note" className="border-b border-surface-border bg-accent-soft py-3">
        <div className="mx-auto flex w-full max-w-page flex-wrap items-center justify-between gap-2 px-[15px] text-sm text-foreground">
          <p className="font-medium">{t.publicProfilePreviewBanner}</p>
          <Link href="/masseur/dashboard" className="text-accent underline underline-offset-2">
            {t.publicProfilePreviewBack}
          </Link>
        </div>
      </div>
      <PublicMasseurView
        preview
        profile={profile}
        availability={preview.availability}
        reviews={preview.reviews}
        gallery={<PublicMasseurGallery images={profile.galleryImages} locale={locale} />}
      />
    </>
  );
}
