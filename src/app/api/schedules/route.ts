import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/auth";
import { logAudit, truncateIp } from "@/lib/audit";
import { createScheduleSchema } from "@/lib/validation";
import { isSoloEdition } from "@/lib/edition";

export async function GET(req: Request) {
  const { session, error } = await requireApiRole(req, ["ADMIN", "DOCTOR", "RECEPTIONIST", "PATIENT"]);
  if (error) return error;

  const where =
    session.role === "DOCTOR" && session.doctorId
      ? { doctorId: session.doctorId }
      : session.role === "PATIENT" || session.role === "RECEPTIONIST"
      ? {
          status: "OPEN",
          scheduledAt: { gte: new Date() },
          doctor: { user: { isActive: true } },
        }
      : {};

  const { searchParams } = new URL(req.url);
  const limit = Math.min(100, Math.max(1, Number(searchParams.get("limit") ?? 50) || 50));

  const schedules = await prisma.schedule.findMany({
    where,
    orderBy: { scheduledAt: "asc" },
    take: limit,
    include: {
      doctor: {
        select: {
          id: true,
          fullName: true,
          specialty: { select: { id: true, name: true } },
        },
      },
      _count: {
        select: { appointments: { where: { status: "BOOKED" } } },
      },
    },
  });

  return NextResponse.json({
    schedules: schedules.map((s) => ({
      id: s.id,
      title: s.title,
      scheduledAt: s.scheduledAt.toISOString(),
      maxPatients: s.maxPatients,
      bookedCount: s._count.appointments,
      seatsLeft: Math.max(0, s.maxPatients - s._count.appointments),
      status: s.status,
      doctor: s.doctor,
    })),
  });
}

export async function POST(req: Request) {
  const { session, error } = await requireApiRole(
    req,
    isSoloEdition() ? ["DOCTOR"] : ["ADMIN", "DOCTOR"],
    { checkCsrf: true }
  );
  if (error) return error;

  const body = await req.json().catch(() => null);
  const parsed = createScheduleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid schedule details." },
      { status: 400 }
    );
  }

  const targetDoctorId =
    session.role === "DOCTOR" ? session.doctorId : parsed.data.doctorId;

  if (!targetDoctorId) {
    return NextResponse.json({ error: "Doctor is required." }, { status: 400 });
  }

  const doctor = await prisma.doctorProfile.findUnique({ where: { id: targetDoctorId } });
  if (!doctor) {
    return NextResponse.json({ error: "Selected doctor not found." }, { status: 404 });
  }

  const scheduledDate = new Date(parsed.data.scheduledAt);
  if (Number.isNaN(scheduledDate.getTime()) || scheduledDate.getTime() < Date.now() - 60_000) {
    return NextResponse.json(
      { error: "Session date/time must be in the future." },
      { status: 400 }
    );
  }

  const schedule = await prisma.schedule.create({
    data: {
      doctorId: targetDoctorId,
      title: parsed.data.title,
      scheduledAt: scheduledDate,
      maxPatients: parsed.data.maxPatients,
      status: "OPEN",
    },
    include: {
      doctor: { select: { id: true, fullName: true, specialty: { select: { name: true } } } },
    },
  });

  await logAudit({
    actorUserId: session.userId,
    actorRole: session.role,
    action: "SCHEDULE_CREATED",
    resourceType: "SCHEDULE",
    resourceId: schedule.id,
    outcome: "SUCCESS",
    metadata: { maxPatients: schedule.maxPatients },
    ipPrefix: truncateIp(req.headers.get("x-forwarded-for") ?? req.headers.get("x-real-ip")),
  });

  return NextResponse.json({ schedule }, { status: 201 });
}
