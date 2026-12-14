import { createHash } from "node:crypto";
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ContinuumStore } from "../../src/continuum/store";
import type { ContinuumEvent } from "../../src/continuum/types";

const [beforeRoot, afterRoot, inhabitant, visitorMessageId, leftAt, projectEvidencePath, artifactRecordPath, artifactSourcePath, ...extra] = process.argv.slice(2);
if (!artifactSourcePath || extra.length || !Number.isFinite(Date.parse(leftAt)) || !leftAt.endsWith("Z")) {
  console.error("Usage: node --import tsx deploy/local/check-first-contact.ts BEFORE_CONTINUUM AFTER_CONTINUUM INHABITANT VISITOR_MESSAGE_ID LEFT_AT_UTC PROJECT_EVIDENCE ARTIFACT_RECORD ARTIFACT_SOURCE");
  process.exit(2);
}

const root = mkdtempSync(join(tmpdir(), "portzero-first-contact-"));
const digest = (data: string | Buffer) => createHash("sha256").update(data).digest("hex");
const readJson = (path: string) => JSON.parse(readFileSync(path, "utf8"));
function requireEvidence(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}
function inspect(source: string, label: string) {
  const target = join(root, label);
  // The runtime may repair derived counters on open. Verify a private
  // temporary copy so review leaves the original snapshot untouched.
  const store = new ContinuumStore({ root: target });
  for (const file of ["events.jsonl", "state.json", "inhabitants.json", "messages.json"]) {
    copyFileSync(join(source, file), join(store.root, file));
  }
  const loaded = new ContinuumStore({ root: target });
  requireEvidence(loaded.verify().ok, `The ${label} event chain failed verification.`);
  const events = readFileSync(loaded.eventsPath, "utf8").split("\n")
    .filter(Boolean).map(line => JSON.parse(line) as ContinuumEvent);
  return { store: loaded, events };
}

try {
  const before = inspect(beforeRoot, "before");
  const after = inspect(afterRoot, "after");
  const checkpoint = before.events.at(-1);
  const cutoff = Date.parse(leftAt);
  requireEvidence(checkpoint && after.events[before.events.length - 1]?.hash === checkpoint.hash,
    "The after snapshot does not extend the before event chain.");
  requireEvidence(Date.parse(checkpoint.at) <= cutoff, "The before snapshot includes events after the stated departure.");
  requireEvidence(before.store.getInhabitant(inhabitant).tokenHash === after.store.getInhabitant(inhabitant).tokenHash,
    "The two snapshots do not preserve the expected participant credential.");
  // The INFINITY relay records a visitor message as message.sent. A direct SRP
  // human message uses the dedicated human.message_received event. Both are
  // causal visitor records; accepting both avoids rewriting one boundary into
  // the other merely to satisfy a checker.
  const incoming = before.events.find(event =>
    (event.type === "message.sent" || event.type === "human.message_received") &&
    event.data.messageId === visitorMessageId && event.data.to === inhabitant);
  requireEvidence(incoming, "The visitor's message was not recorded in the before snapshot.");

  const replyId = "msg-" + digest(JSON.stringify([inhabitant, "reply-" + visitorMessageId]));
  const reply = after.events.find(event => event.type === "message.sent" && event.actor === inhabitant &&
    event.data.messageId === replyId && event.data.to === incoming.actor && event.data.thread === incoming.data.thread);
  const generated = after.events.find(event => event.type === "participant.reply.generated" &&
    event.actor === inhabitant && event.data.requestMessageId === visitorMessageId &&
    typeof event.data.model === "string" && typeof event.data.provider === "string");
  requireEvidence(reply && generated &&
    after.events.findIndex(event => event.id === incoming.id) < after.events.indexOf(generated) &&
    after.events.indexOf(generated) < after.events.indexOf(reply), "A matching model reply and causal delivery were not recorded in order.");

  const { digest: recordedDigest, ...payload } = readJson(projectEvidencePath);
  requireEvidence(payload.format === "portzero.frontier-evidence/1" && recordedDigest === digest(JSON.stringify(payload)) &&
    payload.project?.inhabitantId === inhabitant, "The project evidence digest or identity did not match.");
  const step = after.events.slice(before.events.length).find(event => event.type === "project.stepped" &&
    event.actor === inhabitant && event.data.projectId === payload.project.id &&
    event.data.digest === recordedDigest && Date.parse(event.at) > cutoff && Number(event.data.modelCalls) > 0);
  requireEvidence(step, "No matching model-driven project step was recorded after departure.");

  const artifact = readJson(artifactRecordPath);
  requireEvidence(artifact.format === "portzero.frontier-artifact/1" && artifact.status === "validated" &&
    artifact.inhabitantId === inhabitant && Date.parse(artifact.createdAt) > cutoff &&
    Date.parse(artifact.createdAt) <= Date.parse(step.at) && Array.isArray(payload.project.artifacts) &&
    payload.project.artifacts.includes(artifact.id), "The project evidence does not include the participant's new validated artifact.");
  requireEvidence(artifact.sourceHash === digest(readFileSync(artifactSourcePath)), "Artifact bytes failed their recorded hash check.");

  console.log(JSON.stringify({
    recordChecksPassed: true, inhabitant, beforeHash: checkpoint.hash,
    visitorEventId: incoming.id, replyEventId: reply.id, generationEventId: generated.id,
    projectStepEventId: step.id, projectEvidenceHash: recordedDigest, artifactId: artifact.id, artifactHash: artifact.sourceHash,
  }, null, 2));
} catch (error) {
  console.error(error instanceof Error ? error.message : "First-contact evidence review failed.");
  process.exitCode = 1;
} finally {
  rmSync(root, { recursive: true, force: true });
}
