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
  "civilization.schema.json",
  "shared-reality.schema.json",
] as const;

export const EXAMPLE_FILES = [
  "identity.json",
  "event.json",
  "observation.json",
  "action.json",
  "capability.json",
  "artifact.json",
  "cognition.json",
  "civilization.json",
] as const;

export function buildProtocolManifest(site: string | URL): SharedRealityManifest {
  const origin = typeof site === "string" ? site : site.toString();
  const base = origin.endsWith("/") ? origin : `${origin}/`;
  const url = (path: string) => new URL(path, base).toString();

  return {
    protocol: PROTOCOL_VERSION,
    runtime: RUNTIME_VERSION,
    profiles: { cognition: "0.1.0" },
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
      tests: 4,
      note:
        "Four reference test groups compile all nine schemas, validate all eight examples and every live runtime artifact, and assert that no external action occurred.",
    },
    boundaries: [
      "The protocol is proposed for review, not validated by Codex.",
      "Artifact validation is not production deployment.",
      "No external action is authorized without a scoped, revocable capability lease.",
        "The deterministic reference runtime records zero model calls; the optional cognition probe records bounded model outputs as historical inputs.",
      "Identity does not imply consciousness, legal personhood, or real-world authority.",
    ],
  };
}
