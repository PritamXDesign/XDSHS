import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/auth";
import { logAudit, truncateIp } from "@/lib/audit";
import { isSoloEdition } from "@/lib/edition";

export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  const { session, error } = await requireApiRole(
    req,
    isSoloEdition() ? ["DOCTOR"] : ["ADMIN", "DOCTOR"],
    { checkCsrf: true }
  );
  if (error) return error;

  const schedule = await prisma.schedule.findUnique({ where: { id: params.id } });
  if (!schedule) {
    return NextResponse.json({ error: "Session not found." }, { status: 404 });
  }

  if (session.role === "DOCTOR" && schedule.doctorId !== session.doctorId) {
    await logAudit({
      actorUserId: session.userId,
      actorRole: session.role,
      action: "SCHEDULE_DELETE_DENIED",
      resourceType: "SCHEDULE",
      resourceId: params.id,
      outcome: "DENIED",
    });
    return NextResponse.json({ error: "Access denied." }, { status: 403 });
  }

  await prisma.schedule.delete({ where: { id: params.id } });

  await logAudit({
    actorUserId: session.userId,
    actorRole: session.role,
    action: "SCHEDULE_DELETED",
    resourceType: "SCHEDULE",
    resourceId: params.id,
    outcome: "SUCCESS",
    ipPrefix: truncateIp(req.headers.get("x-forwarded-for") ?? req.headers.get("x-real-ip")),
  });

  return NextResponse.json({ ok: true });
}
