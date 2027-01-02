import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/auth";
import { isSoloEdition } from "@/lib/edition";
import { logAudit, truncateIp } from "@/lib/audit";
import { createBillSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const allowed = isSoloEdition()
    ? (["DOCTOR", "RECEPTIONIST", "PATIENT"] as const)
    : (["ADMIN", "DOCTOR", "RECEPTIONIST", "PATIENT"] as const);
  const { session, error } = await requireApiRole(req, [...allowed]);
  if (error) return error;

  const where =
    session.role === "PATIENT"
      ? { patientId: session.patientId ?? "" }
      : session.role === "DOCTOR"
      ? { doctorId: session.doctorId ?? "" }
      : {};

  const { searchParams } = new URL(req.url);
  const limit = Math.min(100, Math.max(1, Number(searchParams.get("limit") ?? 50) || 50));

  const bills = await prisma.bill.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: limit,
    include: {
      patient: { select: { id: true, fullName: true } },
      doctor: { select: { id: true, fullName: true } },
      appointment: { select: { id: true, queueNumber: true, schedule: { select: { title: true, scheduledAt: true } } } },
    },
  });

  return NextResponse.json({ bills }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: Request) {
  const allowed = isSoloEdition()
    ? (["DOCTOR", "RECEPTIONIST"] as const)
    : (["ADMIN", "DOCTOR", "RECEPTIONIST"] as const);
  const { session, error } = await requireApiRole(req, [...allowed], { checkCsrf: true });
  if (error) return error;

  const body = await req.json().catch(() => null);
  const parsed = createBillSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid bill details." },
      { status: 400 }
    );
  }

  const appt = await prisma.appointment.findUnique({
    where: { id: parsed.data.appointmentId },
    include: { schedule: { select: { doctorId: true } }, bill: true },
  });
  if (!appt) {
    return NextResponse.json({ error: "Appointment not found." }, { status: 404 });
  }
  if (appt.bill && appt.bill.status === "PAID" && session.role === "RECEPTIONIST") {
    return NextResponse.json(
      { error: "Only Admin or Doctor can edit a paid bill." },
      { status: 403 }
    );
  }

  const totalAmount = Math.max(
    0,
    parsed.data.consultationFee + parsed.data.procedureCharges - parsed.data.discount
  );
  const paidAmount = Math.min(totalAmount, parsed.data.paidAmount);
  const balanceAmount = Math.max(0, totalAmount - paidAmount);
  const status = paidAmount >= totalAmount && totalAmount > 0 ? "PAID" : paidAmount > 0 ? "PARTIAL" : "UNPAID";

  const treatmentName = parsed.data.treatmentName ?? appt.treatmentName ?? null;
  const treatmentPrice = parsed.data.treatmentPrice ?? appt.treatmentPrice ?? null;

  const bill = await prisma.$transaction(async (tx) => {
    const saved = await tx.bill.upsert({
      where: { appointmentId: appt.id },
      update: {
        consultationFee: parsed.data.consultationFee,
        procedureCharges: parsed.data.procedureCharges,
        treatmentName,
        treatmentPrice,
        discount: parsed.data.discount,
        totalAmount,
        paidAmount,
        balanceAmount,
        paymentMode: parsed.data.paymentMode ?? null,
        paymentReference: parsed.data.paymentReference ?? null,
        status,
        paidAt: status === "PAID" ? new Date() : null,
      },
      create: {
        appointmentId: appt.id,
        patientId: appt.patientId,
        doctorId: appt.schedule.doctorId,
        consultationFee: parsed.data.consultationFee,
        procedureCharges: parsed.data.procedureCharges,
        treatmentName,
        treatmentPrice,
        discount: parsed.data.discount,
        totalAmount,
        paidAmount,
        balanceAmount,
        paymentMode: parsed.data.paymentMode ?? null,
        paymentReference: parsed.data.paymentReference ?? null,
        status,
        createdByUserId: session.userId,
        paidAt: status === "PAID" ? new Date() : null,
      },
    });

    await tx.appointment.update({
      where: { id: appt.id },
      data: { paymentStatus: status },
    });

    return saved;
  });

  await logAudit({
    actorUserId: session.userId,
    actorRole: session.role,
    action: "BILL_SAVED",
    resourceType: "BILL",
    resourceId: bill.id,
    outcome: "SUCCESS",
    metadata: { totalAmount, paidAmount, status, paymentMode: bill.paymentMode },
    ipPrefix: truncateIp(req.headers.get("x-forwarded-for") ?? req.headers.get("x-real-ip")),
  });

  return NextResponse.json({ bill }, { status: 201 });
}
