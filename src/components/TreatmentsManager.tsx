"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Check, Eye, EyeOff, Pencil, Plus, Save, X } from "lucide-react";

interface Treatment {
  id: string;
  name: string;
  priceLabel: string | null;
  startingPrice: number;
  sortOrder: number;
  isActive: boolean;
}

export function TreatmentsManager({
  csrfToken,
  mode,
}: {
  csrfToken: string;
  mode: "manage" | "doctor-select";
}) {
  const [treatments, setTreatments] = useState<Treatment[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [newName, setNewName] = useState("");
  const [newPriceLabel, setNewPriceLabel] = useState("");
  const [newStartingPrice, setNewStartingPrice] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editPriceLabel, setEditPriceLabel] = useState("");
  const [editStartingPrice, setEditStartingPrice] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch("/api/treatments");
    if (!res.ok) return;
    const data = await res.json();
    setTreatments(data.treatments ?? []);
    if (Array.isArray(data.doctorTreatmentIds)) {
      setSelectedIds(data.doctorTreatmentIds);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function addTreatment(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    const res = await fetch("/api/treatments", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-csrf-token": csrfToken },
      body: JSON.stringify({
        name: newName,
        priceLabel: newPriceLabel,
        startingPrice: Number(newStartingPrice || 0),
        isActive: true,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "Could not add treatment.");
      return;
    }
    setNewName("");
    setNewPriceLabel("");
    setNewStartingPrice("");
    setMessage("Treatment added.");
    load();
  }

  function startEdit(t: Treatment) {
    setEditingId(t.id);
    setEditName(t.name);
    setEditPriceLabel(t.priceLabel ?? "");
    setEditStartingPrice(t.startingPrice > 0 ? String(t.startingPrice) : "");
  }

  async function saveEdit(id: string) {
    setError(null);
    setMessage(null);
    const res = await fetch(`/api/treatments/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", "x-csrf-token": csrfToken },
      body: JSON.stringify({
        name: editName,
        priceLabel: editPriceLabel || null,
        startingPrice: Number(editStartingPrice || 0),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "Could not update treatment.");
      return;
    }
    setEditingId(null);
    setMessage("Treatment updated.");
    load();
  }

  async function toggleActive(t: Treatment) {
    setError(null);
    setMessage(null);
    const res = await fetch(`/api/treatments/${t.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", "x-csrf-token": csrfToken },
      body: JSON.stringify({ isActive: !t.isActive }),
    });
    if (!res.ok) {
      const data = await res.json();
      setError(data.error ?? "Could not update visibility.");
      return;
    }
    setMessage(t.isActive ? `${t.name} hidden from booking.` : `${t.name} shown in booking.`);
    load();
  }

  async function move(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= treatments.length) return;
    const next = [...treatments];
    const tmp = next[index]!;
    next[index] = next[target]!;
    next[target] = tmp;
    setTreatments(next);

    const res = await fetch("/api/treatments/reorder", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-csrf-token": csrfToken },
      body: JSON.stringify({ orderedIds: next.map((t) => t.id) }),
    });
    if (!res.ok) {
      load();
    }
  }

  function toggleDoctorTreatment(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  async function saveDoctorSelection() {
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/treatments/my", {
        method: "PUT",
        headers: { "Content-Type": "application/json", "x-csrf-token": csrfToken },
        body: JSON.stringify({ treatmentIds: selectedIds }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not save your treatments.");
        return;
      }
      setMessage("Your offered treatments have been updated.");
    } finally {
      setSaving(false);
    }
  }

  if (mode === "doctor-select") {
    const activeTreatments = treatments.filter((t) => t.isActive);
    return (
      <div className="card space-y-4 p-5 sm:p-6">
        <div>
          <h2 className="brand-primary-text text-base font-semibold">My Offered Treatments</h2>
          <p className="mt-1 text-xs text-slate-500">
            Choose which hospital treatments you personally offer. Patients booking with you will see only your enabled treatments.
          </p>
        </div>
        {message && <div className="status-done rounded-xl px-3 py-2 text-xs">{message}</div>}
        {error && <div className="status-no-show rounded-xl px-3 py-2 text-xs">{error}</div>}
        {activeTreatments.length === 0 ? (
          <p className="text-xs text-slate-500">No treatments have been added by the hospital admin yet.</p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {activeTreatments.map((t) => {
              const checked = selectedIds.includes(t.id);
              return (
                <label
                  key={t.id}
                  className={`flex min-h-[44px] cursor-pointer items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-sm transition ${
                    checked ? "border-teal-600 bg-teal-50/50" : "border-slate-200 bg-white hover:bg-slate-50"
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleDoctorTreatment(t.id)}
                      className="h-4 w-4 accent-teal-700"
                    />
                    <span className="font-medium text-slate-800">{t.name}</span>
                  </span>
                  <span className="text-xs text-slate-500">
                    {t.priceLabel || (t.startingPrice > 0 ? `₹${t.startingPrice.toLocaleString("en-IN")}` : "")}
                  </span>
                </label>
              );
            })}
          </div>
        )}
        {activeTreatments.length > 0 && (
          <button type="button" disabled={saving} onClick={saveDoctorSelection} className="btn-primary">
            <Check className="h-4 w-4" />
            {saving ? "Saving..." : "Save My Treatments"}
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="card space-y-4 p-5 sm:p-6">
      <div>
        <h2 className="brand-primary-text text-base font-semibold">Treatments &amp; Pricing</h2>
        <p className="mt-1 text-xs text-slate-500">
          Add, rename, reorder, show/hide, and set starting prices or ranges. Changes apply immediately without redeploying. An &ldquo;Other / Not Sure&rdquo; option is always available to patients.
        </p>
      </div>

      {message && <div className="status-done rounded-xl px-3 py-2 text-xs">{message}</div>}
      {error && <div className="status-no-show rounded-xl px-3 py-2 text-xs">{error}</div>}

      <form onSubmit={addTreatment} className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4 sm:grid-cols-4">
        <input
          required
          placeholder="Treatment name (e.g., Root Canal)"
          className="input sm:col-span-2"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
        />
        <input
          type="number"
          min={0}
          placeholder="Starting price (₹)"
          className="input"
          value={newStartingPrice}
          onChange={(e) => setNewStartingPrice(e.target.value)}
        />
        <input
          placeholder="Label (e.g., ₹2,500+)"
          className="input"
          value={newPriceLabel}
          onChange={(e) => setNewPriceLabel(e.target.value)}
        />
        <button type="submit" className="btn-primary sm:col-span-4 sm:w-auto sm:justify-self-start">
          <Plus className="h-4 w-4" />
          Add Treatment
        </button>
      </form>

      <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
        {treatments.map((t, index) => (
          <div key={t.id} className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between">
            {editingId === t.id ? (
              <div className="grid flex-1 gap-2 sm:grid-cols-3">
                <input
                  className="input"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder="Treatment name"
                />
                <input
                  type="number"
                  min={0}
                  className="input"
                  value={editStartingPrice}
                  onChange={(e) => setEditStartingPrice(e.target.value)}
                  placeholder="Starting price (₹)"
                />
                <input
                  className="input"
                  value={editPriceLabel}
                  onChange={(e) => setEditPriceLabel(e.target.value)}
                  placeholder="Label (e.g., ₹1,500-7,000)"
                />
              </div>
            ) : (
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`text-sm font-semibold ${t.isActive ? "text-slate-900" : "text-slate-400 line-through"}`}>
                    {t.name}
                  </span>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${t.isActive ? "status-done" : "status-no-show"}`}>
                    {t.isActive ? "Shown" : "Hidden"}
                  </span>
                </div>
                <div className="text-xs text-slate-500">
                  {t.priceLabel || (t.startingPrice > 0 ? `₹${t.startingPrice.toLocaleString("en-IN")}` : "No starting price")}
                  {t.startingPrice > 0 && t.priceLabel ? ` (prefills ₹${t.startingPrice.toLocaleString("en-IN")})` : ""}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-1.5">
              {editingId === t.id ? (
                <>
                  <button type="button" onClick={() => saveEdit(t.id)} className="btn-primary min-h-[40px] px-3 py-1.5 text-xs">
                    <Save className="h-3.5 w-3.5" />
                    Save
                  </button>
                  <button type="button" onClick={() => setEditingId(null)} className="btn-secondary min-h-[40px] px-3 py-1.5 text-xs">
                    <X className="h-3.5 w-3.5" />
                    Cancel
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    aria-label="Move up"
                    disabled={index === 0}
                    onClick={() => move(index, -1)}
                    className="btn-secondary min-h-[40px] px-2.5 py-1.5 text-xs disabled:opacity-40"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Move down"
                    disabled={index === treatments.length - 1}
                    onClick={() => move(index, 1)}
                    className="btn-secondary min-h-[40px] px-2.5 py-1.5 text-xs disabled:opacity-40"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Edit ${t.name}`}
                    onClick={() => startEdit(t)}
                    className="btn-secondary min-h-[40px] px-2.5 py-1.5 text-xs"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleActive(t)}
                    className="btn-secondary min-h-[40px] px-3 py-1.5 text-xs"
                  >
                    {t.isActive ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    <span>{t.isActive ? "Hide" : "Show"}</span>
                  </button>
                </>
              )}
            </div>
          </div>
        ))}
        {treatments.length === 0 && (
          <div className="px-4 py-6 text-center text-xs text-slate-500">
            No treatments configured yet. Booking works normally without a treatment dropdown until you add one.
          </div>
        )}
      </div>
    </div>
  );
}
