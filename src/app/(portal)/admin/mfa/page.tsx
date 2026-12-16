import { redirect } from "next/navigation";
import { auth } from "@/auth/admin";
import { AdminMfaEnrollment } from "@/components/admin-mfa-enrollment";

export default async function AdminMfaPage() {
  const session = await auth();
  if (!session?.user?.id || session.user.portal !== "admin") redirect("/admin/login");
  if (session.user.adminMfaScope === "full") redirect("/admin");
  if (session.user.adminMfaScope !== "enroll" && session.user.adminMfaScope !== "recovery") redirect("/admin/login");
  return <AdminMfaEnrollment />;
}
