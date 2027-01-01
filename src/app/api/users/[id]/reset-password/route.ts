import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/auth";
import { isSoloEdition } from "@/lib/edition";
import { generateTempPassword, hashPassword } from "@/lib/password";
import { logAudit, truncateIp } from "@/lib/audit";
import { checkRateLimit } from "@/lib/rate-limit";
import { resetPasswordSchema } from "@/lib/validation";

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const solo = isSoloEdition();
  // Hospital: ADMIN only. Solo: DOCTOR only. RECEPTIONIST & PATIENT never allowed.
  const { session, error } = await requireApiRole(
    req,
    solo ? ["DOCTOR"] : ["ADMIN"],
    { checkCsrf: true }
  );
  if (error) return error;

  const rate = checkRateLimit(`reset-pw:${session.userId}`, 20, 15 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many reset attempts. Please wait and try again." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  const body = await req.json().catch(() => ({}));
  const parsed = resetPasswordSchema.safeParse(body ?? {});
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid temporary password." },
      { status: 400 }
    );
  }

  const target = await prisma.user.findUnique({
    where: { id: params.id },
    select: { id: true, role: true },
  });
  if (!target) {
    return NextResponse.json({ error: "User not found." }, { status: 404 });
  }

  const allowedTargets = solo
    ? new Set(["RECEPTIONIST", "PATIENT"])
    : new Set(["DOCTOR", "RECEPTIONIST", "PATIENT"]);

  const ipPrefix = truncateIp(
    req.headers.get("x-forwarded-for") ?? req.headers.get("x-real-ip")
  );

  if (!allowedTargets.has(target.role)) {
    await logAudit({
      actorUserId: session.userId,
      actorRole: session.role,
      action: "AUTH_PASSWORD_RESET_DENIED",
      resourceType: "USER",
      resourceId: target.id,
      outcome: "DENIED",
      metadata: { targetRole: target.role },
      ipPrefix,
    });
    return NextResponse.json(
      { error: "You cannot reset this account's password." },
      { status: 403 }
    );
  }

  const temporaryPassword = parsed.data.temporaryPassword || generateTempPassword();
  const passwordHash = await hashPassword(temporaryPassword);

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: target.id },
      data: {
        passwordHash,
        mustChangePassword: true,
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    });
    // Revoke ALL existing sessions of the target user.
    await tx.session.deleteMany({ where: { userId: target.id } });
  });

  // Never log the temporary password or hash.
  await logAudit({
    actorUserId: session.userId,
    actorRole: session.role,
    action: "AUTH_PASSWORD_RESET",
    resourceType: "USER",
    resourceId: target.id,
    outcome: "SUCCESS",
    metadata: { targetRole: target.role, sessionsRevoked: true },
    ipPrefix,
  });

  return NextResponse.json({
    ok: true,
    temporaryPassword,
    mustChangePassword: true,
  });
}
