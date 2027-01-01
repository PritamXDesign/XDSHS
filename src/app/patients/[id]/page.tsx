import { requirePageRole } from "@/lib/auth";
import { getClinicConfig, isSoloEdition } from "@/lib/edition";
import { PortalShell } from "@/components/PortalShell";
import { PatientTimelineClient } from "@/components/PatientTimelineClient";

export const dynamic = "force-dynamic";

export default async function PatientTimelinePage({ params }: { params: { id: string } }) {
  const session = await requirePageRole(
    isSoloEdition()
      ? ["DOCTOR", "RECEPTIONIST", "PATIENT"]
      : ["ADMIN", "DOCTOR", "RECEPTIONIST", "PATIENT"]
  );
  const clinic = getClinicConfig();

  return (
    <PortalShell
      roleLabel={session.role}
      displayName={session.displayName}
      csrfToken={session.csrfToken}
      clinicName={clinic.clinicName}
      clinicLogoUrl={clinic.clinicLogoUrl}
      navItems={[
        { label: "Back to Portal", href: session.role === "RECEPTIONIST" ? "/reception" : session.role === "DOCTOR" ? "/doctor" : session.role === "ADMIN" ? "/admin" : "/patient" },
      ]}
    >
      <PatientTimelineClient patientId={params.id} clinicName={clinic.clinicName} />
    </PortalShell>
  );
}
