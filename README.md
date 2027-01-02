# Smart Health Solution (XDSHS) — by XD Studio

Clinic & hospital management system for small clinics and hospitals — patient records, token queue, prescriptions, billing, and reports, with encrypted patient data.

- **Brand / Maintainer:** XD Studio
- **Short Name:** XDSHS
- **Repository:** https://github.com/PritamXDesign/XDSHS

---

## Screenshots

### Hospital Edition Home Page (with custom clinic branding)
![Hospital edition home page with custom clinic branding](docs/screenshots/hospital-home.png)
*Hospital edition landing page with custom logo, **Visit Clinic Website** header button, **Sign In** / **Add New Patient** hero actions, and dynamic-year footer.*

> **Note:** Additional screenshots (Solo edition home page, Doctor dashboard with live queue, Receptionist walk-in token + queue, Patient search by mobile, Prescription print view, and Billing + daily collection report) require a live PostgreSQL database with seeded demo data and can be added to `docs/screenshots/` from a running deployment.

---

## Who It Is For

One codebase ships **two server-enforced editions**, controlled by the `EDITION` environment variable:

| Edition | `EDITION` value | Best for |
| --- | --- | --- |
| **Solo Clinic** | `solo` | Single-doctor clinics. Hides Admin portal, multi-doctor directory, and 56 specialties API (`404` / `403` enforced on the server). |
| **Hospital** | `hospital` *(default)* | Multi-doctor hospitals and clinics with Admin, Doctor, Receptionist, and Patient portals, doctor directory, and 56 specialties. |

---

## Key Features

- **Token & Live Queue:** Online bookings and walk-ins share one live queue with per-session token numbers and statuses (`BOOKED`, `ARRIVED`, `IN_CONSULTATION`, `DONE`, `NO_SHOW`).
- **Per-Clinic Treatments & Pricing:** Admin (Hospital) or Doctor (Solo clinic) adds, renames, reorders, shows/hides treatments, and sets starting prices/ranges from **Settings** (`/settings`) with no redeploy needed. Hospital doctors pick which hospital treatments they personally offer while keeping all 56 specialties. Always includes **Other / Not Sure**, hides when empty, and snapshots treatment name/price on appointments and bills so hiding or renaming never breaks history.
- **Phone-First Patient Search:** Receptionists look up patients quickly using HMAC-SHA256 blind-indexed mobile numbers. Optional **Aadhaar No.** is encrypted and masked (`XXXX-XXXX-1234`) everywhere displayed.
- **Prescriptions & Print:** Encrypted diagnosis/notes, favourite medicines, prescription templates, one-click repeat of last prescription, follow-up dates, and print/PDF view.
- **Billing & Reports:** Per-visit billing (consultation fee separate from treatment/procedure charges, pre-filled from the selected treatment and editable, discount, total, paid, balance), payment modes (**cash**, **UPI**, **card**, **online** — reference only, no card details stored), printable bills, daily collection report by payment mode, and monthly revenue report.
- **Role-Isolated Receptionist Portal:** Receptionists manage walk-ins, tokens, queue status, and payment collection, and **cannot** view prescriptions, medical notes, or audit logs, or edit/cancel paid bills.
- **Staff Management & Limits:** Deactivate/reactivate receptionists (default limit `2` active in solo, `5` in hospital; overridable with `MAX_RECEPTIONISTS`) and doctors in hospital edition (`MAX_DOCTORS` optional) without deleting historical patient records, appointments, prescriptions, or bills.
- **Account Settings & Password UX:** Self-service email & password change (`/settings`), Admin/Doctor temporary-password reset with forced change on next login, eye show/hide toggle on all password fields, and crypto-secure auto-generate + copy (`crypto.getRandomValues`) on signup, reset, change-password, and **Add Receptionist**.
- **Per-Clinic Branding:** Configure clinic name, primary/accent/background colours, logo, mobile emblem, and website link entirely via environment variables with automatic contrast calculation.
- **Separate Database per Clinic:** Each deployed clinic or hospital connects to its own isolated PostgreSQL database.
- **WhatsApp-Ready Links:** Generates `wa.me` message links for booking confirmation, token number, prescription ready, and follow-up reminders (manual send only; no WhatsApp API key required).
- **Mobile-First & Fast:** Touch-friendly 44px minimum tap targets (360px+), consistent `DD/MM/YYYY` date formatting across the app and print views (`src/lib/date.ts`), composite PostgreSQL indexes, bounded/paginated APIs, `no-store` on live clinical data, cached specialties/clinic config, single-query revenue reports, and lazy-loaded `ReceptionistPanel`.

---

## Security

- **Encrypted Patient Data:** `AES-256-GCM` encryption at rest for phone numbers, addresses, dates of birth, optional Aadhaar No., diagnoses, and clinical notes, paired with `HMAC-SHA256` blind indexes for exact search.
- **Password Hashing & Sessions:** Memory-hard `scrypt` password hashing, SHA-256 hashed DB sessions (`HttpOnly`, `SameSite=Lax`, `Secure` in production), account lockout on repeated failures, and immediate session revocation on password reset or staff deactivation.
- **Role-Based Access Control (RBAC):** Server-side role and edition checks on every API route and page. Inactive accounts are rejected on login and all API calls.
- **Audit Log:** Append-only `AuditLog` recording logins, sensitive reads, password/email changes, staff deactivation, bookings, and billing edits without storing plaintext PII or passwords.
- **CSRF & Input Validation:** `x-csrf-token` + Same-Origin checks on mutations, Zod validation on API inputs, and hardened HTTP security headers.

**Known limitations:**
- Email verification is not yet implemented.
- Rate limiting (`src/lib/rate-limit.ts`) uses an in-memory `Map` (single-instance); swap for Redis/Upstash for multi-instance deployments.
- Audit log immutability is enforced at the application layer (`create()` only); revoke `UPDATE`/`DELETE` on `"AuditLog"` for the app DB role or add a PostgreSQL trigger in production.

---

## Tech Stack

- **Framework:** Next.js 14 (App Router)
- **Language:** TypeScript
- **Database & ORM:** PostgreSQL + Prisma
- **Styling:** Tailwind CSS (CSS variables driven by server-side theme config)
- **Validation:** Zod

---

## Setup & Deployment

### Environment Variables

Use strong, unique secrets in production — never commit real secret values.

| Variable | Required | Description |
| --- | --- | --- |
| `EDITION` | Yes | `solo` or `hospital` (default `hospital`) |
| `CLINIC_TYPE` | No | First-setup starter treatment seed only: `dental`, `skin`, `physio`, or `general` (clinic owns list afterward) |
| `DATABASE_URL` | Yes | PostgreSQL connection URL (separate database per clinic) |
| `ENCRYPTION_KEY` | Yes | 64-char hex key for AES-256-GCM PII encryption |
| `BLIND_INDEX_KEY` | Yes | 64-char hex key for HMAC-SHA256 blind indexes |
| `SESSION_SECRET` | Yes | 64-char hex session secret |
| `COOKIE_SECURE` | Yes | `true` in production (HTTPS), `false` for local HTTP |
| `CLINIC_NAME` | No | Clinic/hospital display name (header, title, footer, printouts) |
| `CLINIC_HOURS` | No | Displayed clinic hours on the solo landing page |
| `CLINIC_LOGO_URL` | No | Full logo URL (`https://`, `http://`, or relative `/path`) |
| `CLINIC_EMBLEM_URL` | No | Square emblem for mobile header (`<640px`, `36px` tall) & solo hero |
| `CLINIC_WEBSITE_URL` | No | Clinic website URL for **Visit Clinic Website** header button (hidden if unset) |
| `CLINIC_COLOR_PRIMARY` | No | Primary brand hex color (default `#0F766E`) |
| `CLINIC_COLOR_ACCENT` | No | Accent hex color (default `#D97706`) |
| `CLINIC_COLOR_BG` | No | Page background tint hex color (default `#F7F5F0`) |
| `MAX_RECEPTIONISTS` | No | Active receptionist limit override (default `2` solo, `5` hospital) |
| `MAX_DOCTORS` | No | Optional active doctor limit in hospital edition (default unlimited) |
| `ADMIN_NAME` / `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Hospital seed | Creates first `ADMIN` only if none exists (no default password) |
| `SOLO_DOCTOR_NAME` / `SOLO_DOCTOR_EMAIL` / `SOLO_DOCTOR_PASSWORD` | Solo seed | Creates the single `DOCTOR` only if none exists (no default password) |

### Deploy on Vercel (Recommended)

Deploy one Vercel project per clinic/hospital, each connected to its own PostgreSQL database (for example Prisma Postgres, Neon, or Supabase). Vercel runs `vercel-build` automatically on every push to `main`:

```bash
prisma generate && prisma db push --skip-generate && tsx prisma/seed.ts && next build
```

- Non-destructive (never uses `--force-reset` or `--accept-data-loss`).
- Idempotent (creates missing tables/indexes and the 56 specialties; never overwrites existing users or patient data).

Active deployments using this repo: `xdshs-solo`, `xdshs-hospital`, and `xdshs-dantveda`.

### Run Locally with PostgreSQL

```bash
cp .env.example .env
# Set DATABASE_URL to a local PostgreSQL database, generate 64-char hex keys,
# and set COOKIE_SECURE="false".
npm install
npm run db:push
npm run db:seed
npm run dev
```

*(Outside Vercel, you can run `npm run db:setup:prod` for non-destructive production setup.)*

---

## License

MIT License. See [LICENSE](LICENSE).

- `Copyright (c) 2022 Hashen Udara` (original MIT copyright notice preserved)
- `Copyright (c) 2027 XD Studio`
