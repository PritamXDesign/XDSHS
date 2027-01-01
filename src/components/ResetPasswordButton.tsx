"use client";

import { useState } from "react";
import { KeyRound } from "lucide-react";

export function ResetPasswordButton({
  userId,
  userName,
  csrfToken,
}: {
  userId: string;
  userName: string;
  csrfToken: string;
}) {
  const [tempPassword, setTempPassword] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleReset() {
    if (!confirm(`Reset password for ${userName}? All their active sessions will be signed out.`)) {
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/users/${userId}/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-csrf-token": csrfToken },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Reset failed.");
        return;
      }
      setTempPassword(data.temporaryPassword);
    } catch {
      setError("Network error.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="inline-flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={handleReset}
        disabled={loading}
        className="btn-secondary min-h-[40px] px-3 py-1.5 text-xs"
      >
        <KeyRound className="h-3.5 w-3.5" />
        {loading ? "Resetting..." : "Reset Password"}
      </button>
      {error && <span className="text-[11px] text-red-600">{error}</span>}
      {tempPassword && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-left text-xs text-amber-900">
          <div>Temp password (shown once):</div>
          <div className="mt-0.5 flex items-center gap-2">
            <code className="font-mono font-semibold select-all">{tempPassword}</code>
            <button
              type="button"
              onClick={() => navigator.clipboard?.writeText(tempPassword)}
              className="rounded border border-amber-300 bg-white px-2 py-0.5 text-[11px] font-medium"
            >
              Copy
            </button>
            <button
              type="button"
              onClick={() => setTempPassword(null)}
              className="text-[11px] underline"
            >
              Hide
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
