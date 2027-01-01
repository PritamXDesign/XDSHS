/**
 * WhatsApp message & wa.me link generator.
 * Pure client/server formatting only — never sends messages automatically
 * and requires zero API keys.
 */
export function buildWhatsAppLink(phone: string | null | undefined, message: string): string {
  const digits = (phone ?? "").replace(/\D/g, "");
  const encoded = encodeURIComponent(message);
  return digits ? `https://wa.me/${digits}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export function formatBookingConfirmation(params: {
  clinicName: string;
  patientName: string;
  dateTime: string;
  tokenNumber: number;
}): string {
  return `Hello ${params.patientName}, your appointment at ${params.clinicName} is confirmed for ${params.dateTime}. Token #${params.tokenNumber}. — Smart Health Solution (XD Studio)`;
}

export function formatTokenMessage(params: {
  clinicName: string;
  patientName: string;
  tokenNumber: number;
  sessionTitle: string;
}): string {
  return `Hello ${params.patientName}, your token number at ${params.clinicName} (${params.sessionTitle}) is #${params.tokenNumber}. Please wait for your turn.`;
}

export function formatPrescriptionReadyMessage(params: {
  clinicName: string;
  patientName: string;
  date: string;
}): string {
  return `Hello ${params.patientName}, your prescription from your visit at ${params.clinicName} on ${params.date} is ready in your patient portal.`;
}

export function formatFollowUpMessage(params: {
  clinicName: string;
  patientName: string;
  dueDate: string;
}): string {
  return `Hello ${params.patientName}, this is a gentle reminder for your follow-up visit at ${params.clinicName} scheduled on ${params.dueDate}.`;
}
