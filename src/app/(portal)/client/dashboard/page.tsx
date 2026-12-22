import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/auth/client";
import { ClientMasseursView } from "@/components/client-masseurs-view";
import { parseCatalogSearchParams } from "@/lib/catalog-url";
import { parseSessionsView, SESSIONS_VIEW_PARAM } from "@/lib/client-sections";
import {
  CLIENT_PROFILE_SELECT,
  toClientProfile,
} from "@/lib/client-profile";
import { readLocaleCookie } from "@/lib/i18n/routing";
import {
  queryMasseurCatalog,
  serializeMasseurCatalog,
} from "@/lib/masseur-catalog-query";
import { portalHomePath } from "@/lib/portals";
import { userHasPortal } from "@/lib/portals.server";
import { prisma } from "@/lib/prisma";

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function ClientDashboardPage({ searchParams }: PageProps) {
  const session = await auth();
  const loginPath = portalHomePath("client");
  if (!session?.user?.id || session.user.portal !== "client") {
    redirect(loginPath);
  }

  const allowed = await userHasPortal(session.user.id, "client");
  if (!allowed) {
    redirect(loginPath);
  }

  const query = await searchParams;
  const params = parseCatalogSearchParams(query);
  const cookieStore = await cookies();
  const locale = readLocaleCookie(cookieStore.get("serein-locale")?.value);

  const [catalog, profileRow] = await Promise.all([
    queryMasseurCatalog({
      clientUserId: session.user.id,
      city: params.city,
      page: params.page,
      filters: params.filters,
    }),
    prisma.user.findUnique({
      where: { id: session.user.id },
      select: CLIENT_PROFILE_SELECT,
    }),
  ]);

  if (!profileRow) {
    redirect(loginPath);
  }

  return (
    <ClientMasseursView
      initialCatalog={serializeMasseurCatalog(catalog)}
      initialProfile={toClientProfile(profileRow, locale)}
      initialView={params.view}
      initialSessionsView={parseSessionsView(query[SESSIONS_VIEW_PARAM])}
    />
  );
}
