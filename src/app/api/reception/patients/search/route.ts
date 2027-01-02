import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/auth";
import { isSoloEdition } from "@/lib/edition";
import { computeBlindIndex, decryptPii } from "@/lib/crypto";
import { maskNic, maskPhone } from "@/lib/privacy";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const allowed = isSoloEdition() ? ["DOCTOR", "RECEPTIONIST"] as const : ["ADMIN", "DOCTOR", "RECEPTIONIST"] as const;
  const { error } = await requireApiRole(req, [...allowed]);
  if (error) return error;

  const { searchParams } = new URL(req.url);
  const raw = (searchParams.get("q") ?? "").trim();
  if (raw.length < 1) {
    return NextResponse.json({ patients: [] });
  }

  const digits = raw.replace(/\D/g, "");
  const isToken = /^\d{1,4}$/.test(raw);
  const phoneBlindIndex = digits.length >= 7 ? computeBlindIndex(raw) : null;

  const patients = await prisma.patientProfile.findMany({
    where: {
      OR: [
        ...(phoneBlindIndex ? [{ phoneBlindIndex }] : []),
        { fullName: { contains: raw } },
        ...(isToken
          ? [{ appointments: { some: { queueNumber: Number(raw) } } }]
          : []),
      ],
    },
    take: 15,
    select: {
      id: true,
      fullName: true,
      nicEncrypted: true,
      phoneEncrypted: true,
      dobEncrypted: true,
      appointments: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { queueNumber: true, status: true, createdAt: true },
      },
    },
  });

  // Return minimal non-medical fields for fast auto-fill & lookup.
  return NextResponse.json({
    patients: patients.map((p) => ({
      id: p.id,
      fullName: p.fullName,
      phone: decryptPii(p.phoneEncrypted),
      phoneMasked: maskPhone(decryptPii(p.phoneEncrypted)),
      aadhaarMasked: maskNic(decryptPii(p.nicEncrypted)),
      dob: decryptPii(p.dobEncrypted),
      lastVisit: p.appointments[0] ?? null,
    })),
  });
}
