import { requirePageRole } from "@/lib/auth";
import { PortalShell } from "@/components/PortalShell";
import { AdminDashboard } from "@/components/AdminDashboard";

export default async function AdminPage() {
  const session = await requirePageRole(["ADMIN"]);

  return (
    <PortalShell
      roleLabel="Admin"
      displayName={session.displayName}
      csrfToken={session.csrfToken}
      navItems={[{ label: "Overview", href: "/admin" }]}
    >
      <AdminDashboard csrfToken={session.csrfToken} />
    </PortalShell>
  );
}
