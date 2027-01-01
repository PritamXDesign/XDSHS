import { notFound } from "next/navigation";
import { requirePageRole } from "@/lib/auth";
import { isSoloEdition } from "@/lib/edition";
import { PortalShell } from "@/components/PortalShell";
import { AdminDashboard } from "@/components/AdminDashboard";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  if (isSoloEdition()) {
    notFound();
  }

  const session = await requirePageRole(["ADMIN"]);

  return (
    <PortalShell
      roleLabel="Admin"
      displayName={session.displayName}
      csrfToken={session.csrfToken}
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
