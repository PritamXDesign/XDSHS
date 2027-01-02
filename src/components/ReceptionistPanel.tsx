"use client";

import { useCallback, useEffect, useState } from "react";
import { UserPlus } from "lucide-react";
import { ResetPasswordButton } from "./ResetPasswordButton";
import { PasswordInput } from "./PasswordInput";

interface ReceptionistItem {
  id: string;
  userId: string;
  fullName: string;
  emailMasked: string;
  phoneMasked: string;
  isActive: boolean;
  mustChangePassword: boolean;
}

export function ReceptionistPanel({ csrfToken }: { csrfToken: string }) {
  const [list, setList] = useState<ReceptionistItem[]>([]);
  const [activeCount, setActiveCount] = useState(0);
  const [maxReceptionists, setMaxReceptionists] = useState(5);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [temporaryPassword, setTemporaryPassword] = useState("");
  const [createdTemp, setCreatedTemp] = useState<{ name: string; password: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/receptionists");
    if (!res.ok) return;
    const data = await res.json();
    setList(data.receptionists ?? []);
    setActiveCount(data.activeCount ?? 0);
    setMaxReceptionists(data.maxReceptionists ?? 5);
  }, []);

  useEffect(() => { load(); }, [load]);

  const atLimit = activeCount >= maxReceptionists;
  const limitMessage = `Receptionist limit reached (${maxReceptionists}). Deactivate one to add another.`;

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setCreatedTemp(null);
    const res = await fetch("/api/receptionists", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-csrf-token": csrfToken },
      body: JSON.stringify({
        fullName,
        email,
        phone: phone || undefined,
        temporaryPassword: temporaryPassword || undefined,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "Could not create receptionist.");
      return;
    }
    setCreatedTemp({ name: data.fullName, password: data.temporaryPassword });
    setFullName("");
    setEmail("");
    setPhone("");
    setTemporaryPassword("");
    load();
  }

  async function toggleStatus(r: ReceptionistItem) {
    setError(null);
    setMessage(null);
    const action = r.isActive ? "DEACTIVATE" : "REACTIVATE";
    if (
      action === "DEACTIVATE" &&
      !confirm(`Deactivate ${r.fullName}? They will be logged out everywhere immediately. No records will be deleted.`)
    ) {
      return;
    }
    const res = await fetch(`/api/receptionists/${r.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", "x-csrf-token": csrfToken },
      body: JSON.stringify({ action }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "Could not update receptionist status.");
      return;
    }
    setMessage(action === "DEACTIVATE" ? `${r.fullName} deactivated.` : `${r.fullName} reactivated.`);
    load();
  }

  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <form onSubmit={handleCreate} className="card space-y-3.5 p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold sm:text-base">
            <UserPlus className="brand-primary-text h-4 w-4" />
            Add Receptionist
          </h2>
          <span className="status-booked rounded-full px-2.5 py-0.5 text-[11px] font-medium">
            {activeCount} of {maxReceptionists}
          </span>
        </div>
        <p className="text-xs text-slate-500">
          Creates account with temporary password and forces change on first login.
        </p>
        {atLimit && (
          <div className="status-arrived rounded-xl px-3 py-2 text-xs">{limitMessage}</div>
        )}
        {message && <div className="status-done rounded-xl px-3 py-2 text-xs">{message}</div>}
        {error && <div className="status-no-show rounded-xl px-3 py-2 text-xs">{error}</div>}
        {createdTemp && (
          <div className="status-arrived rounded-xl p-3 text-xs">
            <div className="font-semibold">Created {createdTemp.name}</div>
            <div className="mt-1">Temporary password (shown once):</div>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <code className="select-all font-mono font-semibold">{createdTemp.password}</code>
              <button
                type="button"
                onClick={() => navigator.clipboard?.writeText(createdTemp.password)}
                className="rounded border border-amber-300 bg-white px-2 py-0.5 text-[11px]"
              >
                Copy
              </button>
            </div>
          </div>
        )}
        <input disabled={atLimit} required placeholder="Full name" className="input" value={fullName} onChange={(e) => setFullName(e.target.value)} />
        <input disabled={atLimit} required type="email" inputMode="email" placeholder="Email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} />
        <input disabled={atLimit} type="tel" inputMode="tel" placeholder="Phone (optional, encrypted)" className="input" value={phone} onChange={(e) => setPhone(e.target.value)} />
        <div>
          <label htmlFor="receptionist-set-password" className="label">Set Password</label>
          <PasswordInput
            id="receptionist-set-password"
            disabled={atLimit}
            placeholder="Set Password"
            autoComplete="new-password"
            allowGenerate={true}
            value={temporaryPassword}
            onChange={setTemporaryPassword}
          />
          <p className="mt-1 text-[11px] text-slate-500">
            Leave empty to auto-generate. Staff must change it on first login.
          </p>
        </div>
        <button type="submit" disabled={atLimit} className="btn-primary w-full">
          Create Receptionist
        </button>
      </form>

      <div className="card overflow-hidden lg:col-span-2">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 text-sm font-semibold">
          <span>Receptionists: {activeCount} of {maxReceptionists}</span>
          <span className="text-xs font-normal text-slate-500">Deactivated accounts do not count toward the limit</span>
        </div>
        <div className="divide-y divide-slate-100">
          {list.map((r) => (
            <div key={r.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900">
                  <span>{r.fullName}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${r.isActive ? "status-done" : "status-no-show"}`}>
                    {r.isActive ? "Active" : "Inactive"}
                  </span>
                  {r.isActive && r.mustChangePassword && (
                    <span className="status-arrived rounded-full px-2 py-0.5 text-[11px] font-medium">
                      Must change password
                    </span>
                  )}
                </div>
                <div className="font-mono text-xs text-slate-500">
                  {r.emailMasked} · {r.phoneMasked}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {r.isActive && (
                  <ResetPasswordButton userId={r.userId} userName={r.fullName} csrfToken={csrfToken} />
                )}
                <button
                  type="button"
                  onClick={() => toggleStatus(r)}
                  className={r.isActive ? "btn-danger" : "btn-secondary min-h-[40px] px-3 py-1.5 text-xs"}
                >
                  {r.isActive ? "Deactivate" : "Reactivate"}
                </button>
              </div>
            </div>
          ))}
          {list.length === 0 && (
            <div className="px-4 py-6 text-center text-xs text-slate-500">No receptionist accounts yet.</div>
          )}
        </div>
      </div>
    </div>
  );
}
