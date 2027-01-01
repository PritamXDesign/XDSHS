import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  }
  return NextResponse.json({
    userId: session.userId,
    role: session.role,
    displayName: session.displayName,
    csrfToken: session.csrfToken,
    doctorId: session.doctorId,
    patientId: session.patientId,
  });
}
