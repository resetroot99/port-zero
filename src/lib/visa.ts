import { ROLES, type Role, type RoleId } from "../data/roles";

export type VisaInput = {
  name: string;
  roleId: RoleId;
  reason: string;
};

export type Visa = {
  passNumber: string;
  holder: string;
  role: Role;
  issued: string;
  status: string;
  reason: string;
  needsMore: boolean;
  hash: string;
};

const FNV_OFFSET = 2166136261;
const FNV_PRIME = 16777619;

export function hashString(value: string): number {
  let hash = FNV_OFFSET;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, FNV_PRIME);
  }
  return hash >>> 0;
}

function formatIssued(date: Date): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  })
    .format(date)
    .toUpperCase();
}

export function issueVisa(
  input: VisaInput,
  date: Date = new Date("2026-12-14T00:00:00Z"),
): Visa {
  const role = ROLES.find((candidate) => candidate.id === input.roleId) ?? ROLES[0];
  const holder = input.name.trim().toUpperCase() || "UNNAMED APPLICANT";
  const reason = input.reason.trim();
  const hash = hashString(`${holder}|${role.id}|${reason}`);
  const suffix = hash.toString(36).toUpperCase().padStart(6, "0").slice(-6);

  return {
    passNumber: `PZ-${date.getUTCFullYear()}-${suffix}`,
    holder,
    role,
    issued: formatIssued(date),
    status: "SIMULATED — NOT SUBMITTED",
    reason,
    needsMore: reason.length < 40,
    hash: hash.toString(16).toUpperCase().padStart(8, "0"),
  };
}
