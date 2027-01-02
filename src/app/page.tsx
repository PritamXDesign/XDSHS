import Link from "next/link";
import { Clock, ExternalLink, FileLock2, LockKeyhole, ShieldCheck, UserCheck } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { getSession, roleHomePath } from "@/lib/auth";
import { getClinicConfig, isSoloEdition } from "@/lib/edition";
import { ClinicBrand } from "@/components/ClinicBrand";

export const dynamic = "force-dynamic";

const PILLARS = [
  {
    icon: LockKeyhole,
    title: "Strong Auth & Sessions",
    desc: "Memory-hard scrypt password hashing, revocable HttpOnly DB sessions, account lockout, and CSRF protection on every mutation.",
  },
  {
    icon: FileLock2,
    title: "Encrypted PII at Rest",
    desc: "Patient and staff IDs, phone numbers, addresses, and birthdates are encrypted with AES-256-GCM plus HMAC blind indexes.",
  },
  {
    icon: UserCheck,
    title: "Least-Privilege RBAC",
    desc: "Doctors only see patients booked with them. Tables display masked identifiers by default. No cross-patient enumeration.",
  },
  {
    icon: ShieldCheck,
    title: "Append-Only Audit Log",
    desc: "Every login, sensitive record read, booking, edit, and deletion is recorded without storing plaintext PII or secrets.",
  },
];

export default async function LandingPage() {
  const solo = isSoloEdition();
  const clinic = getClinicConfig();

  if (solo) {
    const [session, doctor] = await Promise.all([
      getSession(),
      prisma.doctorProfile.findFirst({
        orderBy: { createdAt: "asc" },
        select: { fullName: true },
      }),
    ]);

    return (
      <div className="flex min-h-[100dvh] flex-col">
        <header className="brand-primary-bg sticky top-0 z-20 shadow-sm">
          <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6 sm:py-4">
            <Link href="/" className="flex min-h-[44px] items-center gap-2 text-current">
              <ClinicBrand
                clinicName={clinic.clinicName}
                logoUrl={clinic.clinicLogoUrl}
                mobileEmblemUrl={clinic.clinicEmblemUrl}
              />
            </Link>
            {clinic.clinicWebsiteUrl && (
              <a
                href={clinic.clinicWebsiteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-current/30 bg-white/10 px-3 text-xs font-medium whitespace-nowrap transition hover:bg-white/20 sm:px-4 sm:text-sm"
              >
                <span className="sm:hidden">Visit Website</span>
                <span className="hidden sm:inline">Visit Clinic Website</span>
                <ExternalLink className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
              </a>
            )}
          </div>
        </header>

        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-center px-4 pb-16 pt-12 text-center sm:px-6 sm:pt-16">
          {clinic.clinicEmblemUrl && (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={clinic.clinicEmblemUrl}
              alt={`${clinic.clinicName} emblem`}
              className="mb-4 h-32 w-auto object-contain sm:h-36"
            />
          )}
          <h1 className="brand-primary-text text-3xl font-bold tracking-tight sm:text-5xl">
            {clinic.clinicName}
          </h1>
          <p className="mt-3 text-lg font-medium opacity-85 sm:text-xl">
            {doctor ? doctor.fullName : "Clinic Physician"}
          </p>
          <p className="mx-auto mt-3 inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm text-slate-600 shadow-sm">
            <Clock className="brand-primary-text h-4 w-4" />
            {clinic.clinicHours}
          </p>
          <p className="mx-auto mt-5 max-w-xl text-sm leading-relaxed opacity-80 sm:text-base">
            Clinic management for doctor and reception staff. Patient details are encrypted and kept private.
          </p>
          <div className="mt-8 flex w-full flex-col items-stretch justify-center gap-3 sm:w-auto sm:flex-row sm:items-center">
            <Link
              href={session ? roleHomePath(session.role) : "/login"}
              className="btn-primary w-full px-7 py-3 text-base sm:w-auto sm:text-sm"
            >
              {session ? "Open Portal" : "Sign In"}
            </Link>
            <Link
              href="/signup"
              className="btn-secondary w-full px-7 py-3 text-base sm:w-auto sm:text-sm"
            >
              Add New Patient
            </Link>
          </div>
        </main>

        <footer className="border-t border-slate-200 bg-white/80 py-6">
          <div className="mx-auto flex w-full max-w-5xl flex-col items-center justify-between gap-2 px-4 text-center text-xs text-slate-500 sm:flex-row sm:px-6 sm:text-left">
            <span>&copy; 2027 <strong className="font-medium text-slate-700">{clinic.clinicName}</strong></span>
            <span>Powered by Smart Health Solution &middot; XD Studio</span>
          </div>
        </footer>
      </div>
    );
  }

  const session = await getSession();

  return (
    <div className="flex min-h-[100dvh] flex-col">
      <header className="brand-primary-bg sticky top-0 z-20 shadow-sm">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6 sm:py-4">
          <Link href="/" className="flex min-h-[44px] items-center gap-2 text-current">
            <ClinicBrand
              clinicName={clinic.clinicName}
              logoUrl={clinic.clinicLogoUrl}
              mobileEmblemUrl={clinic.clinicEmblemUrl}
            />
          </Link>
          {clinic.clinicWebsiteUrl && (
            <a
              href={clinic.clinicWebsiteUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-current/30 bg-white/10 px-3 text-xs font-medium whitespace-nowrap transition hover:bg-white/20 sm:px-4 sm:text-sm"
            >
              <span className="sm:hidden">Visit Website</span>
              <span className="hidden sm:inline">Visit Clinic Website</span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
            </a>
          )}
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col items-center justify-center px-4 pb-16 pt-12 sm:px-6 sm:pb-20 sm:pt-16">
        <div className="mx-auto flex w-full max-w-4xl flex-col items-center text-center">
          <h1 className="brand-primary-text text-3xl font-bold tracking-tight sm:text-5xl lg:text-[3.25rem]">
            Clinic and hospital management,
            <br />
            one system.
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed opacity-80 sm:text-lg">
            {clinic.clinicName} — modern TypeScript, Prisma, field-level encryption,
            strict role isolation, and full auditability.
          </p>
          <div className="mt-8 flex w-full flex-col items-stretch justify-center gap-3 sm:w-auto sm:flex-row sm:items-center">
            <Link
              href={session ? roleHomePath(session.role) : "/login"}
              className="btn-primary w-full px-7 py-3 text-base sm:w-auto sm:text-sm"
            >
              {session ? "Open Portal" : "Sign In"}
            </Link>
            <Link
              href="/signup"
              className="btn-secondary w-full px-7 py-3 text-base sm:w-auto sm:text-sm"
            >
              Add New Patient
            </Link>
          </div>
        </div>

        <section className="mx-auto mt-12 grid w-full max-w-6xl grid-cols-1 gap-4 text-left sm:mt-16 sm:grid-cols-2 sm:gap-5 lg:grid-cols-4">
          {PILLARS.map((item) => (
            <div key={item.title} className="card p-5 sm:p-6">
              <div className="brand-accent-badge mb-3 flex h-11 w-11 items-center justify-center rounded-xl">
                <item.icon className="h-5 w-5" />
              </div>
              <h2 className="brand-primary-text text-sm font-semibold sm:text-base">{item.title}</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600 sm:text-sm">{item.desc}</p>
            </div>
          ))}
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white/80 py-6">
        <div className="mx-auto flex w-full max-w-6xl flex-col items-center justify-between gap-2 px-4 text-center text-xs text-slate-500 sm:flex-row sm:px-6 sm:text-left">
          <span>&copy; 2027 <strong className="font-medium text-slate-700">XD Studio</strong>. All rights reserved.</span>
          <span>Powered by Smart Health Solution &middot; XD Studio</span>
        </div>
      </footer>
    </div>
  );
}
