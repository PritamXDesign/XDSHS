import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { isSoloEdition } from "@/lib/edition";
import { computeBlindIndex, encryptPii } from "@/lib/crypto";
import { hashPassword } from "@/lib/password";
import { logAudit, truncateIp } from "@/lib/audit";
import { checkRateLimit } from "@/lib/rate-limit";
import { normalizeIndianMobile, publicLeadSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

const ONE_HOUR_MS = 60 * 60 * 1000;
const MAX_LEADS_PER_HOUR = 5;

function getAllowedOrigin(): string | null {
  const raw = process.env.CLINIC_WEBSITE_URL?.trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.origin;
    }
  } catch {
    return null;
  }
  return null;
}

function buildCorsHeaders(req: Request): { headers: Record<string, string>; originAllowed: boolean } {
  const requestOrigin = req.headers.get("origin");
  const allowedOrigin = getAllowedOrigin();
  const base: Record<string, string> = {
    Vary: "Origin",
    "Cache-Control": "no-store",
  };

  if (!requestOrigin) {
    return { headers: base, originAllowed: true };
  }

  if (allowedOrigin && requestOrigin === allowedOrigin) {
    return {
      headers: {
        ...base,
        "Access-Control-Allow-Origin": allowedOrigin,
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
      },
      originAllowed: true,
    };
  }

  return { headers: base, originAllowed: false };
}

function sanitizeSourceUrl(raw: string | undefined): string | null {
  const val = raw?.trim();
  if (!val) return null;
  try {
    const parsed = new URL(val);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString().slice(0, 300);
    }
  } catch {
    return null;
  }
  return null;
}

export async function OPTIONS(req: Request) {
  if (!isSoloEdition()) {
    return NextResponse.json({ ok: false, code: "NOT_AVAILABLE" }, { status: 404 });
  }
  const { headers, originAllowed } = buildCorsHeaders(req);
  if (!originAllowed) {
    return NextResponse.json({ ok: false, code: "ORIGIN_NOT_ALLOWED" }, { status: 403, headers });
  }
  return new NextResponse(null, { status: 204, headers });
}

export async function POST(req: Request) {
  if (!isSoloEdition()) {
    return NextResponse.json({ ok: false, code: "NOT_AVAILABLE" }, { status: 404 });
  }

  const ipPrefix = truncateIp(
    req.headers.get("x-forwarded-for") ?? req.headers.get("x-real-ip")
  );
  const { headers, originAllowed } = buildCorsHeaders(req);

  if (!originAllowed) {
    await logAudit({
      action: "WEBSITE_LEAD_ORIGIN_DENIED",
      resourceType: "APPOINTMENT",
      outcome: "DENIED",
      ipPrefix,
    });
    return NextResponse.json({ ok: false, code: "ORIGIN_NOT_ALLOWED" }, { status: 403, headers });
  }

  const rate = checkRateLimit(`public-lead:${ipPrefix ?? "local"}`, MAX_LEADS_PER_HOUR, ONE_HOUR_MS);
  if (!rate.allowed) {
    await logAudit({
      action: "WEBSITE_LEAD_RATE_LIMITED",
      resourceType: "APPOINTMENT",
      outcome: "DENIED",
      ipPrefix,
    });
    return NextResponse.json(
      { ok: false, code: "RATE_LIMITED" },
      { status: 429, headers: { ...headers, "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = publicLeadSchema.safeParse(body);
  if (!parsed.success) {
    await logAudit({
      action: "WEBSITE_LEAD_INVALID",
      resourceType: "APPOINTMENT",
      outcome: "DENIED",
      metadata: { reason: "schema" },
      ipPrefix,
    });
    return NextResponse.json({ ok: false, code: "INVALID_INPUT" }, { status: 400, headers });
  }

  // Honeypot check — reject automated spam submissions silently
  if ((parsed.data.honeypot && parsed.data.honeypot.trim()) || (parsed.data.website && parsed.data.website.trim())) {
    await logAudit({
      action: "WEBSITE_LEAD_HONEYPOT",
      resourceType: "APPOINTMENT",
      outcome: "DENIED",
      ipPrefix,
    });
    return NextResponse.json({ ok: false, code: "SPAM_REJECTED" }, { status: 400, headers });
  }

  const normalizedPhone = normalizeIndianMobile(parsed.data.phone);
  if (!normalizedPhone) {
    await logAudit({
      action: "WEBSITE_LEAD_INVALID",
      resourceType: "APPOINTMENT",
      outcome: "DENIED",
      metadata: { reason: "invalid_phone" },
      ipPrefix,
    });
    return NextResponse.json({ ok: false, code: "INVALID_PHONE" }, { status: 400, headers });
  }

  // Resolve target date (preferred date/time if valid, otherwise today)
  const rawDate = parsed.data.preferredDateTime || parsed.data.preferredDate || "";
  let targetDate = new Date();
  if (rawDate) {
    const candidate = new Date(rawDate);
    if (!Number.isNaN(candidate.getTime())) {
      targetDate = candidate;
    }
  }
  const dayStart = new Date(targetDate);
  dayStart.setHours(0, 0, 0, 0);
  const dayEnd = new Date(targetDate);
  dayEnd.setHours(23, 59, 59, 999);

  const phoneBlindIndex = computeBlindIndex(normalizedPhone);
  const message = parsed.data.message?.trim() || "";
  const sourceUrl = sanitizeSourceUrl(parsed.data.sourceUrl);
  const requestedTreatment = parsed.data.treatment?.trim() || "";

  try {
    const result = await prisma.$transaction(async (tx) => {
      const doctor = await tx.doctorProfile.findFirst({
        where: { user: { isActive: true } },
        orderBy: { createdAt: "asc" },
        select: { id: true },
      });
      if (!doctor) {
        throw new Error("NO_DOCTOR");
      }

      // Find or create patient stub (name + encrypted phone, no login/password access)
      let patient = await tx.patientProfile.findFirst({
        where: { phoneBlindIndex },
        select: { id: true },
      });

      if (!patient) {
        const placeholderEmail = `lead-${randomBytes(8).toString("hex")}@lead.local`;
        const randomPassword = randomBytes(24).toString("base64url");
        const createdUser = await tx.user.create({
          data: {
            email: placeholderEmail,
            passwordHash: await hashPassword(randomPassword),
            role: "PATIENT",
            isActive: false,
            patientProfile: {
              create: {
                fullName: parsed.data.name,
                phoneEncrypted: encryptPii(normalizedPhone),
                phoneBlindIndex,
              },
            },
          },
          select: { patientProfile: { select: { id: true } } },
        });
        patient = createdUser.patientProfile!;
      }

      // Duplicate protection: same phone + same day already has an active token
      const existingActive = await tx.appointment.findFirst({
        where: {
          patientId: patient.id,
          status: { notIn: ["CANCELLED", "NO_SHOW"] },
          schedule: {
            scheduledAt: { gte: dayStart, lte: dayEnd },
          },
        },
        select: { id: true, queueNumber: true },
      });

      if (existingActive) {
        return { token: existingActive.queueNumber, duplicate: true, appointmentId: existingActive.id };
      }

      // Find an open schedule on the target date, or create one for website leads
      let schedule = await tx.schedule.findFirst({
        where: {
          doctorId: doctor.id,
          status: "OPEN",
          scheduledAt: { gte: dayStart, lte: dayEnd },
        },
        orderBy: { scheduledAt: "asc" },
        include: {
          _count: { select: { appointments: { where: { status: { not: "CANCELLED" } } } } },
        },
      });

      if (!schedule) {
        const scheduledAt =
          rawDate && targetDate.getTime() > dayStart.getTime()
            ? targetDate
            : new Date(dayStart.getTime() + 9 * 60 * 60 * 1000); // 9:00 AM default slot
        schedule = await tx.schedule.create({
          data: {
            doctorId: doctor.id,
            title: "Clinic Queue",
            scheduledAt,
            maxPatients: 50,
            status: "OPEN",
          },
          include: {
            _count: { select: { appointments: { where: { status: { not: "CANCELLED" } } } } },
          },
        });
      }

      // Match optional treatment against active clinic treatments
      let treatmentId: string | null = null;
      let treatmentName: string | null = requestedTreatment || null;
      let treatmentPrice: number | null = null;

      if (requestedTreatment) {
        const matched = await tx.treatment.findFirst({
          where: {
            isActive: true,
            name: { equals: requestedTreatment, mode: "insensitive" },
          },
          select: { id: true, name: true, startingPrice: true },
        });
        if (matched) {
          treatmentId = matched.id;
          treatmentName = matched.name;
          treatmentPrice = matched.startingPrice;
        }
      }

      const token = schedule._count.appointments + 1;
      const appointment = await tx.appointment.create({
        data: {
          patientId: patient.id,
          scheduleId: schedule.id,
          queueNumber: token,
          source: "WEBSITE_FORM",
          status: "BOOKED",
          treatmentId,
          treatmentName,
          treatmentPrice,
          notesEncrypted: message ? encryptPii(message) : null,
          sourceUrl,
        },
        select: { id: true, queueNumber: true },
      });

      return { token: appointment.queueNumber, duplicate: false, appointmentId: appointment.id };
    });

    await logAudit({
      action: result.duplicate ? "WEBSITE_LEAD_DUPLICATE" : "WEBSITE_LEAD_CREATED",
      resourceType: "APPOINTMENT",
      resourceId: result.appointmentId,
      outcome: "SUCCESS",
      metadata: { token: result.token, duplicate: result.duplicate },
      ipPrefix,
    });

    // Never return patient data — only { ok: true, token }.
    return NextResponse.json({ ok: true, token: result.token }, { status: result.duplicate ? 200 : 201, headers });
  } catch (err) {
    const code = err instanceof Error ? err.message : "";
    await logAudit({
      action: "WEBSITE_LEAD_ERROR",
      resourceType: "APPOINTMENT",
      outcome: "ERROR",
      metadata: { code: code || "INTERNAL" },
      ipPrefix,
    });
    if (code === "NO_DOCTOR") {
      return NextResponse.json({ ok: false, code: "CLINIC_NOT_READY" }, { status: 503, headers });
    }
    return NextResponse.json({ ok: false, code: "SERVER_ERROR" }, { status: 500, headers });
  }
}
