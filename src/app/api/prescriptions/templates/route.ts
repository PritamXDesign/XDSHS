import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/auth";
import { createTemplateSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { session, error } = await requireApiRole(req, ["DOCTOR"]);
  if (error) return error;

  const templates = await prisma.prescriptionTemplate.findMany({
    where: { doctorId: session.doctorId ?? "" },
    orderBy: [{ isFavorite: "desc" }, { createdAt: "desc" }],
    take: 50,
  });

  return NextResponse.json({
    templates: templates.map((t) => ({
      id: t.id,
      name: t.name,
      notes: t.notes,
      isFavorite: t.isFavorite,
      items: JSON.parse(t.itemsJson),
    })),
  });
}

export async function POST(req: Request) {
  const { session, error } = await requireApiRole(req, ["DOCTOR"], { checkCsrf: true });
  if (error) return error;

  const body = await req.json().catch(() => null);
  const parsed = createTemplateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid template." },
      { status: 400 }
    );
  }

  const created = await prisma.prescriptionTemplate.create({
    data: {
      doctorId: session.doctorId!,
      name: parsed.data.name,
      itemsJson: JSON.stringify(parsed.data.items),
      notes: parsed.data.notes || null,
      isFavorite: parsed.data.isFavorite,
    },
  });

  return NextResponse.json({ id: created.id }, { status: 201 });
}
