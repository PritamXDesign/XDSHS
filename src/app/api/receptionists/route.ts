import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/auth";
import { getMaxReceptionists, isSoloEdition } from "@/lib/edition";
import { decryptPii, encryptPii } from "@/lib/crypto";
import { generateTempPassword, hashPassword } from "@/lib/password";
import { maskEmail, maskPhone } from "@/lib/privacy";
import { logAudit, truncateIp } from "@/lib/audit";
import { checkRateLimit } from "@/lib/rate-limit";
import { createReceptionistSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const solo = isSoloEdition();
  const { error } = await requireApiRole(req, solo ? ["DOCTOR"] : ["ADMIN"]);
  if (error) return error;

  const [list, activeCount] = await Promise.all([
    prisma.receptionistProfile.findMany({
      orderBy: { fullName: "asc" },
      include: {
        user: { select: { id: true, email: true, isActive: true, mustChangePassword: true } },
      },
    }),
    prisma.user.count({ where: { role: "RECEPTIONIST", isActive: true } }),
  ]);

  return NextResponse.json({
    receptionists: list.map((r) => ({
      id: r.id,
      userId: r.user.id,
      fullName: r.fullName,
      emailMasked: maskEmail(r.user.email),
      phoneMasked: maskPhone(decryptPii(r.phoneEncrypted)),
      isActive: r.user.isActive,
      mustChangePassword: r.user.mustChangePassword,
    })),
    activeCount,
    maxReceptionists: getMaxReceptionists(),
  });
}

export async function POST(req: Request) {
  const solo = isSoloEdition();
  const { session, error } = await requireApiRole(
    req,
    solo ? ["DOCTOR"] : ["ADMIN"],
    { checkCsrf: true }
  );
  if (error) return error;

  const rate = checkRateLimit(`create-receptionist:${session.userId}`, 15, 15 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many requests. Please wait and try again." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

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

  const body = await req.json().catch(() => null);
  const parsed = createReceptionistSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid receptionist details." },
      { status: 400 }
    );
  }

  const existing = await prisma.user.findUnique({ where: { email: parsed.data.email } });
  if (existing) {
    return NextResponse.json({ error: "An account with that email already exists." }, { status: 409 });
  }

  const temporaryPassword = parsed.data.temporaryPassword || generateTempPassword();
  const passwordHash = await hashPassword(temporaryPassword);

  const created = await prisma.user.create({
    data: {
      email: parsed.data.email,
      passwordHash,
      role: "RECEPTIONIST",
      mustChangePassword: true,
      receptionistProfile: {
        create: {
          fullName: parsed.data.fullName,
          phoneEncrypted: parsed.data.phone ? encryptPii(parsed.data.phone) : null,
        },
      },
    },
    include: { receptionistProfile: true },
  });

  await logAudit({
    actorUserId: session.userId,
    actorRole: session.role,
    action: "RECEPTIONIST_CREATED",
    resourceType: "RECEPTIONIST_PROFILE",
    resourceId: created.receptionistProfile?.id,
    outcome: "SUCCESS",
    ipPrefix: truncateIp(req.headers.get("x-forwarded-for") ?? req.headers.get("x-real-ip")),
  });

  return NextResponse.json(
    {
      id: created.receptionistProfile?.id,
      userId: created.id,
      fullName: created.receptionistProfile?.fullName,
      temporaryPassword,
      mustChangePassword: true,
    },
    { status: 201 }
  );
}
