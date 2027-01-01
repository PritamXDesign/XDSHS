import { requirePageRole } from "@/lib/auth";
import { PortalShell } from "@/components/PortalShell";
import { DoctorDashboard } from "@/components/DoctorDashboard";

export default async function DoctorPage() {
  const session = await requirePageRole(["DOCTOR"]);

  return (
    <PortalShell
      roleLabel="Doctor"
      displayName={session.displayName}
      csrfToken={session.csrfToken}
      navItems={[{ label: "My Clinic", href: "/doctor" }]}
    >
      <DoctorDashboard csrfToken={session.csrfToken} doctorId={session.doctorId ?? ""} />
    </PortalShell>
  );
}
