import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/auth";
import { isSoloEdition } from "@/lib/edition";
import { decryptPii } from "@/lib/crypto";
import { logAudit, truncateIp } from "@/lib/audit";
import { formatDate } from "@/lib/date";

export const dynamic = "force-dynamic";

function csvCell(val: unknown): string {
  const s = val === null || val === undefined ? "" : String(val);
  // Prevent CSV formula injection
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

function toCsv(headers: string[], rows: unknown[][]): string {
  return [
    headers.map(csvCell).join(","),
    ...rows.map((r) => r.map(csvCell).join(",")),
  ].join("\n");
}

export async function GET(req: Request) {
  const solo = isSoloEdition();
  const allowed = solo ? (["DOCTOR"] as const) : (["ADMIN"] as const);
  const { session, error } = await requireApiRole(req, [...allowed]);
  if (error) return error;

  const { searchParams } = new URL(req.url);
  const dataset = searchParams.get("dataset") ?? "patients";

  if (dataset === "prescriptions" && !solo) {
    return NextResponse.json(
      { error: "Prescriptions export is restricted to doctors." },
      { status: 403 }
    );
  }

  let filename = `xdshs-${dataset}.csv`;
  let csv = "";

  if (dataset === "patients") {
    const patients = await prisma.patientProfile.findMany({
      orderBy: { createdAt: "desc" },
      take: 5000,
    });
    csv = toCsv(
      ["ID", "Full Name", "Phone", "Consent Accepted", "Created"],
      patients.map((p) => [
        p.id,
        p.fullName,
        solo ? decryptPii(p.phoneEncrypted) ?? "" : "Masked (Admin)",
        p.consentAcceptedAt ? formatDate(p.consentAcceptedAt) : "",
        formatDate(p.createdAt),
      ])
    );
  } else if (dataset === "appointments") {
    const appointments = await prisma.appointment.findMany({
      orderBy: { createdAt: "desc" },
      take: 5000,
      include: {
        patient: { select: { fullName: true } },
        schedule: { select: { title: true, scheduledAt: true, doctor: { select: { fullName: true } } } },
      },
    });
    csv = toCsv(
      ["ID", "Token", "Patient", "Doctor", "Session", "Date", "Source", "Status", "Treatment", "Treatment Price"],
      appointments.map((a) => [
        a.id,
        a.queueNumber,
        a.patient.fullName,
        a.schedule.doctor.fullName,
        a.schedule.title,
        formatDate(a.schedule.scheduledAt),
        a.source,
        a.status,
        a.treatmentName ?? "",
        a.treatmentPrice ?? "",
      ])
    );
  } else if (dataset === "bills") {
    const bills = await prisma.bill.findMany({
      orderBy: { createdAt: "desc" },
      take: 5000,
      include: {
        patient: { select: { fullName: true } },
        doctor: { select: { fullName: true } },
      },
    });
    csv = toCsv(
      ["ID", "Date", "Patient", "Doctor", "Treatment", "Consultation Fee", "Procedure Charges", "Discount", "Total", "Original Total", "Paid", "Balance", "Mode", "Status", "Edit Reason", "Last Edited By"],
      bills.map((b) => [
        b.id,
        formatDate(b.createdAt),
        b.patient.fullName,
        b.doctor.fullName,
        b.treatmentName ?? "",
        b.consultationFee,
        b.procedureCharges,
        b.discount,
        b.totalAmount,
        b.originalTotalAmount ?? "",
        b.paidAmount,
        b.balanceAmount,
        b.paymentMode ?? "",
        b.status,
        b.editReason ?? "",
        b.lastEditedByName ?? "",
      ])
    );
  } else if (dataset === "prescriptions") {
    const rxs = await prisma.prescription.findMany({
      orderBy: { createdAt: "desc" },
      take: 5000,
      include: {
        patient: { select: { fullName: true } },
        doctor: { select: { fullName: true } },
      },
    });
    csv = toCsv(
      ["ID", "Date", "Patient", "Doctor", "Diagnosis", "Notes", "Medicines JSON", "Follow-up Date"],
      rxs.map((r) => [
        r.id,
        formatDate(r.createdAt),
        r.patient.fullName,
        r.doctor.fullName,
        decryptPii(r.diagnosisEncrypted) ?? "",
        decryptPii(r.notesEncrypted) ?? "",
        r.itemsJson,
        r.followUpDate ? formatDate(r.followUpDate) : "",
      ])
    );
  } else {
    return NextResponse.json({ error: "Invalid export dataset." }, { status: 400 });
  }

  await logAudit({
    actorUserId: session.userId,
    actorRole: session.role,
    action: "DATA_EXPORTED",
    resourceType: dataset.toUpperCase(),
    outcome: "SUCCESS",
    ipPrefix: truncateIp(req.headers.get("x-forwarded-for") ?? req.headers.get("x-real-ip")),
  });

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
