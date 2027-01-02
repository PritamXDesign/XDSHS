"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { formatDate, formatDateTime } from "@/lib/date";
import {
  buildWhatsAppLink,
  formatBookingConfirmation,
  formatFollowUpMessage,
  formatPrescriptionReadyMessage,
  formatTokenMessage,
} from "@/lib/whatsapp";

interface TimelineData {
  patient: { id: string; fullName: string; phone: string | null; phoneMasked: string };
  canSeeMedical: boolean;
  appointments: Array<{
    id: string;
    tokenNumber: number;
    source: string;
    status: string;
    paymentStatus: string;
    treatmentName?: string | null;
    treatmentPrice?: number | null;
    schedule: { title: string; scheduledAt: string; doctor: { fullName: string } };
    bill: { id: string; totalAmount: number; paidAmount: number; balanceAmount: number; status: string } | null;
    prescription: {
      id: string;
      diagnosis: string | null;
      notes: string | null;
      items: Array<{ name: string; dose: string; frequency: string; duration: string }>;
      followUpDate: string | null;
      createdAt: string;
    } | null;
  }>;
  followUps: Array<{ id: string; dueDate: string; status: string }>;
}

export function PatientTimelineClient({
  patientId,
  clinicName,
}: {
  patientId: string;
  clinicName: string;
}) {
  const [data, setData] = useState<TimelineData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/patients/${patientId}/timeline`)
      .then((r) => r.json())
      .then((d) => {
        if (d.error) setError(d.error);
        else setData(d);
      })
      .catch(() => setError("Failed to load timeline."));
  }, [patientId]);

  if (error) return <div className="rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</div>;
  if (!data) return <div className="card p-6 text-sm text-slate-500">Loading patient timeline...</div>;

  const { patient, canSeeMedical, appointments, followUps } = data;

  return (
    <div className="space-y-5">
      <div className="card p-5">
        <h1 className="text-xl font-bold text-slate-900">{patient.fullName}</h1>
        <p className="mt-1 font-mono text-xs text-slate-500">Phone: {patient.phone ?? patient.phoneMasked}</p>
        {!canSeeMedical && (
          <p className="mt-2 rounded-lg bg-amber-50 px-3 py-1.5 text-xs text-amber-800">
            Medical details (prescriptions, diagnosis, clinical notes) are hidden for your role.
          </p>
        )}
      </div>

      {followUps.length > 0 && (
        <div className="card p-5">
          <h2 className="mb-3 text-sm font-semibold text-slate-900">Follow-Up Reminders</h2>
          <div className="space-y-2">
            {followUps.map((f) => {
              const due = formatDate(f.dueDate);
              const msg = formatFollowUpMessage({ clinicName, patientName: patient.fullName, dueDate: due });
              return (
                <div key={f.id} className="flex flex-col justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50/70 p-3 sm:flex-row sm:items-center">
                  <div className="text-sm text-blue-900">
                    Due: <strong>{due}</strong> · <span className="text-xs">{f.status}</span>
                  </div>
                  <a
                    href={buildWhatsAppLink(patient.phone, msg)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-secondary min-h-[40px] py-1.5 text-xs"
                  >
                    WhatsApp Reminder
                  </a>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="space-y-4">
        <h2 className="text-sm font-semibold text-slate-900">Visit Timeline ({appointments.length})</h2>
        {appointments.map((a) => {
          const dt = formatDateTime(a.schedule.scheduledAt);
          const confirmMsg = formatBookingConfirmation({ clinicName, patientName: patient.fullName, dateTime: dt, tokenNumber: a.tokenNumber });
          const tokenMsg = formatTokenMessage({ clinicName, patientName: patient.fullName, tokenNumber: a.tokenNumber, sessionTitle: a.schedule.title });
          return (
            <div key={a.id} className="card space-y-3 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold text-slate-900">
                    Token #{a.tokenNumber} · {a.schedule.title}
                  </div>
                  <div className="text-xs text-slate-500">
                    {dt} · {a.schedule.doctor.fullName} · {a.source} · {a.status}
                    {a.treatmentName ? ` · ${a.treatmentName}` : ""}
                    {a.treatmentName && typeof a.treatmentPrice === "number" && a.treatmentPrice > 0
                      ? ` (₹${a.treatmentPrice.toLocaleString("en-IN")})`
                      : ""}
                  </div>
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                  {a.paymentStatus}
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                <a href={buildWhatsAppLink(patient.phone, confirmMsg)} target="_blank" rel="noopener noreferrer" className="btn-secondary min-h-[40px] py-1.5 text-xs">
                  WhatsApp Booking
                </a>
                <a href={buildWhatsAppLink(patient.phone, tokenMsg)} target="_blank" rel="noopener noreferrer" className="btn-secondary min-h-[40px] py-1.5 text-xs">
                  WhatsApp Token
                </a>
                {a.bill && (
                  <Link href={`/bills/${a.bill.id}/print`} className="btn-secondary min-h-[40px] py-1.5 text-xs">
                    Print Bill (₹{a.bill.totalAmount})
                  </Link>
                )}
              </div>

              {canSeeMedical && a.prescription && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-semibold text-emerald-900">Prescription</div>
                    <div className="flex flex-wrap gap-2">
                      <Link href={`/prescriptions/${a.prescription.id}/print`} className="btn-secondary min-h-[36px] py-1 text-xs">
                        Print Rx
                      </Link>
                      <a
                        href={buildWhatsAppLink(
                          patient.phone,
                          formatPrescriptionReadyMessage({
                            clinicName,
                            patientName: patient.fullName,
                            date: formatDate(a.prescription.createdAt),
                          })
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-secondary min-h-[36px] py-1 text-xs"
                      >
                        WhatsApp Rx Ready
                      </a>
                    </div>
                  </div>
                  {a.prescription.diagnosis && <p className="mt-1.5 text-xs text-slate-700"><strong>Dx:</strong> {a.prescription.diagnosis}</p>}
                  <ul className="mt-1.5 list-disc pl-5 text-xs text-slate-700">
                    {a.prescription.items.map((m, i) => (
                      <li key={i}>{m.name} — {m.dose}, {m.frequency}, {m.duration}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          );
        })}
        {appointments.length === 0 && (
          <div className="card p-6 text-center text-sm text-slate-500">No visits recorded yet.</div>
        )}
      </div>
    </div>
  );
}
