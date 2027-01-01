import { prisma } from "./prisma";
import type { Role } from "./auth";

export type AuditOutcome = "SUCCESS" | "DENIED" | "ERROR";

interface AuditEntry {
  actorUserId?: string | null;
  actorRole?: Role | string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  outcome: AuditOutcome;
  metadata?: Record<string, string | number | boolean | null>;
  ipPrefix?: string | null;
}

const FORBIDDEN_METADATA_KEYS = new Set([
  "password",
  "passwordHash",
  "nic",
  "phone",
  "address",
  "dob",
  "email",
  "token",
  "csrfToken",
  "cookie",
]);

function sanitizeMetadata(
  metadata?: Record<string, string | number | boolean | null>
): string | null {
  if (!metadata) return null;
  const clean: Record<string, string | number | boolean | null> = {};
  for (const [key, value] of Object.entries(metadata)) {
    if (FORBIDDEN_METADATA_KEYS.has(key.toLowerCase()) || FORBIDDEN_METADATA_KEYS.has(key)) {
      continue;
    }
    clean[key] = typeof value === "string" ? value.slice(0, 120) : value;
  }
  return Object.keys(clean).length > 0 ? JSON.stringify(clean) : null;
}

/**
 * Truncates an IP address to preserve privacy while keeping network-level
 * anomaly visibility (IPv4 /24, IPv6 /48).
 */
export function truncateIp(rawIp: string | null | undefined): string | null {
  if (!rawIp) return null;
  const ip = rawIp.split(",")[0]?.trim() ?? "";
  if (!ip) return null;
  if (ip.includes(".")) {
    const octets = ip.split(".");
    if (octets.length === 4) {
      return `${octets[0]}.${octets[1]}.${octets[2]}.0/24`;
    }
  }
  if (ip.includes(":")) {
    const segments = ip.split(":");
    return `${segments.slice(0, 3).join(":")}::/48`;
  }
  return "unknown";
}

/**
 * Append-only audit logger. Never throws into caller flows, and strips
 * PII/secret keys before persisting.
 */
export async function logAudit(entry: AuditEntry): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        actorUserId: entry.actorUserId ?? null,
        actorRole: entry.actorRole ?? null,
        action: entry.action,
        resourceType: entry.resourceType,
        resourceId: entry.resourceId ?? null,
        outcome: entry.outcome,
        metadataJson: sanitizeMetadata(entry.metadata),
        ipPrefix: entry.ipPrefix ?? null,
      },
    });
  } catch (err) {
    console.error("[AUDIT_LOG_FAILURE]", err instanceof Error ? err.message : "unknown");
  }
}
