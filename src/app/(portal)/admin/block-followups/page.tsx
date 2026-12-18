import { AdminBlockFollowups } from "@/components/admin-block-followups";
import { AdminShell } from "@/components/admin-shell";
import { requireAdminPage } from "@/lib/admin-guard.server";

export default async function AdminBlockFollowupsPage() {
  await requireAdminPage();
  return <AdminShell><AdminBlockFollowups /></AdminShell>;
}
