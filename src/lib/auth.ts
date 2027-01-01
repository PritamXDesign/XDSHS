import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { prisma } from "./prisma";
import { generateOpaqueToken, sha256Hex, timingSafeEqualString } from "./crypto";
import { truncateIp } from "./audit";

export type Role = "ADMIN" | "DOCTOR" | "RECEPTIONIST" | "PATIENT";

export const SESSION_COOKIE_NAME = "xdshs_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

export interface SessionContext {
  sessionId: string;
  userId: string;
  email: string;
  role: Role;
  csrfToken: string;
  doctorId: string | null;
  receptionistId: string | null;
  patientId: string | null;
  displayName: string;
  mustChangePassword: boolean;
}

function isCookieSecure(): boolean {
  return process.env.COOKIE_SECURE === "true" || process.env.NODE_ENV === "production";
}

export async function createSession(
  userId: string,
  reqHeaders?: Headers
): Promise<{ rawToken: string; csrfToken: string; expiresAt: Date }> {
  const rawToken = generateOpaqueToken(32);
  const tokenHash = sha256Hex(rawToken);
  const csrfToken = generateOpaqueToken(24);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  const ua = reqHeaders?.get("user-agent") ?? null;
  const ip = reqHeaders?.get("x-forwarded-for") ?? reqHeaders?.get("x-real-ip") ?? null;

  await prisma.session.create({
    data: {
      tokenHash,
      csrfToken,
      userId,
      expiresAt,
      userAgentHash: ua ? sha256Hex(ua).slice(0, 32) : null,
      ipPrefix: truncateIp(ip),
    },
  });

  return { rawToken, csrfToken, expiresAt };
}

export function attachSessionCookie(
  res: NextResponse,
  rawToken: string,
  expiresAt: Date
): void {
  res.cookies.set(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: isCookieSecure(),
    path: "/",
    expires: expiresAt,
  });
}

export function clearSessionCookie(res: NextResponse): void {
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: isCookieSecure(),
    path: "/",
    maxAge: 0,
  });
}

export async function destroyCurrentSession(): Promise<void> {
  const rawToken = cookies().get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken) return;
  const tokenHash = sha256Hex(rawToken);
  await prisma.session.deleteMany({ where: { tokenHash } });
}

export async function getSession(): Promise<SessionContext | null> {
  const rawToken = cookies().get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken) return null;

  const tokenHash = sha256Hex(rawToken);
  const session = await prisma.session.findUnique({
    where: { tokenHash },
    include: {
      user: {
        include: {
          doctorProfile: { select: { id: true, fullName: true } },
          receptionistProfile: { select: { id: true, fullName: true } },
          patientProfile: { select: { id: true, fullName: true } },
        },
      },
    },
  });

  if (!session) return null;
  if (session.expiresAt.getTime() < Date.now() || !session.user.isActive) {
    await prisma.session.delete({ where: { id: session.id } }).catch(() => {});
    return null;
  }

  const role = session.user.role as Role;
  const displayName =
    session.user.doctorProfile?.fullName ??
    session.user.receptionistProfile?.fullName ??
    session.user.patientProfile?.fullName ??
    (role === "ADMIN" ? "System Administrator" : role === "RECEPTIONIST" ? "Receptionist" : "User");

  return {
    sessionId: session.id,
    userId: session.user.id,
    email: session.user.email,
    role,
    csrfToken: session.csrfToken,
    doctorId: session.user.doctorProfile?.id ?? null,
    receptionistId: session.user.receptionistProfile?.id ?? null,
    patientId: session.user.patientProfile?.id ?? null,
    displayName,
    mustChangePassword: session.user.mustChangePassword,
  };
}

/**
 * Server Component guard: redirects unauthenticated or unauthorized users.
 */
export async function requirePageRole(
  allowedRoles: Role[],
  options: { allowPasswordChangeRequired?: boolean } = {}
): Promise<SessionContext> {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }
  if (!allowedRoles.includes(session.role)) {
    redirect(roleHomePath(session.role));
  }
  if (session.mustChangePassword && !options.allowPasswordChangeRequired) {
    redirect("/change-password");
  }
  return session;
}

export function roleHomePath(role: Role): string {
  switch (role) {
    case "ADMIN":
      return "/admin";
    case "DOCTOR":
      return "/doctor";
    case "RECEPTIONIST":
      return "/reception";
    case "PATIENT":
      return "/patient";
  }
}

/**
 * Verifies CSRF token from `x-csrf-token` header AND same-origin check on mutations.
 */
export function verifyCsrfRequest(req: Request, session: SessionContext): boolean {
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost !== host) return false;
    } catch {
      return false;
    }
  }

  const headerToken = req.headers.get("x-csrf-token");
  if (!headerToken) return false;
  return timingSafeEqualString(headerToken, session.csrfToken);
}

/**
 * Route Handler guard returning SessionContext or a 401/403 JSON response.
 */
export async function requireApiRole(
  req: Request,
  allowedRoles: Role[],
  options: { checkCsrf?: boolean } = {}
): Promise<{ session: SessionContext; error: null } | { session: null; error: NextResponse }> {
  const session = await getSession();
  if (!session) {
    return {
      session: null,
      error: NextResponse.json(
        { error: "Authentication required or account is inactive." },
        { status: 401 }
      ),
    };
  }
  if (!allowedRoles.includes(session.role)) {
    return {
      session: null,
      error: NextResponse.json({ error: "Insufficient permissions." }, { status: 403 }),
    };
  }
  if (options.checkCsrf && !verifyCsrfRequest(req, session)) {
    return {
      session: null,
      error: NextResponse.json({ error: "Invalid or missing CSRF token." }, { status: 403 }),
    };
  }
  return { session, error: null };
}

export function verifySameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  if (!origin || !host) return true;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
