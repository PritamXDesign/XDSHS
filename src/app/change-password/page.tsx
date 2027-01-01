import { requirePageRole, roleHomePath } from "@/lib/auth";
import { PortalShell } from "@/components/PortalShell";
import { ChangePasswordForm } from "@/components/ChangePasswordForm";

export const dynamic = "force-dynamic";

export default async function ChangePasswordPage() {
  const session = await requirePageRole(
    ["ADMIN", "DOCTOR", "RECEPTIONIST", "PATIENT"],
    { allowPasswordChangeRequired: true }
  );

  return (
    <PortalShell
      roleLabel={session.role}
      displayName={session.displayName}
      csrfToken={session.csrfToken}
      navItems={
        session.mustChangePassword
          ? []
          : [{ label: "Back to Portal", href: roleHomePath(session.role) }]
      }
    >
      <ChangePasswordForm
        csrfToken={session.csrfToken}
        required={session.mustChangePassword}
      />
    </PortalShell>
  );
}
