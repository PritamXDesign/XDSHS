"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { ClinicBrand } from "./ClinicBrand";

interface NavItem {
  label: string;
  href: string;
}

interface PortalShellProps {
  roleLabel: string;
  displayName: string;
  csrfToken: string;
  navItems: NavItem[];
  clinicName?: string;
  clinicLogoUrl?: string | null;
  children: React.ReactNode;
}

export function PortalShell({
  displayName,
  csrfToken,
  navItems,
  clinicName = "Smart Health Solution",
  clinicLogoUrl = null,
  children,
}: PortalShellProps) {
  const router = useRouter();
  const pathname = usePathname();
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
    <div className="flex min-h-[100dvh] flex-col">
      <header className="brand-primary-bg sticky top-0 z-30 shadow-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-3 sm:gap-6">
            <Link href="/" className="flex min-h-[44px] min-w-0 items-center gap-2 text-current">
              <ClinicBrand clinicName={clinicName} logoUrl={clinicLogoUrl} size="sm" />
            </Link>
            <nav className="hidden items-center gap-1.5 md:flex">
              {navItems.map((item) => {
                const isActive = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={isActive ? "page" : undefined}
                    className={`inline-flex min-h-[40px] items-center rounded-xl px-3.5 py-1.5 text-sm transition ${
                      isActive
                        ? "brand-accent-badge font-semibold shadow-sm"
                        : "font-medium opacity-90 hover:bg-white/15 hover:opacity-100"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <span className="hidden max-w-[160px] truncate text-sm opacity-90 lg:inline">
              {displayName}
            </span>
            <Link
              href="/settings"
              aria-current={pathname === "/settings" ? "page" : undefined}
              className={`inline-flex min-h-[40px] items-center justify-center rounded-xl px-3 py-2 text-xs transition sm:px-3.5 sm:text-sm ${
                pathname === "/settings"
                  ? "brand-accent-badge font-semibold shadow-sm"
                  : "border border-current/25 bg-white/10 font-medium hover:bg-white/20"
              }`}
            >
              Settings
            </Link>
            <button
              onClick={handleLogout}
              disabled={signingOut}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-current/25 bg-white/10 px-3 py-2 text-xs font-medium transition hover:bg-white/20 disabled:opacity-60 sm:px-4 sm:text-sm"
            >
              <LogOut className="h-4 w-4" />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 sm:px-6 sm:py-6">{children}</main>
      <footer className="border-t border-slate-200/70 bg-white/80 py-4 text-center text-xs text-slate-500">
        Powered by Smart Health Solution &middot; XD Studio
      </footer>
    </div>
  );
}
