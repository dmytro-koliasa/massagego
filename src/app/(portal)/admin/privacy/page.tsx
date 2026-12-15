import { AdminPrivacyReviews } from "@/components/admin-privacy-reviews";
import { AdminPrivacyRetention } from "@/components/admin-privacy-retention";
import { AdminPrivacyFiles } from "@/components/admin-privacy-files";
import { AdminPrivacyPanel } from "@/components/admin-privacy-panel";
import { AdminShell } from "@/components/admin-shell";
import { requireAdminPage } from "@/lib/admin-guard.server";
export default async function AdminPrivacyPage() {
  await requireAdminPage();
  return <AdminShell><AdminPrivacyPanel /><AdminPrivacyFiles /><AdminPrivacyRetention /><AdminPrivacyReviews /></AdminShell>;
}
