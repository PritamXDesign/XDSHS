import { notFound } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requirePageRole } from "@/lib/auth";
import { getClinicConfig } from "@/lib/edition";
import { PrintButton } from "@/components/PrintButton";
import { formatDate } from "@/lib/date";
import { ClinicBrand } from "@/components/ClinicBrand";

export const dynamic = "force-dynamic";

export default async function PrintBillPage({ params }: { params: { id: string } }) {
  const session = await requirePageRole(["ADMIN", "DOCTOR", "RECEPTIONIST", "PATIENT"]);
  const clinic = getClinicConfig();

  const bill = await prisma.bill.findUnique({
    where: { id: params.id },
    include: {
      patient: { select: { id: true, fullName: true } },
      doctor: { select: { id: true, fullName: true } },
      appointment: { select: { queueNumber: true, schedule: { select: { title: true, scheduledAt: true } } } },
    },
  });

  if (!bill) notFound();
  if (session.role === "PATIENT" && bill.patientId !== session.patientId) notFound();
  if (session.role === "DOCTOR" && bill.doctorId !== session.doctorId) notFound();

  return (
    <div className="min-h-[100dvh] bg-slate-50 p-4 print:bg-white print:p-0 sm:p-8">
      <div className="mx-auto max-w-2xl">
        <div className="mb-4 flex items-center justify-between print:hidden">
          <Link href={session.role === "RECEPTIONIST" ? "/reception" : session.role === "DOCTOR" ? "/doctor" : session.role === "ADMIN" ? "/admin" : "/patient"} className="btn-secondary">
            Back
          </Link>
          <PrintButton label="Print / Save Bill PDF" />
        </div>

        <article className="card overflow-hidden print:border-0 print:shadow-none">
          <header className="brand-primary-bg flex flex-col justify-between gap-2 p-6 print:border-b-2 print:border-slate-300 print:bg-white print:text-[#0F766E] sm:flex-row sm:p-8">
            <div>
              <ClinicBrand clinicName={clinic.clinicName} logoUrl={clinic.clinicLogoUrl} size="lg" />
              <p className="mt-1 text-xs opacity-80">Official Receipt</p>
            </div>
            <div className="text-sm sm:text-right">
              <div className="font-mono text-xs opacity-85">Bill ID: {bill.id.slice(-8).toUpperCase()}</div>
              <div className="text-xs opacity-80">Date: {formatDate(bill.createdAt)}</div>
              <span className="brand-accent-badge mt-1 inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold">
                {bill.status}
              </span>
            </div>
          </header>

          <div className="space-y-6 p-6 sm:p-8">

          <section className="grid gap-3 rounded-xl bg-slate-50 p-4 text-sm sm:grid-cols-2">
            <div>
              <div className="text-xs text-slate-500">Patient</div>
              <div className="font-semibold">{bill.patient.fullName}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Doctor / Token</div>
              <div className="font-medium">{bill.doctor.fullName} · #{bill.appointment.queueNumber}</div>
            </div>
          </section>

          <table className="w-full text-sm">
            <tbody className="divide-y divide-slate-100">
              <tr><td className="py-2.5 text-slate-600">Consultation Fee</td><td className="py-2.5 text-right font-medium">₹{bill.consultationFee.toFixed(2)}</td></tr>
              <tr>
                <td className="py-2.5 text-slate-600">
                  Treatment / Procedure Charges
                  {bill.treatmentName ? ` (${bill.treatmentName})` : ""}
                </td>
                <td className="py-2.5 text-right font-medium">₹{bill.procedureCharges.toFixed(2)}</td>
              </tr>
              <tr><td className="py-2.5 text-slate-600">Discount</td><td className="py-2.5 text-right font-medium text-emerald-700">-₹{bill.discount.toFixed(2)}</td></tr>
              <tr className="border-t-2 border-slate-200 font-semibold text-slate-900"><td className="py-3">Total</td><td className="py-3 text-right">₹{bill.totalAmount.toFixed(2)}</td></tr>
              <tr><td className="py-2 text-slate-600">Paid</td><td className="py-2 text-right font-medium">₹{bill.paidAmount.toFixed(2)}</td></tr>
              <tr><td className="py-2 text-slate-600">Balance Due</td><td className="py-2 text-right font-semibold">₹{bill.balanceAmount.toFixed(2)}</td></tr>
            </tbody>
          </table>

          <footer className="border-t border-slate-200 pt-4 text-xs text-slate-600">
            <div>Payment Mode: <strong>{bill.paymentMode ?? "—"}</strong></div>
            {bill.paymentReference && <div>Reference: <span className="font-mono">{bill.paymentReference}</span></div>}
            {bill.cancelReason && <div className="mt-1 text-red-700">Cancellation Reason: {bill.cancelReason}</div>}
            <div className="mt-4 flex flex-col items-center justify-between gap-1 text-center text-slate-500 sm:flex-row sm:text-left">
              <span>
                {clinic.hasCustomName
                  ? `\u00A9 ${new Date().getFullYear()} ${clinic.clinicName} \u00B7 \u00A9 ${new Date().getFullYear()} Pritamxdesign`
                  : `\u00A9 ${new Date().getFullYear()} Pritamxdesign`}
              </span>
              <span>Smart Health Solution &middot; Powered by XD Studio</span>
            </div>
          </footer>
          </div>
        </article>
      </div>
    </div>
  );
}
