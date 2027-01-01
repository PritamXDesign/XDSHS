import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/auth";
import { computeBlindIndex, decryptPii, encryptPii } from "@/lib/crypto";
import { logAudit, truncateIp } from "@/lib/audit";
import { updateDoctorProfileSchema } from "@/lib/validation";
import { blockInSoloMode, isSoloEdition } from "@/lib/edition";

export async function GET(req: Request, { params }: { params: { id: string } }) {
  const { session, error } = await requireApiRole(
    req,
    isSoloEdition() ? ["DOCTOR"] : ["ADMIN", "DOCTOR"]
  );
  if (error) return error;

  if (session.role === "DOCTOR" && session.doctorId !== params.id) {
    await logAudit({
      actorUserId: session.userId,
      actorRole: session.role,
      action: "DOCTOR_PROFILE_READ_DENIED",
      resourceType: "DOCTOR_PROFILE",
      resourceId: params.id,
      outcome: "DENIED",
    });
    return NextResponse.json({ error: "Access denied." }, { status: 403 });
  }

  const doctor = await prisma.doctorProfile.findUnique({
    where: { id: params.id },
    include: {
      user: { select: { email: true } },
      specialty: { select: { id: true, name: true } },
    },
  });

  if (!doctor) {
    return NextResponse.json({ error: "Doctor not found." }, { status: 404 });
  }

  await logAudit({
    actorUserId: session.userId,
    actorRole: session.role,
    action: "DOCTOR_PII_ACCESSED",
    resourceType: "DOCTOR_PROFILE",
    resourceId: doctor.id,
    outcome: "SUCCESS",
    ipPrefix: truncateIp(req.headers.get("x-forwarded-for") ?? req.headers.get("x-real-ip")),
  });

  return NextResponse.json({
    id: doctor.id,
    fullName: doctor.fullName,
    email: doctor.user.email,
    specialtyId: doctor.specialtyId,
    specialty: doctor.specialty,
    nic: decryptPii(doctor.nicEncrypted),
    phone: decryptPii(doctor.phoneEncrypted),
  });
}

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const { session, error } = await requireApiRole(
    req,
    isSoloEdition() ? ["DOCTOR"] : ["ADMIN", "DOCTOR"],
    { checkCsrf: true }
  );
  if (error) return error;

  if (session.role === "DOCTOR" && session.doctorId !== params.id) {
    return NextResponse.json({ error: "Access denied." }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = updateDoctorProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid profile data." },
      { status: 400 }
    );
  }

  const existing = await prisma.doctorProfile.findUnique({ where: { id: params.id } });
  if (!existing) {
    return NextResponse.json({ error: "Doctor not found." }, { status: 404 });
  }

  const data: Record<string, unknown> = { fullName: parsed.data.fullName };
  if (!isSoloEdition() && parsed.data.specialtyId !== undefined) {
    data.specialtyId = parsed.data.specialtyId;
  }
  if (parsed.data.phone !== undefined) data.phoneEncrypted = encryptPii(parsed.data.phone);
  if (parsed.data.nic !== undefined) {
    data.nicEncrypted = encryptPii(parsed.data.nic);
    data.nicBlindIndex = computeBlindIndex(parsed.data.nic);
  }

  const updated = await prisma.doctorProfile.update({
    where: { id: params.id },
    data,
    select: { id: true, fullName: true, specialtyId: true },
  });

  await logAudit({
    actorUserId: session.userId,
    actorRole: session.role,
    action: "DOCTOR_UPDATED",
    resourceType: "DOCTOR_PROFILE",
    resourceId: params.id,
    outcome: "SUCCESS",
    ipPrefix: truncateIp(req.headers.get("x-forwarded-for") ?? req.headers.get("x-real-ip")),
  });

  return NextResponse.json({ doctor: updated });
}

export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  const soloBlock = blockInSoloMode();
  if (soloBlock) return soloBlock;

  const { session, error } = await requireApiRole(req, ["ADMIN"], { checkCsrf: true });
  if (error) return error;

  const doctor = await prisma.doctorProfile.findUnique({
    where: { id: params.id },
    select: { id: true, userId: true },
  });
  if (!doctor) {
    return NextResponse.json({ error: "Doctor not found." }, { status: 404 });
  }

  await prisma.user.delete({ where: { id: doctor.userId } });

  await logAudit({
    actorUserId: session.userId,
    actorRole: session.role,
    action: "DOCTOR_DELETED",
    resourceType: "DOCTOR_PROFILE",
    resourceId: doctor.id,
    outcome: "SUCCESS",
    ipPrefix: truncateIp(req.headers.get("x-forwarded-for") ?? req.headers.get("x-real-ip")),
  });

  return NextResponse.json({ ok: true });
}
