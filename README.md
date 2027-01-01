# Smart Health Solution

**Clinic and hospital management, one system.**

A privacy-first, touchscreen-friendly platform (**Smart Health Solution / XDSHS**) maintained by **XD Studio**. Ships **one codebase** with two server-enforced editions controlled by the `EDITION` environment variable (`hospital` by default, or `solo`). Built with **Next.js 14 (App Router, TypeScript)**, **Prisma**, **SQLite** (PostgreSQL-ready), **Tailwind CSS**, and **Zod**.

- **Brand / Maintainer:** XD Studio
- **Short Name:** XDSHS
- **Repository:** https://github.com/PritamXDesign/XDSHS

---

## Editions (`EDITION` env var)

Both editions share the exact **same database schema** and **same security controls** (scrypt auth, HttpOnly DB sessions, AES-256-GCM field-level PII encryption, HMAC blind indexes, CSRF protection, strict RBAC, and audit logging). Edition checks are enforced on the **server and API routes**, not only hidden in the UI.

| Capability | `EDITION=hospital` *(default)* | `EDITION=solo` |
| --- | --- | --- |
| Admin portal (`/admin`) | Enabled | Disabled (`404`) |
| Admin login | Enabled | Blocked (`403`) |
| Doctor directory (`/api/doctors`) | Enabled | Blocked (`404`) |
| Create / delete doctors | Enabled (Admin) | Blocked (`404`) |
| 56 Specialties API (`/api/specialties`) | Enabled | Blocked (`404`) |
| Audit log viewer API (`/api/audit`) | Enabled (Admin) | Blocked (`404`) |
| Landing page (`/`) | Multi-doctor platform landing | Single doctor, clinic name, hours, Book CTA |
| Doctor portal (`/doctor`) | Sessions, bookings, masked patients | Today's appointments, queue, patient list, clinic sessions/timing |
| Patient portal (`/patient`) | Browse doctors/specialties & book | Direct booking with the single doctor (no doctor choice step) |
| Seed behavior | Refused in prod; requires `SEED_*` in dev | Creates only one doctor from `SOLO_DOCTOR_*` env vars (no defaults) |

---

## Architecture Overview

```mermaid
flowchart LR
    U[Browser / Touch Kiosk] -->|HTTPS + HttpOnly Cookie + x-csrf-token| N[Next.js App Router]
    N --> E[Edition Guard: EDITION=hospital / solo]
    E --> P[Portals: /admin, /doctor, /patient]
    E --> A[REST API Routes + Zod Validation]
    A --> R[RBAC + Rate Limit + CSRF Guards]
    R --> C[Crypto Layer: scrypt / AES-256-GCM / HMAC]
    R --> AU[Append-Only Audit Logger]
    C --> DB[(Prisma DB: SQLite / PostgreSQL)]
    AU --> DB
```

### Security & Privacy Controls
1. **Authentication, Sessions & CSRF** — Memory-hard `scrypt` password hashing (`N=16384`), revocable SHA-256 hashed DB sessions in `HttpOnly` / `SameSite=Lax` cookies, per-IP rate limiting, 5-attempt account lockout, and Same-Origin + `x-csrf-token` validation on mutations.
2. **Field-Level PII Encryption (AES-256-GCM)** — `nic`, `phone`, `address`, and `dob` encrypted at rest with random 96-bit IVs and auth tags (`v1:<iv>:<tag>:<ciphertext>`), plus keyed HMAC-SHA256 blind indexes for uniqueness lookups.
3. **Strict RBAC & Least Privilege** — Role-isolated routes and masked list views.
4. **Append-Only Audit Logging** — Logs auth events, denied accesses, PII reads, mutations, and erasures with stripped secrets and truncated IP prefixes (`/24` / `/48`).
5. **Hardened HTTP Headers** — CSP, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, COOP, CORP, and HSTS.

### Security Status & Known Limitations
- **Pending — Password reset / forgot password:** Not yet implemented.
- **Pending — Email verification:** Not yet implemented.
- **Single-instance rate limiting:** `src/lib/rate-limit.ts` stores counters in memory (`Map`), so limits apply per server instance only. Multi-instance production deployments should replace it with a shared atomic store (e.g., Redis / Upstash).
- **Application-level audit immutability:** `AuditLog` is append-only in application code (`logAudit()` only calls `create()`), not yet enforced at the database layer. In production PostgreSQL, revoke `UPDATE` and `DELETE` on `"AuditLog"` for the application role or enforce immutability with a database trigger.

---

## Deploying Each Edition

### Hospital Edition (`EDITION=hospital`)
```bash
cp .env.example .env
# Set EDITION="hospital", DATABASE_URL (PostgreSQL recommended), COOKIE_SECURE="true",
# and random 64-char hex ENCRYPTION_KEY, BLIND_INDEX_KEY, SESSION_SECRET.
npm install
npm run db:push
npm run build
npm run start
```
For local development demo accounts only (refused when `NODE_ENV=production`), set `SEED_ADMIN_PASSWORD`, `SEED_DOCTOR_PASSWORD`, and `SEED_PATIENT_PASSWORD` in `.env` and run `npm run db:seed`.

### Solo Clinic Edition (`EDITION=solo`)
```bash
cp .env.example .env
# Set EDITION="solo", CLINIC_NAME, CLINIC_HOURS, DATABASE_URL, COOKIE_SECURE="true",
# random 64-char hex encryption/session keys, and:
#   SOLO_DOCTOR_NAME, SOLO_DOCTOR_EMAIL, SOLO_DOCTOR_PASSWORD
#   (optional: SOLO_DOCTOR_NIC, SOLO_DOCTOR_PHONE)
npm install
npm run db:push
npm run db:seed    # Creates ONLY the single doctor account (no defaults)
npm run build
npm run start
```

---

## Production Database (PostgreSQL)
Change `provider = "sqlite"` to `provider = "postgresql"` in `prisma/schema.prisma`, set `DATABASE_URL` and `COOKIE_SECURE="true"`, configure strong random keys, and run `prisma db push` (or `prisma migrate deploy`).

---

## License
MIT License — Maintained by **XD Studio**. See [LICENSE](LICENSE).
