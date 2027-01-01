import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole, roleHomePath } from "@/lib/auth";
import { hashPassword, verifyPassword } from "@/lib/password";
import { logAudit, truncateIp } from "@/lib/audit";
import { checkRateLimit } from "@/lib/rate-limit";
import { changePasswordSchema } from "@/lib/validation";

export async function POST(req: Request) {
  const { session, error } = await requireApiRole(
    req,
    ["ADMIN", "DOCTOR", "RECEPTIONIST", "PATIENT"],
    { checkCsrf: true }
  );
  if (error) return error;

  const rate = checkRateLimit(`change-pw:${session.userId}`, 10, 15 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many password change attempts. Please wait and try again." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = changePasswordSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid password details." },
      { status: 400 }
    );
  }

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { id: true, role: true, passwordHash: true },
  });
  if (!user) {
    return NextResponse.json({ error: "Account not found." }, { status: 404 });
  }

  const ipPrefix = truncateIp(
    req.headers.get("x-forwarded-for") ?? req.headers.get("x-real-ip")
  );

  const valid = await verifyPassword(parsed.data.currentPassword, user.passwordHash);
  if (!valid) {
    await logAudit({
      actorUserId: session.userId,
      actorRole: session.role,
      action: "AUTH_PASSWORD_CHANGE_FAILED",
      resourceType: "USER",
      resourceId: session.userId,
      outcome: "DENIED",
      metadata: { reason: "wrong_current_password" },
      ipPrefix,
    });
    return NextResponse.json({ error: "Current password is incorrect." }, { status: 401 });
  }

  const newHash = await hashPassword(parsed.data.newPassword);

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: session.userId },
      data: { passwordHash: newHash, mustChangePassword: false },
    });
    // Revoke all other sessions while preserving the current session.
    await tx.session.deleteMany({
      where: {
        userId: session.userId,
        id: { not: session.sessionId },
      },
    });
  });

  await logAudit({
    actorUserId: session.userId,
    actorRole: session.role,
    action: "AUTH_PASSWORD_CHANGED",
    resourceType: "USER",
    resourceId: session.userId,
    outcome: "SUCCESS",
    metadata: { otherSessionsRevoked: true },
    ipPrefix,
  });

  return NextResponse.json({
    ok: true,
    redirectTo: roleHomePath(session.role),
  });
}
