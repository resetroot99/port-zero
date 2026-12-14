import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { LeaseRegistry } from "./leases";

const roots: string[] = [];

function temporaryRoot(): string {
  const root = mkdtempSync(resolve(tmpdir(), "portzero-leases-test-"));
  roots.push(root);
  return root;
}

afterEach(() => {
  while (roots.length > 0) rmSync(roots.pop() as string, { recursive: true, force: true });
});

function issue(registry: LeaseRegistry, overrides: Partial<Parameters<LeaseRegistry["issue"]>[0]> = {}) {
  return registry.issue({
    subject: "I-001",
    capability: "research.public",
    actions: ["GET", "HEAD"],
    domains: ["example.com"],
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
    maxUses: 2,
    approvedBy: "operator",
    approvalReference: "ticket-1",
    ...overrides,
  });
}

describe("capability leases", () => {
  it("authorizes only the scoped subject, capability, action, and domain", () => {
    const registry = new LeaseRegistry(temporaryRoot());
    const lease = issue(registry);
    expect(
      registry.authorize({ id: lease.id, subject: "I-001", capability: "research.public", action: "GET", domain: "docs.example.com" }).id,
    ).toBe(lease.id);
    expect(() =>
      registry.authorize({ id: lease.id, subject: "I-002", capability: "research.public", action: "GET", domain: "example.com" }),
    ).toThrow(/subject/);
    expect(() =>
      registry.authorize({ id: lease.id, subject: "I-001", capability: "research.public", action: "POST", domain: "example.com" }),
    ).toThrow(/scope/);
    expect(() =>
      registry.authorize({ id: lease.id, subject: "I-001", capability: "research.public", action: "GET", domain: "evil.test" }),
    ).toThrow(/scope/);
  });

  it("exhausts after the approved number of uses", () => {
    const registry = new LeaseRegistry(temporaryRoot());
    const lease = issue(registry);
    registry.consume(lease.id);
    registry.consume(lease.id);
    expect(registry.get(lease.id).status).toBe("exhausted");
    expect(registry.active("I-001")).toHaveLength(0);
  });

  it("can be revoked by the operator and rejects invalid approval metadata", () => {
    const registry = new LeaseRegistry(temporaryRoot());
    const lease = issue(registry);
    const revoked = registry.revoke(lease.id, "scope no longer needed");
    expect(revoked.status).toBe("revoked");
    expect(() => registry.authorize({ id: lease.id, subject: "I-001", capability: "research.public", action: "GET", domain: "example.com" })).toThrow(/revoked/);
    expect(() => issue(registry, { approvalReference: "" })).toThrow(/approval/);
    expect(() => issue(registry, { domains: ["127.0.0.1"] })).toThrow(/public DNS/);
  });
});
