import { ShieldCheck } from "lucide-react";

export function ClinicBrand({
  clinicName,
  logoUrl,
  mobileEmblemUrl = null,
  size = "md",
  onDark = true,
}: {
  clinicName: string;
  logoUrl: string | null;
  mobileEmblemUrl?: string | null;
  size?: "sm" | "md" | "lg" | "xl";
  onDark?: boolean;
}) {
  const iconHeightClass = size === "lg" ? "h-12" : size === "sm" ? "h-8" : "h-9";
  const imgHeightClass =
    size === "xl"
      ? "h-[60px] sm:h-[72px]"
      : size === "lg"
        ? "h-[40px] sm:h-[48px]"
        : "h-[32px] sm:h-[36px]";
  const imgMaxWidthClass = size === "xl" ? "max-w-full" : "max-w-[240px]";

  if (logoUrl || mobileEmblemUrl) {
    // Use the dark-text wordmark directly on white cards (login/signup) when available.
    const effectiveLogoUrl = logoUrl ?? mobileEmblemUrl!;
    const isDantvedaWhiteWordmark = effectiveLogoUrl === "/images/dantveda-wordmark.png";
    const resolvedSrc = !onDark && isDantvedaWhiteWordmark
      ? "/images/dantveda-wordmark-dark.png"
      : effectiveLogoUrl;
    const useDarkPill = !onDark && !isDantvedaWhiteWordmark;

    return (
      <span
        className={
          useDarkPill
            ? "brand-primary-bg inline-flex max-w-full shrink-0 items-center rounded-xl px-3 py-1.5 shadow-sm"
            : "inline-flex max-w-full shrink-0 items-center"
        }
      >
        {mobileEmblemUrl && (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={mobileEmblemUrl}
            alt={clinicName}
            className="h-[36px] w-auto object-contain sm:hidden"
          />
        )}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={resolvedSrc}
          alt={clinicName}
          className={`${imgHeightClass} w-auto ${imgMaxWidthClass} object-contain ${mobileEmblemUrl ? "hidden sm:block" : ""}`}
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
