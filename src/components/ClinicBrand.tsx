import { ShieldCheck } from "lucide-react";

export function ClinicBrand({
  clinicName,
  logoUrl,
  size = "md",
}: {
  clinicName: string;
  logoUrl: string | null;
  size?: "sm" | "md" | "lg";
}) {
  const heightClass = size === "lg" ? "h-12" : size === "sm" ? "h-8" : "h-9";

  if (logoUrl) {
    return (
      <span className="inline-flex min-w-0 items-center gap-2.5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={logoUrl}
          alt={clinicName}
          className={`${heightClass} w-auto max-w-[160px] shrink-0 rounded-lg object-contain`}
        />
        <span className="truncate font-semibold">{clinicName}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex min-w-0 items-center gap-2">
      <span className={`brand-primary-bg flex ${heightClass} w-9 shrink-0 items-center justify-center rounded-xl`}>
        <ShieldCheck className="h-5 w-5" />
      </span>
      <span className="truncate font-semibold">{clinicName}</span>
    </span>
  );
}
