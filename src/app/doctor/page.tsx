import { requirePageRole } from "@/lib/auth";
import { getEdition } from "@/lib/edition";
import { PortalShell } from "@/components/PortalShell";
import { DoctorDashboard } from "@/components/DoctorDashboard";

export const dynamic = "force-dynamic";

export default async function DoctorPage() {
  const session = await requirePageRole(["DOCTOR"]);
  const edition = getEdition();

  return (
    <PortalShell
      roleLabel={edition === "solo" ? "Clinic" : "Doctor"}
      displayName={session.displayName}
      csrfToken={session.csrfToken}
      navItems={[
        { label: edition === "solo" ? "My Clinic" : "Dashboard", href: "/doctor" },
        { label: "Reports", href: "/reports" },
      ]}
    >
      <DoctorDashboard
        csrfToken={session.csrfToken}
        doctorId={session.doctorId ?? ""}
        edition={edition}
      />
    </PortalShell>
  );
}
