import { parseCommunicationLanguages } from "@/lib/communication-languages";
import { redirect } from "next/navigation";
import { auth, signOut } from "@/auth/masseur";
import { userHasPortal } from "@/lib/portals.server";
import { parseMassageTypes } from "@/lib/massage-types";
import { parseProfessionLabels } from "@/lib/profession-labels";
import { parseServicePlaces } from "@/lib/service-places";
import { parseSocialLinks } from "@/lib/social-links";
import { portalHomePath } from "@/lib/portals";
import { prisma } from "@/lib/prisma";
import { DashboardView } from "@/components/masseur-dashboard";
import { dashboardTabFor } from "@/lib/masseur-dashboard-tabs";

export default async function MasseurDashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await auth();
  const loginPath = portalHomePath("masseur");

  if (!session?.user?.id) {
    redirect(loginPath);
  }

  const allowed = await userHasPortal(session.user.id, "masseur");
  if (!allowed) {
    redirect(loginPath);
  }

  const profile = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      name: true,
      slug: true,
      email: true,
      emailVerified: true,
      phone: true,
      image: true,
      descriptionEn: true,
      descriptionUk: true,
      massageTypes: true,
      yearsOfExperience: true,
      acceptsChildren: true,
      city: true,
      cityPlaceId: true,
      cityCountryCode: true,
      cityNameEn: true,
      cityNameUk: true,
      cityLat: true,
      cityLon: true,
      servicePlaces: true,
      homeVisitMinHours: true,
      homeVisitTravelNoteEn: true,
      homeVisitTravelNoteUk: true,
      professionLabels: true,
      addresses: {
        orderBy: { sortOrder: "asc" },
        select: { text: true },
      },
      timezone: true,
      preferredLocale: true,
      bookingLeadHours: true,
      cancelCutoffHours: true,
      reminderHours: true,
      communicationLanguages: true,
      socialLinks: true,
    },
  });

  if (!profile) {
    await signOut({ redirectTo: loginPath });
  }

  const query = new URLSearchParams(
    Object.entries(await searchParams).flatMap(([key, value]) =>
      typeof value === "string" ? [[key, value]] : [],
    ),
  );

  return (
    <DashboardView
      initialTab={dashboardTabFor(query.toString(), "")}
      profile={{
        ...profile!,
        emailVerified: Boolean(profile!.emailVerified),
        massageTypes: parseMassageTypes(profile!.massageTypes),
        servicePlaces: parseServicePlaces(profile!.servicePlaces),
        professionLabels: parseProfessionLabels(profile!.professionLabels),
        addresses: profile!.addresses.map((row) => row.text),
        communicationLanguages: parseCommunicationLanguages(profile!.communicationLanguages),
        socialLinks: parseSocialLinks(profile!.socialLinks),
      }}
    />
  );
}
