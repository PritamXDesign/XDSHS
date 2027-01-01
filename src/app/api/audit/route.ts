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

  const logs = await prisma.auditLog.findMany({
    orderBy: { createdAt: "desc" },
    take: 100,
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

  return NextResponse.json({ logs });
}
