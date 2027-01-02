import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/auth";
import { isSoloEdition } from "@/lib/edition";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { session, error } = await requireApiRole(req, ["DOCTOR"]);
  if (error) return error;

  const now = new Date();
  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);
  const todayEnd = new Date(now);
  todayEnd.setHours(23, 59, 59, 999);

  const yesterdayStart = new Date(todayStart);
  yesterdayStart.setDate(yesterdayStart.getDate() - 1);
  const yesterdayEnd = new Date(todayStart.getTime() - 1);

  const doctorFilter = session.doctorId ? { doctorId: session.doctorId } : {};
  const solo = isSoloEdition();

  const [todayPatients, pendingRequests, yesterdayBills, backup] = await Promise.all([
    prisma.appointment.count({
      where: {
        status: { notIn: ["UNCONFIRMED", "REJECTED", "CANCELLED"] },
        schedule: {
          ...doctorFilter,
          scheduledAt: { gte: todayStart, lte: todayEnd },
        },
      },
    }),
    prisma.appointment.count({
      where: {
        source: "WEBSITE_FORM",
        status: "UNCONFIRMED",
        ...(solo ? {} : { schedule: doctorFilter }),
      },
    }),
    prisma.bill.aggregate({
      where: {
        ...doctorFilter,
        status: { not: "CANCELLED" },
        createdAt: { gte: yesterdayStart, lte: yesterdayEnd },
      },
      _sum: { paidAmount: true },
    }),
    prisma.backupStatus.findUnique({ where: { id: "default" } }),
  ]);

  const envBackup = process.env.LAST_BACKUP_AT ? new Date(process.env.LAST_BACKUP_AT) : null;
  const lastBackupAt =
    backup?.lastBackupAt ?? (envBackup && !Number.isNaN(envBackup.getTime()) ? envBackup : null);
  const backupStale =
    !lastBackupAt || Date.now() - lastBackupAt.getTime() > 26 * 60 * 60 * 1000;

  return NextResponse.json(
    {
      todayPatients,
      pendingRequests,
      yesterdayCollection: yesterdayBills._sum.paidAmount ?? 0,
      backupStale,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
