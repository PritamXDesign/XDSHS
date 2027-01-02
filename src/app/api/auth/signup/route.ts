import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/password";
import { computeBlindIndex, encryptPii } from "@/lib/crypto";
import { attachSessionCookie, createSession, verifySameOrigin } from "@/lib/auth";
import { logAudit, truncateIp } from "@/lib/audit";
import { checkRateLimit } from "@/lib/rate-limit";
import { signupSchema } from "@/lib/validation";

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  }

  const ipPrefix = truncateIp(
    req.headers.get("x-forwarded-for") ?? req.headers.get("x-real-ip")
  );
  const rate = checkRateLimit(`signup:${ipPrefix ?? "local"}`, 10, 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many registration requests. Please try again shortly." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = signupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid registration details." },
      { status: 400 }
    );
  }

  const { email, password, fullName, nic, phone, address, dob } = parsed.data;
  const nicValue = nic?.trim() || null;
  const nicBlindIndex = nicValue ? computeBlindIndex(nicValue) : null;

  const existingEmail = await prisma.user.findUnique({ where: { email } });
  if (existingEmail) {
    return NextResponse.json(
      { error: "Unable to create account with the provided details." },
      { status: 409 }
    );
  }

  if (nicBlindIndex) {
    const existingNic = await prisma.patientProfile.findUnique({ where: { nicBlindIndex } });
    if (existingNic) {
      return NextResponse.json(
        { error: "Unable to create account with the provided details." },
        { status: 409 }
      );
    }
  }

  const passwordHash = await hashPassword(password);

  const user = await prisma.user.create({
    data: {
      email,
      passwordHash,
      role: "PATIENT",
      patientProfile: {
        create: {
          fullName,
          nicEncrypted: nicValue ? encryptPii(nicValue) : null,
          nicBlindIndex,
          phoneEncrypted: encryptPii(phone),
          phoneBlindIndex: computeBlindIndex(phone),
          addressEncrypted: encryptPii(address),
          dobEncrypted: encryptPii(dob),
          consentAcceptedAt: new Date(),
        },
      },
    },
    select: { id: true, role: true },
  });

  const { rawToken, csrfToken, expiresAt } = await createSession(user.id, req.headers);

  await logAudit({
    actorUserId: user.id,
    actorRole: user.role,
    action: "PATIENT_ACCOUNT_CREATED",
    resourceType: "PATIENT_PROFILE",
    resourceId: user.id,
    outcome: "SUCCESS",
    ipPrefix,
  });

  const res = NextResponse.json(
    { role: user.role, csrfToken, redirectTo: "/patient" },
    { status: 201 }
  );
  attachSessionCookie(res, rawToken, expiresAt);
  return res;
}
