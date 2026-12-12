import { PortalLoginClient } from "@/components/portal-login-client";
import { PortalLoginShell } from "@/components/portal-login-shell";
import { redirectAuthenticatedPortalVisitor } from "@/lib/portal-login-gate.server";

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function MasseurLoginPage({ searchParams }: PageProps) {
  await redirectAuthenticatedPortalVisitor("masseur", await searchParams);

  return (
    <PortalLoginShell>
      <PortalLoginClient portal="masseur" />
    </PortalLoginShell>
  );
}
