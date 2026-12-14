import { createHash } from "node:crypto";
import { digestRuntime } from "./engine";
import type {
  Artifact,
  CapabilityDefinition,
  NousAgent,
  RuntimeEvent,
  RuntimeState,
} from "./types";
import { PROTOCOL_VERSION, RUNTIME_VERSION } from "./types";

export const CONTINUITY_FORMAT = "portzero.continuity/1" as const;
export const CONTINUITY_VERSION = "0.1.0" as const;

export interface ContinuitySource {
  runtime: string;
  protocol: string;
  worldAddress: string;
  eventCount: number;
  lastEventHash: string;
  digest: string;
}

export interface ContinuityPacket {
  format: typeof CONTINUITY_FORMAT;
  version: typeof CONTINUITY_VERSION;
  exportedAt: string;
  source: ContinuitySource;
  inhabitant: NousAgent;
  capabilities: CapabilityDefinition[];
  artifacts: Artifact[];
  events: RuntimeEvent[];
  checksum: string;
}

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") {
    const object = value as Record<string, unknown>;
    return `{${Object.keys(object)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonicalJson(object[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

function checksumOf(packet: Omit<ContinuityPacket, "checksum">): string {
  return createHash("sha256").update(canonicalJson(packet)).digest("hex");
}

function eventTouchesAgent(event: RuntimeEvent, agentId: string): boolean {
  if (event.actorId === agentId) return true;
  return Object.values(event.data ?? {}).some((value) => value === agentId);
}

/**
 * A portable, hash-addressed snapshot of one inhabitant's identity, memory,
 * capabilities, artifacts, and causal events. It is a transport contract, not a
 * new authority: receiving systems still enforce their own permissions.
 */
export function buildContinuityPacket(
  state: RuntimeState,
  events: RuntimeEvent[],
  agentId: string,
  exportedAt = state.updatedAt,
): ContinuityPacket {
  const inhabitant = state.inhabitants.find((candidate) => candidate.identity.id === agentId);
  if (!inhabitant) throw new Error(`Unknown inhabitant ${agentId}.`);
  const capabilities = state.capabilities.filter(
    (capability) =>
      inhabitant.knownCapabilities.includes(capability.id) ||
      capability.proposedBy === agentId ||
      (capability.artifactId ? inhabitant.artifactIds.includes(capability.artifactId) : false),
  );
  const artifacts = state.artifacts.filter(
    (artifact) => inhabitant.artifactIds.includes(artifact.id) || artifact.creatorId === agentId,
  );
  const relevantEvents = events.filter((event) => eventTouchesAgent(event, agentId));
  const payload = {
    format: CONTINUITY_FORMAT,
    version: CONTINUITY_VERSION,
    exportedAt,
    source: {
      runtime: RUNTIME_VERSION,
      protocol: PROTOCOL_VERSION,
      worldAddress: inhabitant.identity.worldAddress,
      eventCount: state.eventCount,
      lastEventHash: state.lastEventHash,
      digest: digestRuntime(state),
    },
    inhabitant: structuredClone(inhabitant),
    capabilities: structuredClone(capabilities),
    artifacts: structuredClone(artifacts),
    events: structuredClone(relevantEvents),
  } satisfies Omit<ContinuityPacket, "checksum">;
  return { ...payload, checksum: checksumOf(payload) };
}

export function verifyContinuityPacket(packet: ContinuityPacket): {
  ok: boolean;
  expected: string;
  actual: string;
  format: boolean;
  version: boolean;
} {
  const { checksum, ...payload } = packet;
  const expected = checksumOf(payload);
  return {
    ok: expected === checksum && packet.format === CONTINUITY_FORMAT && packet.version === CONTINUITY_VERSION,
    expected,
    actual: checksum,
    format: packet.format === CONTINUITY_FORMAT,
    version: packet.version === CONTINUITY_VERSION,
  };
}

export function continuitySummary(packet: ContinuityPacket): Record<string, number | string> {
  return {
    inhabitantId: packet.inhabitant.identity.id,
    name: packet.inhabitant.identity.name,
    worldAddress: packet.inhabitant.identity.worldAddress,
    memories: packet.inhabitant.memory.length,
    objectives: packet.inhabitant.objectives.length,
    capabilities: packet.capabilities.length,
    artifacts: packet.artifacts.length,
    events: packet.events.length,
    digest: packet.source.digest,
    checksum: packet.checksum,
  };
}
