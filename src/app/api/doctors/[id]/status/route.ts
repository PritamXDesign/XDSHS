import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/auth";
import { blockInSoloMode, getMaxDoctors } from "@/lib/edition";
import { logAudit, truncateIp } from "@/lib/audit";
import { staffStatusActionSchema } from "@/lib/validation";

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const soloBlock = blockInSoloMode();
  if (soloBlock) return soloBlock;

  const { session, error } = await requireApiRole(req, ["ADMIN"], { checkCsrf: true });
  if (error) return error;

  const body = await req.json().catch(() => null);
  const parsed = staffStatusActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid action." }, { status: 400 });
  }

  const doctor = await prisma.doctorProfile.findUnique({
    where: { id: params.id },
    select: { id: true, userId: true, user: { select: { isActive: true } } },
  });
  if (!doctor) {
    return NextResponse.json({ error: "Doctor not found." }, { status: 404 });
  }

  if (doctor.userId === session.userId) {
    return NextResponse.json(
      { error: "You cannot deactivate your own account." },
      { status: 403 }
    );
  }

  const ipPrefix = truncateIp(
    req.headers.get("x-forwarded-for") ?? req.headers.get("x-real-ip")
  );

  if (parsed.data.action === "DEACTIVATE") {
    // Soft-deactivate only: never delete account, profile, schedules, appointments, prescriptions, bills, or audit data.
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: doctor.userId },
        data: { isActive: false },
      });
      await tx.session.deleteMany({ where: { userId: doctor.userId } });
    });

    await logAudit({
      actorUserId: session.userId,
      actorRole: session.role,
      action: "DOCTOR_DEACTIVATED",
      resourceType: "DOCTOR_PROFILE",
      resourceId: doctor.id,
      outcome: "SUCCESS",
      ipPrefix,
    });

    return NextResponse.json({ ok: true, isActive: false });
  }

  if (!doctor.user.isActive) {
    const maxDoctors = getMaxDoctors();
    if (maxDoctors !== null) {
      const activeCount = await prisma.user.count({ where: { role: "DOCTOR", isActive: true } });
      if (activeCount >= maxDoctors) {
        return NextResponse.json(
          { error: `Doctor limit reached (${maxDoctors}). Deactivate one to add another.` },
          { status: 409 }
        );
      }
    }
  }

  await prisma.user.update({
    where: { id: doctor.userId },
    data: { isActive: true },
  });

  await logAudit({
    actorUserId: session.userId,
    actorRole: session.role,
    action: "DOCTOR_REACTIVATED",
    resourceType: "DOCTOR_PROFILE",
    resourceId: doctor.id,
    outcome: "SUCCESS",
    ipPrefix,
  });

  return NextResponse.json({ ok: true, isActive: true });
}
