import { requirePageRole } from "@/lib/auth";
import { getClinicConfig } from "@/lib/edition";
import { PortalShell } from "@/components/PortalShell";
import { ReceptionDashboard } from "@/components/ReceptionDashboard";

export const dynamic = "force-dynamic";

export default async function ReceptionPage() {
  const session = await requirePageRole(["RECEPTIONIST", "ADMIN"]);
  const clinic = getClinicConfig();

  return (
    <PortalShell
      roleLabel="Reception"
      displayName={session.displayName}
      csrfToken={session.csrfToken}
      clinicName={clinic.clinicName}
      clinicLogoUrl={clinic.clinicLogoUrl}
      navItems={[
        { label: "Walk-In & Queue", href: "/reception" },
        { label: "Reports", href: "/reports" },
      ]}
    >
      <ReceptionDashboard csrfToken={session.csrfToken} />
    </PortalShell>
  );
}
