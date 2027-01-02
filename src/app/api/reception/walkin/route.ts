import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/auth";
import { isSoloEdition } from "@/lib/edition";
import { computeBlindIndex, encryptPii } from "@/lib/crypto";
import { hashPassword } from "@/lib/password";
import { logAudit, truncateIp } from "@/lib/audit";
import { walkinSchema } from "@/lib/validation";
import { OTHER_TREATMENT_LABEL, OTHER_TREATMENT_VALUE } from "@/lib/treatments";

export async function POST(req: Request) {
  // Admin does no patient work (no walk-in tokens) in either edition.
  const { session, error } = await requireApiRole(req, ["DOCTOR", "RECEPTIONIST"], { checkCsrf: true });
  if (error) return error;

  const body = await req.json().catch(() => null);
  const parsed = walkinSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid walk-in details." },
      { status: 400 }
    );
  }

  const { scheduleId, phone, fullName, dob, nic, treatmentId, treatmentName } = parsed.data;
  const phoneBlindIndex = computeBlindIndex(phone);
  const nicValue = nic?.trim() || null;
  const nicBlindIndex = nicValue ? computeBlindIndex(nicValue) : null;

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
    const result = await prisma.$transaction(async (tx) => {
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
      if (schedule._count.appointments >= schedule.maxPatients) {
        throw new Error("SESSION_FULL");
      }

      // Fast phone-first reuse of existing patient profile
      let patient = phoneBlindIndex
        ? await tx.patientProfile.findFirst({ where: { phoneBlindIndex } })
        : null;

      if (!patient) {
        if (nicBlindIndex) {
          const existingNic = await tx.patientProfile.findUnique({ where: { nicBlindIndex } });
          if (existingNic) throw new Error("AADHAAR_EXISTS");
        }
        const placeholderEmail = `walkin-${randomBytes(8).toString("hex")}@walkin.local`;
        const randomPassword = randomBytes(24).toString("base64url");
        const createdUser = await tx.user.create({
          data: {
            email: placeholderEmail,
            passwordHash: await hashPassword(randomPassword),
            role: "PATIENT",
            isActive: false, // Walk-in stub; cannot sign in until claimed/upgraded
            patientProfile: {
              create: {
                fullName,
                nicEncrypted: nicValue ? encryptPii(nicValue) : null,
                nicBlindIndex,
                phoneEncrypted: encryptPii(phone),
                phoneBlindIndex,
                dobEncrypted: dob ? encryptPii(dob) : null,
              },
            },
          },
          include: { patientProfile: true },
        });
        patient = createdUser.patientProfile!;
      }

      const existing = await tx.appointment.findUnique({
        where: { patientId_scheduleId: { patientId: patient.id, scheduleId } },
      });
      if (existing) {
        throw new Error("ALREADY_BOOKED");
      }

      const tokenNumber = schedule._count.appointments + 1;
      const appointment = await tx.appointment.create({
        data: {
          patientId: patient.id,
          scheduleId,
          queueNumber: tokenNumber,
          source: "WALKIN",
          status: "ARRIVED",
          arrivedAt: new Date(),
          treatmentId: snapshotTreatmentId,
          treatmentName: snapshotTreatmentName,
          treatmentPrice: snapshotTreatmentPrice,
        },
        include: {
          patient: { select: { id: true, fullName: true } },
          schedule: { select: { title: true, scheduledAt: true } },
        },
      });

      return { appointment, reusedExisting: Boolean(phoneBlindIndex) };
    });

    await logAudit({
      actorUserId: session.userId,
      actorRole: session.role,
      action: "WALKIN_REGISTERED",
      resourceType: "APPOINTMENT",
      resourceId: result.appointment.id,
      outcome: "SUCCESS",
      metadata: { scheduleId, tokenNumber: result.appointment.queueNumber },
      ipPrefix: truncateIp(req.headers.get("x-forwarded-for") ?? req.headers.get("x-real-ip")),
    });

    return NextResponse.json(
      { appointment: result.appointment, tokenNumber: result.appointment.queueNumber },
      { status: 201 }
    );
  } catch (err) {
    const code = err instanceof Error ? err.message : "";
    if (code === "SESSION_UNAVAILABLE") return NextResponse.json({ error: "Session unavailable." }, { status: 404 });
    if (code === "DOCTOR_INACTIVE") return NextResponse.json({ error: "This doctor is currently inactive and cannot accept walk-ins." }, { status: 409 });
    if (code === "SESSION_FULL") return NextResponse.json({ error: "Session is full." }, { status: 409 });
    if (code === "ALREADY_BOOKED") return NextResponse.json({ error: "Patient already has a token for this session." }, { status: 409 });
    if (code === "AADHAAR_EXISTS") return NextResponse.json({ error: "Another patient is already registered with this Aadhaar No." }, { status: 409 });
    return NextResponse.json({ error: "Could not register walk-in." }, { status: 500 });
  }
}
