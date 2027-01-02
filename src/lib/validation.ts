import { z } from "zod";

export const passwordSchema = z
  .string()
  .min(10, "Password must be at least 10 characters.")
  .max(128, "Password is too long.")
  .regex(/[A-Z]/, "Password must include an uppercase letter.")
  .regex(/[a-z]/, "Password must include a lowercase letter.")
  .regex(/[0-9]/, "Password must include a number.")
  .regex(/[^A-Za-z0-9]/, "Password must include a symbol.");

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email("Enter a valid email address.")
  .max(255);

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Password is required.").max(128),
});

export const signupSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  fullName: z.string().trim().min(2, "Full name is required.").max(120),
  nic: z.string().trim().min(4, "Aadhaar No. must be at least 4 characters.").max(32).optional().or(z.literal("")),
  phone: z.string().trim().min(7, "Phone number is required.").max(24),
  address: z.string().trim().min(4, "Address is required.").max(255),
  dob: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format."),
  consentAccepted: z.boolean().optional(),
});

export const createDoctorSchema = z.object({
  email: emailSchema,
  password: passwordSchema.optional(),
  fullName: z.string().trim().min(2).max(120),
  specialtyId: z.coerce.number().int().min(1).max(56),
  nic: z.string().trim().min(4).max(32).optional().or(z.literal("")),
  phone: z.string().trim().min(7).max(24).optional().or(z.literal("")),
  consultationFee: z.coerce.number().min(0).max(1000000).optional().default(0),
});

export const staffStatusActionSchema = z.object({
  action: z.enum(["DEACTIVATE", "REACTIVATE"]),
});

export const updateDoctorProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  specialtyId: z.coerce.number().int().min(1).max(56).optional(),
  phone: z.string().trim().min(7).max(24).optional(),
  nic: z.string().trim().min(4).max(32).optional(),
});

export const updatePatientProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(7).max(24),
  address: z.string().trim().min(4).max(255),
  dob: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format."),
  consentAccepted: z.boolean().optional(),
});

export const createScheduleSchema = z.object({
  doctorId: z.string().cuid().optional(), // Admin passes doctorId; Doctor uses own profile
  title: z.string().trim().min(3).max(120),
  scheduledAt: z.string().min(1),
  maxPatients: z.coerce.number().int().min(1).max(100),
});

export const bookAppointmentSchema = z.object({
  scheduleId: z.string().cuid(),
  treatmentId: z.string().max(64).optional().nullable(),
  treatmentName: z.string().trim().max(120).optional().nullable(),
});

export const appointmentStatusSchema = z.object({
  status: z
    .enum(["UNCONFIRMED", "BOOKED", "ARRIVED", "IN_CONSULTATION", "DONE", "NO_SHOW", "CANCELLED"])
    .optional(),
  paymentStatus: z.enum(["UNPAID", "PARTIAL", "PAID"]).optional(),
});

export const walkinSchema = z.object({
  scheduleId: z.string().cuid(),
  phone: z.string().trim().min(7, "Phone number is required.").max(24),
  fullName: z.string().trim().min(2, "Patient name is required.").max(120),
  dob: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")),
  nic: z.string().trim().min(4, "Aadhaar No. must be at least 4 characters.").max(32).optional().or(z.literal("")),
  treatmentId: z.string().max(64).optional().nullable(),
  treatmentName: z.string().trim().max(120).optional().nullable(),
});

export const medicineItemSchema = z.object({
  name: z.string().trim().min(1).max(120),
  dose: z.string().trim().min(1).max(60),
  frequency: z.string().trim().min(1).max(60),
  duration: z.string().trim().min(1).max(60),
  instructions: z.string().trim().max(200).optional().default(""),
});

export const createPrescriptionSchema = z.object({
  appointmentId: z.string().cuid(),
  diagnosis: z.string().trim().min(1, "Diagnosis is required.").max(1000),
  notes: z.string().trim().max(2000).optional().default(""),
  items: z.array(medicineItemSchema).min(1, "Add at least one medicine.").max(30),
  followUpDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")),
});

export const createTemplateSchema = z.object({
  name: z.string().trim().min(2).max(100),
  items: z.array(medicineItemSchema).min(1).max(30),
  notes: z.string().trim().max(500).optional().default(""),
  isFavorite: z.boolean().optional().default(false),
});

export const createBillSchema = z.object({
  appointmentId: z.string().cuid(),
  consultationFee: z.coerce.number().min(0).max(1000000),
  procedureCharges: z.coerce.number().min(0).max(1000000).default(0),
  treatmentName: z.string().trim().max(120).optional().nullable(),
  treatmentPrice: z.coerce.number().min(0).max(1000000).optional().nullable(),
  discount: z.coerce.number().min(0).max(1000000).default(0),
  paidAmount: z.coerce.number().min(0).max(1000000).default(0),
  paymentMode: z.enum(["CASH", "UPI", "CARD", "ONLINE"]).optional().nullable(),
  paymentReference: z.string().trim().max(120).optional().nullable(),
});

export const treatmentSchema = z.object({
  name: z.string().trim().min(2, "Treatment name is required.").max(120),
  priceLabel: z.string().trim().max(60).optional().or(z.literal("")),
  startingPrice: z.coerce.number().min(0).max(10000000).optional().default(0),
  isActive: z.boolean().optional().default(true),
});

export const updateTreatmentSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  priceLabel: z.string().trim().max(60).optional().nullable(),
  startingPrice: z.coerce.number().min(0).max(10000000).optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.coerce.number().int().min(0).optional(),
});

export const reorderTreatmentsSchema = z.object({
  orderedIds: z.array(z.string().cuid()).min(1).max(200),
});

export const doctorTreatmentsSchema = z.object({
  treatmentIds: z.array(z.string().cuid()).max(200),
});

export function normalizeIndianMobile(raw: string): string | null {
  const trimmed = raw.trim();
  return /^[6-9]\d{9}$/.test(trimmed) ? trimmed : null;
}

export function stripHtmlAndScripts(raw: string): string {
  return raw
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]+>/g, "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim();
}

export const publicLeadSchema = z
  .object({
    name: z
      .string()
      .trim()
      .regex(/^[A-Za-z][A-Za-z\s]{1,119}$/),
    phone: z
      .string()
      .trim()
      .regex(/^[6-9]\d{9}$/),
    treatment: z.string().trim().max(80).optional().or(z.literal("")),
    message: z.string().trim().max(500).optional().or(z.literal("")),
    age: z.union([z.string().max(16), z.number()]).optional(),
    email: z.string().trim().max(255).optional().or(z.literal("")),
    visitType: z.string().trim().max(64).optional().or(z.literal("")),
    preferredDateTime: z.string().trim().max(64).optional().or(z.literal("")),
    preferredDate: z.string().trim().max(64).optional().or(z.literal("")),
    preferredTime: z.string().trim().max(64).optional().or(z.literal("")),
    sourceUrl: z.string().trim().max(300).optional().or(z.literal("")),
    honeypot: z.string().max(200).optional(),
    website: z.string().max(200).optional(),
  })
  .passthrough();

export const updateBillSchema = z.object({
  consultationFee: z.coerce.number().min(0).max(1000000).optional(),
  procedureCharges: z.coerce.number().min(0).max(1000000).optional(),
  discount: z.coerce.number().min(0).max(1000000).optional(),
  paidAmount: z.coerce.number().min(0).max(1000000).optional(),
  paymentMode: z.enum(["CASH", "UPI", "CARD", "ONLINE"]).optional().nullable(),
  paymentReference: z.string().trim().max(120).optional().nullable(),
  action: z.enum(["UPDATE", "CANCEL"]).optional().default("UPDATE"),
  reason: z.string().trim().min(3, "Please provide a reason for editing the bill.").max(240).optional(),
  cancelReason: z.string().trim().max(240).optional(),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required.").max(128),
    newPassword: passwordSchema,
    confirmPassword: z.string().min(1, "Please confirm your new password.").max(128),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "New password and confirmation do not match.",
    path: ["confirmPassword"],
  });

export const resetPasswordSchema = z.object({
  temporaryPassword: passwordSchema.optional(),
});

export const createReceptionistSchema = z.object({
  email: emailSchema,
  fullName: z.string().trim().min(2, "Full name is required.").max(120),
  phone: z.string().trim().min(7).max(24).optional().or(z.literal("")),
  temporaryPassword: passwordSchema.optional(),
});

export const changeEmailSchema = z.object({
  newEmail: emailSchema,
  currentPassword: z.string().min(1, "Current password is required.").max(128),
});
