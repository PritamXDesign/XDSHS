import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/auth";
import { blockInSoloMode } from "@/lib/edition";
import { logAudit, truncateIp } from "@/lib/audit";
import { doctorTreatmentsSchema } from "@/lib/validation";

export async function PUT(req: Request) {
  const soloBlock = blockInSoloMode();
  if (soloBlock) return soloBlock;

  const { session, error } = await requireApiRole(req, ["DOCTOR"], { checkCsrf: true });
  if (error) return error;

  if (!session.doctorId) {
    return NextResponse.json({ error: "Doctor profile missing." }, { status: 400 });
  }

  const body = await req.json().catch(() => null);
  const parsed = doctorTreatmentsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid treatments selection." }, { status: 400 });
  }

  const doctorId = session.doctorId;
  const uniqueIds = Array.from(new Set(parsed.data.treatmentIds));

  // Keep only valid hospital treatments
  const validTreatments = uniqueIds.length
    ? await prisma.treatment.findMany({
        where: { id: { in: uniqueIds } },
        select: { id: true },
      })
    : [];
  const validIds = validTreatments.map((t) => t.id);

  await prisma.$transaction([
    prisma.doctorTreatment.deleteMany({ where: { doctorId } }),
    ...(validIds.length > 0
      ? [
          prisma.doctorTreatment.createMany({
            data: validIds.map((treatmentId) => ({ doctorId, treatmentId })),
          }),
        ]
      : []),
  ]);

  await logAudit({
    actorUserId: session.userId,
    actorRole: session.role,
    action: "DOCTOR_TREATMENTS_UPDATED",
    resourceType: "DOCTOR_PROFILE",
    resourceId: doctorId,
    outcome: "SUCCESS",
    metadata: { count: validIds.length },
    ipPrefix: truncateIp(req.headers.get("x-forwarded-for") ?? req.headers.get("x-real-ip")),
  });

  return NextResponse.json({ doctorTreatmentIds: validIds });
}
