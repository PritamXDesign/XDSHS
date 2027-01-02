import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/auth";
import { blockInSoloMode } from "@/lib/edition";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const soloBlock = blockInSoloMode();
  if (soloBlock) return soloBlock;

  const { error } = await requireApiRole(req, ["ADMIN"]);
  if (error) return error;

  const { searchParams } = new URL(req.url);
  const limit = Math.min(200, Math.max(1, Number(searchParams.get("limit") ?? 100) || 100));

  const logs = await prisma.auditLog.findMany({
    orderBy: { createdAt: "desc" },
    take: limit,
    select: {
      id: true,
      actorRole: true,
      action: true,
      resourceType: true,
      resourceId: true,
      outcome: true,
      metadataJson: true,
      ipPrefix: true,
      createdAt: true,
    },
  });

  return NextResponse.json({ logs }, { headers: { "Cache-Control": "no-store" } });
}
