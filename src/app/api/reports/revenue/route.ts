import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/auth";
import { isSoloEdition } from "@/lib/edition";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const allowed = isSoloEdition()
    ? (["DOCTOR", "RECEPTIONIST"] as const)
    : (["ADMIN", "DOCTOR", "RECEPTIONIST"] as const);
  const { session, error } = await requireApiRole(req, [...allowed]);
  if (error) return error;

  const now = new Date();
  const dayStart = new Date(now);
  dayStart.setHours(0, 0, 0, 0);
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

  const doctorFilter =
    session.role === "DOCTOR" && session.doctorId ? { doctorId: session.doctorId } : {};

  const [dailyBills, monthlyBills] = await Promise.all([
    prisma.bill.findMany({
      where: { ...doctorFilter, status: { not: "CANCELLED" }, createdAt: { gte: dayStart } },
      select: { paymentMode: true, paidAmount: true, totalAmount: true, balanceAmount: true },
    }),
    prisma.bill.findMany({
      where: { ...doctorFilter, status: { not: "CANCELLED" }, createdAt: { gte: monthStart } },
      select: { paymentMode: true, paidAmount: true, totalAmount: true, balanceAmount: true },
    }),
  ]);

  const byMode = (rows: typeof dailyBills) => {
    const map: Record<string, number> = { CASH: 0, UPI: 0, CARD: 0, ONLINE: 0, UNSPECIFIED: 0 };
    for (const r of rows) {
      const key = r.paymentMode && r.paymentMode in map ? r.paymentMode : "UNSPECIFIED";
      map[key] = (map[key] ?? 0) + r.paidAmount;
    }
    return map;
  };

  return NextResponse.json({
    daily: {
      count: dailyBills.length,
      collected: dailyBills.reduce((sum, b) => sum + b.paidAmount, 0),
      pending: dailyBills.reduce((sum, b) => sum + b.balanceAmount, 0),
      byMode: byMode(dailyBills),
    },
    monthly: {
      count: monthlyBills.length,
      collected: monthlyBills.reduce((sum, b) => sum + b.paidAmount, 0),
      billed: monthlyBills.reduce((sum, b) => sum + b.totalAmount, 0),
      pending: monthlyBills.reduce((sum, b) => sum + b.balanceAmount, 0),
      byMode: byMode(monthlyBills),
    },
  });
}
