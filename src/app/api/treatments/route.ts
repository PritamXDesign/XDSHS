import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/auth";
import { isSoloEdition } from "@/lib/edition";
import { logAudit, truncateIp } from "@/lib/audit";
import { treatmentSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { session, error } = await requireApiRole(req, [
    "ADMIN",
    "DOCTOR",
    "RECEPTIONIST",
    "PATIENT",
  ]);
  if (error) return error;

  const { searchParams } = new URL(req.url);
  const scope = searchParams.get("scope") ?? "all";
  const doctorId = searchParams.get("doctorId")?.trim() || null;
  const solo = isSoloEdition();

  let treatments;
  if (scope === "booking" && !solo && doctorId) {
    // Hospital edition: show only active treatments this doctor has enabled.
    const links = await prisma.doctorTreatment.findMany({
      where: {
        doctorId,
        treatment: { isActive: true },
      },
      include: { treatment: true },
      orderBy: [{ treatment: { sortOrder: "asc" } }, { treatment: { createdAt: "asc" } }],
    });
    treatments = links.map((l) => l.treatment);
  } else if (scope === "booking") {
    treatments = await prisma.treatment.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });
  } else {
    treatments = await prisma.treatment.findMany({
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });
  }

  let doctorTreatmentIds: string[] = [];
  if (!solo && session.role === "DOCTOR" && session.doctorId) {
    const links = await prisma.doctorTreatment.findMany({
      where: { doctorId: session.doctorId },
      select: { treatmentId: true },
    });
    doctorTreatmentIds = links.map((l) => l.treatmentId);
  }

  return NextResponse.json(
    { treatments, doctorTreatmentIds },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(req: Request) {
  const allowed = isSoloEdition() ? (["DOCTOR"] as const) : (["ADMIN"] as const);
  const { session, error } = await requireApiRole(req, [...allowed], { checkCsrf: true });
  if (error) return error;

  const body = await req.json().catch(() => null);
  const parsed = treatmentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid treatment details." },
      { status: 400 }
    );
  }

  const last = await prisma.treatment.findFirst({
    orderBy: { sortOrder: "desc" },
    select: { sortOrder: true },
  });

  const treatment = await prisma.treatment.create({
    data: {
      name: parsed.data.name,
      priceLabel: parsed.data.priceLabel?.trim() || null,
      startingPrice: parsed.data.startingPrice,
      isActive: parsed.data.isActive,
      sortOrder: (last?.sortOrder ?? -1) + 1,
    },
  });

  await logAudit({
    actorUserId: session.userId,
    actorRole: session.role,
    action: "TREATMENT_CREATED",
    resourceType: "TREATMENT",
    resourceId: treatment.id,
    outcome: "SUCCESS",
    metadata: { startingPrice: treatment.startingPrice },
    ipPrefix: truncateIp(req.headers.get("x-forwarded-for") ?? req.headers.get("x-real-ip")),
  });

  return NextResponse.json({ treatment }, { status: 201 });
}
