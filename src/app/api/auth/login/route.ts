import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyPassword } from "@/lib/password";
import {
  attachSessionCookie,
  createSession,
  roleHomePath,
  verifySameOrigin,
  type Role,
} from "@/lib/auth";
import { logAudit, truncateIp } from "@/lib/audit";
import { checkRateLimit } from "@/lib/rate-limit";
import { loginSchema } from "@/lib/validation";
import { isSoloEdition } from "@/lib/edition";

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  }

  const ipPrefix = truncateIp(
    req.headers.get("x-forwarded-for") ?? req.headers.get("x-real-ip")
  );
  const rate = checkRateLimit(`login:${ipPrefix ?? "local"}`, 20, 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many login attempts. Please wait and try again." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Please enter a valid email and password." },
      { status: 400 }
    );
  }

  const { email, password } = parsed.data;
  const user = await prisma.user.findUnique({ where: { email } });

  if (!user) {
    await logAudit({
      action: "AUTH_LOGIN_FAILED",
      resourceType: "USER",
      outcome: "DENIED",
      metadata: { reason: "unknown" },
      ipPrefix,
    });
    return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
  }

  if (!user.isActive) {
    await logAudit({
      actorUserId: user.id,
      actorRole: user.role,
      action: "AUTH_LOGIN_INACTIVE",
      resourceType: "USER",
      resourceId: user.id,
      outcome: "DENIED",
      ipPrefix,
    });
    return NextResponse.json(
      { error: "Your account has been deactivated. Contact your administrator." },
      { status: 403 }
    );
  }

  if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
    await logAudit({
      actorUserId: user.id,
      actorRole: user.role,
      action: "AUTH_LOGIN_LOCKED",
      resourceType: "USER",
      resourceId: user.id,
      outcome: "DENIED",
      ipPrefix,
    });
    return NextResponse.json(
      { error: "Account temporarily locked due to repeated failed attempts. Try again later." },
      { status: 423 }
    );
  }

  if (isSoloEdition() && user.role === "ADMIN") {
    await logAudit({
      actorUserId: user.id,
      actorRole: user.role,
      action: "AUTH_LOGIN_EDITION_BLOCKED",
      resourceType: "USER",
      resourceId: user.id,
      outcome: "DENIED",
      ipPrefix,
    });
    return NextResponse.json(
      { error: "Admin portal is disabled in solo clinic edition." },
      { status: 403 }
    );
  }

  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) {
    const attempts = user.failedLoginAttempts + 1;
    const lockedUntil = attempts >= MAX_FAILED_ATTEMPTS ? new Date(Date.now() + LOCKOUT_MS) : null;
    await prisma.user.update({
      where: { id: user.id },
      data: { failedLoginAttempts: attempts, lockedUntil },
    });

    await logAudit({
      actorUserId: user.id,
      actorRole: user.role,
      action: "AUTH_LOGIN_FAILED",
      resourceType: "USER",
      resourceId: user.id,
      outcome: "DENIED",
      metadata: { attempts, locked: Boolean(lockedUntil) },
      ipPrefix,
    });

    return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { failedLoginAttempts: 0, lockedUntil: null },
  });

  const { rawToken, csrfToken, expiresAt } = await createSession(user.id, req.headers);

  await logAudit({
    actorUserId: user.id,
    actorRole: user.role,
    action: "AUTH_LOGIN_SUCCESS",
    resourceType: "SESSION",
    outcome: "SUCCESS",
    ipPrefix,
  });

  const res = NextResponse.json({
    role: user.role,
    csrfToken,
    mustChangePassword: user.mustChangePassword,
    redirectTo: user.mustChangePassword ? "/change-password" : roleHomePath(user.role as Role),
  });
  attachSessionCookie(res, rawToken, expiresAt);
  return res;
}
