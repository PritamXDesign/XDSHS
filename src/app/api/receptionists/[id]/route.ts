import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/auth";
import { getMaxReceptionists, isSoloEdition } from "@/lib/edition";
import { logAudit, truncateIp } from "@/lib/audit";
import { staffStatusActionSchema } from "@/lib/validation";

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const solo = isSoloEdition();
  const { session, error } = await requireApiRole(
    req,
    solo ? ["DOCTOR"] : ["ADMIN"],
    { checkCsrf: true }
  );
  if (error) return error;

  const body = await req.json().catch(() => null);
  const parsed = staffStatusActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid action." }, { status: 400 });
  }

  const profile = await prisma.receptionistProfile.findUnique({
    where: { id: params.id },
    select: { id: true, userId: true, user: { select: { isActive: true } } },
  });
  if (!profile) {
    return NextResponse.json({ error: "Receptionist not found." }, { status: 404 });
  }

  if (profile.userId === session.userId) {
    return NextResponse.json(
      { error: "You cannot deactivate your own account." },
      { status: 403 }
    );
  }

  const ipPrefix = truncateIp(
    req.headers.get("x-forwarded-for") ?? req.headers.get("x-real-ip")
  );

  if (parsed.data.action === "DEACTIVATE") {
    // Soft-deactivate only: never delete account, profile, or historical records.
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: profile.userId },
        data: { isActive: false },
      });
      await tx.session.deleteMany({ where: { userId: profile.userId } });
    });

    await logAudit({
      actorUserId: session.userId,
      actorRole: session.role,
      action: "RECEPTIONIST_DEACTIVATED",
      resourceType: "RECEPTIONIST_PROFILE",
      resourceId: profile.id,
      outcome: "SUCCESS",
      ipPrefix,
    });

    return NextResponse.json({ ok: true, isActive: false });
  }

  // REACTIVATE: enforce active receptionist limit if currently inactive.
  if (!profile.user.isActive) {
    const maxReceptionists = getMaxReceptionists();
    const activeCount = await prisma.user.count({
      where: { role: "RECEPTIONIST", isActive: true },
    });
    if (activeCount >= maxReceptionists) {
      return NextResponse.json(
        { error: `Receptionist limit reached (${maxReceptionists}). Deactivate one to add another.` },
        { status: 409 }
      );
    }
  }

  await prisma.user.update({
    where: { id: profile.userId },
    data: { isActive: true },
  });

  await logAudit({
    actorUserId: session.userId,
    actorRole: session.role,
    action: "RECEPTIONIST_REACTIVATED",
    resourceType: "RECEPTIONIST_PROFILE",
    resourceId: profile.id,
    outcome: "SUCCESS",
    ipPrefix,
  });

  return NextResponse.json({ ok: true, isActive: true });
}
