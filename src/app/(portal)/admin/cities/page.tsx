import { AdminCitiesPanel } from "@/components/admin-cities-panel";
import { AdminShell } from "@/components/admin-shell";
import { requireAdminPage } from "@/lib/admin-guard.server";

export default async function AdminCitiesPage() {
  await requireAdminPage();
  return (
    <AdminShell>
      <AdminCitiesPanel />
    </AdminShell>
  );
}
