import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { blockInSoloMode } from "@/lib/edition";

export const dynamic = "force-dynamic";

const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour (static reference list of 56 specialties)
let specialtiesCache: { data: Array<{ id: number; name: string }>; expiresAt: number } | null = null;

export async function GET() {
  const soloBlock = blockInSoloMode();
  if (soloBlock) return soloBlock;

  const now = Date.now();
  if (specialtiesCache && now < specialtiesCache.expiresAt) {
    return NextResponse.json(
      { specialties: specialtiesCache.data },
      {
        headers: {
          "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400",
        },
      }
    );
  }

  const specialties = await prisma.specialty.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });

  specialtiesCache = { data: specialties, expiresAt: now + CACHE_TTL_MS };

  return NextResponse.json(
    { specialties },
    {
      headers: {
        "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400",
      },
    }
  );
}
