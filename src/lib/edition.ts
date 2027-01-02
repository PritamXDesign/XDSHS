import { NextResponse } from "next/server";

export type Edition = "hospital" | "solo";

export interface ClinicTheme {
  primary: string;
  primaryHover: string;
  onPrimary: string;
  accent: string;
  onAccent: string;
  bg: string;
  onBg: string;
}

export interface ClinicConfig {
  clinicName: string;
  clinicHours: string;
  clinicLogoUrl: string | null;
  clinicEmblemUrl: string | null;
  clinicWebsiteUrl: string | null;
  hasCustomName: boolean;
  theme: ClinicTheme;
}

// Eye-friendly default palette for all-day clinic use
const DEFAULT_PRIMARY = "#0F766E";
const DEFAULT_PRIMARY_HOVER = "#115E59";
const DEFAULT_ACCENT = "#D97706";
const DEFAULT_BG = "#F7F5F0";
const DEFAULT_BODY_TEXT = "#334155";

const HEX_COLOR_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

/**
 * Reads the active edition on the server from EDITION env var.
 * Defaults to "hospital" for any unset or unrecognized value.
 */
export function getEdition(): Edition {
  return process.env.EDITION?.trim().toLowerCase() === "solo" ? "solo" : "hospital";
}

export function isSoloEdition(): boolean {
  return getEdition() === "solo";
}

function normalizeHex(raw: string | undefined, fallback: string): string {
  const val = raw?.trim() ?? "";
  if (!HEX_COLOR_RE.test(val)) return fallback;
  if (val.length === 4) {
    const r = val.charAt(1);
    const g = val.charAt(2);
    const b = val.charAt(3);
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return val.toUpperCase();
}

function sanitizeLogoUrl(raw: string | undefined): string | null {
  const val = raw?.trim();
  if (!val) return null;
  // Auto-upgrade legacy opaque JPEG emblem path to the transparent PNG version.
  if (val === "/images/dantveda-emblem.jpg") {
    return "/images/dantveda-emblem.png";
  }
  if (val.startsWith("/")) return val;
  try {
    const parsed = new URL(val);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

function sanitizeWebsiteUrl(raw: string | undefined): string | null {
  const val = raw?.trim();
  if (!val) return null;
  try {
    const parsed = new URL(val);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
}

export function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Picks whichever text color (#0f172a slate or #ffffff white) gives higher WCAG contrast.
 */
export function getReadableTextColor(bgHex: string): string {
  return contrastRatio(bgHex, "#0f172a") >= contrastRatio(bgHex, "#ffffff")
    ? "#0f172a"
    : "#ffffff";
}

function darkenHex(hex: string, ratio = 0.14): string {
  const [r, g, b] = hexToRgb(hex);
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n * (1 - ratio))));
  const toHex = (n: number) => clamp(n).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

let cachedClinicKey = "";
let cachedClinicConfig: ClinicConfig | null = null;

export function getClinicConfig(): ClinicConfig {
  const key = [
    getEdition(),
    process.env.CLINIC_NAME ?? "",
    process.env.CLINIC_HOURS ?? "",
    process.env.CLINIC_LOGO_URL ?? "",
    process.env.CLINIC_EMBLEM_URL ?? "",
    process.env.CLINIC_WEBSITE_URL ?? "",
    process.env.CLINIC_COLOR_PRIMARY ?? "",
    process.env.CLINIC_COLOR_ACCENT ?? "",
    process.env.CLINIC_COLOR_BG ?? "",
  ].join("|");

  if (cachedClinicConfig && cachedClinicKey === key) {
    return cachedClinicConfig;
  }

  const customName = process.env.CLINIC_NAME?.trim();
  const clinicName = customName || (isSoloEdition() ? "Smart Health Clinic" : "Smart Health Solution");
  const clinicHours = process.env.CLINIC_HOURS?.trim() || "Mon–Sat · 9:00 AM – 6:00 PM";
  const clinicLogoUrl = sanitizeLogoUrl(process.env.CLINIC_LOGO_URL);
  const clinicEmblemUrl = sanitizeLogoUrl(process.env.CLINIC_EMBLEM_URL);
  const clinicWebsiteUrl = sanitizeWebsiteUrl(process.env.CLINIC_WEBSITE_URL);

  const primary = normalizeHex(process.env.CLINIC_COLOR_PRIMARY, DEFAULT_PRIMARY);
  const accent = normalizeHex(process.env.CLINIC_COLOR_ACCENT, DEFAULT_ACCENT);
  const bg = normalizeHex(process.env.CLINIC_COLOR_BG, DEFAULT_BG);

  const primaryHover =
    primary === DEFAULT_PRIMARY ? DEFAULT_PRIMARY_HOVER : darkenHex(primary, 0.14);
  const onBg = bg === DEFAULT_BG ? DEFAULT_BODY_TEXT : getReadableTextColor(bg);

  cachedClinicKey = key;
  cachedClinicConfig = {
    clinicName,
    clinicHours,
    clinicLogoUrl,
    clinicEmblemUrl,
    clinicWebsiteUrl,
    hasCustomName: Boolean(customName),
    theme: {
      primary,
      primaryHover,
      onPrimary: getReadableTextColor(primary),
      accent,
      onAccent: getReadableTextColor(accent),
      bg,
      onBg,
    },
  };

  return cachedClinicConfig;
}

/**
 * Returns the maximum number of active receptionists allowed.
 * Defaults: 2 in solo edition, 5 in hospital edition. Overridable via MAX_RECEPTIONISTS.
 */
export function getMaxReceptionists(): number {
  const raw = process.env.MAX_RECEPTIONISTS?.trim();
  if (raw) {
    const parsed = Number.parseInt(raw, 10);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return isSoloEdition() ? 2 : 5;
}

/**
 * Returns the maximum number of active doctors allowed, or null for unlimited.
 * Controlled via MAX_DOCTORS env var.
 */
export function getMaxDoctors(): number | null {
  const raw = process.env.MAX_DOCTORS?.trim();
  if (!raw) return null;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

/**
 * Returns a 404 NextResponse when a multi-doctor/hospital endpoint is called in solo mode.
 */
export function blockInSoloMode(): NextResponse | null {
  if (isSoloEdition()) {
    return NextResponse.json(
      { error: "This endpoint is not available in solo clinic edition." },
      { status: 404 }
    );
  }
  return null;
}
