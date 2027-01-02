"use client";

import { useState } from "react";
import { Mail } from "lucide-react";
import { PasswordInput } from "./PasswordInput";

export function ChangeEmailForm({
  csrfToken,
  initialEmail,
}: {
  csrfToken: string;
  initialEmail: string;
}) {
  const [currentEmail, setCurrentEmail] = useState(initialEmail);
  const [newEmail, setNewEmail] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/change-email", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-csrf-token": csrfToken },
        body: JSON.stringify({ newEmail, currentPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not change email.");
        return;
      }
      setCurrentEmail(data.email);
      setNewEmail("");
      setCurrentPassword("");
      setMessage("Email updated. You remain signed in.");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="card w-full p-6 sm:p-8">
      <div className="mb-4 flex items-center gap-2">
        <span className="brand-accent-badge flex h-9 w-9 items-center justify-center rounded-xl">
          <Mail className="h-5 w-5" />
        </span>
        <h2 className="text-lg font-semibold text-slate-900">Change email</h2>
      </div>
      <p className="mb-4 text-xs text-slate-600">
        Current email: <span className="font-mono font-medium text-slate-900">{currentEmail}</span>
      </p>

      {message && <div className="status-done mb-4 rounded-xl px-3.5 py-2.5 text-sm">{message}</div>}
      {error && <div className="status-no-show mb-4 rounded-xl px-3.5 py-2.5 text-sm">{error}</div>}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="newEmail" className="label">New email address</label>
          <input
            id="newEmail"
            type="email"
            inputMode="email"
            autoComplete="email"
            required
            className="input"
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="emailCurrentPassword" className="label">Current password</label>
          <PasswordInput
            id="emailCurrentPassword"
            autoComplete="current-password"
            required
            allowGenerate={false}
            value={currentPassword}
            onChange={setCurrentPassword}
          />
        </div>
        <button type="submit" disabled={loading} className="btn-primary w-full py-3 text-base sm:text-sm">
          {loading ? "Updating..." : "Update email"}
        </button>
      </form>
    </div>
  );
}
