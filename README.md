# Smart Health Solution

**Clinic and hospital management, one system.**

A privacy-first, mobile-first, touchscreen-friendly platform (**Smart Health Solution / XDSHS**) maintained by **XD Studio**. Ships **one codebase** with two server-enforced editions controlled by `EDITION` (`hospital` default, or `solo`). Built with **Next.js 14 (App Router, TypeScript)**, **Prisma**, **PostgreSQL**, **Tailwind CSS**, and **Zod**.

- **Brand / Maintainer:** XD Studio
- **Short Name:** XDSHS
- **Repository:** https://github.com/PritamXDesign/XDSHS

---

## Vercel + PostgreSQL Deployment

Deploy the same repository into separate Vercel projects, each connected to its own **separate PostgreSQL database** (e.g., Prisma Postgres, Neon, or Supabase). Do **not** share a database between clinics or editions.

Active Vercel deployments: **`xdshs-solo`** (`EDITION=solo`), **`xdshs-hospital`** (`EDITION=hospital`), and **`xdshs-dantveda`** (`EDITION=solo` with Dantveda Clinic branding).

### Solo Edition (`EDITION=solo` — e.g., `xdshs-solo`, `xdshs-dantveda`)
Required environment variables on Vercel:
| Variable | Value |
| --- | --- |
| `EDITION` | `solo` |
| `DATABASE_URL` | PostgreSQL URL for this clinic's DB |
| `ENCRYPTION_KEY` | 64-char hex key (`crypto.randomBytes(32).toString('hex')`) |
| `BLIND_INDEX_KEY` | 64-char hex key |
| `SESSION_SECRET` | 64-char hex key |
| `COOKIE_SECURE` | `true` |
| `CLINIC_NAME` | Your clinic display name (optional) |
| `CLINIC_HOURS` | Your clinic hours (optional) |
| `MAX_RECEPTIONISTS` | Optional override for active receptionist limit (default `2` in solo) |
| `SOLO_DOCTOR_NAME` | Doctor display name (for initial seed) |
| `SOLO_DOCTOR_EMAIL` | Doctor login email (for initial seed) |
| `SOLO_DOCTOR_PASSWORD` | Strong 10+ char password (for initial seed; no default) |
| `SOLO_DOCTOR_NIC` | Optional Aadhaar No. / staff ID (encrypted at rest) |
| `SOLO_DOCTOR_PHONE` | Optional phone (encrypted at rest) |

### Hospital Edition (`EDITION=hospital` — e.g., `xdshs-hospital`)
Required environment variables on Vercel:
| Variable | Value |
| --- | --- |
| `EDITION` | `hospital` |
| `DATABASE_URL` | PostgreSQL URL for `xdshs-hospital` DB |
| `ENCRYPTION_KEY` | 64-char hex key (`crypto.randomBytes(32).toString('hex')`) |
| `BLIND_INDEX_KEY` | 64-char hex key |
| `SESSION_SECRET` | 64-char hex key |
| `COOKIE_SECURE` | `true` |
| `MAX_RECEPTIONISTS` | Optional override for active receptionist limit (default `5` in hospital) |
| `MAX_DOCTORS` | Optional cap on active doctors (default unlimited) |
| `ADMIN_NAME` | First admin name (for initial seed; created only if no ADMIN exists) |
| `ADMIN_EMAIL` | First admin login email (for initial seed) |
| `ADMIN_PASSWORD` | Strong 10+ char password (for initial seed; no default) |

### Automatic Deployment on Vercel (`vercel-build`)
All Vercel projects use the same repository with automatic database setup on every push to `main`. Vercel runs `"vercel-build"` automatically:
```bash
prisma generate && prisma db push --skip-generate && tsx prisma/seed.ts && next build
```
- **Non-destructive:** never uses `--force-reset` or `--accept-data-loss`.
- **Idempotent:** safely creates missing tables/indexes and the 56 specialties on every deploy; never overwrites existing users, passwords, or patient data.
- **First account bootstrap:**
  - In **`EDITION=hospital`**, creates the first `ADMIN` from `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` **only if no `ADMIN` exists**. Never creates demo accounts in production.
  - In **`EDITION=solo`**, creates the single `DOCTOR` from `SOLO_DOCTOR_*` **only if no doctor exists**.
- **Prisma Postgres env vars:** Vercel sets `DATABASE_URL`, `DATABASE_URL_POOLED`, and `POSTGRES_URL` automatically when you connect a Prisma Postgres database to each project.

### Manual Production Setup (Optional)
If running outside Vercel:
```bash
npm run db:setup:prod
```

---

## Local Development with PostgreSQL

```bash
cp .env.example .env
# Set DATABASE_URL to your local PostgreSQL database, e.g.:
# postgresql://postgres:postgres@localhost:5432/xdshs
# Generate 64-char hex values for ENCRYPTION_KEY, BLIND_INDEX_KEY, and SESSION_SECRET.
# For local dev, set COOKIE_SECURE="false".
npm install
npm run db:push
npm run db:seed
npm run dev
```

*(Quick local Postgres with Docker: `docker run --name xdshs-pg -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=xdshs -p 5432:5432 -d postgres:16`.)*

---

## Per-Clinic Branding & Theme (Environment Variables)

### Default Eye-Friendly Palette (All-Day Clinic Use)
| Token | Hex | Usage |
| --- | --- | --- |
| Page background | `#F7F5F0` | Warm off-white background (never pure white pages) |
| Card / surface | `#FFFFFF` | Cards and inputs with soft border `#E7E2D9` |
| Body text | `#334155` | Slate body text (never pure black) |
| Secondary / muted text | `#64748B` | Captions, hints, secondary metadata |
| Primary | `#0F766E` (hover `#115E59`) | Buttons, header, links (white text) |
| Accent | `#D97706` | Token numbers, highlights, badges (high-contrast dark text) |
| Success | `#15803D` on `#F0FDF4` | `DONE`, `PAID`, confirmations |
| Warning | `#B45309` on `#FFFBEB` | `ARRIVED`, `PARTIAL`, warnings |
| Danger | `#B91C1C` on `#FEF2F2` | Delete actions, errors, `NO_SHOW` |

Queue status badges use soft tints with dark readable text: `BOOKED` (slate), `ARRIVED` (amber tint), `IN_CONSULTATION` (teal tint), `DONE` (green tint), `NO_SHOW` (grey/red tint). Print views stay mostly white with primary header text only so they print cleanly on standard clinic printers.

### Custom Per-Clinic Overrides
Customize any deployment using optional environment variables injected server-side as CSS custom properties (no client-side flash). Invalid hex values safely fall back to defaults, and text contrast is computed automatically for readability.

| Variable | Description |
| --- | --- |
| `CLINIC_NAME` | Clinic display name (used in header, browser tab title, login, portals, footer, and printouts) |
| `CLINIC_LOGO_URL` | Optional navbar/header logo URL (`https://`, `http://`, or relative `/path`) |
| `CLINIC_EMBLEM_URL` | Optional square emblem shown in the mobile header (`<640px`, `36px` tall) and above the doctor's name on the solo clinic home page |
| `CLINIC_WEBSITE_URL` | Optional clinic website URL (`https://` or `http://`) for the **Visit Clinic Website** (**Visit Website** on mobile) header button; hidden when unset |
| `CLINIC_COLOR_PRIMARY` | Main brand hex color (header, primary buttons, headings, links, `theme-color` meta) |
| `CLINIC_COLOR_ACCENT` | Accent hex color (highlights, badges, active states, queue token numbers) |
| `CLINIC_COLOR_BG` | Page background tint hex color |

### Example: Dantveda Clinic
```env
CLINIC_NAME="Dantveda Clinic"
CLINIC_LOGO_URL="/images/dantveda-wordmark.png"
CLINIC_EMBLEM_URL="/images/dantveda-emblem.png"
CLINIC_WEBSITE_URL="https://dantveda.in"
CLINIC_COLOR_PRIMARY="#2C3E50"
CLINIC_COLOR_ACCENT="#F4D07D"
CLINIC_COLOR_BG="#FFF8E7"
```

When unset, the app falls back to the default **Smart Health Solution by XD Studio** theme.

**Header, logo & footer:**
- **Header:** Full logo (`36px` height) on tablet/desktop (`≥640px`), `CLINIC_EMBLEM_URL` (`36px` height) on mobile (`<640px`, falling back to full logo capped at `32px`), and **Visit Clinic Website** (**Visit Website** on mobile) when `CLINIC_WEBSITE_URL` is set. No Sign In button in the header.
- **Logo sizing on auth cards:** Login card renders at `40–48px`, Create Patient Account (`/signup`) card at `60–72px` (`max-w-full`, aspect ratio preserved). For Dantveda Clinic, white cards automatically display `/images/dantveda-wordmark-dark.png`. Clinics without a logo keep the shield icon + clinic name fallback.
- **Footer (all pages):** Dynamic-year copyright left (`© {year} {CLINIC_NAME} · © {year} Pritamxdesign`, or `© {year} Pritamxdesign` without a custom clinic name) and `Smart Health Solution · Powered by XD Studio` right.

---

## Editions (`EDITION` env var)

| Capability | `EDITION=hospital` *(default)* | `EDITION=solo` |
| --- | --- | --- |
| Admin portal (`/admin`) & Admin login | Enabled | Disabled (`404` / `403`) |
| Doctor directory & create/delete doctors | Enabled | Blocked (`404`) |
| 56 Specialties API (`/api/specialties`) | Enabled | Blocked (`404`) |
| Audit log viewer API (`/api/audit`) | Enabled (Admin) | Blocked (`404`) |
| Receptionist role & walk-in queue (`/reception`) | Enabled | Enabled |
| Prescriptions, templates & print/PDF | Enabled | Enabled |
| Billing, payment modes & revenue reports (`/reports`) | Enabled | Enabled |
| Patient timeline, follow-ups & WhatsApp links | Enabled | Enabled |
| Landing page (`/`) | **Sign In** (or **Open Portal**) + **Add New Patient** | Single doctor, clinic name, hours, **Sign In** (or **Open Portal**) + **Add New Patient** |
| Patient portal (`/patient`) | Choose doctor/specialty & book | Direct booking with the single doctor |

---

## Roles & Features
- **ADMIN** *(hospital only)* — Add/deactivate/reactivate doctors (`MAX_DOCTORS` optional), manage receptionists (`MAX_RECEPTIONISTS` default `5`), schedules, appointments, masked patient list, revenue reports, paid-bill edits/cancellations, audit logs.
- **DOCTOR** — Own sessions, appointments/queue, patients, prescriptions (encrypted diagnosis & notes, templates, repeat-last Rx, printable PDF), follow-ups, billing, reports. In `EDITION=solo`, manages receptionists (`MAX_RECEPTIONISTS` default `2`).
- **RECEPTIONIST** — Phone-first walk-in registration (HMAC blind-index lookup, optional Aadhaar No.), unified live queue (`BOOKED` / `ARRIVED` / `IN_CONSULTATION` / `DONE` / `NO_SHOW`), bill creation & payment recording. Cannot view prescriptions, medical notes, or audit logs, and cannot edit/cancel paid bills.
- **PATIENT** — Online booking, own timeline, printable prescriptions & bills, encrypted profile management, account erasure.
- **Staff deactivation & limits:** Deactivating a receptionist or doctor sets `isActive = false` and revokes all sessions immediately without deleting historical records, prescriptions, bills, or appointments. Deactivated doctors are hidden from new bookings and walk-ins while existing future appointments remain visible to Admin. Deactivated receptionists do not count toward `MAX_RECEPTIONISTS`.
- **Optional Aadhaar No.:** Patient signup and walk-in forms accept empty Aadhaar No. without duplicate errors. When provided, it is encrypted with AES-256-GCM, checked for duplicates via blind index, and masked (`XXXX-XXXX-1234`) everywhere displayed.
- **Account settings (`/settings`):** Admin, Doctor, and Receptionist can update their own email and password (requires current password, CSRF, rate-limiting/lockout, and writes `EMAIL_CHANGED` / `PASSWORD_CHANGED` audit entries with actor ID only).
- **Password field UX:** All password inputs include show/hide (eye) with inline right padding (`92px` with generate, `52px` eye-only) so icons never overlap text. Signup, change password, reset password, and **Add Receptionist** (**Set Password**, placeholder-only with helper text) also include crypto-secure auto-generate + copy (`crypto.getRandomValues`, never `Math.random`, tooltip `"Generate Password"`). Login shows eye only.
- **WhatsApp-ready messages:** Generates `wa.me` links for booking confirmation, token number, prescription ready, and follow-up reminder (manual send only; no WhatsApp API key).

### Performance
- **Database indexes:** Composite and lookup indexes on `PatientProfile([fullName])`, `Schedule([status, scheduledAt])`, `Appointment([scheduleId, status, queueNumber])`, `Appointment([createdAt])`, `Prescription([patientId, createdAt])`, and `Bill([doctorId, status, createdAt])`.
- **Bounded queries & live headers:** Pagination/`limit` caps on patients, appointments, schedules, queue, bills, prescriptions, templates, and audit logs; `Cache-Control: no-store` on live clinical/queue/bill APIs.
- **Safe caching & fewer queries:** `getClinicConfig()` is memoized by env key; `/api/specialties` caches for 1 hour (solo 404 bypasses cache); revenue reports fetch monthly bills once and derive daily totals in memory.
- **Code splitting:** `ReceptionistPanel` is lazy-loaded via `next/dynamic` inside `AdminDashboard` and `DoctorDashboard`.

### Security & Known Limitations
- **Auth & PII protection:** `scrypt` password hashing, SHA-256 hashed DB sessions (`HttpOnly`, `SameSite=Lax`, `Secure` in prod), CSRF (`x-csrf-token` + Same-Origin), AES-256-GCM encryption for PII & clinical fields, HMAC-SHA256 blind indexes, Zod validation, hardened HTTP headers.
- **Inactive account blocking:** Login and all API role checks reject inactive users immediately with a clear message.
- **Change own password (`/change-password` & `/settings`):** Available in every portal. Verifies current password via `scrypt`, enforces 10+ chars (upper, lower, number, symbol), revokes all other sessions while keeping the current session, and logs an audit entry.
- **Password reset & forced change on next login:** In `EDITION=hospital`, **Admin** can reset passwords for Doctors, Receptionists, or Patients. In `EDITION=solo`, **Doctor** can reset passwords for Receptionists or Patients. Receptionists and Patients can never reset others' passwords. Resetting generates a strong temporary password (shown once to copy), revokes all existing sessions, logs actor/target/time (never the password), and forces the user to change their password at `/change-password` before accessing any portal.
- **Pending:** Email verification.
- **Single-instance rate limiting:** `src/lib/rate-limit.ts` uses an in-memory `Map`; use Redis/Upstash for multi-instance production deployments.
- **Application-layer audit immutability:** `AuditLog` is append-only in app code (`create()` only); revoke `UPDATE`/`DELETE` on `"AuditLog"` for the app DB role or add a PostgreSQL trigger in production.

---

## License
MIT License — Maintained by **XD Studio**. See [LICENSE](LICENSE).
