"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ClinicBrand } from "./ClinicBrand";
import { PasswordInput } from "./PasswordInput";
import { formatFooterCopyright } from "./AppFooter";

export function SignupForm({
  clinicName,
  clinicLogoUrl,
}: {
  clinicName: string;
  clinicLogoUrl: string | null;
}) {
  const router = useRouter();
  const [form, setForm] = useState({
    fullName: "",
    email: "",
    password: "",
    nic: "",
    phone: "",
    address: "",
    dob: "",
  });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [consentAccepted, setConsentAccepted] = useState(false);

  function update(field: keyof typeof form, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, consentAccepted }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Registration failed.");
        return;
      }
      router.push(data.redirectTo ?? "/patient");
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center px-4 py-8 sm:py-10">
      <div className="card w-full max-w-lg p-6 sm:p-8">
        <Link href="/" className="brand-primary-text mb-6 inline-flex max-w-full min-h-[44px] items-center gap-2">
          <ClinicBrand clinicName={clinicName} logoUrl={clinicLogoUrl} size="xl" onDark={false} />
        </Link>
        <h1 className="brand-primary-text text-xl font-semibold sm:text-2xl">Create patient account</h1>
        <p className="mt-1 text-xs leading-relaxed text-slate-600 sm:text-sm">
          Your phone, address, date of birth, and optional Aadhaar No. are encrypted with AES-256-GCM before storage.
        </p>

        {error && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="fullName" className="label">Full name</label>
            <input id="fullName" autoComplete="name" required className="input" value={form.fullName} onChange={(e) => update("fullName", e.target.value)} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="email" className="label">Email</label>
              <input id="email" type="email" autoComplete="email" inputMode="email" required className="input" value={form.email} onChange={(e) => update("email", e.target.value)} />
            </div>
            <div>
              <label htmlFor="dob" className="label">Date of birth</label>
              <input id="dob" type="date" autoComplete="bday" required className="input" value={form.dob} onChange={(e) => update("dob", e.target.value)} />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="nic" className="label">Aadhaar No. (optional)</label>
              <input id="nic" inputMode="numeric" placeholder="Optional" className="input" value={form.nic} onChange={(e) => update("nic", e.target.value)} />
            </div>
            <div>
              <label htmlFor="phone" className="label">Phone</label>
              <input id="phone" type="tel" autoComplete="tel" inputMode="tel" required className="input" value={form.phone} onChange={(e) => update("phone", e.target.value)} />
            </div>
          </div>
          <div>
            <label htmlFor="address" className="label">Address</label>
            <input id="address" autoComplete="street-address" required className="input" value={form.address} onChange={(e) => update("address", e.target.value)} />
          </div>
          <div>
            <label htmlFor="password" className="label">
              Password (10+ chars, upper, lower, number, symbol)
            </label>
            <PasswordInput
              id="password"
              autoComplete="new-password"
              required
              minLength={10}
              allowGenerate={true}
              value={form.password}
              onChange={(val) => update("password", val)}
            />
          </div>
          <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs leading-relaxed text-slate-600">
            <input
              type="checkbox"
              required
              checked={consentAccepted}
              onChange={(e) => setConsentAccepted(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-teal-700"
            />
            <span>
              I agree that my name, phone, address, date of birth, and optional Aadhaar No. are stored encrypted for clinic care. Only the doctor and receptionist can access what their role needs. You may request deletion anytime from your patient portal or by contacting the clinic.
            </span>
          </label>
          <button type="submit" disabled={loading || !consentAccepted} className="btn-primary w-full py-3 text-base sm:text-sm">
            {loading ? "Creating account..." : "Create account"}
          </button>
        </form>

        <p className="mt-5 text-center text-sm text-slate-600">
          Already registered?{" "}
          <Link href="/login" className="brand-link inline-flex min-h-[40px] items-center font-medium hover:underline">
            Sign in
          </Link>
        </p>
      </div>
      <footer className="mt-6 flex w-full max-w-lg flex-col items-center justify-between gap-1 px-2 text-center text-xs opacity-70 sm:flex-row sm:text-left">
        <span>{formatFooterCopyright(clinicName)}</span>
        <span>Smart Health Solution &middot; Powered by XD Studio</span>
      </footer>
    </div>
  );
}
