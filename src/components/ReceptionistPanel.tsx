"use client";

import { useCallback, useEffect, useState } from "react";
import { UserPlus } from "lucide-react";
import { ResetPasswordButton } from "./ResetPasswordButton";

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
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [temporaryPassword, setTemporaryPassword] = useState("");
  const [createdTemp, setCreatedTemp] = useState<{ name: string; password: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/receptionists");
    if (!res.ok) return;
    const data = await res.json();
    setList(data.receptionists ?? []);
  }, []);

  useEffect(() => { load(); }, [load]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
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

  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <form onSubmit={handleCreate} className="card space-y-3.5 p-5">
        <h2 className="flex items-center gap-2 text-sm font-semibold sm:text-base">
          <UserPlus className="h-4 w-4 text-blue-600" />
          Add Receptionist
        </h2>
        <p className="text-xs text-slate-500">
          Creates account with temporary password and forces change on first login.
        </p>
        {error && <div className="rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">{error}</div>}
        {createdTemp && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <div className="font-semibold">Created {createdTemp.name}</div>
            <div className="mt-1">Temporary password (shown once):</div>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <code className="font-mono font-semibold select-all">{createdTemp.password}</code>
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
        <input required placeholder="Full name" className="input" value={fullName} onChange={(e) => setFullName(e.target.value)} />
        <input required type="email" inputMode="email" placeholder="Email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} />
        <input type="tel" inputMode="tel" placeholder="Phone (optional, encrypted)" className="input" value={phone} onChange={(e) => setPhone(e.target.value)} />
        <input type="password" placeholder="Temp password (optional, auto-generated)" className="input" value={temporaryPassword} onChange={(e) => setTemporaryPassword(e.target.value)} />
        <button type="submit" className="btn-primary w-full">Create Receptionist</button>
      </form>

      <div className="card overflow-hidden lg:col-span-2">
        <div className="border-b border-slate-200 px-4 py-3 text-sm font-semibold">
          Receptionist Accounts ({list.length})
        </div>
        <div className="divide-y divide-slate-100">
          {list.map((r) => (
            <div key={r.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="text-sm font-semibold text-slate-900">
                  {r.fullName}{" "}
                  {r.mustChangePassword && (
                    <span className="ml-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700">
                      Must change password
                    </span>
                  )}
                </div>
                <div className="font-mono text-xs text-slate-500">
                  {r.emailMasked} · {r.phoneMasked}
                </div>
              </div>
              <ResetPasswordButton userId={r.userId} userName={r.fullName} csrfToken={csrfToken} />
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
