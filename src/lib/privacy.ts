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
  if (!nic || nic.trim().length === 0) return "—";
  const compact = nic.replace(/\s+/g, "").replace(/-/g, "");
  if (compact.length <= 4) return "XXXX";
  return `XXXX-XXXX-${compact.slice(-4)}`;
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
