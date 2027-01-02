import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/auth";
import { isSoloEdition } from "@/lib/edition";
import { logAudit, truncateIp } from "@/lib/audit";

export const dynamic = "force-dynamic";

const STALE_BACKUP_HOURS = 26;

export async function GET(req: Request) {
  const allowed = isSoloEdition() ? (["DOCTOR"] as const) : (["ADMIN"] as const);
  const { error } = await requireApiRole(req, [...allowed]);
  if (error) return error;

  const status = await prisma.backupStatus.findUnique({ where: { id: "default" } });
  const envBackup = process.env.LAST_BACKUP_AT ? new Date(process.env.LAST_BACKUP_AT) : null;
  const lastBackupAt =
    status?.lastBackupAt ?? (envBackup && !Number.isNaN(envBackup.getTime()) ? envBackup : null);

  const ageHours = lastBackupAt
    ? (Date.now() - lastBackupAt.getTime()) / (1000 * 60 * 60)
    : null;
  const isStale = ageHours === null || ageHours > STALE_BACKUP_HOURS;

  return NextResponse.json(
    {
      lastBackupAt: lastBackupAt?.toISOString() ?? null,
      lastRestoreTestAt: status?.lastRestoreTestAt?.toISOString() ?? null,
      restoreTestStatus: status?.restoreTestStatus ?? "PENDING",
      retentionDays: 30,
      isStale,
      ageHours: ageHours !== null ? Math.round(ageHours * 10) / 10 : null,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(req: Request) {
  const allowed = isSoloEdition() ? (["DOCTOR"] as const) : (["ADMIN"] as const);
  const { session, error } = await requireApiRole(req, [...allowed], { checkCsrf: true });
  if (error) return error;

  const now = new Date();
  const updated = await prisma.backupStatus.upsert({
    where: { id: "default" },
    update: { lastRestoreTestAt: now, restoreTestStatus: "PASSED" },
    create: { id: "default", lastRestoreTestAt: now, restoreTestStatus: "PASSED" },
  });

  await logAudit({
    actorUserId: session.userId,
    actorRole: session.role,
    action: "BACKUP_RESTORE_TEST_RECORDED",
    resourceType: "BACKUP",
    outcome: "SUCCESS",
    ipPrefix: truncateIp(req.headers.get("x-forwarded-for") ?? req.headers.get("x-real-ip")),
  });

  return NextResponse.json({
    lastBackupAt: updated.lastBackupAt?.toISOString() ?? null,
    lastRestoreTestAt: updated.lastRestoreTestAt?.toISOString() ?? null,
    restoreTestStatus: updated.restoreTestStatus,
  });
}
