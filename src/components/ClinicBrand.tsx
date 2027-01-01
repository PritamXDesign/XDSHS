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
  const iconHeightClass = size === "lg" ? "h-12" : size === "sm" ? "h-8" : "h-9";
  const imgHeightClass =
    size === "lg" ? "h-[36px] sm:h-[44px]" : "h-[30px] sm:h-[36px]";

  if (logoUrl) {
    return (
      <span className="inline-flex shrink-0 items-center rounded-lg bg-white px-2 py-1 shadow-sm">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={logoUrl}
          alt={clinicName}
          className={`${imgHeightClass} w-auto max-w-[180px] object-contain`}
        />
      </span>
    );
  }

  return (
    <span className="inline-flex min-w-0 items-center gap-2">
      <span className={`brand-primary-bg flex ${iconHeightClass} w-9 shrink-0 items-center justify-center rounded-xl`}>
        <ShieldCheck className="h-5 w-5" />
      </span>
      <span className="truncate font-semibold">{clinicName}</span>
    </span>
  );
}
