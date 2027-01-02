import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/auth";
import { decryptPii } from "@/lib/crypto";
import { maskAddress, maskEmail, maskNic, maskPhone } from "@/lib/privacy";
import { logAudit, truncateIp } from "@/lib/audit";
import { isSoloEdition } from "@/lib/edition";

export async function GET(req: Request) {
  const { session, error } = await requireApiRole(
    req,
    isSoloEdition() ? ["DOCTOR"] : ["ADMIN", "DOCTOR"]
  );
  if (error) return error;

  // Least-privilege: Doctors can ONLY see patients who booked a session with THEM.
  const where =
    session.role === "DOCTOR" && session.doctorId
      ? {
          appointments: {
            some: { schedule: { doctorId: session.doctorId } },
          },
        }
      : {};

  const { searchParams } = new URL(req.url);
  const limit = Math.min(100, Math.max(1, Number(searchParams.get("limit") ?? 50) || 50));
  const offset = Math.max(0, Number(searchParams.get("offset") ?? 0) || 0);

  const patients = await prisma.patientProfile.findMany({
    where,
    orderBy: { fullName: "asc" },
    take: limit,
    skip: offset,
    include: {
      user: { select: { email: true, createdAt: true } },
      _count: {
        select: {
          appointments:
            session.role === "DOCTOR" && session.doctorId
              ? { where: { schedule: { doctorId: session.doctorId } } }
              : true,
        },
      },
    },
  });

  await logAudit({
    actorUserId: session.userId,
    actorRole: session.role,
    action: "PATIENT_LIST_VIEWED",
    resourceType: "PATIENT_PROFILE",
    outcome: "SUCCESS",
    metadata: { count: patients.length, masked: true },
    ipPrefix: truncateIp(req.headers.get("x-forwarded-for") ?? req.headers.get("x-real-ip")),
  });

  return NextResponse.json(
    {
      patients: patients.map((p) => ({
        id: p.id,
        userId: p.userId,
        fullName: p.fullName,
        emailMasked: maskEmail(p.user.email),
        nicMasked: maskNic(decryptPii(p.nicEncrypted)),
        phoneMasked: maskPhone(decryptPii(p.phoneEncrypted)),
        addressMasked: maskAddress(decryptPii(p.addressEncrypted)),
        appointmentCount: p._count.appointments,
        createdAt: p.user.createdAt.toISOString(),
      })),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
