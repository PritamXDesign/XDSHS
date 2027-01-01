import { prisma } from "@/lib/prisma";
import { requirePageRole } from "@/lib/auth";
import { getClinicConfig, isSoloEdition } from "@/lib/edition";
import { PortalShell } from "@/components/PortalShell";

export const dynamic = "force-dynamic";

export default async function ReportsPage() {
  const session = await requirePageRole(
    isSoloEdition() ? ["DOCTOR", "RECEPTIONIST"] : ["ADMIN", "DOCTOR", "RECEPTIONIST"]
  );
  const clinic = getClinicConfig();

  const now = new Date();
  const dayStart = new Date(now);
  dayStart.setHours(0, 0, 0, 0);
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const doctorFilter = session.role === "DOCTOR" && session.doctorId ? { doctorId: session.doctorId } : {};

  const [dailyBills, monthlyBills] = await Promise.all([
    prisma.bill.findMany({
      where: { ...doctorFilter, status: { not: "CANCELLED" }, createdAt: { gte: dayStart } },
      select: { paymentMode: true, paidAmount: true, balanceAmount: true },
    }),
    prisma.bill.findMany({
      where: { ...doctorFilter, status: { not: "CANCELLED" }, createdAt: { gte: monthStart } },
      select: { paymentMode: true, paidAmount: true, totalAmount: true, balanceAmount: true },
    }),
  ]);

  const summarize = (rows: Array<{ paymentMode: string | null; paidAmount: number }>) => {
    const out: Record<string, number> = { CASH: 0, UPI: 0, CARD: 0, ONLINE: 0 };
    for (const r of rows) {
      if (r.paymentMode && r.paymentMode in out) {
        out[r.paymentMode] = (out[r.paymentMode] ?? 0) + r.paidAmount;
      }
    }
    return out;
  };

  const dailyByMode = summarize(dailyBills);
  const monthlyByMode = summarize(monthlyBills);
  const dailyTotal = dailyBills.reduce((s, b) => s + b.paidAmount, 0);
  const monthlyTotal = monthlyBills.reduce((s, b) => s + b.paidAmount, 0);
  const monthlyPending = monthlyBills.reduce((s, b) => s + b.balanceAmount, 0);

  return (
    <PortalShell
      roleLabel={session.role}
      displayName={session.displayName}
      csrfToken={session.csrfToken}
      clinicName={clinic.clinicName}
      clinicLogoUrl={clinic.clinicLogoUrl}
      navItems={[
        { label: "Back", href: session.role === "RECEPTIONIST" ? "/reception" : session.role === "DOCTOR" ? "/doctor" : "/admin" },
        { label: "Reports", href: "/reports" },
      ]}
    >
      <div className="space-y-6">
        <h1 className="text-xl font-bold text-slate-900">Revenue &amp; Collection Reports</h1>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="card p-5"><div className="text-xs text-slate-500">Today&apos;s Collection</div><div className="mt-1 text-2xl font-bold">₹{dailyTotal.toFixed(2)}</div></div>
          <div className="card p-5"><div className="text-xs text-slate-500">This Month Collected</div><div className="mt-1 text-2xl font-bold">₹{monthlyTotal.toFixed(2)}</div></div>
          <div className="card p-5"><div className="text-xs text-slate-500">Month Pending Balance</div><div className="mt-1 text-2xl font-bold">₹{monthlyPending.toFixed(2)}</div></div>
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          <div className="card p-5">
            <h2 className="mb-3 text-sm font-semibold">Daily Collection by Mode</h2>
            <div className="divide-y divide-slate-100 text-sm">
              {Object.entries(dailyByMode).map(([mode, amount]) => (
                <div key={mode} className="flex justify-between py-2.5">
                  <span className="text-slate-600">{mode}</span>
                  <span className="font-mono font-semibold">₹{amount.toFixed(2)}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="card p-5">
            <h2 className="mb-3 text-sm font-semibold">Monthly Revenue by Mode</h2>
            <div className="divide-y divide-slate-100 text-sm">
              {Object.entries(monthlyByMode).map(([mode, amount]) => (
                <div key={mode} className="flex justify-between py-2.5">
                  <span className="text-slate-600">{mode}</span>
                  <span className="font-mono font-semibold">₹{amount.toFixed(2)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </PortalShell>
  );
}
