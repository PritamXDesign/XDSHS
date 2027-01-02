import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/auth";
import { isSoloEdition } from "@/lib/edition";
import { logAudit, truncateIp } from "@/lib/audit";
import { updateTreatmentSchema } from "@/lib/validation";

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const allowed = isSoloEdition() ? (["DOCTOR"] as const) : (["ADMIN"] as const);
  const { session, error } = await requireApiRole(req, [...allowed], { checkCsrf: true });
  if (error) return error;

  const existing = await prisma.treatment.findUnique({ where: { id: params.id } });
  if (!existing) {
    return NextResponse.json({ error: "Treatment not found." }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  const parsed = updateTreatmentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid treatment update." },
      { status: 400 }
    );
  }

  const data: {
    name?: string;
    priceLabel?: string | null;
    startingPrice?: number;
    isActive?: boolean;
    sortOrder?: number;
  } = {};

  if (parsed.data.name !== undefined) data.name = parsed.data.name;
  if (parsed.data.priceLabel !== undefined) data.priceLabel = parsed.data.priceLabel?.trim() || null;
  if (parsed.data.startingPrice !== undefined) data.startingPrice = parsed.data.startingPrice;
  if (parsed.data.isActive !== undefined) data.isActive = parsed.data.isActive;
  if (parsed.data.sortOrder !== undefined) data.sortOrder = parsed.data.sortOrder;

  const treatment = await prisma.treatment.update({
    where: { id: params.id },
    data,
  });

  await logAudit({
    actorUserId: session.userId,
    actorRole: session.role,
    action: "TREATMENT_UPDATED",
    resourceType: "TREATMENT",
    resourceId: treatment.id,
    outcome: "SUCCESS",
    metadata: { isActive: treatment.isActive },
    ipPrefix: truncateIp(req.headers.get("x-forwarded-for") ?? req.headers.get("x-real-ip")),
  });

  return NextResponse.json({ treatment });
}
