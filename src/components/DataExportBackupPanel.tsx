"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, DatabaseBackup, Download } from "lucide-react";
import { formatDateTime } from "@/lib/date";

interface BackupInfo {
  lastBackupAt: string | null;
  lastRestoreTestAt: string | null;
  restoreTestStatus: string;
  retentionDays: number;
  isStale: boolean;
  ageHours: number | null;
}

export function DataExportBackupPanel({
  csrfToken,
  isSoloDoctor,
}: {
  csrfToken: string;
  isSoloDoctor: boolean;
}) {
  const [backup, setBackup] = useState<BackupInfo | null>(null);
  const [testing, setTesting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/backup-status");
    if (!res.ok) return;
    setBackup(await res.json());
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function recordRestoreTest() {
    setTesting(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/backup-status", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-csrf-token": csrfToken },
      });
      if (!res.ok) {
        const data = await res.json();
        setError(data.error ?? "Could not record restore test.");
        return;
      }
      setMessage("Restore test status saved.");
      await load();
    } finally {
      setTesting(false);
    }
  }

  return (
    <div className="grid gap-5 md:grid-cols-2">
      <div className="card space-y-4 p-5 sm:p-6">
        <div>
          <h2 className="brand-primary-text flex items-center gap-2 text-base font-semibold">
            <Download className="h-4 w-4" />
            Export My Data
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Your clinic owns its data. Download CSV files anytime — no approval needed from XD Studio.
          </p>
        </div>
        <div className="grid gap-2.5 sm:grid-cols-2">
          <a href="/api/export?dataset=patients" className="btn-secondary text-xs">
            <Download className="h-3.5 w-3.5" />
            Patients CSV
          </a>
          <a href="/api/export?dataset=appointments" className="btn-secondary text-xs">
            <Download className="h-3.5 w-3.5" />
            Appointments CSV
          </a>
          <a href="/api/export?dataset=bills" className="btn-secondary text-xs">
            <Download className="h-3.5 w-3.5" />
            Bills CSV
          </a>
          {isSoloDoctor && (
            <a href="/api/export?dataset=prescriptions" className="btn-secondary text-xs">
              <Download className="h-3.5 w-3.5" />
              Prescriptions CSV
            </a>
          )}
        </div>
      </div>

      <div className="card space-y-4 p-5 sm:p-6">
        <div>
          <h2 className="brand-primary-text flex items-center gap-2 text-base font-semibold">
            <DatabaseBackup className="h-4 w-4" />
            Daily Backup Status
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Daily automatic PostgreSQL backup with 30-day retention.
          </p>
        </div>

        {backup?.isStale && (
          <div className="status-pending flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-xs">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              No backup recorded in the last 26 hours. Check your database backup schedule or export a copy now.
            </span>
          </div>
        )}

        <div className="space-y-1.5 text-xs text-slate-700">
          <div>
            <strong>Last backup:</strong>{" "}
            {backup?.lastBackupAt ? formatDateTime(backup.lastBackupAt) : "Not recorded yet"}
          </div>
          <div>
            <strong>Restore test:</strong>{" "}
            <span className={backup?.restoreTestStatus === "PASSED" ? "font-medium text-emerald-700" : "text-slate-600"}>
              {backup?.restoreTestStatus ?? "PENDING"}
            </span>
            {backup?.lastRestoreTestAt ? ` (${formatDateTime(backup.lastRestoreTestAt)})` : ""}
          </div>
          <div>
            <strong>Retention:</strong> {backup?.retentionDays ?? 30} days
          </div>
        </div>

        {message && <div className="status-arrived-real rounded-xl px-3 py-2 text-xs">{message}</div>}
        {error && <div className="status-no-show rounded-xl px-3 py-2 text-xs">{error}</div>}

        <button
          type="button"
          disabled={testing}
          onClick={recordRestoreTest}
          className="btn-secondary text-xs"
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          {testing ? "Saving..." : "Mark Restore Test Passed"}
        </button>
      </div>
    </div>
  );
}
