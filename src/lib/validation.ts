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
  nic: z.string().trim().min(4, "National ID is required.").max(32),
  phone: z.string().trim().min(7, "Phone number is required.").max(24),
  address: z.string().trim().min(4, "Address is required.").max(255),
  dob: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format."),
});

export const createDoctorSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  fullName: z.string().trim().min(2).max(120),
  specialtyId: z.coerce.number().int().min(1).max(56),
  nic: z.string().trim().min(4).max(32),
  phone: z.string().trim().min(7).max(24),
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
});

export const createScheduleSchema = z.object({
  doctorId: z.string().cuid().optional(), // Admin passes doctorId; Doctor uses own profile
  title: z.string().trim().min(3).max(120),
  scheduledAt: z.string().min(1),
  maxPatients: z.coerce.number().int().min(1).max(100),
});

export const bookAppointmentSchema = z.object({
  scheduleId: z.string().cuid(),
});
