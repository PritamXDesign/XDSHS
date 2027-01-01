import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/auth";
import { logAudit, truncateIp } from "@/lib/audit";
import { isSoloEdition } from "@/lib/edition";

export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  const { session, error } = await requireApiRole(
    req,
    isSoloEdition() ? ["DOCTOR", "PATIENT"] : ["ADMIN", "DOCTOR", "PATIENT"],
    { checkCsrf: true }
  );
  if (error) return error;

  const appointment = await prisma.appointment.findUnique({
    where: { id: params.id },
    include: { schedule: { select: { doctorId: true } } },
  });

  if (!appointment) {
    return NextResponse.json({ error: "Appointment not found." }, { status: 404 });
  }

  const isAllowed =
    session.role === "ADMIN" ||
    (session.role === "PATIENT" && appointment.patientId === session.patientId) ||
    (session.role === "DOCTOR" && appointment.schedule.doctorId === session.doctorId);

  if (!isAllowed) {
    await logAudit({
      actorUserId: session.userId,
      actorRole: session.role,
      action: "APPOINTMENT_DELETE_DENIED",
      resourceType: "APPOINTMENT",
      resourceId: params.id,
      outcome: "DENIED",
    });
    return NextResponse.json({ error: "Access denied." }, { status: 403 });
  }

  await prisma.appointment.delete({ where: { id: params.id } });

  await logAudit({
    actorUserId: session.userId,
    actorRole: session.role,
    action: "APPOINTMENT_CANCELLED",
    resourceType: "APPOINTMENT",
    resourceId: params.id,
    outcome: "SUCCESS",
    ipPrefix: truncateIp(req.headers.get("x-forwarded-for") ?? req.headers.get("x-real-ip")),
  });

  return NextResponse.json({ ok: true });
}
