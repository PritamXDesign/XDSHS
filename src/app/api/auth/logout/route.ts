import { NextResponse } from "next/server";
import { clearSessionCookie, destroyCurrentSession, requireApiRole } from "@/lib/auth";
import { logAudit, truncateIp } from "@/lib/audit";

export async function POST(req: Request) {
  const { session, error } = await requireApiRole(req, ["ADMIN", "DOCTOR", "PATIENT"], {
    checkCsrf: true,
  });
  if (error) return error;

  await destroyCurrentSession();

  await logAudit({
    actorUserId: session.userId,
    actorRole: session.role,
    action: "AUTH_LOGOUT",
    resourceType: "SESSION",
    outcome: "SUCCESS",
    ipPrefix: truncateIp(req.headers.get("x-forwarded-for") ?? req.headers.get("x-real-ip")),
  });

  const res = NextResponse.json({ ok: true });
  clearSessionCookie(res);
  return res;
}
