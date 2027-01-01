# Smart Health Solution

**Clinic and hospital management, one system.**

A privacy-first, mobile-first, touchscreen-friendly platform (**Smart Health Solution / XDSHS**) maintained by **XD Studio**. Ships **one codebase** with two server-enforced editions controlled by `EDITION` (`hospital` default, or `solo`). Built with **Next.js 14 (App Router, TypeScript)**, **Prisma**, **SQLite** (PostgreSQL-ready), **Tailwind CSS**, and **Zod**.

- **Brand / Maintainer:** XD Studio
- **Short Name:** XDSHS
- **Repository:** https://github.com/PritamXDesign/XDSHS

---

## Editions (`EDITION` env var)

Both editions share the exact **same database schema** and **same security controls**. Edition rules are enforced on the **server and API routes**, not only hidden in the UI.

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

## Roles & Access Control

- **ADMIN** *(hospital only)* — Manages doctors, schedules, appointments, masked patient list, revenue reports, paid-bill edits/cancellations, and audit logs.
- **DOCTOR** — Manages own sessions, appointments/queue, patients, prescriptions (encrypted diagnosis & notes), templates, repeat-last Rx, follow-ups, billing, and reports.
- **RECEPTIONIST** — Fast phone-first walk-in registration & token issuance, unified live queue (`BOOKED` / `ARRIVED` / `IN_CONSULTATION` / `DONE` / `NO_SHOW`), patient search by phone/name/token, bill creation & payment recording. **Cannot** view prescriptions, diagnosis, medical notes, or audit logs, and **cannot** edit/cancel paid bills.
- **PATIENT** — Online booking, own timeline, own prescriptions (print/PDF), own bills (print/PDF), encrypted profile management, and account erasure.

---

## Phase 1 Features

### Receptionist & Walk-In Queue (`/reception`)
- Online bookings and walk-ins share one live queue with sequential token numbers per session.
- Phone-first lookup uses HMAC-SHA256 blind indexes (`phoneBlindIndex`) so returning patients auto-fill without exposing plaintext phones in database indexes.

### Prescriptions (`/doctor` → Write Rx, `/prescriptions/[id]/print`)
- Diagnosis and notes encrypted at rest with **AES-256-GCM**.
- Medicines with dose, frequency, duration, instructions, and follow-up date.
- Favourite medicine templates and one-click **Repeat Last Rx**.
- Printable / PDF-ready prescription layout with clinic name, doctor name, registration number, patient, token, and date.

### Billing & Revenue Reports (`/reception`, `/bills/[id]/print`, `/reports`)
- Itemized bills: consultation fee, treatment/procedure charges, discount, total, paid, and balance.
- Payment modes: `CASH`, `UPI`, `CARD`, `ONLINE` with payment reference only (no card numbers or CVV stored).
- Printable / PDF-ready receipt.
- Daily collection report by payment mode & monthly revenue report.
- Only **Admin** or **Doctor** can edit or cancel a paid bill (audit-logged).

### Patient Timeline, Follow-Ups & WhatsApp Links (`/patients/[id]`)
- Single timeline showing visits, tokens, appointments, bills, follow-up reminders, and (for Doctor/Patient only) prescriptions.
- Setting a follow-up date on a prescription automatically creates a `FollowUpReminder`.
- Generates **WhatsApp-ready messages and `wa.me` links** for booking confirmation, token number, prescription ready, and follow-up reminder. No automatic sending and no WhatsApp API key required.

---

## Security & Privacy Controls
- **Auth & Sessions:** Memory-hard `scrypt` password hashing, revocable SHA-256 hashed DB sessions in `HttpOnly` / `SameSite=Lax` cookies, per-IP rate limiting, 5-attempt lockout, and Same-Origin + `x-csrf-token` validation on all mutations.
- **Encryption at Rest:** AES-256-GCM for patient/staff PII (`nic`, `phone`, `address`, `dob`) and clinical data (`diagnosis`, `notes`), plus HMAC-SHA256 blind indexes for NIC and phone lookups.
- **Validation & Headers:** Zod schemas on every API payload, plus CSP, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, COOP, CORP, and HSTS.

### Known Limitations
- **Pending — Password reset / forgot password:** Not yet implemented.
- **Pending — Email verification:** Not yet implemented.
- **Single-instance rate limiting:** `src/lib/rate-limit.ts` uses an in-memory `Map`. Multi-instance production deployments should switch to Redis/Upstash.
- **Application-layer audit immutability:** `AuditLog` is append-only in app code (`create()` only). In production PostgreSQL, revoke `UPDATE`/`DELETE` on `"AuditLog"` for the app role or enforce via trigger.

---

## Local Setup & Deployment

```bash
cp .env.example .env
# Generate 64-char hex ENCRYPTION_KEY, BLIND_INDEX_KEY, and SESSION_SECRET.
# For hospital edition: set EDITION="hospital" (default).
# For solo edition: set EDITION="solo", CLINIC_NAME, CLINIC_HOURS, and SOLO_DOCTOR_* vars.
npm install
npm run db:push
npm run db:seed
npm run build
npm run start
```

No hardcoded demo passwords exist in this repository. In `EDITION=hospital`, demo seeding is refused when `NODE_ENV=production` and requires explicit `SEED_ADMIN_PASSWORD`, `SEED_DOCTOR_PASSWORD`, and `SEED_PATIENT_PASSWORD` in local dev. In `EDITION=solo`, seeding creates only the single doctor account from `SOLO_DOCTOR_EMAIL`, `SOLO_DOCTOR_PASSWORD`, and `SOLO_DOCTOR_NAME`.

---

## License
MIT License — Maintained by **XD Studio**. See [LICENSE](LICENSE).
