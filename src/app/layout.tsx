import type { Metadata, Viewport } from "next";
import type { CSSProperties } from "react";
import { getClinicConfig } from "@/lib/edition";
import "./globals.css";

export const dynamic = "force-dynamic";

export function generateMetadata(): Metadata {
  const clinic = getClinicConfig();
  return {
    title: clinic.hasCustomName
      ? `${clinic.clinicName} — Smart Health Solution`
      : "Smart Health Solution — XD Studio",
    description: clinic.hasCustomName
      ? `${clinic.clinicName} · Powered by Smart Health Solution by XD Studio.`
      : "Clinic and hospital management, one system. Privacy-first scheduling maintained by XD Studio.",
    authors: [{ name: "XD Studio" }],
    creator: "XD Studio",
  };
}

export function generateViewport(): Viewport {
  const clinic = getClinicConfig();
  return {
    width: "device-width",
    initialScale: 1,
    viewportFit: "cover",
    themeColor: clinic.theme.primary,
  };
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const { theme } = getClinicConfig();
  const cssVars = {
    "--brand-primary": theme.primary,
    "--brand-primary-hover": theme.primaryHover,
    "--brand-on-primary": theme.onPrimary,
    "--brand-accent": theme.accent,
    "--brand-on-accent": theme.onAccent,
    "--brand-bg": theme.bg,
    "--brand-on-bg": theme.onBg,
  } as CSSProperties;

  return (
    <html lang="en" style={cssVars}>
      <body className="min-h-[100dvh] overflow-x-hidden">{children}</body>
    </html>
  );
}
