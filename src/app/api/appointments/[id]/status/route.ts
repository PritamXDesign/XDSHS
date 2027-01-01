import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/auth";
import { isSoloEdition } from "@/lib/edition";
import { logAudit, truncateIp } from "@/lib/audit";
import { appointmentStatusSchema } from "@/lib/validation";

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const allowed = isSoloEdition() ? ["DOCTOR", "RECEPTIONIST"] as const : ["ADMIN", "DOCTOR", "RECEPTIONIST"] as const;
  const { session, error } = await requireApiRole(req, [...allowed], { checkCsrf: true });
  if (error) return error;

  const body = await req.json().catch(() => null);
  const parsed = appointmentStatusSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid status update." }, { status: 400 });
  }

  const appt = await prisma.appointment.findUnique({
    where: { id: params.id },
    include: { schedule: { select: { doctorId: true } } },
  });
  if (!appt) {
    return NextResponse.json({ error: "Appointment not found." }, { status: 404 });
  }

  if (session.role === "DOCTOR" && appt.schedule.doctorId !== session.doctorId) {
    return NextResponse.json({ error: "Access denied." }, { status: 403 });
  }

  const data: Record<string, unknown> = {};
  if (parsed.data.status) {
    data.status = parsed.data.status;
    if (parsed.data.status === "ARRIVED" && !appt.arrivedAt) data.arrivedAt = new Date();
    if (parsed.data.status === "DONE") data.completedAt = new Date();
  }
  if (parsed.data.paymentStatus) {
    data.paymentStatus = parsed.data.paymentStatus;
  }

  const updated = await prisma.appointment.update({
    where: { id: params.id },
    data,
    select: { id: true, status: true, paymentStatus: true, queueNumber: true },
  });

  await logAudit({
    actorUserId: session.userId,
    actorRole: session.role,
    action: "APPOINTMENT_STATUS_UPDATED",
    resourceType: "APPOINTMENT",
    resourceId: params.id,
    outcome: "SUCCESS",
    metadata: { status: updated.status, paymentStatus: updated.paymentStatus },
    ipPrefix: truncateIp(req.headers.get("x-forwarded-for") ?? req.headers.get("x-real-ip")),
  });

  return NextResponse.json({ appointment: updated });
}
