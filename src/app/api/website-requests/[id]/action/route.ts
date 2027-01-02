import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/auth";
import { isSoloEdition } from "@/lib/edition";
import { logAudit, truncateIp } from "@/lib/audit";

const actionSchema = z.object({
  action: z.enum(["APPROVE", "REJECT"]),
  reason: z.string().trim().max(240).optional(),
});

export async function POST(req: Request, { params }: { params: { id: string } }) {
  // Admin cannot approve or reject website requests in either edition.
  const { session, error } = await requireApiRole(req, ["DOCTOR", "RECEPTIONIST"], {
    checkCsrf: true,
  });
  if (error) return error;

  const body = await req.json().catch(() => null);
  const parsed = actionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request action." }, { status: 400 });
  }

  const solo = isSoloEdition();
  const ipPrefix = truncateIp(req.headers.get("x-forwarded-for") ?? req.headers.get("x-real-ip"));

  try {
    const result = await prisma.$transaction(async (tx) => {
      const appt = await tx.appointment.findUnique({
        where: { id: params.id },
        include: {
          schedule: {
            select: {
              id: true,
              doctorId: true,
              _count: {
                select: {
                  appointments: {
                    where: {
                      status: { notIn: ["UNCONFIRMED", "REJECTED", "CANCELLED", "NO_SHOW"] },
                    },
                  },
                },
              },
            },
          },
        },
      });

      if (!appt || appt.source !== "WEBSITE_FORM") {
        throw new Error("NOT_FOUND");
      }

      if (!solo && session.role === "DOCTOR" && appt.schedule.doctorId !== session.doctorId) {
        throw new Error("FORBIDDEN");
      }

      if (parsed.data.action === "REJECT") {
        if (appt.status !== "UNCONFIRMED") {
          throw new Error("ALREADY_HANDLED");
        }
        if (!solo && session.role === "DOCTOR") {
          throw new Error("FORBIDDEN");
        }

        const updated = await tx.appointment.updateMany({
          where: { id: appt.id, status: "UNCONFIRMED" },
          data: {
            status: "REJECTED",
            rejectedByUserId: session.userId,
            rejectedByName: session.displayName,
            rejectedAt: new Date(),
            rejectReason: parsed.data.reason?.trim() || null,
          },
        });
        if (updated.count === 0) {
          throw new Error("ALREADY_HANDLED");
        }

        return {
          status: "REJECTED" as const,
          tokenNumber: null,
          wasRejected: false,
          originallyRejectedBy: null,
          originallyRejectedAt: null,
        };
      }

      // APPROVE flow: first-actor-wins atomic check
      const wasRejected = appt.status === "REJECTED";
      if (wasRejected) {
        if (session.role !== "DOCTOR") {
          throw new Error("ONLY_DOCTOR_REAPPROVE");
        }
      } else if (appt.status !== "UNCONFIRMED") {
        throw new Error("ALREADY_HANDLED");
      } else if (!solo && session.role === "DOCTOR") {
        // In Hospital edition, Receptionist handles initial pending approval.
        throw new Error("FORBIDDEN");
      }

      const tokenNumber = appt.schedule._count.appointments + 1;
      const updated = await tx.appointment.updateMany({
        where: { id: appt.id, status: appt.status },
        data: {
          status: "BOOKED",
          queueNumber: tokenNumber,
          approvedByUserId: session.userId,
          approvedAt: new Date(),
        },
      });
      if (updated.count === 0) {
        throw new Error("ALREADY_HANDLED");
      }

      return {
        status: "BOOKED" as const,
        tokenNumber,
        wasRejected,
        originallyRejectedBy: appt.rejectedByName,
        originallyRejectedAt: appt.rejectedAt?.toISOString() ?? null,
      };
    });

    if (result.status === "REJECTED") {
      await logAudit({
        actorUserId: session.userId,
        actorRole: session.role,
        action: "WEBSITE_REQUEST_REJECTED",
        resourceType: "APPOINTMENT",
        resourceId: params.id,
        outcome: "SUCCESS",
        metadata: { hasReason: Boolean(parsed.data.reason?.trim()) },
        ipPrefix,
      });
    } else {
      await logAudit({
        actorUserId: session.userId,
        actorRole: session.role,
        action: result.wasRejected ? "WEBSITE_REQUEST_REAPPROVED" : "WEBSITE_REQUEST_APPROVED",
        resourceType: "APPOINTMENT",
        resourceId: params.id,
        outcome: "SUCCESS",
        metadata: {
          tokenNumber: result.tokenNumber,
          ...(result.wasRejected
            ? {
                originallyRejectedBy: result.originallyRejectedBy,
                originallyRejectedAt: result.originallyRejectedAt,
              }
            : {}),
        },
        ipPrefix,
      });
    }

    return NextResponse.json({
      ok: true,
      status: result.status,
      tokenNumber: result.tokenNumber,
    });
  } catch (err) {
    const code = err instanceof Error ? err.message : "";
    if (code === "NOT_FOUND") {
      return NextResponse.json({ error: "Website request not found." }, { status: 404 });
    }
    if (code === "FORBIDDEN") {
      return NextResponse.json({ error: "Access denied." }, { status: 403 });
    }
    if (code === "ONLY_DOCTOR_REAPPROVE") {
      return NextResponse.json(
        { error: "Only a doctor can re-approve a rejected request." },
        { status: 403 }
      );
    }
    if (code === "ALREADY_HANDLED") {
      return NextResponse.json(
        { error: "This request was already handled by another staff member." },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: "Could not process request." }, { status: 500 });
  }
}
