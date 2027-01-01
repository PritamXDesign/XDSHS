import { notFound } from "next/navigation";
import { requirePageRole } from "@/lib/auth";
import { getClinicConfig, isSoloEdition } from "@/lib/edition";
import { PortalShell } from "@/components/PortalShell";
import { AdminDashboard } from "@/components/AdminDashboard";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  if (isSoloEdition()) {
    notFound();
  }

  const session = await requirePageRole(["ADMIN"]);
  const clinic = getClinicConfig();

  return (
    <PortalShell
      roleLabel="Admin"
      displayName={session.displayName}
      csrfToken={session.csrfToken}
      clinicName={clinic.clinicName}
      clinicLogoUrl={clinic.clinicLogoUrl}
      navItems={[
        { label: "Overview", href: "/admin" },
        { label: "Queue", href: "/reception" },
        { label: "Reports", href: "/reports" },
      ]}
    >
      <AdminDashboard csrfToken={session.csrfToken} />
    </PortalShell>
  );
}
