import { redirect } from "next/navigation";
import { auth } from "@/auth/client";
import { RescheduleView } from "@/components/reschedule-view";
import { portalHomePath } from "@/lib/portals";
import { userHasPortal } from "@/lib/portals.server";
import { getRescheduleContext } from "@/lib/reschedule-context.server";

export default async function ReschedulePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await auth();
  if (!session?.user?.id || !(await userHasPortal(session.user.id, "client"))) {
    redirect(portalHomePath("client"));
  }
  const { id } = await params;
  const context = await getRescheduleContext(id, session.user.id);
  return <RescheduleView id={id} context={context} />;
}
