import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { blockInSoloMode } from "@/lib/edition";

export const dynamic = "force-dynamic";

export async function GET() {
  const soloBlock = blockInSoloMode();
  if (soloBlock) return soloBlock;

  const specialties = await prisma.specialty.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
  return NextResponse.json({ specialties });
}
