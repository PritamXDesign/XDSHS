# Smart Health Solution

**Clinic and hospital management, one system.**

A privacy-first, mobile-first, touchscreen-friendly platform (**Smart Health Solution / XDSHS**) maintained by **XD Studio**. Ships **one codebase** with two server-enforced editions controlled by `EDITION` (`hospital` default, or `solo`). Built with **Next.js 14 (App Router, TypeScript)**, **Prisma**, **PostgreSQL**, **Tailwind CSS**, and **Zod**.

- **Brand / Maintainer:** XD Studio
- **Short Name:** XDSHS
- **Repository:** https://github.com/PritamXDesign/XDSHS

---

## Vercel + PostgreSQL Deployment (Two Separate Projects)

Deploy the same repository into **two separate Vercel projects**, each connected to its own **separate PostgreSQL database** (e.g., Neon, Supabase, or Vercel Postgres). Do **not** share a database between editions.

### Project 1: `xdshs-solo` (Standalone Doctor Clinic)
Required environment variables on Vercel:
| Variable | Value |
| --- | --- |
| `EDITION` | `solo` |
| `DATABASE_URL` | PostgreSQL URL for `xdshs-solo` DB |
| `ENCRYPTION_KEY` | 64-char hex key (`crypto.randomBytes(32).toString('hex')`) |
| `BLIND_INDEX_KEY` | 64-char hex key |
| `SESSION_SECRET` | 64-char hex key |
| `COOKIE_SECURE` | `true` |
| `CLINIC_NAME` | Your clinic display name (optional) |
| `CLINIC_HOURS` | Your clinic hours (optional) |
| `SOLO_DOCTOR_NAME` | Doctor display name (for initial seed) |
| `SOLO_DOCTOR_EMAIL` | Doctor login email (for initial seed) |
| `SOLO_DOCTOR_PASSWORD` | Strong 10+ char password (for initial seed; no default) |
| `SOLO_DOCTOR_NIC` | Optional staff ID (encrypted at rest) |
| `SOLO_DOCTOR_PHONE` | Optional phone (encrypted at rest) |

### Project 2: `xdshs-hospital` (Multi-Doctor Hospital)
Required environment variables on Vercel:
| Variable | Value |
| --- | --- |
| `EDITION` | `hospital` |
| `DATABASE_URL` | PostgreSQL URL for `xdshs-hospital` DB |
| `ENCRYPTION_KEY` | 64-char hex key (`crypto.randomBytes(32).toString('hex')`) |
| `BLIND_INDEX_KEY` | 64-char hex key |
| `SESSION_SECRET` | 64-char hex key |
| `COOKIE_SECURE` | `true` |
| `ADMIN_NAME` | First admin name (for initial seed; created only if no ADMIN exists) |
| `ADMIN_EMAIL` | First admin login email (for initial seed) |
| `ADMIN_PASSWORD` | Strong 10+ char password (for initial seed; no default) |

### Automatic Deployment on Vercel (`vercel-build`)
Both **`xdshs-solo`** and **`xdshs-hospital`** use the same repository with automatic database setup on every push to `main`. Vercel runs `"vercel-build"` automatically:
```bash
prisma generate && prisma db push --skip-generate && tsx prisma/seed.ts && next build
```
- **Non-destructive:** never uses `--force-reset` or `--accept-data-loss`.
- **Idempotent:** safely creates missing tables and the 56 specialties on every deploy; never overwrites existing users, passwords, or patient data.
- **First account bootstrap:**
  - In **`xdshs-hospital`** (`EDITION=hospital`), creates the first `ADMIN` from `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` **only if no `ADMIN` exists**. Never creates demo accounts in production.
  - In **`xdshs-solo`** (`EDITION=solo`), creates the single `DOCTOR` from `SOLO_DOCTOR_NAME`, `SOLO_DOCTOR_EMAIL`, `SOLO_DOCTOR_PASSWORD` **only if no doctor exists**.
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
| `CLINIC_NAME` | Clinic display name (used in header, browser tab title, login, portals, and printouts) |
| `CLINIC_LOGO_URL` | Optional navbar/header logo URL (`https://`, `http://`, or relative `/path`) |
| `CLINIC_EMBLEM_URL` | Optional square emblem shown above the doctor's name on the solo clinic home page |
| `CLINIC_COLOR_PRIMARY` | Main brand hex color (header, primary buttons, headings, links, `theme-color` meta) |
| `CLINIC_COLOR_ACCENT` | Accent hex color (highlights, badges, active states, queue token numbers) |
| `CLINIC_COLOR_BG` | Page background tint hex color |

### Example: Dantveda Clinic
```env
CLINIC_NAME="Dantveda Clinic"
CLINIC_LOGO_URL="/images/dantveda-wordmark.png"
CLINIC_EMBLEM_URL="/images/dantveda-emblem.png"
CLINIC_COLOR_PRIMARY="#2C3E50"
CLINIC_COLOR_ACCENT="#F4D07D"
CLINIC_COLOR_BG="#FFF8E7"
```

When unset, the app falls back to the default **Smart Health Solution by XD Studio** theme and always displays a subtle `Powered by Smart Health Solution · XD Studio` line in footers and on printed documents.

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
| Landing page (`/`) | Multi-doctor platform landing | Single doctor, clinic name, hours, Book CTA |
| Patient portal (`/patient`) | Choose doctor/specialty & book | Direct booking with the single doctor |

---

## Roles & Phase 1 Features
- **ADMIN** *(hospital only)* — Doctors, schedules, appointments, masked patient list, revenue reports, paid-bill edits/cancellations, audit logs.
- **DOCTOR** — Own sessions, appointments/queue, patients, prescriptions (encrypted diagnosis & notes, templates, repeat-last Rx, printable PDF), follow-ups, billing, reports.
- **RECEPTIONIST** — Phone-first walk-in registration (HMAC blind-index lookup), unified live queue (`BOOKED` / `ARRIVED` / `IN_CONSULTATION` / `DONE` / `NO_SHOW`), bill creation & payment recording. Cannot view prescriptions, medical notes, or audit logs, and cannot edit/cancel paid bills.
- **PATIENT** — Online booking, own timeline, printable prescriptions & bills, encrypted profile management, account erasure.
- **WhatsApp-ready messages** — Generates `wa.me` links for booking confirmation, token number, prescription ready, and follow-up reminder (manual send only; no WhatsApp API key).

### Security & Known Limitations
- **Auth & PII protection:** `scrypt` password hashing, SHA-256 hashed DB sessions (`HttpOnly`, `SameSite=Lax`, `Secure` in prod), CSRF (`x-csrf-token` + Same-Origin), AES-256-GCM encryption for PII & clinical fields, HMAC-SHA256 blind indexes, Zod validation, hardened HTTP headers.
- **Change own password (`/change-password`):** Available in every portal (Admin, Doctor, Receptionist, Patient). Verifies current password via `scrypt`, enforces 10+ chars (upper, lower, number, symbol), revokes all other sessions while keeping the current session, and logs an audit entry.
- **Password reset & forced change on next login:** In `EDITION=hospital`, **Admin** can reset passwords for Doctors, Receptionists, or Patients. In `EDITION=solo`, **Doctor** can reset passwords for Receptionists or Patients. Receptionists and Patients can never reset others' passwords. Resetting generates a strong temporary password (shown once to copy), revokes all existing sessions, logs actor/target/time (never the password), and forces the user to change their password at `/change-password` before accessing any portal.
- **Receptionist account creation:** Admin (hospital edition) and Doctor (solo edition) can create `RECEPTIONIST` accounts with a temporary password (auto-generated or entered) and forced password change on first login.
- **Pending:** Email verification.
- **Single-instance rate limiting:** `src/lib/rate-limit.ts` uses an in-memory `Map`; use Redis/Upstash for multi-instance production deployments.
- **Application-layer audit immutability:** `AuditLog` is append-only in app code (`create()` only); revoke `UPDATE`/`DELETE` on `"AuditLog"` for the app DB role or add a PostgreSQL trigger in production.

---

## License
MIT License — Maintained by **XD Studio**. See [LICENSE](LICENSE).
