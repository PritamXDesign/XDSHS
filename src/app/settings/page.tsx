import { requirePageRole, roleHomePath } from "@/lib/auth";
import { getClinicConfig } from "@/lib/edition";
import { PortalShell } from "@/components/PortalShell";
import { ChangeEmailForm } from "@/components/ChangeEmailForm";
import { ChangePasswordForm } from "@/components/ChangePasswordForm";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const session = await requirePageRole(["ADMIN", "DOCTOR", "RECEPTIONIST", "PATIENT"]);
  const clinic = getClinicConfig();

  return (
    <PortalShell
      roleLabel={session.role}
      displayName={session.displayName}
      csrfToken={session.csrfToken}
      clinicName={clinic.clinicName}
      clinicLogoUrl={clinic.clinicLogoUrl}
      navItems={[
        { label: "Back to Portal", href: roleHomePath(session.role) },
        { label: "Settings", href: "/settings" },
      ]}
    >
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="card p-5 sm:p-6">
          <h1 className="brand-primary-text text-xl font-bold">Account Settings</h1>
          <div className="mt-2 grid gap-2 text-sm text-slate-700 sm:grid-cols-2">
            <div>
              <span className="text-xs text-slate-500">Name</span>
              <div className="font-medium">{session.displayName}</div>
            </div>
            <div>
              <span className="text-xs text-slate-500">Current Email</span>
              <div className="font-mono font-medium">{session.email}</div>
            </div>
          </div>
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          <ChangeEmailForm csrfToken={session.csrfToken} initialEmail={session.email} />
          <ChangePasswordForm csrfToken={session.csrfToken} required={false} />
        </div>
      </div>
    </PortalShell>
  );
}
