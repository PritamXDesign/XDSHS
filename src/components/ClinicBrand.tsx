import { ShieldCheck } from "lucide-react";

export function ClinicBrand({
  clinicName,
  logoUrl,
  size = "md",
  onDark = true,
}: {
  clinicName: string;
  logoUrl: string | null;
  size?: "sm" | "md" | "lg" | "xl";
  onDark?: boolean;
}) {
  const iconHeightClass = size === "lg" ? "h-12" : size === "sm" ? "h-8" : "h-9";
  const imgHeightClass =
    size === "xl"
      ? "h-[60px] sm:h-[72px]"
      : size === "lg"
        ? "h-[40px] sm:h-[48px]"
        : "h-[30px] sm:h-[36px]";
  const imgMaxWidthClass = size === "xl" ? "max-w-full" : "max-w-[240px]";

  if (logoUrl) {
    // Use the dark-text wordmark directly on white cards (login/signup) when available.
    const isDantvedaWhiteWordmark = logoUrl === "/images/dantveda-wordmark.png";
    const resolvedSrc = !onDark && isDantvedaWhiteWordmark
      ? "/images/dantveda-wordmark-dark.png"
      : logoUrl;
    const useDarkPill = !onDark && !isDantvedaWhiteWordmark;

    return (
      <span
        className={
          useDarkPill
            ? "brand-primary-bg inline-flex max-w-full shrink-0 items-center rounded-xl px-3 py-1.5 shadow-sm"
            : "inline-flex max-w-full shrink-0 items-center"
        }
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={resolvedSrc}
          alt={clinicName}
          className={`${imgHeightClass} w-auto ${imgMaxWidthClass} object-contain`}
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
