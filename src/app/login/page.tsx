import { getClinicConfig } from "@/lib/edition";
import { LoginForm } from "@/components/LoginForm";

export const dynamic = "force-dynamic";

export default function LoginPage() {
  const clinic = getClinicConfig();
  return <LoginForm clinicName={clinic.clinicName} clinicLogoUrl={clinic.clinicLogoUrl} />;
}
