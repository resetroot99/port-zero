import { PROTOCOL_VERSION, RUNTIME_VERSION } from "./types";
import type { SharedRealityManifest } from "./types";

export const SCHEMA_FILES = [
  "identity.schema.json",
  "event.schema.json",
  "observation.schema.json",
  "action.schema.json",
  "capability.schema.json",
  "artifact.schema.json",
  "cognition.schema.json",
  "invention.schema.json",
  "continuity.schema.json",
  "civilization.schema.json",
  "shared-reality.schema.json",
  "habitat.schema.json",
  "service.schema.json",
  "frontier-artifact.schema.json",
  "frontier.schema.json",
  "lease.schema.json",
  "continuum-inhabitant.schema.json",
  "continuum-message.schema.json",
  "capability-request.schema.json",
  "continuum-world.schema.json",
  "srp-bridge.schema.json",
] as const;

export const EXAMPLE_FILES = [
  "identity.json",
  "event.json",
  "observation.json",
  "action.json",
  "capability.json",
  "artifact.json",
  "cognition.json",
  "invention.json",
  "continuity.json",
  "civilization.json",
  "habitat.json",
  "service.json",
  "frontier-artifact.json",
  "frontier.json",
  "lease.json",
  "continuum-inhabitant.json",
  "continuum-message.json",
  "capability-request.json",
  "continuum-world.json",
  "continuum-message-human.json",
  "srp-bridge.json",
] as const;

export function buildProtocolManifest(site: string | URL): SharedRealityManifest {
  const origin = typeof site === "string" ? site : site.toString();
  const base = origin.endsWith("/") ? origin : `${origin}/`;
  const url = (path: string) => new URL(path, base).toString();

  return {
    protocol: PROTOCOL_VERSION,
    runtime: RUNTIME_VERSION,
    profiles: {
      cognition: "0.1.0",
      invention: "0.1.0",
      continuity: "0.1.0",
      frontier: "0.1.0",
      continuum: "0.1.0",
      srp: "0.1.0",
    },
    status: "proposed-for-review",
    schemas: SCHEMA_FILES.map((file) => ({
      name: file.replace(".schema.json", ""),
      path: `/protocol/schemas/${file}`,
      url: url(`/protocol/schemas/${file}`),
    })),
    examples: EXAMPLE_FILES.map((file) => ({
      name: file.replace(".json", ""),
      path: `/protocol/examples/${file}`,
    })),
    compatibility: {
      command: "pnpm exec vitest run src/runtime/protocol.test.ts",
      tests: 6,
      note:
        "Six reference test groups compile all twenty-one schemas, validate all twenty-one examples and every live runtime artifact, and assert that no external action occurred.",
    },
    boundaries: [
      "The protocol is proposed for review, not validated by Codex.",
      "Artifact validation is not production deployment.",
      "No external action is authorized without a scoped, revocable capability lease.",
      "The deterministic reference runtime records zero model calls; the optional cognition probe records bounded model outputs as historical inputs.",
      "Model-authored inventions are constrained pure functions. The model receives public examples, never the held-out tests, and cannot execute, publish, or authorize anything.",
      "A continuity packet transports one inhabitant's identity, memory, capabilities, artifacts, and causal events. It carries evidence, not authority; the receiving runtime must verify its checksum and enforce its own permissions.",
      "Identity does not imply consciousness, legal personhood, or real-world authority.",
      "A habitat is a real isolated Linux workspace, but it is not a certified multi-tenant security product.",
      "Internal service routes are host-owned and read-only at the gateway; they are not public internet deployments.",
      "Frontier artifacts carry source, tests, permissions, lineage, and adoption records. Registry publication is not production deployment.",
      "Capability leases are issued only by an explicit operator command and are not an executor. No lease authorizes an external action in the current runtime.",
      "The continuum profile adds durable inhabitants, messages, capability requests, and a public world observation. It does not claim 24/7 availability or second-implementation interoperability.",
      "The SRP bridge is a host-local, HMAC-authenticated translator. It keeps replay and human-presence state, but it never becomes a second canonical store; INFINITY and the Continuum remain authoritative for their own state.",
    ],
  };
}
