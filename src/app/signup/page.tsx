import { getClinicConfig } from "@/lib/edition";
import { SignupForm } from "@/components/SignupForm";

export const dynamic = "force-dynamic";

export default function SignupPage() {
  const clinic = getClinicConfig();
  return <SignupForm clinicName={clinic.clinicName} clinicLogoUrl={clinic.clinicLogoUrl} />;
}
