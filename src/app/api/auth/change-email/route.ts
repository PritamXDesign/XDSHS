import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/auth";
import { verifyPassword } from "@/lib/password";
import { logAudit, truncateIp } from "@/lib/audit";
import { checkRateLimit } from "@/lib/rate-limit";
import { changeEmailSchema } from "@/lib/validation";

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000;

export async function POST(req: Request) {
  // Own account ONLY — always uses session.userId, never client-supplied userId.
  const { session, error } = await requireApiRole(
    req,
    ["ADMIN", "DOCTOR", "RECEPTIONIST", "PATIENT"],
    { checkCsrf: true }
  );
  if (error) return error;

  const ipPrefix = truncateIp(
    req.headers.get("x-forwarded-for") ?? req.headers.get("x-real-ip")
  );
  const rate = checkRateLimit(`change-email:${session.userId}:${ipPrefix ?? "local"}`, 10, 15 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many attempts. Please wait and try again." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = changeEmailSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid email details." },
      { status: 400 }
    );
  }

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: {
      id: true,
      email: true,
      role: true,
      passwordHash: true,
      failedLoginAttempts: true,
      lockedUntil: true,
    },
  });
  if (!user) {
    return NextResponse.json({ error: "Account not found." }, { status: 404 });
  }

  if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
    return NextResponse.json(
      { error: "Account temporarily locked due to repeated failed attempts. Try again later." },
      { status: 423 }
    );
  }

  const valid = await verifyPassword(parsed.data.currentPassword, user.passwordHash);
  if (!valid) {
    const attempts = user.failedLoginAttempts + 1;
    const lockedUntil = attempts >= MAX_FAILED_ATTEMPTS ? new Date(Date.now() + LOCKOUT_MS) : null;
    await prisma.user.update({
      where: { id: user.id },
      data: { failedLoginAttempts: attempts, lockedUntil },
    });

    await logAudit({
      actorUserId: session.userId,
      actorRole: session.role,
      action: "EMAIL_CHANGE_FAILED",
      resourceType: "USER",
      resourceId: session.userId,
      outcome: "DENIED",
      metadata: { attempts, locked: Boolean(lockedUntil) },
      ipPrefix,
    });

    return NextResponse.json({ error: "Current password is incorrect." }, { status: 401 });
  }

  const newEmail = parsed.data.newEmail;
  if (newEmail === user.email) {
    return NextResponse.json(
      { error: "New email must be different from your current email." },
      { status: 400 }
    );
  }

  const taken = await prisma.user.findUnique({
    where: { email: newEmail },
    select: { id: true },
  });
  if (taken) {
    return NextResponse.json(
      { error: "Another account is already using that email address." },
      { status: 409 }
    );
  }

  await prisma.user.update({
    where: { id: session.userId },
    data: {
      email: newEmail,
      failedLoginAttempts: 0,
      lockedUntil: null,
    },
  });

  // Never log old or new email address.
  await logAudit({
    actorUserId: session.userId,
    actorRole: session.role,
    action: "EMAIL_CHANGED",
    resourceType: "USER",
    resourceId: session.userId,
    outcome: "SUCCESS",
    ipPrefix,
  });

  return NextResponse.json({ ok: true, email: newEmail });
}
