import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/auth";
import { computeBlindIndex, decryptPii, encryptPii } from "@/lib/crypto";
import { generateTempPassword, hashPassword } from "@/lib/password";
import { maskEmail, maskNic, maskPhone } from "@/lib/privacy";
import { logAudit, truncateIp } from "@/lib/audit";
import { createDoctorSchema } from "@/lib/validation";
import { blockInSoloMode, getMaxDoctors } from "@/lib/edition";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const soloBlock = blockInSoloMode();
  if (soloBlock) return soloBlock;

  const { session, error } = await requireApiRole(req, ["ADMIN", "DOCTOR", "PATIENT"]);
  if (error) return error;

  const isAdmin = session.role === "ADMIN";
  const now = new Date();

  const [doctors, activeCount, futureAppointments] = await Promise.all([
    prisma.doctorProfile.findMany({
      where: isAdmin ? {} : { user: { isActive: true } },
      orderBy: { fullName: "asc" },
      include: {
        specialty: { select: { id: true, name: true } },
        user: { select: { email: true, isActive: true, mustChangePassword: true } },
        _count: {
          select: {
            schedules: true,
          },
        },
      },
    }),
    prisma.user.count({ where: { role: "DOCTOR", isActive: true } }),
    isAdmin
      ? prisma.appointment.findMany({
          where: {
            status: { not: "CANCELLED" },
            schedule: { scheduledAt: { gte: now } },
          },
          select: { schedule: { select: { doctorId: true } } },
        })
      : Promise.resolve([]),
  ]);

  const futureCountByDoctor = new Map<string, number>();
  for (const appt of futureAppointments) {
    const id = appt.schedule.doctorId;
    futureCountByDoctor.set(id, (futureCountByDoctor.get(id) ?? 0) + 1);
  }

  // Least-privilege response: patients only see directory info (no NIC/phone/email).
  const data = doctors.map((d) => {
    const isSelf = session.doctorId === d.id;
    const futureAppointmentCount = futureCountByDoctor.get(d.id) ?? 0;

    return {
      id: d.id,
      userId: d.userId,
      fullName: d.fullName,
      specialty: d.specialty,
      consultationFee: d.consultationFee,
      scheduleCount: d._count.schedules,
      isActive: d.user.isActive,
      ...(isAdmin || isSelf
        ? {
            email: isSelf ? d.user.email : maskEmail(d.user.email),
            nicMasked: maskNic(decryptPii(d.nicEncrypted)),
            phoneMasked: maskPhone(decryptPii(d.phoneEncrypted)),
            mustChangePassword: d.user.mustChangePassword,
            futureAppointmentCount,
          }
        : {}),
    };
  });

  return NextResponse.json({
    doctors: data,
    activeCount,
    maxDoctors: getMaxDoctors(),
  });
}

export async function POST(req: Request) {
  const soloBlock = blockInSoloMode();
  if (soloBlock) return soloBlock;

  const { session, error } = await requireApiRole(req, ["ADMIN"], { checkCsrf: true });
  if (error) return error;

  const maxDoctors = getMaxDoctors();
  if (maxDoctors !== null) {
    const activeCount = await prisma.user.count({ where: { role: "DOCTOR", isActive: true } });
    if (activeCount >= maxDoctors) {
      return NextResponse.json(
        { error: `Doctor limit reached (${maxDoctors}). Deactivate one to add another.` },
        { status: 409 }
      );
    }
  }

  const body = await req.json().catch(() => null);
  const parsed = createDoctorSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid doctor details." },
      { status: 400 }
    );
  }

  const { email, fullName, specialtyId, nic, phone, consultationFee } = parsed.data;
  const nicBlindIndex = nic ? computeBlindIndex(nic) : null;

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

  const temporaryPassword = parsed.data.password || generateTempPassword();
  const passwordHash = await hashPassword(temporaryPassword);

  const created = await prisma.user.create({
    data: {
      email,
      passwordHash,
      role: "DOCTOR",
      mustChangePassword: true,
      doctorProfile: {
        create: {
          fullName,
          specialtyId,
          consultationFee,
          nicEncrypted: nic ? encryptPii(nic) : null,
          nicBlindIndex,
          phoneEncrypted: phone ? encryptPii(phone) : null,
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
      userId: created.id,
      fullName: created.doctorProfile?.fullName,
      specialty: created.doctorProfile?.specialty,
      consultationFee: created.doctorProfile?.consultationFee,
      temporaryPassword,
      mustChangePassword: true,
    },
    { status: 201 }
  );
}
