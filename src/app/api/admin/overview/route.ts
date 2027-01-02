import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/auth";
import { blockInSoloMode } from "@/lib/edition";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const soloBlock = blockInSoloMode();
  if (soloBlock) return soloBlock;

  // Strictly read-only counts for Hospital Admin — zero medical content.
  const { error } = await requireApiRole(req, ["ADMIN"]);
  if (error) return error;

  const now = new Date();
  const [doctors, schedules, bills, recentLogins, backup] = await Promise.all([
    prisma.doctorProfile.findMany({
      select: {
        id: true,
        fullName: true,
        specialty: { select: { name: true } },
        user: { select: { isActive: true } },
      },
      orderBy: { fullName: "asc" },
    }),
    prisma.schedule.findMany({
      where: { status: "OPEN", scheduledAt: { gte: now } },
      select: {
        doctorId: true,
        maxPatients: true,
        _count: {
          select: {
            appointments: {
              where: { status: { notIn: ["CANCELLED", "UNCONFIRMED", "REJECTED"] } },
            },
          },
        },
      },
    }),
    prisma.bill.findMany({
      where: { status: { not: "CANCELLED" } },
      select: { doctorId: true, patientId: true, paidAmount: true, treatmentName: true },
      take: 2000,
    }),
    prisma.auditLog.findMany({
      where: {
        action: { in: ["AUTH_LOGIN_SUCCESS", "AUTH_LOGIN_FAILED", "RECEPTIONIST_DEACTIVATED", "DOCTOR_DEACTIVATED"] },
      },
      orderBy: { createdAt: "desc" },
      take: 25,
      select: {
        id: true,
        actorRole: true,
        action: true,
        outcome: true,
        createdAt: true,
      },
    }),
    prisma.backupStatus.findUnique({ where: { id: "default" } }),
  ]);

  const patientSets = new Map<string, Set<string>>();
  const collectionByDoctor = new Map<string, number>();
  const treatmentCounts = new Map<string, number>();

  for (const b of bills) {
    if (!patientSets.has(b.doctorId)) patientSets.set(b.doctorId, new Set());
    patientSets.get(b.doctorId)!.add(b.patientId);
    collectionByDoctor.set(b.doctorId, (collectionByDoctor.get(b.doctorId) ?? 0) + b.paidAmount);
    if (b.treatmentName) {
      treatmentCounts.set(b.treatmentName, (treatmentCounts.get(b.treatmentName) ?? 0) + 1);
    }
  }

  const freeSlotsByDoctor = new Map<string, number>();
  for (const s of schedules) {
    const free = Math.max(0, s.maxPatients - s._count.appointments);
    freeSlotsByDoctor.set(s.doctorId, (freeSlotsByDoctor.get(s.doctorId) ?? 0) + free);
  }

  const perDoctor = doctors.map((d) => ({
    id: d.id,
    fullName: d.fullName,
    specialty: d.specialty.name,
    isActive: d.user.isActive,
    patientsCount: patientSets.get(d.id)?.size ?? 0,
    collection: collectionByDoctor.get(d.id) ?? 0,
    freeSlots: freeSlotsByDoctor.get(d.id) ?? 0,
  }));

  const topTreatments = Array.from(treatmentCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([name, count]) => ({ name, count }));

  const envBackup = process.env.LAST_BACKUP_AT ? new Date(process.env.LAST_BACKUP_AT) : null;
  const lastBackupAt =
    backup?.lastBackupAt ?? (envBackup && !Number.isNaN(envBackup.getTime()) ? envBackup : null);
  const backupStale =
    !lastBackupAt || Date.now() - lastBackupAt.getTime() > 26 * 60 * 60 * 1000;

  return NextResponse.json(
    {
      perDoctor,
      topTreatments,
      recentActivity: recentLogins.map((l) => ({
        ...l,
        createdAt: l.createdAt.toISOString(),
      })),
      backupStale,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
