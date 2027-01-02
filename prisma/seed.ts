import "node:crypto";
import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../src/lib/password";
import { encryptPii, computeBlindIndex } from "../src/lib/crypto";
import { passwordSchema } from "../src/lib/validation";
import { getStarterTreatments } from "../src/lib/treatments";

const prisma = new PrismaClient();

// 56 medical specialties dataset for XDSHS.
const SPECIALTIES: Array<{ id: number; name: string }> = [
  { id: 1, name: "Accident and emergency medicine" },
  { id: 2, name: "Allergology" },
  { id: 3, name: "Anaesthetics" },
  { id: 4, name: "Biological hematology" },
  { id: 5, name: "Cardiology" },
  { id: 6, name: "Child psychiatry" },
  { id: 7, name: "Clinical biology" },
  { id: 8, name: "Clinical chemistry" },
  { id: 9, name: "Clinical neurophysiology" },
  { id: 10, name: "Clinical radiology" },
  { id: 11, name: "Dental, oral and maxillo-facial surgery" },
  { id: 12, name: "Dermato-venerology" },
  { id: 13, name: "Dermatology" },
  { id: 14, name: "Endocrinology" },
  { id: 15, name: "Gastro-enterologic surgery" },
  { id: 16, name: "Gastroenterology" },
  { id: 17, name: "General hematology" },
  { id: 18, name: "General Practice" },
  { id: 19, name: "General surgery" },
  { id: 20, name: "Geriatrics" },
  { id: 21, name: "Immunology" },
  { id: 22, name: "Infectious diseases" },
  { id: 23, name: "Internal medicine" },
  { id: 24, name: "Laboratory medicine" },
  { id: 25, name: "Maxillo-facial surgery" },
  { id: 26, name: "Microbiology" },
  { id: 27, name: "Nephrology" },
  { id: 28, name: "Neuro-psychiatry" },
  { id: 29, name: "Neurology" },
  { id: 30, name: "Neurosurgery" },
  { id: 31, name: "Nuclear medicine" },
  { id: 32, name: "Obstetrics and gynecology" },
  { id: 33, name: "Occupational medicine" },
  { id: 34, name: "Ophthalmology" },
  { id: 35, name: "Orthopaedics" },
  { id: 36, name: "Otorhinolaryngology" },
  { id: 37, name: "Paediatric surgery" },
  { id: 38, name: "Paediatrics" },
  { id: 39, name: "Pathology" },
  { id: 40, name: "Pharmacology" },
  { id: 41, name: "Physical medicine and rehabilitation" },
  { id: 42, name: "Plastic surgery" },
  { id: 43, name: "Podiatric Medicine" },
  { id: 44, name: "Podiatric Surgery" },
  { id: 45, name: "Psychiatry" },
  { id: 46, name: "Public health and Preventive Medicine" },
  { id: 47, name: "Radiology" },
  { id: 48, name: "Radiotherapy" },
  { id: 49, name: "Respiratory medicine" },
  { id: 50, name: "Rheumatology" },
  { id: 51, name: "Stomatology" },
  { id: 52, name: "Thoracic surgery" },
  { id: 53, name: "Tropical medicine" },
  { id: 54, name: "Urology" },
  { id: 55, name: "Vascular surgery" },
  { id: 56, name: "Venereology" },
];

async function main() {
  for (const s of SPECIALTIES) {
    await prisma.specialty.upsert({
      where: { id: s.id },
      update: { name: s.name },
      create: s,
    });
  }

  // Seed starter treatments ONLY once on initial setup when CLINIC_TYPE is set.
  // After first setup, the clinic owns and manages its treatment list via settings.
  const starterTreatments = getStarterTreatments(process.env.CLINIC_TYPE);
  if (starterTreatments.length > 0) {
    const existingTreatments = await prisma.treatment.count();
    if (existingTreatments === 0) {
      await prisma.treatment.createMany({
        data: starterTreatments.map((t, index) => ({
          name: t.name,
          startingPrice: t.startingPrice,
          priceLabel: t.priceLabel || null,
          sortOrder: index,
          isActive: true,
        })),
      });
      console.log(`Seeded ${starterTreatments.length} starter treatments for CLINIC_TYPE=${process.env.CLINIC_TYPE}.`);
    }
  }

  const edition = process.env.EDITION?.trim().toLowerCase() === "solo" ? "solo" : "hospital";

  if (edition === "solo") {
    const email = process.env.SOLO_DOCTOR_EMAIL?.trim().toLowerCase();
    const password = process.env.SOLO_DOCTOR_PASSWORD;
    const fullName = process.env.SOLO_DOCTOR_NAME?.trim();
    const nic = process.env.SOLO_DOCTOR_NIC?.trim();
    const phone = process.env.SOLO_DOCTOR_PHONE?.trim();

    if (!email || !password || !fullName) {
      console.log(
        "Solo mode: skipping doctor creation. Set SOLO_DOCTOR_EMAIL, SOLO_DOCTOR_PASSWORD, and SOLO_DOCTOR_NAME (no defaults exist)."
      );
      return;
    }

    const existingDoctor = await prisma.doctorProfile.findFirst({
      orderBy: { createdAt: "asc" },
      include: { user: true },
    });
    const existingByEmail = await prisma.user.findUnique({ where: { email } });

    // Opt-in one-time recovery: set FORCE_RESET_SOLO_DOCTOR="true" in env to sync
    // the single doctor's email & password from SOLO_DOCTOR_* env vars.
    if (existingDoctor && process.env.FORCE_RESET_SOLO_DOCTOR === "true") {
      passwordSchema.parse(password);
      // Compute scrypt hash BEFORE opening the DB transaction to avoid P2028 timeouts.
      const newPasswordHash = await hashPassword(password);
      await prisma.$transaction([
        prisma.user.update({
          where: { id: existingDoctor.userId },
          data: {
            email,
            passwordHash: newPasswordHash,
            isActive: true,
            mustChangePassword: false,
            failedLoginAttempts: 0,
            lockedUntil: null,
          },
        }),
        prisma.session.deleteMany({ where: { userId: existingDoctor.userId } }),
        prisma.auditLog.create({
          data: {
            actorRole: "SYSTEM",
            action: "SOLO_DOCTOR_ENV_RESET",
            resourceType: "USER",
            resourceId: existingDoctor.userId,
            outcome: "SUCCESS",
          },
        }),
      ]);
      console.log("Solo mode: reset single doctor email/password from env (remove FORCE_RESET_SOLO_DOCTOR after login).");
      return;
    }

    if (existingDoctor || existingByEmail) {
      console.log("Solo mode: doctor account already exists; skipping (no data overwritten).");
      return;
    }

    passwordSchema.parse(password);

    await prisma.user.create({
      data: {
        email,
        passwordHash: await hashPassword(password),
        role: "DOCTOR",
        doctorProfile: {
          create: {
            fullName,
            specialtyId: 18, // General Practice default FK (hidden in solo UI)
            nicEncrypted: nic ? encryptPii(nic) : null,
            nicBlindIndex: nic ? computeBlindIndex(nic) : null,
            phoneEncrypted: phone ? encryptPii(phone) : null,
          },
        },
      },
    });

    console.log(`Solo edition seed completed for doctor: ${email}`);
    return;
  }

  // First-admin bootstrap (hospital edition): creates ONLY if no ADMIN exists.
  const firstAdminName = process.env.ADMIN_NAME?.trim();
  const firstAdminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const firstAdminPassword = process.env.ADMIN_PASSWORD;

  const existingAdminCount = await prisma.user.count({ where: { role: "ADMIN" } });
  if (existingAdminCount === 0 && firstAdminName && firstAdminEmail && firstAdminPassword) {
    passwordSchema.parse(firstAdminPassword);
    await prisma.user.create({
      data: {
        email: firstAdminEmail,
        passwordHash: await hashPassword(firstAdminPassword),
        role: "ADMIN",
      },
    });
    console.log(`Created initial admin account for ${firstAdminName} (${firstAdminEmail}).`);
  } else if (existingAdminCount === 0 && process.env.NODE_ENV === "production") {
    console.log(
      "No ADMIN exists. Set ADMIN_NAME, ADMIN_EMAIL, and ADMIN_PASSWORD (strong password, no defaults) to create the first admin."
    );
  }

  // Never create demo accounts in production.
  if (process.env.NODE_ENV === "production") {
    console.log("Skipping demo accounts (NODE_ENV=production).");
    return;
  }

  // Require explicit strong passwords from environment variables (no defaults).
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;
  const doctorPassword = process.env.SEED_DOCTOR_PASSWORD;
  const patientPassword = process.env.SEED_PATIENT_PASSWORD;

  if (!adminPassword || !doctorPassword || !patientPassword) {
    console.log(
      "Skipping demo account creation: set SEED_ADMIN_PASSWORD, SEED_DOCTOR_PASSWORD, and SEED_PATIENT_PASSWORD in your local environment."
    );
    return;
  }

  passwordSchema.parse(adminPassword);
  passwordSchema.parse(doctorPassword);
  passwordSchema.parse(patientPassword);

  const admin = await prisma.user.upsert({
    where: { email: "admin@xdshs.local" },
    update: {},
    create: {
      email: "admin@xdshs.local",
      passwordHash: await hashPassword(adminPassword),
      role: "ADMIN",
    },
  });

  const doctorUser = await prisma.user.upsert({
    where: { email: "doctor@xdshs.local" },
    update: {},
    create: {
      email: "doctor@xdshs.local",
      passwordHash: await hashPassword(doctorPassword),
      role: "DOCTOR",
      doctorProfile: {
        create: {
          fullName: "Dr. Elena Carter",
          specialtyId: 5, // Cardiology
          nicEncrypted: encryptPii("DOC-1988-0042"),
          nicBlindIndex: computeBlindIndex("DOC-1988-0042"),
          phoneEncrypted: encryptPii("+1-555-0142"),
        },
      },
    },
    include: { doctorProfile: true },
  });

  const patientUser = await prisma.user.upsert({
    where: { email: "patient@xdshs.local" },
    update: {},
    create: {
      email: "patient@xdshs.local",
      passwordHash: await hashPassword(patientPassword),
      role: "PATIENT",
      patientProfile: {
        create: {
          fullName: "Alex Rivera",
          nicEncrypted: encryptPii("PAT-2000-0101"),
          nicBlindIndex: computeBlindIndex("PAT-2000-0101"),
          phoneEncrypted: encryptPii("+1-555-0199"),
          addressEncrypted: encryptPii("42 Harborview Ave, Suite 3B"),
          dobEncrypted: encryptPii("2000-01-01"),
        },
      },
    },
    include: { patientProfile: true },
  });

  const doctor2User = await prisma.user.upsert({
    where: { email: "neuro@xdshs.local" },
    update: {},
    create: {
      email: "neuro@xdshs.local",
      passwordHash: await hashPassword(doctorPassword),
      role: "DOCTOR",
      doctorProfile: {
        create: {
          fullName: "Dr. Marcus Lin",
          specialtyId: 29, // Neurology
          nicEncrypted: encryptPii("DOC-1985-0077"),
          nicBlindIndex: computeBlindIndex("DOC-1985-0077"),
          phoneEncrypted: encryptPii("+1-555-0177"),
        },
      },
    },
    include: { doctorProfile: true },
  });

  if (doctorUser.doctorProfile && patientUser.patientProfile) {
    const existingSchedules = await prisma.schedule.count({
      where: { doctorId: doctorUser.doctorProfile.id },
    });

    if (existingSchedules === 0) {
      const nextWeek = new Date();
      nextWeek.setDate(nextWeek.getDate() + 3);
      nextWeek.setHours(10, 0, 0, 0);

      const later = new Date();
      later.setDate(later.getDate() + 7);
      later.setHours(14, 30, 0, 0);

      const s1 = await prisma.schedule.create({
        data: {
          doctorId: doctorUser.doctorProfile.id,
          title: "Cardiology Morning Clinic",
          scheduledAt: nextWeek,
          maxPatients: 15,
          status: "OPEN",
        },
      });

      await prisma.schedule.create({
        data: {
          doctorId: doctorUser.doctorProfile.id,
          title: "Heart Health Follow-up",
          scheduledAt: later,
          maxPatients: 10,
          status: "OPEN",
        },
      });

      if (doctor2User.doctorProfile) {
        const neuroDate = new Date();
        neuroDate.setDate(neuroDate.getDate() + 5);
        neuroDate.setHours(11, 0, 0, 0);
        await prisma.schedule.create({
          data: {
            doctorId: doctor2User.doctorProfile.id,
            title: "Neurology Consultation Block",
            scheduledAt: neuroDate,
            maxPatients: 12,
            status: "OPEN",
          },
        });
      }

      await prisma.appointment.upsert({
        where: {
          patientId_scheduleId: {
            patientId: patientUser.patientProfile.id,
            scheduleId: s1.id,
          },
        },
        update: {},
        create: {
          patientId: patientUser.patientProfile.id,
          scheduleId: s1.id,
          queueNumber: 1,
          status: "BOOKED",
        },
      });
    }
  }

  await prisma.auditLog.create({
    data: {
      actorUserId: admin.id,
      actorRole: "ADMIN",
      action: "SYSTEM_SEED",
      resourceType: "DATABASE",
      outcome: "SUCCESS",
      metadataJson: JSON.stringify({ specialties: SPECIALTIES.length }),
    },
  });

  console.log("Seed completed.");
  console.log("  Admin:   admin@xdshs.local");
  console.log("  Doctor:  doctor@xdshs.local");
  console.log("  Patient: patient@xdshs.local");
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
