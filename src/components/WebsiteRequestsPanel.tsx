"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Globe, Phone, RotateCcw, XCircle } from "lucide-react";
import { formatDateTime } from "@/lib/date";

interface WebsiteRequestItem {
  id: string;
  status: string;
  treatmentName: string | null;
  treatmentPrice: number | null;
  message: string | null;
  createdAt: string;
  rejectedByName: string | null;
  rejectedAt: string | null;
  rejectReason: string | null;
  patient: { id: string; fullName: string; phone: string | null };
  schedule: { id: string; title: string; scheduledAt: string; doctorName: string };
}

export function WebsiteRequestsPanel({
  csrfToken,
  role,
  edition,
  onChanged,
}: {
  csrfToken: string;
  role: "DOCTOR" | "RECEPTIONIST";
  edition: "solo" | "hospital";
  onChanged?: () => void;
}) {
  const isHospitalDoctor = edition === "hospital" && role === "DOCTOR";
  const [tab, setTab] = useState<"pending" | "rejected">(isHospitalDoctor ? "rejected" : "pending");
  const [pending, setPending] = useState<WebsiteRequestItem[]>([]);
  const [rejected, setRejected] = useState<WebsiteRequestItem[]>([]);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/website-requests");
    if (!res.ok) return;
    const data = await res.json();
    setPending(data.pending ?? []);
    setRejected(data.rejected ?? []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function act(id: string, action: "APPROVE" | "REJECT", reason?: string) {
    setBusyId(id);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch(`/api/website-requests/${id}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-csrf-token": csrfToken },
        body: JSON.stringify({ action, reason }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Action failed.");
        load();
        return;
      }
      if (action === "APPROVE") {
        setMessage(`Request approved! Token #${data.tokenNumber} added to the queue.`);
      } else {
        setMessage("Request moved to Rejected list.");
        setRejectingId(null);
      }
      await load();
      onChanged?.();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Globe className="brand-primary-text h-4 w-4" />
          <span>Website Requests</span>
          {!isHospitalDoctor && pending.length > 0 && (
            <span className="status-pending rounded-full px-2 py-0.5 text-[11px] font-semibold">
              {pending.length} waiting
            </span>
          )}
        </div>
        <div className="flex gap-1.5">
          {!isHospitalDoctor && (
            <button
              type="button"
              onClick={() => setTab("pending")}
              className={tab === "pending" ? "btn-primary min-h-[36px] px-3 py-1 text-xs" : "btn-secondary min-h-[36px] px-3 py-1 text-xs"}
            >
              Pending ({pending.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => setTab("rejected")}
            className={tab === "rejected" ? "btn-primary min-h-[36px] px-3 py-1 text-xs" : "btn-secondary min-h-[36px] px-3 py-1 text-xs"}
          >
            Rejected ({rejected.length})
          </button>
        </div>
      </div>

      {(message || error) && (
        <div className="space-y-2 px-4 pt-3">
          {message && <div className="status-done rounded-xl px-3 py-2 text-xs">{message}</div>}
          {error && <div className="status-no-show rounded-xl px-3 py-2 text-xs">{error}</div>}
        </div>
      )}

      {tab === "pending" && !isHospitalDoctor && (
        <div className="divide-y divide-slate-100">
          {pending.map((item) => (
            <div key={item.id} className="space-y-3 p-4">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="status-pending rounded-full px-2.5 py-0.5 text-[11px] font-medium">
                      Waiting for Approval
                    </span>
                    <span className="text-sm font-semibold text-slate-900">{item.patient.fullName}</span>
                    {item.patient.phone && (
                      <a
                        href={`tel:${item.patient.phone}`}
                        className="brand-link inline-flex items-center gap-1 font-mono text-xs hover:underline"
                      >
                        <Phone className="h-3 w-3" />
                        {item.patient.phone}
                      </a>
                    )}
                  </div>
                  <div className="text-xs text-slate-600">
                    Preferred: <strong>{formatDateTime(item.schedule.scheduledAt)}</strong>
                    {edition === "hospital" ? ` · ${item.schedule.doctorName}` : ""}
                    {item.treatmentName ? (
                      <span className="ml-2 inline-block rounded bg-teal-50 px-2 py-0.5 font-medium text-teal-800">
                        {item.treatmentName}
                      </span>
                    ) : null}
                  </div>
                  {item.message && (
                    <div className="text-xs italic text-slate-600">Message: {item.message}</div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busyId === item.id}
                    onClick={() => act(item.id, "APPROVE")}
                    className="btn-primary min-h-[40px] px-3 py-1.5 text-xs"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Approve
                  </button>
                  <button
                    type="button"
                    disabled={busyId === item.id}
                    onClick={() => setRejectingId(rejectingId === item.id ? null : item.id)}
                    className="btn-danger"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Reject
                  </button>
                </div>
              </div>

              {rejectingId === item.id && (
                <div className="flex flex-col gap-2 rounded-xl border border-red-200 bg-red-50/50 p-3 sm:flex-row">
                  <input
                    className="input flex-1"
                    placeholder="Reason (optional)"
                    value={reasons[item.id] ?? ""}
                    onChange={(e) => setReasons((prev) => ({ ...prev, [item.id]: e.target.value }))}
                  />
                  <button
                    type="button"
                    disabled={busyId === item.id}
                    onClick={() => {
                      if (!confirm(`Reject website request from ${item.patient.fullName}?`)) return;
                      void act(item.id, "REJECT", reasons[item.id]);
                    }}
                    className="btn-danger"
                  >
                    Confirm Reject
                  </button>
                </div>
              )}
            </div>
          ))}
          {pending.length === 0 && (
            <div className="px-4 py-6 text-center text-xs text-slate-500">
              No website requests waiting for approval right now.
            </div>
          )}
        </div>
      )}

      {tab === "rejected" && (
        <div className="divide-y divide-slate-100">
          {rejected.map((item) => (
            <div key={item.id} className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="status-no-show rounded-full px-2.5 py-0.5 text-[11px] font-medium">
                    Rejected
                  </span>
                  <span className="text-sm font-semibold text-slate-900">{item.patient.fullName}</span>
                  {item.patient.phone && (
                    <span className="font-mono text-xs text-slate-500">{item.patient.phone}</span>
                  )}
                </div>
                <div className="text-xs text-slate-600">
                  {item.treatmentName ? `${item.treatmentName} · ` : ""}
                  Preferred: {formatDateTime(item.schedule.scheduledAt)}
                </div>
                <div className="text-xs text-slate-500">
                  Rejected by <strong>{item.rejectedByName ?? "Staff"}</strong>
                  {item.rejectedAt ? ` on ${formatDateTime(item.rejectedAt)}` : ""}
                  {item.rejectReason ? ` — "${item.rejectReason}"` : ""}
                </div>
              </div>
              {role === "DOCTOR" && (
                <button
                  type="button"
                  disabled={busyId === item.id}
                  onClick={() => act(item.id, "APPROVE")}
                  className="btn-primary min-h-[40px] px-3 py-1.5 text-xs"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Approve Request
                </button>
              )}
            </div>
          ))}
          {rejected.length === 0 && (
            <div className="px-4 py-6 text-center text-xs text-slate-500">
              No rejected requests in the last 30 days.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
