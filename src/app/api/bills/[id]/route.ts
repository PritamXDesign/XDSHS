import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/auth";
import { isSoloEdition } from "@/lib/edition";
import { logAudit, truncateIp } from "@/lib/audit";
import { updateBillSchema } from "@/lib/validation";

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  // Editing or cancelling a paid bill is strictly Doctor only (Admin does no patient/billing work).
  const { session, error } = await requireApiRole(req, ["DOCTOR"], { checkCsrf: true });
  if (error) return error;

  const bill = await prisma.bill.findUnique({ where: { id: params.id } });
  if (!bill) {
    return NextResponse.json({ error: "Bill not found." }, { status: 404 });
  }
  if (session.role === "DOCTOR" && bill.doctorId !== session.doctorId) {
    return NextResponse.json({ error: "Access denied." }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = updateBillSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid bill update." }, { status: 400 });
  }

  if (parsed.data.action === "CANCEL") {
    const cancelled = await prisma.$transaction(async (tx) => {
      const updated = await tx.bill.update({
        where: { id: bill.id },
        data: {
          status: "CANCELLED",
          cancelledAt: new Date(),
          cancelReason: parsed.data.cancelReason ?? "Cancelled by authorized staff",
        },
      });
      await tx.appointment.update({
        where: { id: bill.appointmentId },
        data: { paymentStatus: "UNPAID" },
      });
      return updated;
    });

    await logAudit({
      actorUserId: session.userId,
      actorRole: session.role,
      action: "BILL_CANCELLED",
      resourceType: "BILL",
      resourceId: bill.id,
      outcome: "SUCCESS",
      metadata: { previousStatus: bill.status },
      ipPrefix: truncateIp(req.headers.get("x-forwarded-for") ?? req.headers.get("x-real-ip")),
    });

    return NextResponse.json({ bill: cancelled });
  }

  if (!parsed.data.reason || parsed.data.reason.trim().length < 3) {
    return NextResponse.json(
      { error: "A reason is required to edit a bill after creation." },
      { status: 400 }
    );
  }

  const consultationFee = parsed.data.consultationFee ?? bill.consultationFee;
  const procedureCharges = parsed.data.procedureCharges ?? bill.procedureCharges;
  const discount = parsed.data.discount ?? bill.discount;
  const totalAmount = Math.max(0, consultationFee + procedureCharges - discount);
  const paidAmount = Math.min(totalAmount, parsed.data.paidAmount ?? bill.paidAmount);
  const balanceAmount = Math.max(0, totalAmount - paidAmount);
  const status = paidAmount >= totalAmount && totalAmount > 0 ? "PAID" : paidAmount > 0 ? "PARTIAL" : "UNPAID";

  const updated = await prisma.$transaction(async (tx) => {
    const saved = await tx.bill.update({
      where: { id: bill.id },
      data: {
        consultationFee,
        procedureCharges,
        discount,
        totalAmount,
        originalTotalAmount: bill.originalTotalAmount ?? bill.totalAmount,
        editReason: parsed.data.reason?.trim() ?? null,
        lastEditedByUserId: session.userId,
        lastEditedByName: session.displayName,
        lastEditedAt: new Date(),
        paidAmount,
        balanceAmount,
        paymentMode: parsed.data.paymentMode ?? bill.paymentMode,
        paymentReference: parsed.data.paymentReference ?? bill.paymentReference,
        status,
      },
    });
    await tx.appointment.update({
      where: { id: bill.appointmentId },
      data: { paymentStatus: status },
    });
    return saved;
  });

  await logAudit({
    actorUserId: session.userId,
    actorRole: session.role,
    action: "BILL_EDITED",
    resourceType: "BILL",
    resourceId: bill.id,
    outcome: "SUCCESS",
    metadata: {
      previousStatus: bill.status,
      originalTotalAmount: bill.originalTotalAmount ?? bill.totalAmount,
      totalAmount,
      paidAmount,
      hasReason: true,
    },
    ipPrefix: truncateIp(req.headers.get("x-forwarded-for") ?? req.headers.get("x-real-ip")),
  });

  return NextResponse.json({ bill: updated });
}
