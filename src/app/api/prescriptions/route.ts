import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/auth";
import { decryptPii, encryptPii } from "@/lib/crypto";
import { logAudit, truncateIp } from "@/lib/audit";
import { createPrescriptionSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  // Strictly DOCTOR and PATIENT only. RECEPTIONIST is never allowed medical data.
  const { session, error } = await requireApiRole(req, ["DOCTOR", "PATIENT"]);
  if (error) return error;

  const { searchParams } = new URL(req.url);
  const patientIdParam = searchParams.get("patientId");
  const limit = Math.min(100, Math.max(1, Number(searchParams.get("limit") ?? 50) || 50));

  const where =
    session.role === "PATIENT"
      ? { patientId: session.patientId ?? "" }
      : {
          doctorId: session.doctorId ?? "",
          ...(patientIdParam ? { patientId: patientIdParam } : {}),
        };

  const rows = await prisma.prescription.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: limit,
    include: {
      doctor: { select: { id: true, fullName: true, registrationNumber: true } },
      patient: { select: { id: true, fullName: true } },
      appointment: { select: { id: true, queueNumber: true, schedule: { select: { title: true, scheduledAt: true } } } },
    },
  });

  await logAudit({
    actorUserId: session.userId,
    actorRole: session.role,
    action: "PRESCRIPTION_LIST_VIEWED",
    resourceType: "PRESCRIPTION",
    outcome: "SUCCESS",
    metadata: { count: rows.length },
    ipPrefix: truncateIp(req.headers.get("x-forwarded-for") ?? req.headers.get("x-real-ip")),
  });

  return NextResponse.json(
    {
      prescriptions: rows.map((r) => ({
        id: r.id,
        appointmentId: r.appointmentId,
        doctor: r.doctor,
        patient: r.patient,
        appointment: r.appointment,
        diagnosis: decryptPii(r.diagnosisEncrypted),
        notes: decryptPii(r.notesEncrypted),
        items: JSON.parse(r.itemsJson),
        followUpDate: r.followUpDate?.toISOString() ?? null,
        createdAt: r.createdAt.toISOString(),
      })),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(req: Request) {
  const { session, error } = await requireApiRole(req, ["DOCTOR"], { checkCsrf: true });
  if (error) return error;

  const body = await req.json().catch(() => null);
  const parsed = createPrescriptionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid prescription data." },
      { status: 400 }
    );
  }

  const appt = await prisma.appointment.findUnique({
    where: { id: parsed.data.appointmentId },
    include: { schedule: { select: { doctorId: true } } },
  });
  if (!appt || appt.schedule.doctorId !== session.doctorId) {
    return NextResponse.json({ error: "Appointment not found or access denied." }, { status: 403 });
  }

  const followUpDate = parsed.data.followUpDate
    ? new Date(`${parsed.data.followUpDate}T09:00:00.000Z`)
    : null;

  const rx = await prisma.$transaction(async (tx) => {
    const saved = await tx.prescription.upsert({
      where: { appointmentId: appt.id },
      update: {
        diagnosisEncrypted: encryptPii(parsed.data.diagnosis),
        notesEncrypted: encryptPii(parsed.data.notes),
        itemsJson: JSON.stringify(parsed.data.items),
        followUpDate,
      },
      create: {
        appointmentId: appt.id,
        doctorId: session.doctorId!,
        patientId: appt.patientId,
        diagnosisEncrypted: encryptPii(parsed.data.diagnosis),
        notesEncrypted: encryptPii(parsed.data.notes),
        itemsJson: JSON.stringify(parsed.data.items),
        followUpDate,
      },
    });

    if (followUpDate) {
      await tx.followUpReminder.upsert({
        where: { prescriptionId: saved.id },
        update: { dueDate: followUpDate, status: "PENDING" },
        create: {
          patientId: appt.patientId,
          doctorId: session.doctorId!,
          prescriptionId: saved.id,
          dueDate: followUpDate,
          status: "PENDING",
        },
      });
    }

    await tx.appointment.update({
      where: { id: appt.id },
      data: { status: "DONE", completedAt: new Date() },
    });

    return saved;
  });

  await logAudit({
    actorUserId: session.userId,
    actorRole: session.role,
    action: "PRESCRIPTION_SAVED",
    resourceType: "PRESCRIPTION",
    resourceId: rx.id,
    outcome: "SUCCESS",
    metadata: { hasFollowUp: Boolean(followUpDate), itemCount: parsed.data.items.length },
    ipPrefix: truncateIp(req.headers.get("x-forwarded-for") ?? req.headers.get("x-real-ip")),
  });

  return NextResponse.json({ id: rx.id }, { status: 201 });
}
