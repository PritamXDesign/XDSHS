import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/auth";
import { computeBlindIndex, decryptPii, encryptPii } from "@/lib/crypto";
import { hashPassword } from "@/lib/password";
import { maskEmail, maskNic, maskPhone } from "@/lib/privacy";
import { logAudit, truncateIp } from "@/lib/audit";
import { createDoctorSchema } from "@/lib/validation";
import { blockInSoloMode } from "@/lib/edition";

export async function GET(req: Request) {
  const soloBlock = blockInSoloMode();
  if (soloBlock) return soloBlock;

  const { session, error } = await requireApiRole(req, ["ADMIN", "DOCTOR", "PATIENT"]);
  if (error) return error;

  const doctors = await prisma.doctorProfile.findMany({
    orderBy: { fullName: "asc" },
    include: {
      specialty: { select: { id: true, name: true } },
      user: { select: { email: true, isActive: true } },
      _count: { select: { schedules: true } },
    },
  });

  // Least-privilege response: patients only see directory info (no NIC/phone/email).
  const data = doctors.map((d) => {
    const isAdmin = session.role === "ADMIN";
    const isSelf = session.doctorId === d.id;
    return {
      id: d.id,
      userId: d.userId,
      fullName: d.fullName,
      specialty: d.specialty,
      scheduleCount: d._count.schedules,
      isActive: d.user.isActive,
      ...(isAdmin || isSelf
        ? {
            email: isSelf ? d.user.email : maskEmail(d.user.email),
            nicMasked: maskNic(decryptPii(d.nicEncrypted)),
            phoneMasked: maskPhone(decryptPii(d.phoneEncrypted)),
          }
        : {}),
    };
  });

  return NextResponse.json({ doctors: data });
}

export async function POST(req: Request) {
  const soloBlock = blockInSoloMode();
  if (soloBlock) return soloBlock;

  const { session, error } = await requireApiRole(req, ["ADMIN"], { checkCsrf: true });
  if (error) return error;

  const body = await req.json().catch(() => null);
  const parsed = createDoctorSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid doctor details." },
      { status: 400 }
    );
  }

  const { email, password, fullName, specialtyId, nic, phone } = parsed.data;
  const nicBlindIndex = computeBlindIndex(nic);

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return NextResponse.json({ error: "A user with that email already exists." }, { status: 409 });
  }

  if (nicBlindIndex) {
    const existingNic = await prisma.doctorProfile.findUnique({ where: { nicBlindIndex } });
    if (existingNic) {
      return NextResponse.json({ error: "A doctor with that ID already exists." }, { status: 409 });
    }
  }

  const specialty = await prisma.specialty.findUnique({ where: { id: specialtyId } });
  if (!specialty) {
    return NextResponse.json({ error: "Selected specialty does not exist." }, { status: 400 });
  }

  const passwordHash = await hashPassword(password);

  const created = await prisma.user.create({
    data: {
      email,
      passwordHash,
      role: "DOCTOR",
      doctorProfile: {
        create: {
          fullName,
          specialtyId,
          nicEncrypted: encryptPii(nic),
          nicBlindIndex,
          phoneEncrypted: encryptPii(phone),
        },
      },
    },
    include: {
      doctorProfile: {
        include: { specialty: { select: { id: true, name: true } } },
      },
    },
  });

  await logAudit({
    actorUserId: session.userId,
    actorRole: session.role,
    action: "DOCTOR_CREATED",
    resourceType: "DOCTOR_PROFILE",
    resourceId: created.doctorProfile?.id,
    outcome: "SUCCESS",
    metadata: { specialtyId },
    ipPrefix: truncateIp(req.headers.get("x-forwarded-for") ?? req.headers.get("x-real-ip")),
  });

  return NextResponse.json(
    {
      id: created.doctorProfile?.id,
      fullName: created.doctorProfile?.fullName,
      specialty: created.doctorProfile?.specialty,
    },
    { status: 201 }
  );
}
