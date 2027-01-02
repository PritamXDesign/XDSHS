"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound } from "lucide-react";
import { PasswordInput } from "./PasswordInput";

export function ChangePasswordForm({
  csrfToken,
  required,
}: {
  csrfToken: string;
  required: boolean;
}) {
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-csrf-token": csrfToken },
        body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not change password.");
        return;
      }
      setMessage("Password updated. All other sessions were signed out.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      if (data.redirectTo) {
        router.push(data.redirectTo);
        router.refresh();
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="card mx-auto w-full max-w-md p-6 sm:p-8">
      <div className="mb-4 flex items-center gap-2">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
          <KeyRound className="h-5 w-5" />
        </span>
        <h1 className="text-xl font-semibold text-slate-900">Change password</h1>
      </div>

      {required && (
        <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800">
          You signed in with a temporary password. You must set a new password before continuing.
        </div>
      )}

      {message && (
        <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">
          {message}
        </div>
      )}
      {error && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="currentPassword" className="label">Current password</label>
          <PasswordInput
            id="currentPassword"
            autoComplete="current-password"
            required
            allowGenerate={false}
            value={currentPassword}
            onChange={setCurrentPassword}
          />
        </div>
        <div>
          <label htmlFor="newPassword" className="label">
            New password (10+ chars, upper, lower, number, symbol)
          </label>
          <PasswordInput
            id="newPassword"
            autoComplete="new-password"
            required
            minLength={10}
            allowGenerate={true}
            value={newPassword}
            onChange={setNewPassword}
            onGenerate={(generated) => setConfirmPassword(generated)}
          />
        </div>
        <div>
          <label htmlFor="confirmPassword" className="label">Confirm new password</label>
          <PasswordInput
            id="confirmPassword"
            autoComplete="new-password"
            required
            minLength={10}
            allowGenerate={false}
            value={confirmPassword}
            onChange={setConfirmPassword}
          />
        </div>
        <button type="submit" disabled={loading} className="btn-primary w-full py-3 text-base sm:text-sm">
          {loading ? "Updating..." : "Update password"}
        </button>
      </form>
    </div>
  );
}
