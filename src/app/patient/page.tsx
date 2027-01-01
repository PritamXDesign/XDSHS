import { requirePageRole } from "@/lib/auth";
import { getClinicConfig, getEdition } from "@/lib/edition";
import { PortalShell } from "@/components/PortalShell";
import { PatientDashboard } from "@/components/PatientDashboard";

export const dynamic = "force-dynamic";

export default async function PatientPage() {
  const session = await requirePageRole(["PATIENT"]);
  const edition = getEdition();
  const clinic = getClinicConfig();

  return (
    <PortalShell
      roleLabel="Patient"
      displayName={session.displayName}
      csrfToken={session.csrfToken}
      clinicName={clinic.clinicName}
      clinicLogoUrl={clinic.clinicLogoUrl}
      navItems={[{ label: "My Health Portal", href: "/patient" }]}
    >
      <PatientDashboard
        csrfToken={session.csrfToken}
        patientId={session.patientId ?? ""}
        edition={edition}
      />
    </PortalShell>
  );
}
