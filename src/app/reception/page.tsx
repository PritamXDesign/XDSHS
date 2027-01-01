import { requirePageRole } from "@/lib/auth";
import { PortalShell } from "@/components/PortalShell";
import { ReceptionDashboard } from "@/components/ReceptionDashboard";

export const dynamic = "force-dynamic";

export default async function ReceptionPage() {
  const session = await requirePageRole(["RECEPTIONIST", "ADMIN"]);

  return (
    <PortalShell
      roleLabel="Reception"
      displayName={session.displayName}
      csrfToken={session.csrfToken}
      navItems={[
        { label: "Walk-In & Queue", href: "/reception" },
        { label: "Reports", href: "/reports" },
      ]}
    >
      <ReceptionDashboard csrfToken={session.csrfToken} />
    </PortalShell>
  );
}
