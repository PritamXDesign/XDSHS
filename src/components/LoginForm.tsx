"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ClinicBrand } from "./ClinicBrand";
import { PasswordInput } from "./PasswordInput";
import { formatFooterCopyright } from "./AppFooter";

export function LoginForm({
  clinicName,
  clinicLogoUrl,
  nextPath,
}: {
  clinicName: string;
  clinicLogoUrl: string | null;
  nextPath?: string;
}) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Sign-in failed.");
        return;
      }
      const target =
        data.mustChangePassword
          ? "/change-password"
          : data.role === "PATIENT" && nextPath === "/patient"
            ? "/patient"
            : data.redirectTo ?? "/";
      router.push(target);
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center px-4 py-8 sm:py-12">
      <div className="card w-full max-w-md p-6 sm:p-8">
        <Link href="/" className="brand-primary-text mb-6 inline-flex min-h-[44px] items-center gap-2">
          <ClinicBrand clinicName={clinicName} logoUrl={clinicLogoUrl} size="lg" onDark={false} />
        </Link>
        <h1 className="brand-primary-text text-xl font-semibold sm:text-2xl">Sign in to your portal</h1>
        <p className="mt-1 text-sm text-slate-600">
          Protected with scrypt hashing, session rotation, and lockout controls.
        </p>

        {error && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="email" className="label">Email address</label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              inputMode="email"
              required
              className="input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@xdshs.local"
            />
          </div>
          <div>
            <label htmlFor="password" className="label">Password</label>
            <PasswordInput
              id="password"
              autoComplete="current-password"
              required
              allowGenerate={false}
              value={password}
              onChange={setPassword}
            />
          </div>
          <button type="submit" disabled={loading} className="btn-primary w-full py-3 text-base sm:text-sm">
            {loading ? "Signing in..." : "Sign in"}
          </button>
        </form>

        <p className="mt-5 text-center text-sm text-slate-600">
          New patient?{" "}
          <Link href="/signup" className="brand-link inline-flex min-h-[40px] items-center font-medium hover:underline">
            Create an account
          </Link>
        </p>
      </div>
      <footer className="mt-6 flex w-full max-w-md flex-col items-center justify-between gap-1 px-2 text-center text-xs opacity-70 sm:flex-row sm:text-left">
        <span>{formatFooterCopyright(clinicName)}</span>
        <span>Smart Health Solution &middot; Powered by XD Studio</span>
      </footer>
    </div>
  );
}
