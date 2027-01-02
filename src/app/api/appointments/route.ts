import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/auth";
import { logAudit, truncateIp } from "@/lib/audit";
import { bookAppointmentSchema } from "@/lib/validation";
import { isSoloEdition } from "@/lib/edition";
import { OTHER_TREATMENT_LABEL, OTHER_TREATMENT_VALUE } from "@/lib/treatments";

export async function GET(req: Request) {
  const { session, error } = await requireApiRole(
    req,
    isSoloEdition() ? ["DOCTOR", "PATIENT"] : ["ADMIN", "DOCTOR", "PATIENT"]
  );
  if (error) return error;

  const where =
    session.role === "PATIENT" && session.patientId
      ? { patientId: session.patientId, status: { notIn: ["UNCONFIRMED", "REJECTED"] } }
      : session.role === "DOCTOR" && session.doctorId
      ? { schedule: { doctorId: session.doctorId }, status: { notIn: ["UNCONFIRMED", "REJECTED"] } }
      : { status: { notIn: ["UNCONFIRMED", "REJECTED"] } };

  const { searchParams } = new URL(req.url);
  const limit = Math.min(100, Math.max(1, Number(searchParams.get("limit") ?? 50) || 50));

  const appointments = await prisma.appointment.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: limit,
    include: {
      patient: { select: { id: true, fullName: true } },
      schedule: {
        select: {
          id: true,
          title: true,
          scheduledAt: true,
          status: true,
          doctor: {
            select: {
              id: true,
              fullName: true,
              specialty: { select: { name: true } },
            },
          },
        },
      },
    },
  });

  return NextResponse.json({ appointments }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: Request) {
  const { session, error } = await requireApiRole(req, ["PATIENT"], { checkCsrf: true });
  if (error) return error;

  if (!session.patientId) {
    return NextResponse.json({ error: "Patient profile missing." }, { status: 400 });
  }

  const body = await req.json().catch(() => null);
  const parsed = bookAppointmentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid schedule ID." }, { status: 400 });
  }

  const { scheduleId, treatmentId, treatmentName } = parsed.data;
  const patientId = session.patientId;

  let snapshotTreatmentId: string | null = null;
  let snapshotTreatmentName: string | null = null;
  let snapshotTreatmentPrice: number | null = null;

  if (treatmentId === OTHER_TREATMENT_VALUE || treatmentName === OTHER_TREATMENT_LABEL) {
    snapshotTreatmentName = OTHER_TREATMENT_LABEL;
    snapshotTreatmentPrice = 0;
  } else if (treatmentId) {
    const t = await prisma.treatment.findUnique({ where: { id: treatmentId } });
    if (t && t.isActive) {
      snapshotTreatmentId = t.id;
      snapshotTreatmentName = t.name;
      snapshotTreatmentPrice = t.startingPrice;
    }
  }

  try {
    const appointment = await prisma.$transaction(async (tx) => {
      const schedule = await tx.schedule.findUnique({
        where: { id: scheduleId },
        include: {
          doctor: { select: { user: { select: { isActive: true } } } },
          _count: {
            select: {
              appointments: {
                where: { status: { notIn: ["CANCELLED", "UNCONFIRMED", "REJECTED"] } },
              },
            },
          },
        },
      });

      if (!schedule || schedule.status !== "OPEN") {
        throw new Error("SESSION_UNAVAILABLE");
      }

      if (!schedule.doctor.user.isActive) {
        throw new Error("DOCTOR_INACTIVE");
      }

      if (schedule.scheduledAt.getTime() < Date.now()) {
        throw new Error("SESSION_PAST");
      }

      const existing = await tx.appointment.findUnique({
        where: { patientId_scheduleId: { patientId, scheduleId } },
      });
      if (existing) {
        throw new Error("ALREADY_BOOKED");
      }

      if (schedule._count.appointments >= schedule.maxPatients) {
        throw new Error("SESSION_FULL");
      }

      const queueNumber = schedule._count.appointments + 1;

      return tx.appointment.create({
        data: {
          patientId,
          scheduleId,
          queueNumber,
          status: "BOOKED",
          treatmentId: snapshotTreatmentId,
          treatmentName: snapshotTreatmentName,
          treatmentPrice: snapshotTreatmentPrice,
        },
        include: {
          schedule: {
            select: {
              title: true,
              scheduledAt: true,
              doctor: { select: { fullName: true } },
            },
          },
        },
      });
    });

    await logAudit({
      actorUserId: session.userId,
      actorRole: session.role,
      action: "APPOINTMENT_BOOKED",
      resourceType: "APPOINTMENT",
      resourceId: appointment.id,
      outcome: "SUCCESS",
      metadata: { scheduleId, queueNumber: appointment.queueNumber },
      ipPrefix: truncateIp(req.headers.get("x-forwarded-for") ?? req.headers.get("x-real-ip")),
    });

    return NextResponse.json({ appointment }, { status: 201 });
  } catch (err) {
    const code = err instanceof Error ? err.message : "";
    if (code === "SESSION_UNAVAILABLE") {
      return NextResponse.json({ error: "This session is not open for booking." }, { status: 404 });
    }
    if (code === "DOCTOR_INACTIVE") {
      return NextResponse.json(
        { error: "This doctor is currently inactive and cannot accept new appointments." },
        { status: 409 }
      );
    }
    if (code === "SESSION_PAST") {
      return NextResponse.json({ error: "Cannot book a past session." }, { status: 400 });
    }
    if (code === "ALREADY_BOOKED") {
      return NextResponse.json(
        { error: "You already have an appointment for this session." },
        { status: 409 }
      );
    }
    if (code === "SESSION_FULL") {
      return NextResponse.json({ error: "This session is fully booked." }, { status: 409 });
    }
    return NextResponse.json({ error: "Could not complete booking." }, { status: 500 });
  }
}
