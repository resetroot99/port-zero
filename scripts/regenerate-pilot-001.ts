// Archival utility preserved from the ignored Genesis IV runtime state.
// It requires a local .portzero-frontier directory containing pilot-001.
// It is not run by the build or test gate.

import { resolve } from "node:path";
import { FrontierAgent } from "../src/frontier/agent";
import { ArtifactRegistry } from "../src/frontier/artifacts";
import { HabitatManager } from "../src/frontier/habitat";
import { LeaseRegistry } from "../src/frontier/leases";

const root = resolve(".portzero-frontier");
const manager = new HabitatManager({ root });
const agent = new FrontierAgent({
  root,
  manager,
  artifacts: new ArtifactRegistry({ manager }),
  leases: new LeaseRegistry(root),
  maxSteps: 9,
  maxModelCalls: 9,
  maxTokens: 250_000,
  maxWallMs: 20 * 60_000,
});

const project = agent.loadProject("pilot-001");
if (project.status !== "completed") throw new Error(`pilot-001 is ${project.status}, not completed`);
project.objectiveStatus = "completed";
project.artifacts = project.artifacts ?? [];
project.pauseReason = "completed";
agent.saveProject(project);
console.log(JSON.stringify(agent.writeEvidence(project), null, 2));
