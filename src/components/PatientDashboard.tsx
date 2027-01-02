"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { maskNic } from "@/lib/privacy";
import { formatDateTime } from "@/lib/date";
import {
  OTHER_TREATMENT_LABEL,
  OTHER_TREATMENT_VALUE,
  formatTreatmentOptionLabel,
} from "@/lib/treatments";

interface Treatment {
  id: string;
  name: string;
  priceLabel: string | null;
  startingPrice: number;
}
interface Schedule {
  id: string;
  title: string;
  scheduledAt: string;
  seatsLeft: number;
  maxPatients: number;
  doctor: { id: string; fullName: string; specialty: { name: string } };
}
interface Appointment {
  id: string;
  queueNumber: number;
  treatmentName?: string | null;
  treatmentPrice?: number | null;
  schedule: {
    title: string;
    scheduledAt: string;
    doctor: { fullName: string; specialty: { name: string } };
  };
}
interface Profile {
  fullName: string;
  email: string;
  nic: string;
  phone: string;
  address: string;
  dob: string;
}

export function PatientDashboard({
  csrfToken,
  patientId,
  edition = "hospital",
}: {
  csrfToken: string;
  patientId: string;
  edition?: "hospital" | "solo";
}) {
  const isSolo = edition === "solo";
  const router = useRouter();
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [treatments, setTreatments] = useState<Treatment[]>([]);
  const [doctorTreatments, setDoctorTreatments] = useState<Record<string, Treatment[]>>({});
  const [selectedTreatmentBySchedule, setSelectedTreatmentBySchedule] = useState<Record<string, string>>({});
  const [profile, setProfile] = useState<Profile | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [s, a, t, pr] = await Promise.all([
      fetch("/api/schedules").then((r) => r.json()),
      fetch("/api/appointments").then((r) => r.json()),
      fetch("/api/treatments?scope=booking").then((r) => r.json()),
      patientId ? fetch(`/api/patients/${patientId}`).then((r) => r.json()) : Promise.resolve(null),
    ]);
    const list: Schedule[] = s.schedules ?? [];
    setSchedules(list);
    setAppointments(a.appointments ?? []);
    setTreatments(t.treatments ?? []);
    if (pr && !pr.error) setProfile(pr);

    if (!isSolo && list.length > 0) {
      const uniqueDoctorIds = Array.from(new Set(list.map((sc) => sc.doctor.id)));
      const perDoctor = await Promise.all(
        uniqueDoctorIds.map(async (docId) => {
          const res = await fetch(`/api/treatments?scope=booking&doctorId=${encodeURIComponent(docId)}`);
          if (!res.ok) return [docId, []] as const;
          const data = await res.json();
          return [docId, (data.treatments ?? []) as Treatment[]] as const;
        })
      );
      setDoctorTreatments(Object.fromEntries(perDoctor));
    }
  }, [patientId, isSolo]);

  useEffect(() => { load(); }, [load]);

  async function book(scheduleId: string) {
    setError(null); setMessage(null);
    const chosen = selectedTreatmentBySchedule[scheduleId] ?? "";
    const res = await fetch("/api/appointments", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-csrf-token": csrfToken },
      body: JSON.stringify({
        scheduleId,
        treatmentId: chosen || undefined,
        treatmentName: chosen === OTHER_TREATMENT_VALUE ? OTHER_TREATMENT_LABEL : undefined,
      }),
    });
    const data = await res.json();
    if (!res.ok) { setError(data.error ?? "Booking failed."); return; }
    setMessage(`Booked! Your queue number is #${data.appointment.queueNumber}.`);
    load();
  }

  async function cancel(id: string) {
    await fetch(`/api/appointments/${id}`, { method: "DELETE", headers: { "x-csrf-token": csrfToken } });
    load();
  }

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!profile) return;
    setError(null); setMessage(null);
    const res = await fetch(`/api/patients/${patientId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", "x-csrf-token": csrfToken },
      body: JSON.stringify({
        fullName: profile.fullName,
        phone: profile.phone,
        address: profile.address,
        dob: profile.dob,
      }),
    });
    const data = await res.json();
    if (!res.ok) { setError(data.error ?? "Update failed."); return; }
    setMessage("Encrypted profile updated.");
  }

  async function eraseAccount() {
    if (!confirm("Permanently erase your account, encrypted PII, and all appointments?")) return;
    const res = await fetch(`/api/patients/${patientId}`, {
      method: "DELETE",
      headers: { "x-csrf-token": csrfToken },
    });
    if (res.ok) {
      router.push("/");
      router.refresh();
    }
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      {message && <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">{message}</div>}
      {error && <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</div>}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium text-slate-700">Your Health Records</span>
        <a href={`/patients/${patientId}`} className="btn-secondary min-h-[40px] py-1.5 text-xs">
          View Full Timeline, Prescriptions &amp; Bills
        </a>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="card overflow-hidden">
          <div className="border-b border-slate-200 px-4 py-3 text-sm font-semibold">Available Sessions</div>
          <div className="divide-y divide-slate-100">
            {schedules.map((s) => {
              const availableTreatments = isSolo
                ? treatments
                : (doctorTreatments[s.doctor.id] ?? []);
              return (
                <div key={s.id} className="flex flex-col gap-3 px-4 py-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900">{s.title}</div>
                      {!isSolo && (
                        <div className="text-xs text-slate-600">{s.doctor.fullName} · {s.doctor.specialty.name}</div>
                      )}
                      <div className="mt-0.5 text-xs text-slate-500">{formatDateTime(s.scheduledAt)} · {s.seatsLeft} seats left</div>
                    </div>
                    <button disabled={s.seatsLeft <= 0} onClick={() => book(s.id)} className="btn-primary w-full shrink-0 sm:w-auto">
                      {s.seatsLeft > 0 ? "Book Session" : "Full"}
                    </button>
                  </div>
                  {availableTreatments.length > 0 && (
                    <select
                      aria-label="Treatment"
                      className="input min-h-[40px] py-1.5 text-xs sm:text-sm"
                      value={selectedTreatmentBySchedule[s.id] ?? ""}
                      onChange={(e) =>
                        setSelectedTreatmentBySchedule((prev) => ({
                          ...prev,
                          [s.id]: e.target.value,
                        }))
                      }
                    >
                      <option value="">Select treatment (optional)</option>
                      {availableTreatments.map((t) => (
                        <option key={t.id} value={t.id}>
                          {formatTreatmentOptionLabel(t)}
                        </option>
                      ))}
                      <option value={OTHER_TREATMENT_VALUE}>{OTHER_TREATMENT_LABEL}</option>
                    </select>
                  )}
                </div>
              );
            })}
            {schedules.length === 0 && <div className="px-4 py-6 text-center text-xs text-slate-500">No upcoming sessions.</div>}
          </div>
        </div>

        <div className="card overflow-hidden">
          <div className="border-b border-slate-200 px-4 py-3 text-sm font-semibold">My Appointments</div>
          <div className="divide-y divide-slate-100">
            {appointments.map((a) => (
              <div key={a.id} className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900">Queue #{a.queueNumber} · {a.schedule.title}</div>
                  <div className="text-xs text-slate-600">
                    {isSolo ? "" : `${a.schedule.doctor.fullName} · `}{formatDateTime(a.schedule.scheduledAt)}
                    {a.treatmentName ? ` · ${a.treatmentName}` : ""}
                  </div>
                </div>
                <button onClick={() => cancel(a.id)} className="btn-danger w-full shrink-0 sm:w-auto">Cancel</button>
              </div>
            ))}
            {appointments.length === 0 && <div className="px-4 py-6 text-center text-xs text-slate-500">You have no bookings yet.</div>}
          </div>
        </div>
      </div>

      {profile && (
        <div className="card p-5 sm:p-6">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 sm:text-base">My Encrypted Profile</h2>
              <p className="text-xs text-slate-500">Stored with AES-256-GCM at rest. Only you can view or edit your full details.</p>
            </div>
            <button onClick={eraseAccount} className="btn-danger w-full sm:w-auto">Erase My Account</button>
          </div>
          <form onSubmit={saveProfile} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="label">Full name</label>
              <input className="input" autoComplete="name" value={profile.fullName} onChange={(e) => setProfile({ ...profile, fullName: e.target.value })} />
            </div>
            <div>
              <label className="label">Phone</label>
              <input type="tel" inputMode="tel" autoComplete="tel" className="input" value={profile.phone ?? ""} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} />
            </div>
            <div>
              <label className="label">Date of birth</label>
              <input type="date" autoComplete="bday" className="input" value={profile.dob ?? ""} onChange={(e) => setProfile({ ...profile, dob: e.target.value })} />
            </div>
            <div>
              <label className="label">Address</label>
              <input autoComplete="street-address" className="input" value={profile.address ?? ""} onChange={(e) => setProfile({ ...profile, address: e.target.value })} />
            </div>
            <div className="flex flex-col gap-3 pt-1 sm:col-span-2 sm:flex-row sm:items-center sm:justify-between lg:col-span-4">
              <span className="text-xs text-slate-500">Aadhaar No. (optional): <span className="font-mono">{maskNic(profile.nic)}</span></span>
              <button type="submit" className="btn-primary w-full sm:w-auto">Save Encrypted Changes</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
