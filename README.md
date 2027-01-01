# Smart Health Solution

**Clinic and hospital management, one system.**

A privacy-first, touchscreen-friendly clinic and hospital management platform (**Smart Health Solution / XDSHS**) maintained by **XD Studio**. Built with **Next.js 14 (App Router, TypeScript)**, **Prisma**, **SQLite** (PostgreSQL-ready), **Tailwind CSS**, and **Zod**.

- **Brand / Maintainer:** XD Studio
- **Short Name:** XDSHS
- **Repository:** https://github.com/PritamXDesign/XDSHS

---

## Architecture Overview

```mermaid
flowchart LR
    U[Browser / Touch Kiosk] -->|HTTPS + HttpOnly Cookie + x-csrf-token| N[Next.js App Router]
    N --> P[Role Portals: /admin, /doctor, /patient]
    N --> A[REST API Routes + Zod Validation]
    A --> R[RBAC + Rate Limit + CSRF Guards]
    R --> C[Crypto Layer: scrypt / AES-256-GCM / HMAC]
    R --> AU[Append-Only Audit Logger]
    C --> DB[(Prisma DB: SQLite / PostgreSQL)]
    AU --> DB
```

### Features
- **Admin Portal (`/admin`)** — Manage doctors, medical specialties, clinic sessions, appointments, masked patient records, and append-only audit logs.
- **Doctor Portal (`/doctor`)** — Publish/remove own sessions, manage own appointments, and view only assigned patients with masked PII.
- **Patient Portal (`/patient`)** — Browse open sessions, book atomically (prevents double-booking & over-capacity), edit encrypted profile, and permanently erase account data.
- **Touchscreen & Responsive UI** — Minimum 44px touch targets, horizontally scrollable tab bars, mobile card layouts for all tables, safe-area support, and zero horizontal overflow from phones to desktops.

### Security & Privacy Controls
1. **Authentication, Sessions & CSRF** — Memory-hard `scrypt` password hashing (`N=16384`), revocable SHA-256 hashed DB sessions in `HttpOnly` / `SameSite=Lax` cookies, per-IP rate limiting, 5-attempt account lockout, and Same-Origin + `x-csrf-token` validation on mutations.
2. **Field-Level PII Encryption (AES-256-GCM)** — `nic`, `phone`, `address`, and `dob` encrypted at rest with random 96-bit IVs and auth tags (`v1:<iv>:<tag>:<ciphertext>`), plus keyed HMAC-SHA256 blind indexes for uniqueness lookups.
3. **Strict RBAC & Least Privilege** — Role-isolated routes and masked list views.
4. **Append-Only Audit Logging** — Logs auth events, denied accesses, PII reads, mutations, and erasures with stripped secrets and truncated IP prefixes (`/24` / `/48`).
5. **Hardened HTTP Headers** — CSP, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, COOP, CORP, and HSTS.

---

## Security Status & Known Limitations

- **Pending — Password reset / forgot password:** Not yet implemented.
- **Pending — Email verification:** Not yet implemented.
- **Single-instance rate limiting:** `src/lib/rate-limit.ts` stores counters in memory (`Map`), so limits apply per server instance only. Multi-instance production deployments should replace it with a shared atomic store (e.g., Redis / Upstash).
- **Application-level audit immutability:** `AuditLog` is append-only in application code (`logAudit()` only calls `create()`), not yet enforced at the database layer. In production PostgreSQL, revoke `UPDATE` and `DELETE` on `"AuditLog"` for the application role or enforce immutability with a database trigger.

---

## Installation & Local Usage

```bash
npm install
cp .env.example .env
# Generate 64-char hex values for ENCRYPTION_KEY, BLIND_INDEX_KEY, and SESSION_SECRET:
# node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
# Optionally set SEED_ADMIN_PASSWORD, SEED_DOCTOR_PASSWORD, and SEED_PATIENT_PASSWORD
# (10+ chars, upper, lower, number, symbol) for local development demo accounts only.
npm run db:push
npm run db:seed
npm run dev
```

Open `http://localhost:3000`.

### Local Development Seeding
- `npm run db:seed` always populates the 56 medical specialties.
- Demo accounts (`admin@xdshs.local`, `doctor@xdshs.local`, `neuro@xdshs.local`, `patient@xdshs.local`) are **never** created when `NODE_ENV=production`.
- In local development, demo accounts are only created when `SEED_ADMIN_PASSWORD`, `SEED_DOCTOR_PASSWORD`, and `SEED_PATIENT_PASSWORD` are explicitly provided in the environment—no default passwords exist in the repository.

---

## Production (PostgreSQL)
Change `provider = "sqlite"` to `provider = "postgresql"` in `prisma/schema.prisma`, set `DATABASE_URL` and `COOKIE_SECURE="true"`, configure strong random keys, and run `prisma db push` (or `prisma migrate deploy`).

---

## License
MIT License — Maintained by **XD Studio**. See [LICENSE](LICENSE).
