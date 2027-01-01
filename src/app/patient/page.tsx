import { requirePageRole } from "@/lib/auth";
import { PortalShell } from "@/components/PortalShell";
import { PatientDashboard } from "@/components/PatientDashboard";

export default async function PatientPage() {
  const session = await requirePageRole(["PATIENT"]);

  return (
    <PortalShell
      roleLabel="Patient"
      displayName={session.displayName}
      csrfToken={session.csrfToken}
      navItems={[{ label: "My Health Portal", href: "/patient" }]}
    >
      <PatientDashboard csrfToken={session.csrfToken} patientId={session.patientId ?? ""} />
    </PortalShell>
  );
}
