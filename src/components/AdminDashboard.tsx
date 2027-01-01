"use client";

import { useCallback, useEffect, useState } from "react";
import { Calendar, ClipboardList, ShieldAlert, Stethoscope, Trash2, Users } from "lucide-react";
import { ResetPasswordButton } from "./ResetPasswordButton";
import { ReceptionistPanel } from "./ReceptionistPanel";

interface Specialty { id: number; name: string; }
interface Doctor {
  id: string;
  userId: string;
  fullName: string;
  specialty: Specialty;
  email?: string;
  nicMasked?: string;
  phoneMasked?: string;
  scheduleCount: number;
}
interface Schedule {
  id: string;
  title: string;
  scheduledAt: string;
  maxPatients: number;
  bookedCount: number;
  seatsLeft: number;
  doctor: { id: string; fullName: string; specialty: { name: string } };
}
interface Appointment {
  id: string;
  queueNumber: number;
  status: string;
  patient: { fullName: string };
  schedule: { title: string; scheduledAt: string; doctor: { fullName: string } };
}
interface Patient {
  id: string;
  userId: string;
  fullName: string;
  emailMasked: string;
  nicMasked: string;
  phoneMasked: string;
  appointmentCount: number;
}
interface AuditLog {
  id: string;
  actorRole: string | null;
  action: string;
  resourceType: string;
  outcome: string;
  ipPrefix: string | null;
  createdAt: string;
}

type Tab = "doctors" | "receptionists" | "schedules" | "appointments" | "patients" | "audit";

export function AdminDashboard({ csrfToken }: { csrfToken: string }) {
  const [tab, setTab] = useState<Tab>("doctors");
  const [specialties, setSpecialties] = useState<Specialty[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [docForm, setDocForm] = useState({
    fullName: "", email: "", password: "", specialtyId: "5", nic: "", phone: "",
  });
  const [schedForm, setSchedForm] = useState({
    doctorId: "", title: "", scheduledAt: "", maxPatients: "15",
  });

  const loadAll = useCallback(async () => {
    const [sp, d, s, a, p, l] = await Promise.all([
      fetch("/api/specialties").then((r) => r.json()),
      fetch("/api/doctors").then((r) => r.json()),
      fetch("/api/schedules").then((r) => r.json()),
      fetch("/api/appointments").then((r) => r.json()),
      fetch("/api/patients").then((r) => r.json()),
      fetch("/api/audit").then((r) => r.json()),
    ]);
    setSpecialties(sp.specialties ?? []);
    setDoctors(d.doctors ?? []);
    setSchedules(s.schedules ?? []);
    setAppointments(a.appointments ?? []);
    setPatients(p.patients ?? []);
    setLogs(l.logs ?? []);
    if (!schedForm.doctorId && d.doctors?.[0]?.id) {
      setSchedForm((prev) => ({ ...prev, doctorId: d.doctors[0].id }));
    }
  }, [schedForm.doctorId]);

  useEffect(() => { loadAll(); }, [loadAll]);

  async function addDoctor(e: React.FormEvent) {
    e.preventDefault();
    setError(null); setMessage(null);
    const res = await fetch("/api/doctors", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-csrf-token": csrfToken },
      body: JSON.stringify({ ...docForm, specialtyId: Number(docForm.specialtyId) }),
    });
    const data = await res.json();
    if (!res.ok) { setError(data.error ?? "Could not add doctor."); return; }
    setMessage(`Added ${data.fullName} with encrypted PII.`);
    setDocForm({ fullName: "", email: "", password: "", specialtyId: "5", nic: "", phone: "" });
    loadAll();
  }

  async function deleteDoctor(id: string) {
    if (!confirm("Delete this doctor and their sessions?")) return;
    await fetch(`/api/doctors/${id}`, { method: "DELETE", headers: { "x-csrf-token": csrfToken } });
    loadAll();
  }

  async function addSchedule(e: React.FormEvent) {
    e.preventDefault();
    setError(null); setMessage(null);
    const res = await fetch("/api/schedules", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-csrf-token": csrfToken },
      body: JSON.stringify({ ...schedForm, maxPatients: Number(schedForm.maxPatients) }),
    });
    const data = await res.json();
    if (!res.ok) { setError(data.error ?? "Could not create session."); return; }
    setMessage("Session created.");
    setSchedForm((prev) => ({ ...prev, title: "", scheduledAt: "" }));
    loadAll();
  }

  async function deleteSchedule(id: string) {
    await fetch(`/api/schedules/${id}`, { method: "DELETE", headers: { "x-csrf-token": csrfToken } });
    loadAll();
  }

  async function cancelAppointment(id: string) {
    await fetch(`/api/appointments/${id}`, { method: "DELETE", headers: { "x-csrf-token": csrfToken } });
    loadAll();
  }

  const tabs: Array<{ id: Tab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: "doctors", label: `Doctors (${doctors.length})`, icon: Stethoscope },
    { id: "receptionists", label: "Receptionists", icon: Users },
    { id: "schedules", label: `Sessions (${schedules.length})`, icon: Calendar },
    { id: "appointments", label: `Appointments (${appointments.length})`, icon: ClipboardList },
    { id: "patients", label: `Patients (${patients.length})`, icon: Users },
    { id: "audit", label: "Audit Log", icon: ShieldAlert },
  ];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Doctors" value={doctors.length} />
        <StatCard label="Sessions" value={schedules.length} />
        <StatCard label="Appointments" value={appointments.length} />
        <StatCard label="Patients (masked)" value={patients.length} />
      </div>

      {/* Horizontally scrollable touch-friendly tab bar */}
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto border-b border-slate-200 px-4 pb-3 sm:mx-0 sm:px-0">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-4 py-2 text-sm font-medium transition active:scale-[0.98] ${
              tab === t.id
                ? "bg-blue-600 text-white shadow-sm"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            <t.icon className="h-4 w-4 shrink-0" />
            {t.label}
          </button>
        ))}
      </div>

      {message && <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">{message}</div>}
      {error && <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</div>}

      {tab === "doctors" && (
        <div className="grid gap-5 lg:grid-cols-3">
          <form onSubmit={addDoctor} className="card space-y-3.5 p-5">
            <h2 className="text-sm font-semibold sm:text-base">Add Doctor</h2>
            <input required placeholder="Full name" className="input" value={docForm.fullName} onChange={(e) => setDocForm({ ...docForm, fullName: e.target.value })} />
            <input required type="email" inputMode="email" placeholder="Email" className="input" value={docForm.email} onChange={(e) => setDocForm({ ...docForm, email: e.target.value })} />
            <input required type="password" placeholder="Strong password (10+ chars)" className="input" value={docForm.password} onChange={(e) => setDocForm({ ...docForm, password: e.target.value })} />
            <select className="input" value={docForm.specialtyId} onChange={(e) => setDocForm({ ...docForm, specialtyId: e.target.value })}>
              {specialties.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <input required placeholder="Staff ID / NIC (encrypted)" className="input" value={docForm.nic} onChange={(e) => setDocForm({ ...docForm, nic: e.target.value })} />
            <input required type="tel" inputMode="tel" placeholder="Phone (encrypted)" className="input" value={docForm.phone} onChange={(e) => setDocForm({ ...docForm, phone: e.target.value })} />
            <button type="submit" className="btn-primary w-full">Create Doctor</button>
          </form>

          <div className="card overflow-hidden lg:col-span-2">
            {/* Mobile card list */}
            <div className="divide-y divide-slate-100 md:hidden">
              {doctors.map((d) => (
                <div key={d.id} className="flex flex-col gap-3 p-4">
                  <div>
                    <div className="text-sm font-semibold text-slate-900">{d.fullName}</div>
                    <div className="text-xs text-slate-500">{d.email}</div>
                    <div className="mt-1 text-xs font-medium text-blue-700">{d.specialty.name}</div>
                    <div className="mt-1 font-mono text-xs text-slate-500">{d.nicMasked} · {d.phoneMasked}</div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <ResetPasswordButton userId={d.userId} userName={d.fullName} csrfToken={csrfToken} />
                    <button onClick={() => deleteDoctor(d.id)} className="btn-danger flex-1"><Trash2 className="h-3.5 w-3.5" />Remove</button>
                  </div>
                </div>
              ))}
            </div>
            {/* Desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Doctor</th>
                    <th className="px-4 py-3">Specialty</th>
                    <th className="px-4 py-3">Masked ID / Phone</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {doctors.map((d) => (
                    <tr key={d.id}>
                      <td className="px-4 py-3 font-medium">{d.fullName}<div className="text-xs font-normal text-slate-500">{d.email}</div></td>
                      <td className="px-4 py-3 text-xs text-slate-600">{d.specialty.name}</td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-500">{d.nicMasked}<br />{d.phoneMasked}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex flex-wrap items-center justify-end gap-2">
                          <ResetPasswordButton userId={d.userId} userName={d.fullName} csrfToken={csrfToken} />
                          <button onClick={() => deleteDoctor(d.id)} className="btn-danger"><Trash2 className="h-3.5 w-3.5" />Remove</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === "receptionists" && <ReceptionistPanel csrfToken={csrfToken} />}

      {tab === "schedules" && (
        <div className="grid gap-5 lg:grid-cols-3">
          <form onSubmit={addSchedule} className="card space-y-3.5 p-5">
            <h2 className="text-sm font-semibold sm:text-base">Schedule Session</h2>
            <select required className="input" value={schedForm.doctorId} onChange={(e) => setSchedForm({ ...schedForm, doctorId: e.target.value })}>
              {doctors.map((d) => <option key={d.id} value={d.id}>{d.fullName}</option>)}
            </select>
            <input required placeholder="Session title" className="input" value={schedForm.title} onChange={(e) => setSchedForm({ ...schedForm, title: e.target.value })} />
            <input required type="datetime-local" className="input" value={schedForm.scheduledAt} onChange={(e) => setSchedForm({ ...schedForm, scheduledAt: e.target.value })} />
            <input required type="number" inputMode="numeric" min={1} max={100} className="input" value={schedForm.maxPatients} onChange={(e) => setSchedForm({ ...schedForm, maxPatients: e.target.value })} />
            <button type="submit" className="btn-primary w-full">Create Session</button>
          </form>

          <div className="card overflow-hidden lg:col-span-2">
            <div className="divide-y divide-slate-100 md:hidden">
              {schedules.map((s) => (
                <div key={s.id} className="flex flex-col gap-3 p-4">
                  <div>
                    <div className="text-sm font-semibold text-slate-900">{s.title}</div>
                    <div className="text-xs text-slate-600">{s.doctor.fullName}</div>
                    <div className="mt-1 text-xs text-slate-500">{new Date(s.scheduledAt).toLocaleString()} · {s.bookedCount}/{s.maxPatients} booked</div>
                  </div>
                  <button onClick={() => deleteSchedule(s.id)} className="btn-danger w-full">Delete Session</button>
                </div>
              ))}
            </div>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
                  <tr><th className="px-4 py-3">Session</th><th className="px-4 py-3">Doctor</th><th className="px-4 py-3">When</th><th className="px-4 py-3">Capacity</th><th className="px-4 py-3 text-right">Action</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {schedules.map((s) => (
                    <tr key={s.id}>
                      <td className="px-4 py-3 font-medium">{s.title}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">{s.doctor.fullName}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">{new Date(s.scheduledAt).toLocaleString()}</td>
                      <td className="px-4 py-3 text-xs">{s.bookedCount} / {s.maxPatients}</td>
                      <td className="px-4 py-3 text-right"><button onClick={() => deleteSchedule(s.id)} className="btn-danger">Delete</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === "appointments" && (
        <div className="card overflow-hidden">
          <div className="divide-y divide-slate-100 md:hidden">
            {appointments.map((a) => (
              <div key={a.id} className="flex flex-col gap-3 p-4">
                <div>
                  <div className="text-sm font-semibold text-slate-900">#{a.queueNumber} · {a.patient.fullName}</div>
                  <div className="text-xs text-slate-600">{a.schedule.doctor.fullName}</div>
                  <div className="mt-1 text-xs text-slate-500">{a.schedule.title} · {new Date(a.schedule.scheduledAt).toLocaleString()}</div>
                </div>
                <button onClick={() => cancelAppointment(a.id)} className="btn-danger w-full">Cancel Appointment</button>
              </div>
            ))}
          </div>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
                <tr><th className="px-4 py-3">Queue #</th><th className="px-4 py-3">Patient</th><th className="px-4 py-3">Doctor</th><th className="px-4 py-3">Session</th><th className="px-4 py-3 text-right">Action</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {appointments.map((a) => (
                  <tr key={a.id}>
                    <td className="px-4 py-3 font-mono text-xs">#{a.queueNumber}</td>
                    <td className="px-4 py-3 font-medium">{a.patient.fullName}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{a.schedule.doctor.fullName}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{a.schedule.title} · {new Date(a.schedule.scheduledAt).toLocaleString()}</td>
                    <td className="px-4 py-3 text-right"><button onClick={() => cancelAppointment(a.id)} className="btn-danger">Cancel</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "patients" && (
        <div className="card overflow-hidden">
          <div className="border-b border-slate-200 bg-blue-50/60 px-4 py-2.5 text-xs text-blue-800">
            Privacy mode active: patient emails, National IDs, and phone numbers are decrypted only on audited individual access and masked in list views.
          </div>
          <div className="divide-y divide-slate-100 md:hidden">
            {patients.map((p) => (
              <div key={p.id} className="space-y-1 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-900">{p.fullName}</span>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">{p.appointmentCount} visits</span>
                </div>
                <div className="font-mono text-xs text-slate-600">{p.emailMasked}</div>
                <div className="font-mono text-xs text-slate-500">ID: {p.nicMasked} · {p.phoneMasked}</div>
                <div className="pt-2">
                  <ResetPasswordButton userId={p.userId} userName={p.fullName} csrfToken={csrfToken} />
                </div>
              </div>
            ))}
          </div>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
                <tr><th className="px-4 py-3">Name</th><th className="px-4 py-3">Email (masked)</th><th className="px-4 py-3">ID (masked)</th><th className="px-4 py-3">Phone (masked)</th><th className="px-4 py-3">Visits</th><th className="px-4 py-3 text-right">Action</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {patients.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3 font-medium">{p.fullName}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">{p.emailMasked}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">{p.nicMasked}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">{p.phoneMasked}</td>
                    <td className="px-4 py-3 text-xs">{p.appointmentCount}</td>
                    <td className="px-4 py-3 text-right">
                      <ResetPasswordButton userId={p.userId} userName={p.fullName} csrfToken={csrfToken} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "audit" && (
        <div className="card overflow-hidden">
          <div className="divide-y divide-slate-100 md:hidden">
            {logs.map((l) => (
              <div key={l.id} className="space-y-1 p-3.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-slate-900">{l.action}</span>
                  <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                    l.outcome === "SUCCESS" ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"
                  }`}>{l.outcome}</span>
                </div>
                <div className="text-slate-600">{l.actorRole ?? "ANON"} · {l.resourceType}</div>
                <div className="font-mono text-[11px] text-slate-400">{new Date(l.createdAt).toLocaleString()} · {l.ipPrefix ?? "—"}</div>
              </div>
            ))}
          </div>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr><th className="px-4 py-3">Time</th><th className="px-4 py-3">Role</th><th className="px-4 py-3">Action</th><th className="px-4 py-3">Resource</th><th className="px-4 py-3">Outcome</th><th className="px-4 py-3">IP Prefix</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono">
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td className="px-4 py-2.5 text-slate-500">{new Date(l.createdAt).toLocaleString()}</td>
                    <td className="px-4 py-2.5">{l.actorRole ?? "ANON"}</td>
                    <td className="px-4 py-2.5 font-semibold text-slate-800">{l.action}</td>
                    <td className="px-4 py-2.5 text-slate-600">{l.resourceType}</td>
                    <td className="px-4 py-2.5">
                      <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                        l.outcome === "SUCCESS" ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"
                      }`}>{l.outcome}</span>
                    </td>
                    <td className="px-4 py-2.5 text-slate-500">{l.ipPrefix ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="card p-4 sm:p-5">
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">{value}</div>
    </div>
  );
}
