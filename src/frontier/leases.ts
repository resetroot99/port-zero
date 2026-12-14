import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

export const LEASE_PROTOCOL = "portzero.capability-lease/1";
export const LEASE_VERSION = "0.1.0";

export interface LeaseScope {
  capability: string;
  actions: string[];
  domains: string[];
}

export interface CapabilityLease {
  format: typeof LEASE_PROTOCOL;
  version: string;
  id: string;
  subject: string;
  scope: LeaseScope;
  status: "active" | "revoked" | "exhausted" | "expired";
  issuedAt: string;
  expiresAt: string;
  maxUses: number;
  uses: number;
  approvedBy: string;
  approvalReference: string;
  constraints: {
    readOnly: boolean;
    maxBytesPerCall: number;
    notes?: string;
  };
  revokedAt?: string;
  revokeReason?: string;
}

export interface LeaseIssueInput {
  subject: string;
  capability: string;
  actions: string[];
  domains: string[];
  expiresAt: string;
  maxUses: number;
  approvedBy: string;
  approvalReference: string;
  readOnly?: boolean;
  maxBytesPerCall?: number;
  notes?: string;
}

function atomicWrite(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true });
  const temporary = `${path}.tmp-${process.pid}`;
  writeFileSync(temporary, content, "utf8");
  renameSync(temporary, path);
}

function normalizeDomain(value: string): string {
  const domain = value.trim().toLowerCase();
  if (!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain)) {
    throw new Error(`Lease domain must be a public DNS name: ${value}`);
  }
  return domain;
}

/**
 * Leases are issued only by an explicit operator command, never by an
 * inhabitant or a model. They describe bounded authority; they do not create
 * an executor. Any future external adapter must call authorize() immediately
 * before a consequential action and consume() only after the action succeeds.
 */
export class LeaseRegistry {
  readonly path: string;
  private leases: CapabilityLease[];

  constructor(root = ".portzero-frontier") {
    this.path = resolve(root, "leases.json");
    this.leases = this.load();
  }

  private load(): CapabilityLease[] {
    if (!existsSync(this.path)) return [];
    const parsed = JSON.parse(readFileSync(this.path, "utf8")) as unknown;
    if (!Array.isArray(parsed)) throw new Error("Lease registry is not an array.");
    return parsed as CapabilityLease[];
  }

  private save(): void {
    atomicWrite(this.path, `${JSON.stringify(this.leases, null, 2)}\n`);
  }

  list(filter: { subject?: string; status?: CapabilityLease["status"] } = {}): CapabilityLease[] {
    return this.leases
      .filter((lease) => !filter.subject || lease.subject === filter.subject)
      .filter((lease) => !filter.status || lease.status === filter.status)
      .slice()
      .sort((left, right) => left.issuedAt.localeCompare(right.issuedAt));
  }

  get(id: string): CapabilityLease {
    const lease = this.leases.find((entry) => entry.id === id);
    if (!lease) throw new Error(`Lease ${id} does not exist.`);
    return lease;
  }

  active(subject?: string): CapabilityLease[] {
    const now = new Date().toISOString();
    for (const lease of this.leases) {
      if (lease.status === "active" && (lease.expiresAt <= now || lease.uses >= lease.maxUses)) {
        lease.status = lease.expiresAt <= now ? "expired" : "exhausted";
      }
    }
    this.save();
    return this.list({ subject, status: "active" });
  }

  issue(input: LeaseIssueInput): CapabilityLease {
    if (!input.subject.trim() || !input.capability.trim()) throw new Error("Lease subject and capability are required.");
    if (!input.approvedBy.trim() || !input.approvalReference.trim()) {
      throw new Error("A human approval identity and approval reference are required.");
    }
    if (!Number.isInteger(input.maxUses) || input.maxUses < 1 || input.maxUses > 10_000) {
      throw new Error("Lease maxUses must be an integer from 1 to 10,000.");
    }
    const expiresAt = new Date(input.expiresAt);
    if (!Number.isFinite(expiresAt.getTime()) || expiresAt.getTime() <= Date.now()) {
      throw new Error("Lease expiresAt must be a future ISO timestamp.");
    }
    const actions = [...new Set(input.actions.map((action) => action.trim().toUpperCase()))];
    if (actions.length === 0 || actions.some((action) => !/^[A-Z]+$/.test(action))) {
      throw new Error("Lease actions must be non-empty HTTP method names.");
    }
    const domains = [...new Set(input.domains.map(normalizeDomain))];
    if (domains.length === 0) throw new Error("Lease domains must contain at least one public DNS name.");
    const lease: CapabilityLease = {
      format: LEASE_PROTOCOL,
      version: LEASE_VERSION,
      id: `lease-${randomBytes(6).toString("hex")}`,
      subject: input.subject.trim(),
      scope: { capability: input.capability.trim(), actions, domains },
      status: "active",
      issuedAt: new Date().toISOString(),
      expiresAt: expiresAt.toISOString(),
      maxUses: input.maxUses,
      uses: 0,
      approvedBy: input.approvedBy.trim(),
      approvalReference: input.approvalReference.trim(),
      constraints: {
        readOnly: input.readOnly ?? true,
        maxBytesPerCall: Math.min(Math.max(input.maxBytesPerCall ?? 1_048_576, 1), 16_777_216),
        notes: input.notes,
      },
    };
    this.leases.push(lease);
    this.save();
    return lease;
  }

  authorize(input: { id: string; subject: string; capability: string; action: string; domain: string }): CapabilityLease {
    const lease = this.get(input.id);
    if (lease.status !== "active") throw new Error(`Lease ${lease.id} is ${lease.status}.`);
    if (lease.expiresAt <= new Date().toISOString()) {
      lease.status = "expired";
      this.save();
      throw new Error(`Lease ${lease.id} has expired.`);
    }
    if (lease.uses >= lease.maxUses) {
      lease.status = "exhausted";
      this.save();
      throw new Error(`Lease ${lease.id} has no uses remaining.`);
    }
    if (lease.subject !== input.subject) throw new Error("Lease subject does not match.");
    if (lease.scope.capability !== input.capability) throw new Error("Lease capability does not match.");
    const action = input.action.toUpperCase();
    if (!lease.scope.actions.includes(action)) throw new Error(`Action ${action} is outside the lease scope.`);
    if (lease.constraints.readOnly && !["GET", "HEAD", "OPTIONS"].includes(action)) {
      throw new Error("This lease is read-only.");
    }
    const domain = normalizeDomain(input.domain);
    if (!lease.scope.domains.some((allowed) => domain === allowed || domain.endsWith(`.${allowed}`))) {
      throw new Error(`Domain ${domain} is outside the lease scope.`);
    }
    return lease;
  }

  consume(id: string): CapabilityLease {
    const lease = this.get(id);
    if (lease.status !== "active") throw new Error(`Lease ${lease.id} is ${lease.status}.`);
    lease.uses += 1;
    if (lease.uses >= lease.maxUses) lease.status = "exhausted";
    this.save();
    return lease;
  }

  revoke(id: string, reason: string): CapabilityLease {
    const lease = this.get(id);
    if (!reason.trim()) throw new Error("A revocation reason is required.");
    lease.status = "revoked";
    lease.revokedAt = new Date().toISOString();
    lease.revokeReason = reason.trim().slice(0, 500);
    this.save();
    return lease;
  }
}
