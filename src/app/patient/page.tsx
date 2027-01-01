import { requirePageRole } from "@/lib/auth";
import { getEdition } from "@/lib/edition";
import { PortalShell } from "@/components/PortalShell";
import { PatientDashboard } from "@/components/PatientDashboard";

export const dynamic = "force-dynamic";

export default async function PatientPage() {
  const session = await requirePageRole(["PATIENT"]);
  const edition = getEdition();

  return (
    <PortalShell
      roleLabel="Patient"
      displayName={session.displayName}
      csrfToken={session.csrfToken}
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
