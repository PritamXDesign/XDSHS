import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/auth";
import { isSoloEdition } from "@/lib/edition";
import { decryptPii } from "@/lib/crypto";
import { maskPhone } from "@/lib/privacy";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: { id: string } }) {
  const allowed = isSoloEdition()
    ? (["DOCTOR", "RECEPTIONIST", "PATIENT"] as const)
    : (["ADMIN", "DOCTOR", "RECEPTIONIST", "PATIENT"] as const);
  const { session, error } = await requireApiRole(req, [...allowed]);
  if (error) return error;

  if (session.role === "PATIENT" && session.patientId !== params.id) {
    return NextResponse.json({ error: "Access denied." }, { status: 403 });
  }

  const canSeeMedical =
    session.role === "DOCTOR" || (session.role === "PATIENT" && session.patientId === params.id);

  const patient = await prisma.patientProfile.findUnique({
    where: { id: params.id },
    include: {
      appointments: {
        orderBy: { createdAt: "desc" },
        include: {
          schedule: { include: { doctor: { select: { id: true, fullName: true } } } },
          bill: true,
          ...(canSeeMedical ? { prescription: true } : {}),
        },
      },
      followUps: {
        orderBy: { dueDate: "asc" },
      },
    },
  });

  if (!patient) {
    return NextResponse.json({ error: "Patient not found." }, { status: 404 });
  }

  const phone = decryptPii(patient.phoneEncrypted);

  return NextResponse.json({
    patient: {
      id: patient.id,
      fullName: patient.fullName,
      phone: canSeeMedical || session.role === "RECEPTIONIST" ? phone : maskPhone(phone),
      phoneMasked: maskPhone(phone),
    },
    canSeeMedical,
    appointments: patient.appointments.map((a) => ({
      id: a.id,
      tokenNumber: a.queueNumber,
      source: a.source,
      status: a.status,
      paymentStatus: a.paymentStatus,
      treatmentName: a.treatmentName,
      treatmentPrice: a.treatmentPrice,
      schedule: a.schedule,
      bill: a.bill,
      prescription:
        canSeeMedical && "prescription" in a && a.prescription
          ? {
              id: a.prescription.id,
              diagnosis: decryptPii(a.prescription.diagnosisEncrypted),
              notes: decryptPii(a.prescription.notesEncrypted),
              items: JSON.parse(a.prescription.itemsJson),
              followUpDate: a.prescription.followUpDate?.toISOString() ?? null,
              createdAt: a.prescription.createdAt.toISOString(),
            }
          : null,
    })),
    followUps: patient.followUps.map((f) => ({
      id: f.id,
      dueDate: f.dueDate.toISOString(),
      status: f.status,
    })),
  });
}
