import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { clearSessionCookie, requireApiRole } from "@/lib/auth";
import { decryptPii, encryptPii } from "@/lib/crypto";
import { maskAddress, maskEmail, maskNic, maskPhone } from "@/lib/privacy";
import { logAudit, truncateIp } from "@/lib/audit";
import { updatePatientProfileSchema } from "@/lib/validation";
import { isSoloEdition } from "@/lib/edition";

export async function GET(req: Request, { params }: { params: { id: string } }) {
  const { session, error } = await requireApiRole(
    req,
    isSoloEdition() ? ["DOCTOR", "PATIENT"] : ["ADMIN", "DOCTOR", "PATIENT"]
  );
  if (error) return error;

  const isSelf = session.role === "PATIENT" && session.patientId === params.id;

  if (session.role === "PATIENT" && !isSelf) {
    return NextResponse.json({ error: "Access denied." }, { status: 403 });
  }

  if (session.role === "DOCTOR") {
    const relationship = await prisma.appointment.findFirst({
      where: {
        patientId: params.id,
        schedule: { doctorId: session.doctorId ?? "" },
      },
      select: { id: true },
    });
    if (!relationship) {
      await logAudit({
        actorUserId: session.userId,
        actorRole: session.role,
        action: "PATIENT_READ_DENIED",
        resourceType: "PATIENT_PROFILE",
        resourceId: params.id,
        outcome: "DENIED",
      });
      return NextResponse.json({ error: "Access denied." }, { status: 403 });
    }
  }

  const patient = await prisma.patientProfile.findUnique({
    where: { id: params.id },
    include: { user: { select: { email: true } } },
  });
  if (!patient) {
    return NextResponse.json({ error: "Patient not found." }, { status: 404 });
  }

  await logAudit({
    actorUserId: session.userId,
    actorRole: session.role,
    action: "PATIENT_PII_ACCESSED",
    resourceType: "PATIENT_PROFILE",
    resourceId: patient.id,
    outcome: "SUCCESS",
    metadata: { self: isSelf },
    ipPrefix: truncateIp(req.headers.get("x-forwarded-for") ?? req.headers.get("x-real-ip")),
  });

  if (isSelf) {
    return NextResponse.json({
      id: patient.id,
      fullName: patient.fullName,
      email: patient.user.email,
      nic: decryptPii(patient.nicEncrypted),
      phone: decryptPii(patient.phoneEncrypted),
      address: decryptPii(patient.addressEncrypted),
      dob: decryptPii(patient.dobEncrypted),
    });
  }

  return NextResponse.json({
    id: patient.id,
    fullName: patient.fullName,
    emailMasked: maskEmail(patient.user.email),
    nicMasked: maskNic(decryptPii(patient.nicEncrypted)),
    phoneMasked: maskPhone(decryptPii(patient.phoneEncrypted)),
    addressMasked: maskAddress(decryptPii(patient.addressEncrypted)),
  });
}

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const { session, error } = await requireApiRole(req, ["PATIENT"], { checkCsrf: true });
  if (error) return error;

  if (session.patientId !== params.id) {
    return NextResponse.json({ error: "Access denied." }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = updatePatientProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid profile data." },
      { status: 400 }
    );
  }

  const updated = await prisma.patientProfile.update({
    where: { id: params.id },
    data: {
      fullName: parsed.data.fullName,
      phoneEncrypted: encryptPii(parsed.data.phone),
      addressEncrypted: encryptPii(parsed.data.address),
      dobEncrypted: encryptPii(parsed.data.dob),
    },
    select: { id: true, fullName: true },
  });

  await logAudit({
    actorUserId: session.userId,
    actorRole: session.role,
    action: "PATIENT_PROFILE_UPDATED",
    resourceType: "PATIENT_PROFILE",
    resourceId: params.id,
    outcome: "SUCCESS",
    ipPrefix: truncateIp(req.headers.get("x-forwarded-for") ?? req.headers.get("x-real-ip")),
  });

  return NextResponse.json({ patient: updated });
}

export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  const { session, error } = await requireApiRole(req, ["PATIENT"], { checkCsrf: true });
  if (error) return error;

  if (session.patientId !== params.id) {
    return NextResponse.json({ error: "Access denied." }, { status: 403 });
  }

  // Right-to-erasure: hard cascade deletes profile, appointments, and sessions.
  await prisma.user.delete({ where: { id: session.userId } });

  await logAudit({
    action: "PATIENT_ACCOUNT_ERASED",
    resourceType: "PATIENT_PROFILE",
    resourceId: params.id,
    outcome: "SUCCESS",
    ipPrefix: truncateIp(req.headers.get("x-forwarded-for") ?? req.headers.get("x-real-ip")),
  });

  const res = NextResponse.json({ ok: true });
  clearSessionCookie(res);
  return res;
}
