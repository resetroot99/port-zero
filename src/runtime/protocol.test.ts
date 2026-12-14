import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import Ajv from "ajv";
import { describe, expect, it } from "vitest";
import cognitionData from "@/data/cognition.json";
import continuityData from "@/data/continuity.json";
import inventionData from "@/data/invention.json";
import runtimeData from "@/data/runtime.json";
import type { RuntimeExperiment } from "./types";
import { buildProtocolManifest, EXAMPLE_FILES, SCHEMA_FILES } from "./protocol";
import { verifyContinuityPacket, type ContinuityPacket } from "./continuity";

const experiment = runtimeData as unknown as RuntimeExperiment;
const cognition = cognitionData as unknown as RuntimeExperiment;
const invention = inventionData as unknown as RuntimeExperiment;
const continuity = continuityData.packet as unknown as ContinuityPacket;
const schemaDir = resolve(process.cwd(), "protocol/schemas");
const exampleDir = resolve(process.cwd(), "protocol/examples");
const ajv = new Ajv({ allErrors: true, strict: false, logger: false });

const validators = new Map<string, ReturnType<typeof ajv.compile>>();
for (const file of SCHEMA_FILES) {
  const schema = JSON.parse(readFileSync(resolve(schemaDir, file), "utf8")) as Record<string, unknown>;
  ajv.addSchema(schema, file);
  validators.set(file, ajv.compile(schema));
}

function validate(file: string, value: unknown): boolean {
  const validator = validators.get(file);
  if (!validator) throw new Error(`No validator for ${file}`);
  const valid = validator(value);
  if (!valid) throw new Error(`${file}: ${ajv.errorsText(validator.errors)}`);
  return true;
}

describe("Shared Reality Protocol schemas", () => {
  it("compiles every schema and validates every example", () => {
    expect(SCHEMA_FILES.length).toBe(21);
    expect(EXAMPLE_FILES.length).toBe(21);
    for (const file of EXAMPLE_FILES) {
      const example = JSON.parse(readFileSync(resolve(exampleDir, file), "utf8")) as unknown;
      const schema = file.startsWith("continuum-message")
        ? "continuum-message.schema.json"
        : file.replace(".json", ".schema.json");
      expect(validate(schema, example)).toBe(true);
    }
  });

  it("validates the public integration manifest", () => {
    const manifest = buildProtocolManifest("https://portzero-qf6zfs77.manus.space");
    expect(validate("shared-reality.schema.json", manifest)).toBe(true);
    expect(manifest.status).toBe("proposed-for-review");
    expect(manifest.profiles.cognition).toBe("0.1.0");
    expect(manifest.profiles.invention).toBe("0.1.0");
    expect(manifest.profiles.continuity).toBe("0.1.0");
    expect(manifest.profiles.frontier).toBe("0.1.0");
    expect(manifest.profiles.continuum).toBe("0.1.0");
    expect(manifest.profiles.srp).toBe("0.1.0");
    expect(manifest.schemas).toHaveLength(SCHEMA_FILES.length);
    expect(manifest.examples).toHaveLength(EXAMPLE_FILES.length);
    expect(manifest.compatibility.tests).toBe(6);
  });

  it("validates the frontier habitat, service, artifact, and lease contracts", () => {
    const readExample = (file: string) =>
      JSON.parse(readFileSync(resolve(exampleDir, file), "utf8")) as Record<string, unknown>;
    const habitat = readExample("habitat.json");
    const service = readExample("service.json");
    const artifact = readExample("frontier-artifact.json");
    const frontier = readExample("frontier.json");
    const lease = readExample("lease.json");

    expect(validate("habitat.schema.json", habitat)).toBe(true);
    expect(validate("service.schema.json", service)).toBe(true);
    expect(validate("frontier-artifact.schema.json", artifact)).toBe(true);
    expect(validate("frontier.schema.json", frontier)).toBe(true);
    expect(validate("lease.schema.json", lease)).toBe(true);

    expect(habitat.status).toBe("ready");
    expect(service.status).toBe("running");
    expect(artifact.sourceHash).toMatch(/^[a-f0-9]{64}$/);
    expect(artifact.permissions).toMatchObject({ externalActions: false });
    expect(frontier.boundaries).toMatchObject({
      externalActions: 0,
      externalAuthorized: 0,
      activeLeases: 0,
      browserReadOnly: true,
      terminalNetworkPolicy: "gateway-only",
      modelAuthority: "none",
    });
    expect(lease.status).toBe("active");
    expect(lease.constraints).toMatchObject({ readOnly: true });
  });

  it("validates the continuum inhabitant, message, capability-request, and world contracts", () => {
    const readExample = (file: string) =>
      JSON.parse(readFileSync(resolve(exampleDir, file), "utf8")) as Record<string, unknown>;
    const inhabitant = readExample("continuum-inhabitant.json");
    const message = readExample("continuum-message.json");
    const humanMessage = readExample("continuum-message-human.json");
    const request = readExample("capability-request.json");
    const world = readExample("continuum-world.json");
    const bridge = readExample("srp-bridge.json");
    expect(validate("continuum-inhabitant.schema.json", inhabitant)).toBe(true);
    expect(validate("continuum-message.schema.json", message)).toBe(true);
    expect(validate("continuum-message.schema.json", humanMessage)).toBe(true);
    expect(validate("capability-request.schema.json", request)).toBe(true);
    expect(validate("continuum-world.schema.json", world)).toBe(true);
    expect(validate("srp-bridge.schema.json", bridge)).toBe(true);
    expect(inhabitant.tokenHash).toBeUndefined();
    expect(message.causalEventId).toMatch(/^evt-/);
    expect(humanMessage).toMatchObject({ fromKind: "human", toKind: "inhabitant" });
    expect(humanMessage.from).toBe("human.ali");
    expect(bridge.authentication).toMatchObject({ type: "hmac-sha256" });
    expect(bridge.authority).toBe("portzero-continuum");
    expect(request.decision).toMatchObject({ independent: true, status: "approved" });
    expect(world.boundaries).toMatchObject({ modelAuthority: "none", publicReadOnly: true });
  });

  it("validates every live identity, capability, event, and artifact", () => {
    for (const inhabitant of experiment.inhabitants) {
      expect(validate("identity.schema.json", inhabitant.identity)).toBe(true);
    }
    for (const capability of experiment.capabilities) {
      expect(validate("capability.schema.json", capability)).toBe(true);
    }
    for (const event of experiment.events) {
      expect(validate("event.schema.json", event)).toBe(true);
    }
    for (const artifact of experiment.artifacts) {
      expect(validate("artifact.schema.json", artifact)).toBe(true);
      const hash = createHash("sha256").update(artifact.code).digest("hex");
      expect(hash).toBe(artifact.codeHash);
    }
    expect(cognition.model.mode).toBe("model");
    expect(cognition.model.invocations.length).toBeGreaterThanOrEqual(1);
    for (const invocation of cognition.model.invocations) {
      expect(validate("cognition.schema.json", invocation)).toBe(true);
    }
    for (const event of cognition.events) {
      expect(validate("event.schema.json", event)).toBe(true);
    }
    expect(invention.invention.mode).toBe("model");
    expect(invention.invention.validated).toBeGreaterThanOrEqual(1);
    expect(invention.invention.failures).toBe(0);
    for (const invocation of invention.invention.invocations) {
      expect(validate("invention.schema.json", invocation)).toBe(true);
    }
    for (const artifact of invention.artifacts) {
      expect(validate("artifact.schema.json", artifact)).toBe(true);
      const hash = createHash("sha256").update(artifact.code).digest("hex");
      expect(hash).toBe(artifact.codeHash);
    }
    for (const event of invention.events) {
      expect(validate("event.schema.json", event)).toBe(true);
    }
    expect(validate("continuity.schema.json", continuity)).toBe(true);
    expect(verifyContinuityPacket(continuity).ok).toBe(true);
    const continuityExample = JSON.parse(
      readFileSync(resolve(exampleDir, "continuity.json"), "utf8"),
    ) as ContinuityPacket;
    expect(continuityExample.checksum).toBe(continuity.checksum);
    expect(continuity.inhabitant.identity.id).toBe("I-001");
    expect(continuity.artifacts.some((artifact) => artifact.capabilityId === "compute.median")).toBe(true);
    expect(continuity.capabilities.some((capability) => capability.id === "compute.median")).toBe(true);
  });

  it("keeps the external-action boundary closed", () => {
    expect(experiment.boundaries.externalActions).toBe(0);
    expect(experiment.boundaries.externalAuthorized).toBe(0);
    expect(experiment.boundaries.activeLeases).toBe(0);
    expect(experiment.model.modelCalls).toBe(0);
    expect(experiment.invention.mode).toBe("none");
    expect(experiment.invention.calls).toBe(0);
    expect(experiment.persistence.integrity).toBe("verified");
    expect(experiment.persistence.restarts).toBeGreaterThanOrEqual(2);
    expect(experiment.persistence.recoveries).toBeGreaterThanOrEqual(2);
    expect(experiment.summary.artifactsValidated).toBeGreaterThanOrEqual(1);
    expect(experiment.summary.digest).toMatch(/^[0-9a-f]{8}$/);
    expect(invention.boundaries.externalActions).toBe(0);
    expect(invention.boundaries.externalAuthorized).toBe(0);
  });
});
