// Disposable model-driven scheduler probe. This is not a Linux habitat and
// deliberately denies every terminal operation and external capability.
import { mkdtempSync, mkdirSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { FrontierAgent } from '../src/frontier/agent';
import type { HabitatManager } from '../src/frontier/habitat';
import { ContinuumStore } from '../src/continuum/store';
import { ContinuumSupervisor } from '../src/continuum/supervisor';
import { ModelGateway } from '../src/continuum/model-gateway';
import { OpenAICompatibleChat } from '../src/runtime/openai-chat';
import { ContinuumTools } from '../src/continuum/tools';

const root = mkdtempSync(resolve(tmpdir(), 'infinity-isolated-model-project-'));
const model = process.env.INFINITY_TEST_MODEL ?? 'llama3.1:8b';
const store = new ContinuumStore({ root: resolve(root, 'continuum'), globalTokenLimit: 30000, inhabitantTokenLimit: 30000 });
store.createInhabitant({ id: 'TEST-001', name: 'Test inhabitant', habitatId: 'test-habitat' });
const gateway = new ModelGateway(store, [{ id: 'local', capabilities: ['reasoning'], inputUsdPerMillion: 0, outputUsdPerMillion: 0,
  chat: new OpenAICompatibleChat({ baseUrl: 'http://127.0.0.1:11434/v1', model, provider: 'ollama', timeoutMs: 120000, maxContentChars: 32768 }) }]);
const workspace = resolve(root, 'workspace'), shared = resolve(root, 'shared');
mkdirSync(workspace); mkdirSync(shared);
const manager = { root: resolve(root, 'frontier'), get: () => ({ status: 'ready', workspace, shared, gatewayAddress: 'none', guestAddress: 'none' }),
  exec: async () => { throw new Error('Terminal execution is disabled in this isolated probe.'); } } as unknown as HabitatManager;
let supervisor: ContinuumSupervisor;
const agent = new FrontierAgent({ manager, chat: gateway.forInhabitant('TEST-001'), maxSteps: 5, maxModelCalls: 5,
  continuum: new ContinuumTools({ store, world: () => supervisor.world() }) });
supervisor = new ContinuumSupervisor({ store, agentFor: () => agent, maxConcurrent: 1, budgetCheckTokens: 2000 });
for (let i = 0; i < 5; i++) await supervisor.tick();
const projects = agent.listProjects();
const project = projects[0];
if (!project) throw new Error('No project was created.');
const evidence = agent.writeEvidence(project);
console.log(JSON.stringify({ kind: 'disposable model-driven supervisor probe; terminal/network disabled', model,
  project: { id: project.id, status: project.status, objective: project.objective, calls: project.modelCalls,
    actions: project.steps.map(s => ({ action: s.action.action, ok: s.result.ok, error: s.error ?? s.result.error })) },
  evidence: { digest: evidence.digest, workspaceEntries: readdirSync(workspace) }, chain: store.verify(), stateRoot: root }));
