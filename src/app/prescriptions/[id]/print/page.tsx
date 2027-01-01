import { notFound } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requirePageRole } from "@/lib/auth";
import { decryptPii } from "@/lib/crypto";
import { getClinicConfig } from "@/lib/edition";
import { PrintButton } from "@/components/PrintButton";

export const dynamic = "force-dynamic";

interface MedItem {
  name: string;
  dose: string;
  frequency: string;
  duration: string;
  instructions?: string;
}

export default async function PrintPrescriptionPage({ params }: { params: { id: string } }) {
  // Medical records are strictly DOCTOR and PATIENT only. Never RECEPTIONIST.
  const session = await requirePageRole(["DOCTOR", "PATIENT"]);
  const clinic = getClinicConfig();

  const rx = await prisma.prescription.findUnique({
    where: { id: params.id },
    include: {
      doctor: { select: { id: true, fullName: true, registrationNumber: true } },
      patient: { select: { id: true, fullName: true, dobEncrypted: true } },
      appointment: { select: { queueNumber: true, schedule: { select: { scheduledAt: true } } } },
    },
  });

  if (!rx) notFound();
  if (session.role === "PATIENT" && rx.patientId !== session.patientId) notFound();
  if (session.role === "DOCTOR" && rx.doctorId !== session.doctorId) notFound();

  const items = JSON.parse(rx.itemsJson) as MedItem[];
  const diagnosis = decryptPii(rx.diagnosisEncrypted);
  const notes = decryptPii(rx.notesEncrypted);
  const dob = decryptPii(rx.patient.dobEncrypted);

  return (
    <div className="min-h-[100dvh] bg-slate-50 p-4 print:bg-white print:p-0 sm:p-8">
      <div className="mx-auto max-w-3xl">
        <div className="mb-4 flex items-center justify-between print:hidden">
          <Link href={session.role === "DOCTOR" ? "/doctor" : "/patient"} className="btn-secondary">
            Back
          </Link>
          <PrintButton label="Print / Save Prescription PDF" />
        </div>

        <article className="card space-y-6 p-6 print:border-0 print:shadow-none sm:p-8">
          <header className="flex flex-col justify-between gap-2 border-b border-slate-200 pb-4 sm:flex-row sm:items-start">
            <div>
              <h1 className="text-xl font-bold text-slate-900">{clinic.clinicName}</h1>
              <p className="text-xs text-slate-500">Smart Health Solution · XD Studio</p>
            </div>
            <div className="text-sm sm:text-right">
              <div className="font-semibold text-slate-900">{rx.doctor.fullName}</div>
              {rx.doctor.registrationNumber && (
                <div className="text-xs text-slate-600">Reg No: {rx.doctor.registrationNumber}</div>
              )}
              <div className="text-xs text-slate-500">
                Date: {rx.createdAt.toLocaleDateString()}
              </div>
            </div>
          </header>

          <section className="grid gap-3 rounded-xl bg-slate-50 p-4 text-sm sm:grid-cols-3">
            <div>
              <div className="text-xs text-slate-500">Patient</div>
              <div className="font-semibold text-slate-900">{rx.patient.fullName}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Token</div>
              <div className="font-mono font-semibold text-slate-900">#{rx.appointment.queueNumber}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Date of Birth</div>
              <div className="font-medium text-slate-900">{dob ?? "—"}</div>
            </div>
          </section>

          {diagnosis && (
            <section>
              <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Diagnosis</h2>
              <p className="mt-1 whitespace-pre-line text-sm text-slate-900">{diagnosis}</p>
            </section>
          )}

          <section>
            <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Rx / Medicines</h2>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs text-slate-600">
                  <tr>
                    <th className="px-3 py-2">Medicine</th>
                    <th className="px-3 py-2">Dose</th>
                    <th className="px-3 py-2">Frequency</th>
                    <th className="px-3 py-2">Duration</th>
                    <th className="px-3 py-2">Instructions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((item, idx) => (
                    <tr key={idx}>
                      <td className="px-3 py-2.5 font-medium text-slate-900">{item.name}</td>
                      <td className="px-3 py-2.5">{item.dose}</td>
                      <td className="px-3 py-2.5">{item.frequency}</td>
                      <td className="px-3 py-2.5">{item.duration}</td>
                      <td className="px-3 py-2.5 text-slate-600">{item.instructions || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {notes && (
            <section>
              <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Advice / Notes</h2>
              <p className="mt-1 whitespace-pre-line text-sm text-slate-800">{notes}</p>
            </section>
          )}

          {rx.followUpDate && (
            <section className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
              <strong>Follow-up Date:</strong> {rx.followUpDate.toLocaleDateString()}
            </section>
          )}
        </article>
      </div>
    </div>
  );
}
