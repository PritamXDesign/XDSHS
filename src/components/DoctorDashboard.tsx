"use client";

import { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ResetPasswordButton } from "./ResetPasswordButton";
import { WebsiteRequestsPanel } from "./WebsiteRequestsPanel";
import { formatDateTime } from "@/lib/date";

const ReceptionistPanel = dynamic(
  () => import("./ReceptionistPanel").then((m) => m.ReceptionistPanel),
  { loading: () => <div className="card p-6 text-sm text-slate-500">Loading receptionist panel...</div> }
);

interface Schedule {
  id: string;
  title: string;
  scheduledAt: string;
  maxPatients: number;
  bookedCount: number;
}
interface Appointment {
  id: string;
  queueNumber: number;
  source?: string;
  status?: string;
  treatmentName?: string | null;
  treatmentPrice?: number | null;
  patient: { id: string; fullName: string };
  schedule: { title: string; scheduledAt: string };
}
interface Patient {
  id: string;
  userId: string;
  fullName: string;
  emailMasked: string;
  phoneMasked: string;
  appointmentCount: number;
}
interface MedItem {
  name: string;
  dose: string;
  frequency: string;
  duration: string;
  instructions: string;
}
interface Template {
  id: string;
  name: string;
  notes: string | null;
  isFavorite: boolean;
  items: MedItem[];
}

export function DoctorDashboard({
  csrfToken,
  doctorId,
  edition = "hospital",
}: {
  csrfToken: string;
  doctorId: string;
  edition?: "hospital" | "solo";
}) {
  const isSolo = edition === "solo";
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [title, setTitle] = useState("");
  const [scheduledAt, setScheduledAt] = useState("");
  const [maxPatients, setMaxPatients] = useState("12");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [summary, setSummary] = useState<{
    todayPatients: number;
    pendingRequests: number;
    yesterdayCollection: number;
    backupStale: boolean;
  } | null>(null);
  const [savingRx, setSavingRx] = useState(false);

  // Prescription modal state
  const [rxAppt, setRxAppt] = useState<Appointment | null>(null);
  const [rxDiagnosis, setRxDiagnosis] = useState("");
  const [rxNotes, setRxNotes] = useState("");
  const [rxFollowUp, setRxFollowUp] = useState("");
  const [rxItems, setRxItems] = useState<MedItem[]>([
    { name: "", dose: "", frequency: "1-0-1", duration: "5 days", instructions: "After food" },
  ]);
  const [tplName, setTplName] = useState("");

  const load = useCallback(async () => {
    const [s, a, p, t, sum] = await Promise.all([
      fetch("/api/schedules").then((r) => r.json()),
      fetch("/api/appointments").then((r) => r.json()),
      fetch("/api/patients").then((r) => r.json()),
      fetch("/api/prescriptions/templates").then((r) => r.json()),
      fetch("/api/doctor/summary").then((r) => (r.ok ? r.json() : null)),
    ]);
    setSchedules(s.schedules ?? []);
    setAppointments(a.appointments ?? []);
    setPatients(p.patients ?? []);
    setTemplates(t.templates ?? []);
    if (sum) setSummary(sum);
  }, []);

  useEffect(() => { load(); }, [load]);

  async function createSession(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/schedules", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-csrf-token": csrfToken },
      body: JSON.stringify({ doctorId, title, scheduledAt, maxPatients: Number(maxPatients) }),
    });
    const data = await res.json();
    if (!res.ok) { setError(data.error ?? "Failed to create session."); return; }
    setTitle(""); setScheduledAt("");
    load();
  }

  async function removeSession(id: string) {
    await fetch(`/api/schedules/${id}`, { method: "DELETE", headers: { "x-csrf-token": csrfToken } });
    load();
  }

  async function cancelAppt(id: string) {
    await fetch(`/api/appointments/${id}`, { method: "DELETE", headers: { "x-csrf-token": csrfToken } });
    load();
  }

  async function repeatLastPrescription(patientId: string) {
    const res = await fetch(`/api/prescriptions?patientId=${encodeURIComponent(patientId)}`);
    const data = await res.json();
    const last = data.prescriptions?.[0];
    if (!last) { setError("No previous prescription found for this patient."); return; }
    setRxDiagnosis(last.diagnosis ?? "");
    setRxNotes(last.notes ?? "");
    setRxItems(last.items ?? rxItems);
    setMessage("Loaded last prescription.");
  }

  async function saveTemplate() {
    if (!tplName.trim()) return;
    await fetch("/api/prescriptions/templates", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-csrf-token": csrfToken },
      body: JSON.stringify({ name: tplName, items: rxItems.filter((i) => i.name.trim()), notes: rxNotes, isFavorite: true }),
    });
    setTplName("");
    setMessage("Saved prescription template.");
    load();
  }

  async function submitPrescription(e: React.FormEvent) {
    e.preventDefault();
    if (!rxAppt || savingRx) return;
    setSavingRx(true);
    setError(null); setMessage(null);
    try {
      const cleaned = rxItems.filter((i) => i.name.trim().length > 0);
      const res = await fetch("/api/prescriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-csrf-token": csrfToken },
        body: JSON.stringify({
          appointmentId: rxAppt.id,
          diagnosis: rxDiagnosis,
          notes: rxNotes,
          items: cleaned,
          followUpDate: rxFollowUp,
        }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error ?? "Could not save prescription."); return; }
      setMessage(`Prescription saved for ${rxAppt.patient.fullName}.`);
      setRxAppt(null);
      setRxDiagnosis(""); setRxNotes(""); setRxFollowUp("");
      setRxItems([{ name: "", dose: "", frequency: "1-0-1", duration: "5 days", instructions: "After food" }]);
      load();
    } finally {
      setSavingRx(false);
    }
  }

  const todayKey = new Date().toDateString();
  const todaysAppointments = appointments
    .filter((a) => new Date(a.schedule.scheduledAt).toDateString() === todayKey)
    .sort((a, b) => a.queueNumber - b.queueNumber);
  const queueAppointments = [...appointments].sort((a, b) => a.queueNumber - b.queueNumber);

  return (
    <div className="space-y-5 sm:space-y-6">
      {message && <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">{message}</div>}
      {error && <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</div>}

      {summary?.backupStale && (
        <div className="status-pending rounded-xl px-3.5 py-2.5 text-xs">
          Backup alert: no database backup recorded in the last 26 hours. Visit <Link href="/settings" className="font-semibold underline">Settings</Link> to check backup status or export a copy.
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
        <div className="card p-4 sm:p-5">
          <div className="text-xs text-slate-500">Today&apos;s Patients</div>
          <div className="mt-1 text-2xl font-bold sm:text-3xl">{summary ? summary.todayPatients : todaysAppointments.length}</div>
        </div>
        <div className="card p-4 sm:p-5">
          <div className="text-xs text-slate-500">Waiting Website Requests</div>
          <div className="mt-1 text-2xl font-bold sm:text-3xl">{summary ? summary.pendingRequests : 0}</div>
        </div>
        <div className="card p-4 sm:p-5">
          <div className="text-xs text-slate-500">Yesterday&apos;s Collection</div>
          <div className="mt-1 text-2xl font-bold sm:text-3xl">
            ₹{(summary?.yesterdayCollection ?? 0).toLocaleString("en-IN")}
          </div>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <form onSubmit={createSession} className="card space-y-3.5 p-5">
          <h2 className="text-sm font-semibold sm:text-base">
            {isSolo ? "Clinic Sessions & Timing" : "Open New Session"}
          </h2>
          <input required placeholder={isSolo ? "Session label (e.g., Morning Clinic)" : "Clinic title"} className="input" value={title} onChange={(e) => setTitle(e.target.value)} />
          <input required type="datetime-local" className="input" value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} />
          <input required type="number" inputMode="numeric" min={1} max={100} className="input" value={maxPatients} onChange={(e) => setMaxPatients(e.target.value)} />
          <button type="submit" className="btn-primary w-full">Publish Session</button>
        </form>

        <div className="card overflow-hidden lg:col-span-2">
          <div className="border-b border-slate-200 px-4 py-3 text-sm font-semibold">
            {isSolo ? "Clinic Timing Schedule" : "My Scheduled Sessions"}
          </div>
          <div className="divide-y divide-slate-100 md:hidden">
            {schedules.map((s) => (
              <div key={s.id} className="flex flex-col gap-3 p-4">
                <div>
                  <div className="text-sm font-semibold text-slate-900">{s.title}</div>
                  <div className="text-xs text-slate-500">{formatDateTime(s.scheduledAt)} · {s.bookedCount} / {s.maxPatients} booked</div>
                </div>
                <button onClick={() => removeSession(s.id)} className="btn-danger w-full">Remove Session</button>
              </div>
            ))}
          </div>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-600">
                <tr><th className="px-4 py-2.5">Title</th><th className="px-4 py-2.5">Date</th><th className="px-4 py-2.5">Booked</th><th className="px-4 py-2.5 text-right">Action</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {schedules.map((s) => (
                  <tr key={s.id}>
                    <td className="px-4 py-3 font-medium">{s.title}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{formatDateTime(s.scheduledAt)}</td>
                    <td className="px-4 py-3 text-xs">{s.bookedCount} / {s.maxPatients}</td>
                    <td className="px-4 py-3 text-right"><button onClick={() => removeSession(s.id)} className="btn-danger">Remove</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="card overflow-hidden">
          <div className="border-b border-slate-200 px-4 py-3 text-sm font-semibold">
            {isSolo ? "Appointment Queue" : "My Appointments"}
          </div>
          <div className="divide-y divide-slate-100">
            {queueAppointments.map((a) => (
              <div key={a.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="text-sm font-semibold text-slate-900">
                    #{a.queueNumber} ·{" "}
                    <Link href={`/patients/${a.patient.id}`} className="hover:text-blue-600">
                      {a.patient.fullName}
                    </Link>
                    {a.source === "WEBSITE_FORM" && (
                      <span className="status-arrived ml-2 inline-block rounded-full px-2 py-0.5 text-[11px] font-medium">
                        {a.status === "UNCONFIRMED" ? "Website Form — Unconfirmed" : "Website Form"}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-600">
                    {a.schedule.title}
                    {a.treatmentName ? (
                      <span className="ml-2 inline-block rounded bg-teal-50 px-2 py-0.5 font-medium text-teal-800">
                        {a.treatmentName}
                        {typeof a.treatmentPrice === "number" && a.treatmentPrice > 0
                          ? ` · ₹${a.treatmentPrice.toLocaleString("en-IN")}`
                          : ""}
                      </span>
                    ) : null}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button onClick={() => setRxAppt(a)} className="btn-primary min-h-[40px] py-1.5 text-xs">Write Rx</button>
                  <button onClick={() => cancelAppt(a.id)} className="btn-danger">Cancel</button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="card overflow-hidden">
          <div className="border-b border-slate-200 px-4 py-3 text-sm font-semibold">
            {isSolo ? "Patient List" : "My Patients"} <span className="ml-1 text-xs font-normal text-slate-500">(masked)</span>
          </div>
          <div className="divide-y divide-slate-100">
            {patients.map((p) => (
              <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 p-4">
                <div>
                  <div className="text-sm font-semibold text-slate-900">{p.fullName}</div>
                  <div className="font-mono text-xs text-slate-500">{p.emailMasked} · {p.phoneMasked}</div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={`/patients/${p.id}`} className="btn-secondary min-h-[40px] py-1.5 text-xs">
                    Timeline ({p.appointmentCount})
                  </Link>
                  {isSolo && (
                    <ResetPasswordButton userId={p.userId} userName={p.fullName} csrfToken={csrfToken} />
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <WebsiteRequestsPanel
        csrfToken={csrfToken}
        role="DOCTOR"
        edition={edition}
        onChanged={load}
      />

      {isSolo && (
        <div className="pt-2">
          <ReceptionistPanel csrfToken={csrfToken} />
        </div>
      )}

      {rxAppt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/50 p-4">
          <form onSubmit={submitPrescription} className="card my-auto w-full max-w-2xl space-y-4 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-semibold">
                Prescription — {rxAppt.patient.fullName} (#{rxAppt.queueNumber})
              </h3>
              <button type="button" onClick={() => repeatLastPrescription(rxAppt.patient.id)} className="btn-secondary min-h-[40px] py-1.5 text-xs">
                Repeat Last Rx
              </button>
            </div>

            {templates.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {templates.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => { setRxItems(t.items); if (t.notes) setRxNotes(t.notes); }}
                    className="rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700"
                  >
                    ★ {t.name}
                  </button>
                ))}
              </div>
            )}

            <div>
              <label className="label">Diagnosis (encrypted at rest)</label>
              <textarea required rows={2} className="input" value={rxDiagnosis} onChange={(e) => setRxDiagnosis(e.target.value)} />
            </div>

            <div className="space-y-2.5">
              <label className="label">Medicines</label>
              {rxItems.map((item, idx) => (
                <div key={idx} className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 p-3 sm:grid-cols-5">
                  <input required placeholder="Medicine" className="input sm:col-span-2" value={item.name} onChange={(e) => setRxItems(rxItems.map((x, i) => i === idx ? { ...x, name: e.target.value } : x))} />
                  <input required placeholder="Dose (500mg)" className="input" value={item.dose} onChange={(e) => setRxItems(rxItems.map((x, i) => i === idx ? { ...x, dose: e.target.value } : x))} />
                  <input required placeholder="Freq (1-0-1)" className="input" value={item.frequency} onChange={(e) => setRxItems(rxItems.map((x, i) => i === idx ? { ...x, frequency: e.target.value } : x))} />
                  <input required placeholder="Duration" className="input" value={item.duration} onChange={(e) => setRxItems(rxItems.map((x, i) => i === idx ? { ...x, duration: e.target.value } : x))} />
                </div>
              ))}
              <button
                type="button"
                onClick={() => setRxItems([...rxItems, { name: "", dose: "", frequency: "1-0-1", duration: "5 days", instructions: "After food" }])}
                className="btn-secondary min-h-[40px] py-1.5 text-xs"
              >
                + Add Medicine
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label">Advice / Notes (encrypted)</label>
                <input className="input" value={rxNotes} onChange={(e) => setRxNotes(e.target.value)} />
              </div>
              <div>
                <label className="label">Follow-up Date (auto-creates reminder)</label>
                <input type="date" className="input" value={rxFollowUp} onChange={(e) => setRxFollowUp(e.target.value)} />
              </div>
            </div>

            <div className="flex flex-col gap-2 border-t border-slate-100 pt-3 sm:flex-row sm:items-center">
              <input placeholder="Save as template name..." className="input flex-1" value={tplName} onChange={(e) => setTplName(e.target.value)} />
              <button type="button" onClick={saveTemplate} className="btn-secondary">Save Template</button>
            </div>

            <div className="flex gap-2 pt-1">
              <button type="button" onClick={() => setRxAppt(null)} className="btn-secondary flex-1">Cancel</button>
              <button type="submit" disabled={savingRx} className="btn-primary flex-1">
                {savingRx ? "Saving..." : "Save Prescription"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
