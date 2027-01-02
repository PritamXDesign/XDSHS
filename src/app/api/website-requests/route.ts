import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/auth";
import { isSoloEdition } from "@/lib/edition";
import { decryptPii } from "@/lib/crypto";

export const dynamic = "force-dynamic";

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

export async function GET(req: Request) {
  // Admin does no patient work — strictly Doctor and Receptionist only.
  const { session, error } = await requireApiRole(req, ["DOCTOR", "RECEPTIONIST"]);
  if (error) return error;

  const solo = isSoloEdition();
  const isHospitalDoctor = !solo && session.role === "DOCTOR";
  const archiveCutoff = new Date(Date.now() - THIRTY_DAYS_MS);

  const doctorFilter =
    isHospitalDoctor && session.doctorId
      ? { schedule: { doctorId: session.doctorId } }
      : {};

  // In Hospital edition, Receptionist handles pending requests; Doctor sees rejected for their patients.
  const [pending, rejected] = await Promise.all([
    isHospitalDoctor
      ? Promise.resolve([])
      : prisma.appointment.findMany({
          where: {
            source: "WEBSITE_FORM",
            status: "UNCONFIRMED",
            ...doctorFilter,
          },
          orderBy: { createdAt: "desc" },
          take: 100,
          select: {
            id: true,
            status: true,
            treatmentName: true,
            treatmentPrice: true,
            notesEncrypted: true,
            createdAt: true,
            patient: { select: { id: true, fullName: true, phoneEncrypted: true } },
            schedule: { select: { id: true, title: true, scheduledAt: true, doctor: { select: { fullName: true } } } },
          },
        }),
    prisma.appointment.findMany({
      where: {
        source: "WEBSITE_FORM",
        status: "REJECTED",
        rejectedAt: { gte: archiveCutoff },
        ...doctorFilter,
      },
      orderBy: { rejectedAt: "desc" },
      take: 100,
      select: {
        id: true,
        status: true,
        treatmentName: true,
        treatmentPrice: true,
        notesEncrypted: true,
        createdAt: true,
        rejectedByName: true,
        rejectedAt: true,
        rejectReason: true,
        patient: { select: { id: true, fullName: true, phoneEncrypted: true } },
        schedule: { select: { id: true, title: true, scheduledAt: true, doctor: { select: { fullName: true } } } },
      },
    }),
  ]);

  const mapItem = (a: {
    id: string;
    status: string;
    treatmentName: string | null;
    treatmentPrice: number | null;
    notesEncrypted: string | null;
    createdAt: Date;
    rejectedByName?: string | null;
    rejectedAt?: Date | null;
    rejectReason?: string | null;
    patient: { id: string; fullName: string; phoneEncrypted: string | null };
    schedule: { id: string; title: string; scheduledAt: Date; doctor: { fullName: string } };
  }) => ({
    id: a.id,
    status: a.status,
    treatmentName: a.treatmentName,
    treatmentPrice: a.treatmentPrice,
    message: decryptPii(a.notesEncrypted),
    createdAt: a.createdAt.toISOString(),
    rejectedByName: a.rejectedByName ?? null,
    rejectedAt: a.rejectedAt?.toISOString() ?? null,
    rejectReason: a.rejectReason ?? null,
    patient: {
      id: a.patient.id,
      fullName: a.patient.fullName,
      phone: decryptPii(a.patient.phoneEncrypted),
    },
    schedule: {
      id: a.schedule.id,
      title: a.schedule.title,
      scheduledAt: a.schedule.scheduledAt.toISOString(),
      doctorName: a.schedule.doctor.fullName,
    },
  });

  return NextResponse.json(
    {
      pending: pending.map(mapItem),
      rejected: rejected.map(mapItem),
      pendingCount: pending.length,
      rejectedCount: rejected.length,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
