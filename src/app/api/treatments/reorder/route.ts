import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/auth";
import { isSoloEdition } from "@/lib/edition";
import { logAudit, truncateIp } from "@/lib/audit";
import { reorderTreatmentsSchema } from "@/lib/validation";

export async function POST(req: Request) {
  const allowed = isSoloEdition() ? (["DOCTOR"] as const) : (["ADMIN"] as const);
  const { session, error } = await requireApiRole(req, [...allowed], { checkCsrf: true });
  if (error) return error;

  const body = await req.json().catch(() => null);
  const parsed = reorderTreatmentsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid reorder payload." }, { status: 400 });
  }

  await prisma.$transaction(
    parsed.data.orderedIds.map((id, index) =>
      prisma.treatment.update({
        where: { id },
        data: { sortOrder: index },
      })
    )
  );

  await logAudit({
    actorUserId: session.userId,
    actorRole: session.role,
    action: "TREATMENTS_REORDERED",
    resourceType: "TREATMENT",
    outcome: "SUCCESS",
    ipPrefix: truncateIp(req.headers.get("x-forwarded-for") ?? req.headers.get("x-real-ip")),
  });

  return NextResponse.json({ ok: true });
}
