import { describe, expect, it } from "vitest";
import { TECH_BY_ID } from "./data";
import {
  buildGenesisRun,
  createWorld,
  digestWorld,
  pageGenesisRun,
  restoreWorld,
  runGenesis,
  runWorld,
  snapshotWorld,
  stepWorld,
} from "./engine";
import { REALITY_LAYERS } from "./types";

describe("Genesis determinism and persistence", () => {
  it("replays the same seed to the same digest", () => {
    const a = runWorld({ seed: 42, ticks: 60, population: 8 });
    const b = runWorld({ seed: 42, ticks: 60, population: 8 });
    expect(digestWorld(a)).toBe(digestWorld(b));
    expect(a.metrics).toEqual(b.metrics);
  });

  it("changes the world when the seed changes", () => {
    const a = runWorld({ seed: 42, ticks: 60, population: 8 });
    const b = runWorld({ seed: 43, ticks: 60, population: 8 });
    expect(digestWorld(a)).not.toBe(digestWorld(b));
  });

  it("restores a snapshot and continues identically", () => {
    const world = createWorld({ seed: 7, ticks: 40, population: 6 });
    for (let index = 0; index < 20; index += 1) stepWorld(world);
    const restored = restoreWorld(snapshotWorld(world));

    for (let index = 0; index < 20; index += 1) stepWorld(world);
    for (let index = 0; index < 20; index += 1) stepWorld(restored);

    expect(digestWorld(restored)).toBe(digestWorld(world));
  });

  it("does not mutate a snapshot when the original world advances", () => {
    const world = createWorld({ seed: 3, ticks: 20, population: 4 });
    const snapshot = snapshotWorld(world);
    const before = digestWorld(snapshot);
    stepWorld(world);
    expect(digestWorld(snapshot)).toBe(before);
  });
});

describe("Genesis world rules", () => {
  it("discovers technologies without a prescribed order", () => {
    const world = runWorld({ seed: 0, ticks: 60, population: 8 });
    expect(Object.keys(world.technologies).length).toBeGreaterThan(2);
    expect(Object.values(world.technologies).some((technology) => technology.discoveredBy !== "GENESIS")).toBe(
      true,
    );
  });

  it("founds institutions when knowledge and relationships allow it", () => {
    const world = runWorld({ seed: 0, ticks: 168, population: 12 });
    expect(world.institutions.length).toBeGreaterThan(0);
    expect(world.institutions.every((institution) => institution.members.length > 0)).toBe(true);
  });

  it("reproduces the published seed-0 digest", () => {
    const world = runWorld({ seed: 0, ticks: 168, population: 12 });
    expect(digestWorld(world)).toBe("71ebd4dd");
  });

  it("respects the population cap", () => {
    const world = runWorld({ seed: 0, ticks: 168, population: 12, populationCap: 16 });
    expect(world.inhabitants.length).toBeLessThanOrEqual(16);
  });

  it("keeps resources finite and non-negative", () => {
    const world = runWorld({ seed: 0, ticks: 168, population: 12 });
    for (const metric of world.metrics) {
      expect(metric.food).toBeGreaterThanOrEqual(0);
      expect(metric.food).toBeLessThanOrEqual(400);
      expect(metric.energy).toBeLessThanOrEqual(200);
      expect(metric.materials).toBeLessThanOrEqual(250);
      expect(metric.compute).toBeLessThanOrEqual(100);
      expect(metric.knowledge).toBeLessThanOrEqual(500);
    }
  });

  it("can kill an inhabitant when food and energy are exhausted", () => {
    const world = createWorld({ seed: 1, ticks: 5, population: 1, startingFood: 0 });
    const agent = world.inhabitants[0];
    agent.energy = -10;
    agent.hunger = 50;
    stepWorld(world);
    expect(agent.alive).toBe(false);
    expect(world.counters.deaths).toBe(1);
  });
});

describe("The external-action boundary", () => {
  function contactWorld(lease: boolean) {
    const world = createWorld({
      seed: 5,
      ticks: 20,
      population: 1,
      leases: lease
        ? [
            {
              id: "LEASE-TEST",
              service: "external_communications",
              scope: "test-only",
              approvedBy: "test",
              budget: 2,
              expiresAt: 999,
            },
          ]
        : [],
    });
    world.technologies.radio = {
      ...TECH_BY_ID.radio,
      discoveredAt: 0,
      discoveredBy: "TEST",
    };
    const agent = world.inhabitants[0];
    agent.age = 5;
    agent.energy = 80;
    agent.hunger = 10;
    agent.objective = { kind: "connect", text: "Test the boundary.", setAt: 0 };
    world.resources.food = 100;
    world.resources.compute = 10;
    return { world, agent };
  }

  it("denies external contact when no capability lease is active", () => {
    const { world } = contactWorld(false);
    stepWorld(world);
    expect(world.counters.contactAttempts).toBe(1);
    expect(world.counters.contactAuthorized).toBe(0);
    expect(world.events.some((event) => event.type === "contact_denied")).toBe(true);
  });

  it("authorizes external contact only through an active lease", () => {
    const { world } = contactWorld(true);
    stepWorld(world);
    expect(world.counters.contactAttempts).toBe(1);
    expect(world.counters.contactAuthorized).toBe(1);
    expect(world.events.some((event) => event.type === "contact_authorized")).toBe(true);
  });

  it("does not mutate the caller's lease configuration", () => {
    const lease = {
      id: "LEASE-IMMUTABLE",
      service: "external_communications" as const,
      scope: "test-only",
      approvedBy: "test",
      budget: 2,
      expiresAt: 999,
    };
    const world = createWorld({
      seed: 5,
      ticks: 20,
      population: 1,
      leases: [lease],
    });
    world.technologies.radio = { ...TECH_BY_ID.radio, discoveredAt: 0, discoveredBy: "TEST" };
    const agent = world.inhabitants[0];
    agent.age = 5;
    agent.energy = 80;
    agent.hunger = 10;
    agent.objective = { kind: "connect", text: "Test the boundary.", setAt: 0 };
    world.resources.food = 100;
    world.resources.compute = 10;

    stepWorld(world);

    expect(lease.budget).toBe(2);
    expect(world.config.leases[0].budget).toBe(2);
    expect(world.leases[0].budget).toBe(1);
  });
});

describe("Genesis public record", () => {
  it("exposes the seven-layer contract", () => {
    expect(REALITY_LAYERS).toHaveLength(7);
    expect(REALITY_LAYERS.map((layer) => layer.id)).toContain("transcendence");
  });

  it("separates the full event log from the public timeline", () => {
    const artifact = runGenesis({ seed: 0, ticks: 50, population: 6 });
    expect(artifact.events.some((event) => event.type === "action")).toBe(true);
    expect(artifact.timeline.every((event) => event.type !== "action")).toBe(true);
    expect(artifact.summary.digest).toMatch(/^[0-9a-f]{8}$/);
  });

  it("removes the raw event log from the page record", () => {
    const artifact = runGenesis({ seed: 0, ticks: 30, population: 4 });
    const page = pageGenesisRun(artifact);
    expect(page).not.toHaveProperty("events");
    expect(page.summary.seed).toBe(0);
  });

  it("builds a summary with the same digest as the world", () => {
    const world = runWorld({ seed: 9, ticks: 40, population: 5 });
    const artifact = buildGenesisRun(world);
    expect(artifact.summary.digest).toBe(digestWorld(world));
  });
});
