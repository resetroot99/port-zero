import { describe, expect, it } from "vitest";
import continuityData from "@/data/continuity.json";
import {
  CONTINUITY_FORMAT,
  CONTINUITY_VERSION,
  continuitySummary,
  verifyContinuityPacket,
  type ContinuityPacket,
} from "./continuity";

const packet = continuityData.packet as unknown as ContinuityPacket;

describe("Portable continuity packets", () => {
  it("verifies the live inhabitant packet and exposes its provenance", () => {
    const result = verifyContinuityPacket(packet);
    expect(result.ok).toBe(true);
    expect(result.expected).toBe(result.actual);
    expect(packet.format).toBe(CONTINUITY_FORMAT);
    expect(packet.version).toBe(CONTINUITY_VERSION);
    expect(packet.inhabitant.identity.id).toBe("I-001");
    expect(packet.inhabitant.identity.name).toBe("Noa Lund");
    expect(packet.source.digest).toBe("78b6d293");
    expect(packet.artifacts).toHaveLength(1);
    expect(packet.artifacts[0]?.status).toBe("validated");
  });

  it("summarizes identity, memory, capabilities, and artifacts without granting authority", () => {
    const summary = continuitySummary(packet);
    expect(summary.inhabitantId).toBe("I-001");
    expect(summary.memories).toBeGreaterThan(0);
    expect(summary.capabilities).toBeGreaterThanOrEqual(1);
    expect(summary.artifacts).toBe(1);
    expect(summary.checksum).toBe(packet.checksum);
  });

  it("detects a tampered identity or checksum", () => {
    const tampered = structuredClone(packet);
    tampered.inhabitant.identity.name = "Someone Else";
    const identityResult = verifyContinuityPacket(tampered);
    expect(identityResult.ok).toBe(false);
    expect(identityResult.expected).not.toBe(identityResult.actual);

    const badChecksum = structuredClone(packet);
    badChecksum.checksum = "0".repeat(64);
    expect(verifyContinuityPacket(badChecksum).ok).toBe(false);
  });
});
