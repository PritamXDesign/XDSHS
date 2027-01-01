/**
 * Masks PII values for least-privilege display in tables and overview screens.
 */
export function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!local || !domain) return "***";
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

export function maskNic(nic: string | null | undefined): string {
  if (!nic) return "—";
  if (nic.length <= 4) return "****";
  return `${"*".repeat(Math.max(4, nic.length - 4))}${nic.slice(-4)}`;
}

export function maskPhone(phone: string | null | undefined): string {
  if (!phone) return "—";
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 4) return "****";
  return `***-***-${digits.slice(-4)}`;
}

export function maskAddress(address: string | null | undefined): string {
  if (!address) return "—";
  const parts = address.split(",");
  if (parts.length >= 2) {
    return `***, ${parts[parts.length - 1]?.trim()}`;
  }
  return "Protected (on file)";
}
