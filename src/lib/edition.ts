import { NextResponse } from "next/server";

export type Edition = "hospital" | "solo";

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

export function getClinicConfig() {
  return {
    clinicName: process.env.CLINIC_NAME?.trim() || "Smart Health Clinic",
    clinicHours: process.env.CLINIC_HOURS?.trim() || "Mon–Sat · 9:00 AM – 6:00 PM",
  };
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
