import { getClinicConfig } from "@/lib/edition";
import { LoginForm } from "@/components/LoginForm";

export const dynamic = "force-dynamic";

export default function LoginPage({
  searchParams,
}: {
  searchParams?: { next?: string };
}) {
  const clinic = getClinicConfig();
  const nextPath = searchParams?.next === "/patient" ? "/patient" : undefined;
  return (
    <LoginForm
      clinicName={clinic.clinicName}
      clinicLogoUrl={clinic.clinicLogoUrl}
      nextPath={nextPath}
    />
  );
}
