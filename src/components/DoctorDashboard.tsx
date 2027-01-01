"use client";

import { useCallback, useEffect, useState } from "react";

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
  patient: { fullName: string };
  schedule: { title: string; scheduledAt: string };
}
interface Patient {
  id: string;
  fullName: string;
  emailMasked: string;
  phoneMasked: string;
  appointmentCount: number;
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
  const [title, setTitle] = useState("");
  const [scheduledAt, setScheduledAt] = useState("");
  const [maxPatients, setMaxPatients] = useState("12");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [s, a, p] = await Promise.all([
      fetch("/api/schedules").then((r) => r.json()),
      fetch("/api/appointments").then((r) => r.json()),
      fetch("/api/patients").then((r) => r.json()),
    ]);
    setSchedules(s.schedules ?? []);
    setAppointments(a.appointments ?? []);
    setPatients(p.patients ?? []);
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

  const todayKey = new Date().toDateString();
  const todaysAppointments = appointments
    .filter((a) => new Date(a.schedule.scheduledAt).toDateString() === todayKey)
    .sort((a, b) => a.queueNumber - b.queueNumber);
  const queueAppointments = [...appointments].sort((a, b) => a.queueNumber - b.queueNumber);

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
        <div className="card p-4 sm:p-5">
          <div className="text-xs text-slate-500">{isSolo ? "Today's Appointments" : "My Sessions"}</div>
          <div className="mt-1 text-2xl font-bold sm:text-3xl">{isSolo ? todaysAppointments.length : schedules.length}</div>
        </div>
        <div className="card p-4 sm:p-5">
          <div className="text-xs text-slate-500">{isSolo ? "Active Queue" : "Upcoming Bookings"}</div>
          <div className="mt-1 text-2xl font-bold sm:text-3xl">{appointments.length}</div>
        </div>
        <div className="card p-4 sm:p-5">
          <div className="text-xs text-slate-500">{isSolo ? "Clinic Patients" : "Assigned Patients"}</div>
          <div className="mt-1 text-2xl font-bold sm:text-3xl">{patients.length}</div>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <form onSubmit={createSession} className="card space-y-3.5 p-5">
          <h2 className="text-sm font-semibold sm:text-base">
            {isSolo ? "Clinic Sessions & Timing" : "Open New Session"}
          </h2>
          {error && <div className="rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">{error}</div>}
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
                  <div className="text-xs text-slate-500">{new Date(s.scheduledAt).toLocaleString()} · {s.bookedCount} / {s.maxPatients} booked</div>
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
                    <td className="px-4 py-3 text-xs text-slate-600">{new Date(s.scheduledAt).toLocaleString()}</td>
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
          <div className="divide-y divide-slate-100 md:hidden">
            {queueAppointments.map((a) => (
              <div key={a.id} className="flex flex-col gap-3 p-4">
                <div>
                  <div className="text-sm font-semibold text-slate-900">#{a.queueNumber} · {a.patient.fullName}</div>
                  <div className="text-xs text-slate-600">{a.schedule.title}</div>
                </div>
                <button onClick={() => cancelAppt(a.id)} className="btn-danger w-full">Cancel</button>
              </div>
            ))}
          </div>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-600">
                <tr><th className="px-4 py-2.5">Queue</th><th className="px-4 py-2.5">Patient</th><th className="px-4 py-2.5">Session</th><th className="px-4 py-2.5 text-right">Action</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {queueAppointments.map((a) => (
                  <tr key={a.id}>
                    <td className="px-4 py-3 font-mono text-xs">#{a.queueNumber}</td>
                    <td className="px-4 py-3 font-medium">{a.patient.fullName}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{a.schedule.title}</td>
                    <td className="px-4 py-3 text-right"><button onClick={() => cancelAppt(a.id)} className="btn-danger">Cancel</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card overflow-hidden">
          <div className="border-b border-slate-200 px-4 py-3 text-sm font-semibold">
            {isSolo ? "Patient List" : "My Patients"} <span className="ml-1 text-xs font-normal text-slate-500">(masked)</span>
          </div>
          <div className="divide-y divide-slate-100 md:hidden">
            {patients.map((p) => (
              <div key={p.id} className="space-y-1 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-900">{p.fullName}</span>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">{p.appointmentCount} visits</span>
                </div>
                <div className="font-mono text-xs text-slate-600">{p.emailMasked}</div>
                <div className="font-mono text-xs text-slate-500">{p.phoneMasked}</div>
              </div>
            ))}
          </div>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-600">
                <tr><th className="px-4 py-2.5">Name</th><th className="px-4 py-2.5">Email</th><th className="px-4 py-2.5">Phone</th><th className="px-4 py-2.5">Visits</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {patients.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3 font-medium">{p.fullName}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">{p.emailMasked}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">{p.phoneMasked}</td>
                    <td className="px-4 py-3 text-xs">{p.appointmentCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
