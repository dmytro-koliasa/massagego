import { ensureAdminBootstrap } from "@/lib/admin-bootstrap";
import { AdminLoginClient } from "@/components/admin-login-client";
import { redirectAuthenticatedPortalVisitor } from "@/lib/portal-login-gate.server";

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function AdminLoginPage({ searchParams }: PageProps) {
  await ensureAdminBootstrap();
  await redirectAuthenticatedPortalVisitor("admin", await searchParams);
  return <AdminLoginClient />;
}
