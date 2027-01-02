import { requirePageRole } from "@/lib/auth";
import { getClinicConfig, getEdition } from "@/lib/edition";
import { PortalShell } from "@/components/PortalShell";
import { ReceptionDashboard } from "@/components/ReceptionDashboard";

export const dynamic = "force-dynamic";

export default async function ReceptionPage() {
  // Admin does no patient work (no walk-in tokens or queue management).
  const session = await requirePageRole(["RECEPTIONIST"]);
  const clinic = getClinicConfig();
  const edition = getEdition();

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
      <ReceptionDashboard csrfToken={session.csrfToken} edition={edition} />
    </PortalShell>
  );
}
