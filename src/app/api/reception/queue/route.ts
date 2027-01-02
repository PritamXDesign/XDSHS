import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/auth";
import { isSoloEdition } from "@/lib/edition";
import { decryptPii } from "@/lib/crypto";
import { maskPhone } from "@/lib/privacy";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const allowed = isSoloEdition() ? ["DOCTOR", "RECEPTIONIST"] as const : ["ADMIN", "DOCTOR", "RECEPTIONIST"] as const;
  const { session, error } = await requireApiRole(req, [...allowed]);
  if (error) return error;

  const { searchParams } = new URL(req.url);
  const scope = searchParams.get("scope") ?? "today";
  const limit = Math.min(150, Math.max(1, Number(searchParams.get("limit") ?? 100) || 100));

  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date();
  end.setHours(23, 59, 59, 999);

  const scheduleFilter =
    scope === "all"
      ? {}
      : { scheduledAt: { gte: start, lte: end } };

  const appointments = await prisma.appointment.findMany({
    where: {
      // Confirmed queue only — pending/rejected Website Form requests live separately.
      status: { notIn: ["UNCONFIRMED", "REJECTED"] },
      ...(session.role === "DOCTOR" && session.doctorId
        ? { schedule: { ...scheduleFilter, doctorId: session.doctorId } }
        : { schedule: scheduleFilter }),
    },
    orderBy: [{ schedule: { scheduledAt: "asc" } }, { queueNumber: "asc" }],
    take: limit,
    select: {
      id: true,
      queueNumber: true,
      source: true,
      status: true,
      paymentStatus: true,
      treatmentId: true,
      treatmentName: true,
      treatmentPrice: true,
      notesEncrypted: true,
      arrivedAt: true,
      completedAt: true,
      createdAt: true,
      patient: {
        select: {
          id: true,
          fullName: true,
          phoneEncrypted: true,
        },
      },
      schedule: {
        select: {
          id: true,
          title: true,
          scheduledAt: true,
          doctor: { select: { id: true, fullName: true } },
        },
      },
      bill: {
        select: {
          id: true,
          totalAmount: true,
          paidAmount: true,
          balanceAmount: true,
          treatmentName: true,
          treatmentPrice: true,
          status: true,
        },
      },
    },
  });

  // Never include prescriptions, diagnosis, or medical notes here.
  return NextResponse.json(
    {
      queue: appointments.map((a) => ({
        id: a.id,
        tokenNumber: a.queueNumber,
        source: a.source,
        status: a.status,
        paymentStatus: a.paymentStatus,
        treatmentId: a.treatmentId,
        treatmentName: a.treatmentName,
        treatmentPrice: a.treatmentPrice,
        leadMessage: a.source === "WEBSITE_FORM" ? decryptPii(a.notesEncrypted) : null,
        arrivedAt: a.arrivedAt,
        completedAt: a.completedAt,
        patient: {
          id: a.patient.id,
          fullName: a.patient.fullName,
          phoneMasked: maskPhone(decryptPii(a.patient.phoneEncrypted)),
        },
        schedule: a.schedule,
        bill: a.bill,
      })),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
