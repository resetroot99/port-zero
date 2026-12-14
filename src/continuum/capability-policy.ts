export const CAPABILITY_PERMISSION_POLICY = "portzero.capability-policy/1";

export interface PermissionPolicyResult {
  ok: boolean;
  normalized: string[];
  rejected: Array<{ permission: string; reason: string }>;
}

const FORBIDDEN_EXACT = new Set([
  "*",
  "all",
  "admin",
  "root",
  "superuser",
  "sudo",
  "operator",
  "host",
  "process:host",
  "filesystem:host",
  "filesystem:*",
  "network:public",
  "network:*",
  "credential:*",
  "credentials:*",
  "secrets:*",
  "secret:*",
  "database:write:host",
  "kernel:*",
  "device:*",
]);

const FORBIDDEN_PREFIXES = [
  "credential:",
  "credentials:",
  "secret:",
  "secrets:",
  "filesystem:host",
  "network:public",
  "process:host",
  "kernel:",
  "device:",
];

/**
 * Capability requests are proposals, not grants. This policy rejects wildcard
 * and host-level authority at the boundary. A permission must be a bounded,
 * namespaced capability such as `artifact:write:own-workspace`.
 */
export function validateCapabilityPermissions(permissions: string[]): PermissionPolicyResult {
  const normalized = permissions.map((permission) => permission.trim()).filter(Boolean);
  const rejected: PermissionPolicyResult["rejected"] = [];
  for (const permission of normalized) {
    const lower = permission.toLowerCase();
    if (!/^[a-z0-9][a-z0-9 ._:/-]{2,119}$/i.test(permission)) {
      rejected.push({ permission, reason: "must be a bounded permission phrase or namespaced capability" });
      continue;
    }
    const words = lower.split(/[^a-z0-9*]+/).filter(Boolean);
    if (FORBIDDEN_EXACT.has(lower) || words.some((word) => ["admin", "root", "superuser", "sudo", "unrestricted"].includes(word)) ||
      FORBIDDEN_PREFIXES.some((prefix) => lower.startsWith(prefix)) ||
      lower.includes("host filesystem") || lower.includes("public network") || lower.includes("all access")) {
      rejected.push({ permission, reason: "wildcard, host, credential, or public-network authority is not grantable to an inhabitant" });
    }
  }
  return { ok: rejected.length === 0, normalized: [...new Set(normalized)], rejected };
}

export function assertCapabilityPermissions(permissions: string[]): string[] {
  const result = validateCapabilityPermissions(permissions);
  if (!result.ok) {
    throw new Error(`Capability permission rejected: ${result.rejected.map((entry) => `${entry.permission} (${entry.reason})`).join("; ")}`);
  }
  return result.normalized;
}

/** A decision may narrow a proposal but never widen it. */
export function assertGrantedWithinRequested(requested: string[], granted: string[]): string[] {
  const normalized = assertCapabilityPermissions(granted);
  const allowed = new Set(assertCapabilityPermissions(requested));
  const outside = normalized.filter((permission) => !allowed.has(permission));
  if (outside.length > 0) {
    throw new Error(`A capability decision cannot grant permissions that were not requested: ${outside.join(", ")}`);
  }
  return normalized;
}
