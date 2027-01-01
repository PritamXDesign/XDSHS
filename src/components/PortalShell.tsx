"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogOut, ShieldCheck } from "lucide-react";

interface NavItem {
  label: string;
  href: string;
}

interface PortalShellProps {
  roleLabel: string;
  displayName: string;
  csrfToken: string;
  navItems: NavItem[];
  children: React.ReactNode;
}

export function PortalShell({
  roleLabel,
  displayName,
  csrfToken,
  navItems,
  children,
}: PortalShellProps) {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  async function handleLogout() {
    setSigningOut(true);
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        headers: { "x-csrf-token": csrfToken },
      });
    } finally {
      router.push("/login");
      router.refresh();
    }
  }

  return (
    <div className="min-h-[100dvh] bg-slate-50">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/80">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-3 sm:gap-6">
            <Link
              href="/"
              className="flex min-h-[44px] min-w-0 items-center gap-2 font-semibold text-slate-900"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white">
                <ShieldCheck className="h-5 w-5" />
              </span>
              <span className="truncate text-base sm:text-lg">Smart Health Solution</span>
              <span className="shrink-0 rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-medium text-blue-700">
                {roleLabel}
              </span>
            </Link>
            <nav className="hidden items-center gap-1 md:flex">
              {navItems.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="inline-flex min-h-[40px] items-center rounded-xl px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <span className="hidden max-w-[160px] truncate text-sm text-slate-600 lg:inline">
              {displayName}
            </span>
            <Link
              href="/change-password"
              className="btn-secondary px-3 py-2 text-xs sm:px-3.5 sm:text-sm"
            >
              Change password
            </Link>
            <button
              onClick={handleLogout}
              disabled={signingOut}
              className="btn-secondary px-3 py-2 text-xs sm:px-4 sm:text-sm"
            >
              <LogOut className="h-4 w-4" />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl px-4 py-5 sm:px-6 sm:py-6">{children}</main>
    </div>
  );
}
