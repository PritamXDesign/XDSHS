import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { isSoloEdition } from "@/lib/edition";
import { computeBlindIndex, encryptPii } from "@/lib/crypto";
import { hashPassword } from "@/lib/password";
import { logAudit, truncateIp } from "@/lib/audit";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  normalizeIndianMobile,
  publicLeadSchema,
  stripHtmlAndScripts,
} from "@/lib/validation";

export const dynamic = "force-dynamic";

const ONE_HOUR_MS = 60 * 60 * 1000;
const MAX_LEADS_PER_HOUR = 5;
const GENERIC_ERROR = "Request could not be processed.";

function isHttpsRequest(req: Request): boolean {
  if (process.env.NODE_ENV !== "production") return true;
  const proto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
  if (proto) return proto === "https";
  try {
    return new URL(req.url).protocol === "https:";
  } catch {
    return false;
  }
}

function getAllowedOrigin(): string | null {
  const raw = process.env.CLINIC_WEBSITE_URL?.trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (process.env.NODE_ENV === "production" && parsed.protocol !== "https:") {
      return null;
    }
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
    if (parsed.protocol === "https:") {
      return parsed.toString().slice(0, 300);
    }
  } catch {
    return null;
  }
  return null;
}

export async function OPTIONS(req: Request) {
  if (!isSoloEdition()) {
    return NextResponse.json({ ok: false, error: GENERIC_ERROR }, { status: 404 });
  }
  if (!isHttpsRequest(req)) {
    return NextResponse.json({ ok: false, error: GENERIC_ERROR }, { status: 403 });
  }
  const { headers, originAllowed } = buildCorsHeaders(req);
  if (!originAllowed) {
    return NextResponse.json({ ok: false, error: GENERIC_ERROR }, { status: 403, headers });
  }
  return new NextResponse(null, { status: 204, headers });
}

export async function POST(req: Request) {
  if (!isSoloEdition()) {
    return NextResponse.json({ ok: false, error: GENERIC_ERROR }, { status: 404 });
  }

  const ipPrefix = truncateIp(
    req.headers.get("x-forwarded-for") ?? req.headers.get("x-real-ip")
  );
  const { headers, originAllowed } = buildCorsHeaders(req);

  if (!isHttpsRequest(req) || !originAllowed) {
    await logAudit({
      action: "WEBSITE_LEAD_DENIED",
      resourceType: "WEBSITE_FORM",
      outcome: "DENIED",
      ipPrefix,
    });
    return NextResponse.json({ ok: false, error: GENERIC_ERROR }, { status: 403, headers });
  }

  const ipRate = checkRateLimit(
    `public-lead:ip:${ipPrefix ?? "local"}`,
    MAX_LEADS_PER_HOUR,
    ONE_HOUR_MS
  );
  if (!ipRate.allowed) {
    await logAudit({
      action: "WEBSITE_LEAD_RATE_LIMITED",
      resourceType: "WEBSITE_FORM",
      outcome: "DENIED",
      ipPrefix,
    });
    return NextResponse.json(
      { ok: false, error: GENERIC_ERROR },
      { status: 429, headers: { ...headers, "Retry-After": String(ipRate.retryAfterSec) } }
    );
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    await logAudit({
      action: "WEBSITE_LEAD_FAILED",
      resourceType: "WEBSITE_FORM",
      outcome: "DENIED",
      ipPrefix,
    });
    return NextResponse.json({ ok: false, error: GENERIC_ERROR }, { status: 400, headers });
  }

  // Honeypot trap — silently return { ok: true } without writing any record
  const rawRecord = body as Record<string, unknown>;
  const hp1 = typeof rawRecord.honeypot === "string" ? rawRecord.honeypot.trim() : "";
  const hp2 = typeof rawRecord.website === "string" ? rawRecord.website.trim() : "";
  if (hp1 || hp2) {
    await logAudit({
      action: "WEBSITE_LEAD_HONEYPOT",
      resourceType: "WEBSITE_FORM",
      outcome: "DENIED",
      ipPrefix,
    });
    return NextResponse.json({ ok: true }, { status: 200, headers });
  }

  const parsed = publicLeadSchema.safeParse(body);
  if (!parsed.success) {
    await logAudit({
      action: "WEBSITE_LEAD_FAILED",
      resourceType: "WEBSITE_FORM",
      outcome: "DENIED",
      ipPrefix,
    });
    return NextResponse.json({ ok: false, error: GENERIC_ERROR }, { status: 400, headers });
  }

  const normalizedPhone = normalizeIndianMobile(parsed.data.phone);
  if (!normalizedPhone) {
    await logAudit({
      action: "WEBSITE_LEAD_FAILED",
      resourceType: "WEBSITE_FORM",
      outcome: "DENIED",
      ipPrefix,
    });
    return NextResponse.json({ ok: false, error: GENERIC_ERROR }, { status: 400, headers });
  }

  // Per-phone rate limit using blind index (never stores raw phone in memory)
  const phoneBlindIndex = computeBlindIndex(normalizedPhone);
  const phoneRate = checkRateLimit(
    `public-lead:phone:${phoneBlindIndex}`,
    MAX_LEADS_PER_HOUR,
    ONE_HOUR_MS
  );
  if (!phoneRate.allowed) {
    await logAudit({
      action: "WEBSITE_LEAD_RATE_LIMITED",
      resourceType: "WEBSITE_FORM",
      outcome: "DENIED",
      ipPrefix,
    });
    return NextResponse.json(
      { ok: false, error: GENERIC_ERROR },
      { status: 429, headers: { ...headers, "Retry-After": String(phoneRate.retryAfterSec) } }
    );
  }

  const sanitizedName = stripHtmlAndScripts(parsed.data.name).replace(/\s+/g, " ");
  const sanitizedMessage = stripHtmlAndScripts(parsed.data.message ?? "").slice(0, 500);
  const requestedTreatment = stripHtmlAndScripts(parsed.data.treatment ?? "");
  const sourceUrl = sanitizeSourceUrl(parsed.data.sourceUrl);

  // Strict treatment allowlist: must match an enabled clinic treatment or "Other" / "Other / Not Sure"
  let matchedTreatment: { id: string | null; name: string; price: number } | null = null;
  if (requestedTreatment) {
    const lower = requestedTreatment.toLowerCase();
    if (lower === "other" || lower === "other / not sure") {
      matchedTreatment = { id: null, name: "Other / Not Sure", price: 0 };
    } else {
      const enabled = await prisma.treatment.findFirst({
        where: {
          isActive: true,
          name: { equals: requestedTreatment, mode: "insensitive" },
        },
        select: { id: true, name: true, startingPrice: true },
      });
      if (!enabled) {
        await logAudit({
          action: "WEBSITE_LEAD_FAILED",
          resourceType: "WEBSITE_FORM",
          outcome: "DENIED",
          ipPrefix,
        });
        return NextResponse.json({ ok: false, error: GENERIC_ERROR }, { status: 400, headers });
      }
      matchedTreatment = {
        id: enabled.id,
        name: enabled.name,
        price: enabled.startingPrice,
      };
    }
  }

  // Resolve target date (preferred date/time if valid, otherwise today)
  const rawDate = parsed.data.preferredDateTime || parsed.data.preferredDate || "";
  let targetDate = new Date();
  if (rawDate) {
    const candidate = new Date(rawDate);
    if (Number.isNaN(candidate.getTime())) {
      await logAudit({
        action: "WEBSITE_LEAD_FAILED",
        resourceType: "WEBSITE_FORM",
        outcome: "DENIED",
        ipPrefix,
      });
      return NextResponse.json({ ok: false, error: GENERIC_ERROR }, { status: 400, headers });
    }
    targetDate = candidate;
  }
  const dayStart = new Date(targetDate);
  dayStart.setHours(0, 0, 0, 0);
  const dayEnd = new Date(targetDate);
  dayEnd.setHours(23, 59, 59, 999);

  try {
    await prisma.$transaction(async (tx) => {
      const doctor = await tx.doctorProfile.findFirst({
        where: { user: { isActive: true } },
        orderBy: { createdAt: "asc" },
        select: { id: true },
      });
      if (!doctor) {
        throw new Error("NO_DOCTOR");
      }

      // Find or create non-login patient stub (no portal account/password access)
      let patient = await tx.patientProfile.findFirst({
        where: { phoneBlindIndex },
        select: { id: true },
      });

      if (!patient) {
        const placeholderEmail = `lead-${randomBytes(12).toString("hex")}@lead.local`;
        const randomPassword = randomBytes(32).toString("base64url");
        const createdUser = await tx.user.create({
          data: {
            email: placeholderEmail,
            passwordHash: await hashPassword(randomPassword),
            role: "PATIENT",
            isActive: false,
            patientProfile: {
              create: {
                fullName: sanitizedName,
                phoneEncrypted: encryptPii(normalizedPhone),
                phoneBlindIndex,
              },
            },
          },
          select: { patientProfile: { select: { id: true } } },
        });
        patient = createdUser.patientProfile!;
      }

      // Duplicate protection: same phone + same day already has an active entry
      const existingActive = await tx.appointment.findFirst({
        where: {
          patientId: patient.id,
          status: { notIn: ["CANCELLED", "NO_SHOW"] },
          schedule: {
            scheduledAt: { gte: dayStart, lte: dayEnd },
          },
        },
        select: { id: true },
      });

      if (existingActive) {
        return;
      }

      // Find an open schedule on target date, or create one for the clinic queue
      let schedule = await tx.schedule.findFirst({
        where: {
          doctorId: doctor.id,
          status: "OPEN",
          scheduledAt: { gte: dayStart, lte: dayEnd },
        },
        orderBy: { scheduledAt: "asc" },
        include: {
          _count: {
            select: {
              appointments: { where: { status: { notIn: ["CANCELLED", "NO_SHOW"] } } },
            },
          },
        },
      });

      if (!schedule) {
        const scheduledAt =
          rawDate && targetDate.getTime() > dayStart.getTime()
            ? targetDate
            : new Date(dayStart.getTime() + 9 * 60 * 60 * 1000);
        schedule = await tx.schedule.create({
          data: {
            doctorId: doctor.id,
            title: "Clinic Queue",
            scheduledAt,
            maxPatients: 50,
            status: "OPEN",
          },
          include: {
            _count: {
              select: {
                appointments: { where: { status: { notIn: ["CANCELLED", "NO_SHOW"] } } },
              },
            },
          },
        });
      }

      const token = schedule._count.appointments + 1;
      await tx.appointment.create({
        data: {
          patientId: patient.id,
          scheduleId: schedule.id,
          queueNumber: token,
          source: "WEBSITE_FORM",
          status: "UNCONFIRMED",
          treatmentId: matchedTreatment?.id ?? null,
          treatmentName: matchedTreatment?.name ?? null,
          treatmentPrice: matchedTreatment?.price ?? null,
          notesEncrypted: sanitizedMessage ? encryptPii(sanitizedMessage) : null,
          sourceUrl,
        },
      });
    });

    // Audit log contains only source, outcome, timestamp — zero personal data
    await logAudit({
      action: "WEBSITE_LEAD_ACCEPTED",
      resourceType: "WEBSITE_FORM",
      outcome: "SUCCESS",
      ipPrefix,
    });

    // Return ONLY { ok: true } — never token numbers or patient data
    return NextResponse.json({ ok: true }, { status: 200, headers });
  } catch {
    await logAudit({
      action: "WEBSITE_LEAD_FAILED",
      resourceType: "WEBSITE_FORM",
      outcome: "ERROR",
      ipPrefix,
    });
    return NextResponse.json({ ok: false, error: GENERIC_ERROR }, { status: 500, headers });
  }
}
