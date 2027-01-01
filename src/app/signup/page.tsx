"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShieldCheck } from "lucide-react";

export default function SignupPage() {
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
        body: JSON.stringify(form),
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
    <div className="flex min-h-[100dvh] items-center justify-center bg-slate-50 px-4 py-8 sm:py-10">
      <div className="card w-full max-w-lg p-6 sm:p-8">
        <Link href="/" className="mb-5 inline-flex min-h-[44px] items-center gap-2 font-semibold text-slate-900">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white">
            <ShieldCheck className="h-5 w-5" />
          </span>
          Smart Health Solution
        </Link>
        <h1 className="text-xl font-semibold text-slate-900 sm:text-2xl">Create patient account</h1>
        <p className="mt-1 text-xs leading-relaxed text-slate-600 sm:text-sm">
          Your ID, phone, address, and date of birth are encrypted with AES-256-GCM before storage.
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
              <label htmlFor="nic" className="label">National ID</label>
              <input id="nic" required className="input" value={form.nic} onChange={(e) => update("nic", e.target.value)} />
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
            <input id="password" type="password" autoComplete="new-password" required minLength={10} className="input" value={form.password} onChange={(e) => update("password", e.target.value)} />
          </div>
          <button type="submit" disabled={loading} className="btn-primary w-full py-3 text-base sm:text-sm">
            {loading ? "Creating account..." : "Create account"}
          </button>
        </form>

        <p className="mt-5 text-center text-sm text-slate-600">
          Already registered?{" "}
          <Link href="/login" className="inline-flex min-h-[40px] items-center font-medium text-blue-600 hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
