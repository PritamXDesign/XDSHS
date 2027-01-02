export function formatFooterCopyright(clinicName?: string, hasCustomName?: boolean): string {
  const year = new Date().getFullYear();
  const isCustom =
    hasCustomName ??
    (Boolean(clinicName?.trim()) &&
      clinicName?.trim() !== "Smart Health Solution" &&
      clinicName?.trim() !== "Smart Health Clinic");

  if (isCustom && clinicName?.trim()) {
    return `\u00A9 ${year} ${clinicName.trim()} \u00B7 \u00A9 ${year} Pritamxdesign`;
  }
  return `\u00A9 ${year} Pritamxdesign`;
}

export function AppFooter({
  clinicName,
  hasCustomName,
  maxWidthClass = "max-w-6xl",
  paddingClass = "py-6",
}: {
  clinicName?: string;
  hasCustomName?: boolean;
  maxWidthClass?: string;
  paddingClass?: string;
}) {
  return (
    <footer className={`border-t border-slate-200 bg-white/80 ${paddingClass}`}>
      <div
        className={`mx-auto flex w-full ${maxWidthClass} flex-col items-center justify-between gap-2 px-4 text-center text-xs text-slate-500 sm:flex-row sm:px-6 sm:text-left`}
      >
        <span>{formatFooterCopyright(clinicName, hasCustomName)}</span>
        <span>Smart Health Solution &middot; Powered by XD Studio</span>
      </div>
    </footer>
  );
}
