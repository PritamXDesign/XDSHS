"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Search, UserPlus } from "lucide-react";
import { formatDateTime } from "@/lib/date";
import { WebsiteRequestsPanel } from "./WebsiteRequestsPanel";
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

interface QueueItem {
  id: string;
  tokenNumber: number;
  source: string;
  status: string;
  paymentStatus: string;
  treatmentId?: string | null;
  treatmentName?: string | null;
  treatmentPrice?: number | null;
  leadMessage?: string | null;
  patient: { id: string; fullName: string; phoneMasked: string };
  schedule: { id: string; title: string; scheduledAt: string; doctor: { fullName: string } };
  bill: { id: string; totalAmount: number; paidAmount: number; balanceAmount: number; treatmentName?: string | null; treatmentPrice?: number | null; status: string } | null;
}

interface Schedule {
  id: string;
  title: string;
  scheduledAt: string;
  seatsLeft: number;
  doctor: { fullName: string };
}

interface SearchHit {
  id: string;
  fullName: string;
  phone: string | null;
  phoneMasked: string;
  dob: string | null;
}

const STATUSES = ["UNCONFIRMED", "BOOKED", "ARRIVED", "IN_CONSULTATION", "DONE", "NO_SHOW"] as const;

function statusBadgeClass(status: string): string {
  switch (status) {
    case "UNCONFIRMED":
      return "status-pending";
    case "ARRIVED":
      return "status-arrived-real";
    case "IN_CONSULTATION":
      return "status-in-consultation";
    case "DONE":
      return "status-done";
    case "NO_SHOW":
    case "CANCELLED":
    case "REJECTED":
      return "status-no-show";
    default:
      return "status-booked";
  }
}

export function ReceptionDashboard({
  csrfToken,
  edition = "solo",
}: {
  csrfToken: string;
  edition?: "solo" | "hospital";
}) {
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [treatments, setTreatments] = useState<Treatment[]>([]);
  const [scope, setScope] = useState<"today" | "all">("today");
  const [searchQ, setSearchQ] = useState("");
  const [searchResults, setSearchResults] = useState<SearchHit[]>([]);
  const [matchedPatientHint, setMatchedPatientHint] = useState<string | null>(null);
  const [savingWalkin, setSavingWalkin] = useState(false);
  const [savingBill, setSavingBill] = useState(false);
  const [form, setForm] = useState({ scheduleId: "", phone: "", fullName: "", dob: "", nic: "", treatmentId: "" });
  const [billAppt, setBillAppt] = useState<QueueItem | null>(null);
  const [billForm, setBillForm] = useState({
    consultationFee: "500",
    procedureCharges: "0",
    treatmentName: "",
    discount: "0",
    paidAmount: "500",
    paymentMode: "CASH",
    paymentReference: "",
    reason: "",
  });
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [q, s, t] = await Promise.all([
      fetch(`/api/reception/queue?scope=${scope}`).then((r) => r.json()),
      fetch("/api/schedules").then((r) => r.json()),
      fetch("/api/treatments?scope=booking").then((r) => r.json()),
    ]);
    setQueue(q.queue ?? []);
    setTreatments(t.treatments ?? []);
    const list: Schedule[] = s.schedules ?? [];
    setSchedules(list);
    setForm((prev) => ({ ...prev, scheduleId: prev.scheduleId || list[0]?.id || "" }));
  }, [scope]);

  useEffect(() => { load(); }, [load]);

  async function runSearch(value: string) {
    setSearchQ(value);
    if (value.trim().length < 2) { setSearchResults([]); return; }
    const res = await fetch(`/api/reception/patients/search?q=${encodeURIComponent(value)}`);
    const data = await res.json();
    setSearchResults(data.patients ?? []);
  }

  async function lookupByPhone(phone: string) {
    setForm((prev) => ({ ...prev, phone }));
    setMatchedPatientHint(null);
    const digits = phone.replace(/\D/g, "");
    if (digits.length >= 7) {
      const res = await fetch(`/api/reception/patients/search?q=${encodeURIComponent(phone)}`);
      const data = await res.json();
      const first: (SearchHit & { lastVisit?: { createdAt: string } | string | null }) | undefined = data.patients?.[0];
      if (first) {
        setForm((prev) => ({
          ...prev,
          fullName: first.fullName,
          dob: first.dob ?? prev.dob,
        }));
        const lastVisitText =
          first.lastVisit && typeof first.lastVisit === "object"
            ? formatDateTime(first.lastVisit.createdAt)
            : typeof first.lastVisit === "string"
              ? first.lastVisit
              : null;
        setMatchedPatientHint(
          `Existing patient found: ${first.fullName}${lastVisitText ? ` · Last visit ${lastVisitText}` : ""}`
        );
      }
    }
  }

  async function addWalkin(e: React.FormEvent) {
    e.preventDefault();
    if (savingWalkin) return;
    setSavingWalkin(true);
    setError(null); setMessage(null);
    try {
      const res = await fetch("/api/reception/walkin", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-csrf-token": csrfToken },
        body: JSON.stringify({
          ...form,
          treatmentId: form.treatmentId || undefined,
          treatmentName: form.treatmentId === OTHER_TREATMENT_VALUE ? OTHER_TREATMENT_LABEL : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error ?? "Could not add patient."); return; }
      setMessage(`Token ${data.tokenNumber} created for ${form.fullName}`);
      setForm((prev) => ({ ...prev, phone: "", fullName: "", dob: "", nic: "", treatmentId: "" }));
      setMatchedPatientHint(null);
      load();
    } finally {
      setSavingWalkin(false);
    }
  }

  async function callNext() {
    const next = queue.find((q) => q.status === "ARRIVED" || q.status === "BOOKED");
    if (!next) {
      setError("No waiting patient to call next.");
      return;
    }
    setError(null);
    setMessage(null);
    await updateStatus(next.id, "IN_CONSULTATION");
    setMessage(`Token ${next.tokenNumber} (${next.patient.fullName}) is now In Consultation.`);
  }

  async function updateStatus(id: string, status: string) {
    await fetch(`/api/appointments/${id}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", "x-csrf-token": csrfToken },
      body: JSON.stringify({ status }),
    });
    load();
  }

  async function submitBill(e: React.FormEvent) {
    e.preventDefault();
    if (!billAppt || savingBill) return;
    setSavingBill(true);
    setError(null); setMessage(null);
    try {
      const res = await fetch("/api/bills", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-csrf-token": csrfToken },
        body: JSON.stringify({
          appointmentId: billAppt.id,
          consultationFee: Number(billForm.consultationFee),
          procedureCharges: Number(billForm.procedureCharges),
          treatmentName: billForm.treatmentName || null,
          treatmentPrice: billAppt.treatmentPrice ?? null,
          discount: Number(billForm.discount),
          paidAmount: Number(billForm.paidAmount),
          paymentMode: billForm.paymentMode,
          paymentReference: billForm.paymentReference || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error ?? "Billing failed."); return; }
      setMessage(`Bill saved for ${billAppt.patient.fullName}.`);
      setBillAppt(null);
      load();
    } finally {
      setSavingBill(false);
    }
  }

  return (
    <div className="space-y-5">
      {message && <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">{message}</div>}
      {error && <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</div>}

      <div className="grid gap-5 lg:grid-cols-3">
        <form onSubmit={addWalkin} className="card space-y-3.5 p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold sm:text-base">
            <UserPlus className="brand-primary-text h-4 w-4" />
            Add Patient
          </h2>
          <input required type="tel" inputMode="tel" placeholder="Phone number first (auto-fills)" className="input" value={form.phone} onChange={(e) => lookupByPhone(e.target.value)} />
          {matchedPatientHint && (
            <div className="status-booked rounded-lg px-2.5 py-1.5 text-xs">{matchedPatientHint}</div>
          )}
          <input required placeholder="Patient full name" className="input" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
          <input type="date" className="input" value={form.dob} onChange={(e) => setForm({ ...form, dob: e.target.value })} />
          <input inputMode="numeric" placeholder="Aadhaar No. (optional)" className="input" value={form.nic} onChange={(e) => setForm({ ...form, nic: e.target.value })} />
          <select required className="input" value={form.scheduleId} onChange={(e) => setForm({ ...form, scheduleId: e.target.value })}>
            {schedules.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title} · {formatDateTime(s.scheduledAt)} ({s.seatsLeft} left)
              </option>
            ))}
          </select>
          {treatments.length > 0 && (
            <select aria-label="Treatment" className="input" value={form.treatmentId} onChange={(e) => setForm({ ...form, treatmentId: e.target.value })}>
              <option value="">Select treatment (optional)</option>
              {treatments.map((t) => (
                <option key={t.id} value={t.id}>
                  {formatTreatmentOptionLabel(t)}
                </option>
              ))}
              <option value={OTHER_TREATMENT_VALUE}>{OTHER_TREATMENT_LABEL}</option>
            </select>
          )}
          <button type="submit" disabled={savingWalkin} className="btn-primary w-full">
            {savingWalkin ? "Creating Token..." : "Issue Walk-In Token"}
          </button>
        </form>

        <div className="card p-5 lg:col-span-2">
          <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold sm:text-base">
              <Search className="h-4 w-4 text-blue-600" />
              Find Patient (Phone, Name, or Token)
            </h2>
            <div className="flex gap-2">
              <button type="button" onClick={() => setScope("today")} className={scope === "today" ? "btn-primary py-2 text-xs" : "btn-secondary py-2 text-xs"}>Today</button>
              <button type="button" onClick={() => setScope("all")} className={scope === "all" ? "btn-primary py-2 text-xs" : "btn-secondary py-2 text-xs"}>All</button>
            </div>
          </div>
          <input placeholder="Search by phone, name, or token #..." className="input" value={searchQ} onChange={(e) => runSearch(e.target.value)} />
          {searchResults.length > 0 && (
            <div className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200">
              {searchResults.map((p) => (
                <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-sm">
                  <div>
                    <div className="font-medium text-slate-900">{p.fullName}</div>
                    <div className="font-mono text-xs text-slate-500">{p.phoneMasked}</div>
                  </div>
                  <Link href={`/patients/${p.id}`} className="btn-secondary min-h-[40px] py-1.5 text-xs">
                    Timeline
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <WebsiteRequestsPanel
        csrfToken={csrfToken}
        role="RECEPTIONIST"
        edition={edition}
        onChanged={load}
      />

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 text-sm font-semibold">
          <span>
            Today&apos;s Queue ({queue.length}){" "}
            <span className="ml-1 text-xs font-normal text-slate-500">(online + walk-ins)</span>
          </span>
          {queue.some((q) => q.status === "ARRIVED" || q.status === "BOOKED") && (
            <button type="button" onClick={callNext} className="btn-primary min-h-[36px] px-3 py-1 text-xs">
              Call Next
            </button>
          )}
        </div>
        <div className="divide-y divide-slate-100">
          {queue.map((item) => (
            <div key={item.id} className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="brand-token rounded-lg px-2.5 py-1 font-mono text-xs font-bold">
                    #{item.tokenNumber}
                  </span>
                  <Link href={`/patients/${item.patient.id}`} className="text-sm font-semibold text-slate-900 hover:text-blue-600">
                    {item.patient.fullName}
                  </Link>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                      item.source === "WEBSITE_FORM"
                        ? "status-arrived"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {item.source === "WEBSITE_FORM" ? "Website Form" : item.source}
                  </span>
                  <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${statusBadgeClass(item.status)}`}>
                    {item.status === "UNCONFIRMED" ? "Website Form — Unconfirmed" : item.status}
                  </span>
                  <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${item.paymentStatus === "PAID" ? "status-done" : item.paymentStatus === "PARTIAL" ? "status-arrived" : "status-booked"}`}>
                    {item.paymentStatus}
                  </span>
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  {item.schedule.title} · {item.patient.phoneMasked}
                  {item.treatmentName ? (
                    <span className="ml-2 inline-block rounded bg-teal-50 px-2 py-0.5 font-medium text-teal-800">
                      {item.treatmentName}
                      {typeof item.treatmentPrice === "number" && item.treatmentPrice > 0
                        ? ` · ₹${item.treatmentPrice.toLocaleString("en-IN")}`
                        : ""}
                    </span>
                  ) : null}
                </div>
                {item.leadMessage ? (
                  <div className="mt-1 text-xs italic text-slate-600">
                    Note: {item.leadMessage}
                  </div>
                ) : null}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Queue status"
                  className="input min-h-[40px] w-full py-1.5 text-xs sm:w-44"
                  value={item.status}
                  onChange={(e) => updateStatus(item.id, e.target.value)}
                >
                  {STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st === "UNCONFIRMED" ? "Website Form — Unconfirmed" : st}
                    </option>
                  ))}
                </select>
                <button
                  onClick={() => {
                    const prefillProc = item.treatmentPrice && item.treatmentPrice > 0 ? item.treatmentPrice : 0;
                    const consult = Number(billForm.consultationFee || 500);
                    setBillAppt(item);
                    setBillForm({
                      consultationFee: String(consult),
                      procedureCharges: String(prefillProc),
                      treatmentName: item.treatmentName ?? item.bill?.treatmentName ?? "",
                      discount: "0",
                      paidAmount: String(item.bill?.paidAmount ?? (consult + prefillProc)),
                      paymentMode: "CASH",
                      paymentReference: "",
                      reason: "",
                    });
                  }}
                  className="btn-secondary min-h-[40px] py-1.5 text-xs"
                >
                  {item.bill ? `Bill ₹${item.bill.totalAmount}` : "Create Bill"}
                </button>
                {item.bill && (
                  <Link href={`/bills/${item.bill.id}/print`} className="btn-secondary min-h-[40px] py-1.5 text-xs">
                    Print
                  </Link>
                )}
              </div>
            </div>
          ))}
          {queue.length === 0 && (
            <div className="px-4 py-8 text-center text-sm text-slate-500">
              No patients in queue yet. Add a walk-in or approve a website request.
            </div>
          )}
        </div>
      </div>

      {billAppt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form onSubmit={submitBill} className="card w-full max-w-md space-y-3.5 p-5">
            <h3 className="text-base font-semibold">Bill — {billAppt.patient.fullName} (Token #{billAppt.tokenNumber})</h3>
            {billForm.treatmentName && (
              <div className="rounded-xl border border-teal-200 bg-teal-50/70 px-3 py-2 text-xs text-teal-900">
                Treatment: <strong>{billForm.treatmentName}</strong>
                {typeof billAppt.treatmentPrice === "number" && billAppt.treatmentPrice > 0
                  ? ` (starting ₹${billAppt.treatmentPrice.toLocaleString("en-IN")} pre-filled below — editable)`
                  : ""}
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">Consultation Fee</label>
                <input type="number" min={0} className="input" value={billForm.consultationFee} onChange={(e) => setBillForm({ ...billForm, consultationFee: e.target.value })} />
              </div>
              <div>
                <label className="label">Procedure Charges</label>
                <input type="number" min={0} className="input" value={billForm.procedureCharges} onChange={(e) => setBillForm({ ...billForm, procedureCharges: e.target.value })} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">Discount</label>
                <input type="number" min={0} className="input" value={billForm.discount} onChange={(e) => setBillForm({ ...billForm, discount: e.target.value })} />
              </div>
              <div>
                <label className="label">Paid Amount</label>
                <input type="number" min={0} className="input" value={billForm.paidAmount} onChange={(e) => setBillForm({ ...billForm, paidAmount: e.target.value })} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">Payment Mode</label>
                <select className="input" value={billForm.paymentMode} onChange={(e) => setBillForm({ ...billForm, paymentMode: e.target.value })}>
                  <option value="CASH">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="CARD">Card</option>
                  <option value="ONLINE">Online</option>
                </select>
              </div>
              <div>
                <label className="label">Reference (no card #)</label>
                <input className="input" placeholder="UPI / receipt ref" value={billForm.paymentReference} onChange={(e) => setBillForm({ ...billForm, paymentReference: e.target.value })} />
              </div>
            </div>
            <div className="flex gap-2 pt-2">
              <button type="button" onClick={() => setBillAppt(null)} className="btn-secondary flex-1">Cancel</button>
              <button type="submit" disabled={savingBill} className="btn-primary flex-1">
                {savingBill ? "Saving..." : "Save Bill"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
