// Disposable, operator-supervised experiment. Docker is a test boundary here,
// not the production Linux habitat or evidence of first contact. No cleanup is
// performed: stopped test containers and scratch state remain for inspection.
import { chmodSync, mkdirSync, mkdtempSync, readdirSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { resolve } from 'node:path';
import { FrontierAgent } from '../src/frontier/agent';
import { ArtifactRegistry } from '../src/frontier/artifacts';
import type { HabitatManager } from '../src/frontier/habitat';
import { ContinuumStore } from '../src/continuum/store';
import { ContinuumSupervisor } from '../src/continuum/supervisor';
import { ContinuumTools } from '../src/continuum/tools';
import { ModelGateway } from '../src/continuum/model-gateway';
import { OpenAICompatibleChat } from '../src/runtime/openai-chat';

const exec = promisify(execFile);
const parent = resolve('/Users/v3ctor/Documents/Codex/2026-12-14/yes-that-is-the-correct-next/work');
const root = mkdtempSync(resolve(parent, 'isolated-artifact-'));
chmodSync(root, 0o755);
const workspace = resolve(root, 'workspace'), shared = resolve(root, 'shared');
mkdirSync(workspace, { mode: 0o755 }); mkdirSync(shared, { mode: 0o700 });
const store = new ContinuumStore({ root: resolve(root, 'continuum'), globalTokenLimit: 60000, inhabitantTokenLimit: 60000 });
store.createInhabitant({ id: 'TEST-001', name: 'Test inhabitant', habitatId: 'test-habitat' });
const gateway = new ModelGateway(store, [{ id: 'local', capabilities: ['reasoning'], inputUsdPerMillion: 0, outputUsdPerMillion: 0,
  chat: new OpenAICompatibleChat({ baseUrl: 'http://127.0.0.1:11434/v1', model: process.env.INFINITY_TEST_MODEL || 'llama3.1:8b', provider: 'ollama', timeoutMs: 120000, maxContentChars: 32768 }) }]);
const manager = {
  root: resolve(root, 'frontier'),
  get: (id: string) => {
    if (id !== 'test-habitat') throw new Error('Unknown test habitat.');
    return { status: 'ready', workspace, shared, gatewayAddress: 'none', guestAddress: 'none' };
  },
  exec: async (_id: string, command: string) => {
    const started = Date.now();
    const args = ['run', '--pull=never', '--network=none', '--read-only', '--cap-drop=ALL', '--security-opt=no-new-privileges',
      '--user=65534:65534', '--pids-limit=32', '--memory=128m', '--cpus=0.5', '--tmpfs=/tmp:rw,noexec,nosuid,size=8m',
      '--mount', `type=bind,source=${workspace},target=/workspace,readonly`, '--workdir=/workspace',
      '--label=infinity.isolated-test=true', 'alpine:3', 'timeout', '-s', 'KILL', '8', 'sh', '-c', command];
    try {
      const result = await exec('docker', args, { timeout: 15000, maxBuffer: 65536 });
      return { command, exitCode: 0, stdout: result.stdout, stderr: result.stderr, durationMs: Date.now() - started, timedOut: false, truncated: false };
    } catch (error) {
      const failure = error as { code?: number | string; stdout?: string; stderr?: string; killed?: boolean };
      return { command, exitCode: typeof failure.code === 'number' ? failure.code : 1, stdout: failure.stdout ?? '', stderr: failure.stderr ?? '',
        durationMs: Date.now() - started, timedOut: failure.killed === true || failure.code === 137 || failure.code === 124, truncated: false };
    }
  },
} as unknown as HabitatManager;
const artifacts = new ArtifactRegistry({ manager });
let supervisor: ContinuumSupervisor;
const agent = new FrontierAgent({ manager, artifacts, chat: gateway.forInhabitant('TEST-001'), maxSteps: 20, maxModelCalls: 20,
  continuum: new ContinuumTools({ store, world: () => supervisor.world() }),
  environmentContext: 'This is a disposable offline test environment, not the normal habitat. Choose and independently build one small useful offline artifact; choose its purpose yourself. Network access, browser, services and /shared are unavailable. Terminal commands run as an unprivileged user in an Alpine container with BusyBox shell only; /workspace is read-only to commands. Create or edit files in /workspace with the file.write action using args.path and full source in args.content, not shell redirection. To run a shell script without executable permissions use sh /workspace/your-file.sh. Test the file honestly and register it with artifact.publish, specifying the file path and a meaningful testCommand.' });
supervisor = new ContinuumSupervisor({ store, agentFor: () => agent, maxConcurrent: 1, budgetCheckTokens: 2000 });
for (let i = 0; i < 20; i++) await supervisor.tick();
const project = agent.listProjects()[0];
if (!project) throw new Error('No project created.');
const evidence = agent.writeEvidence(project);
console.log(JSON.stringify({ kind: 'test-only model-driven project; disposable Docker boundary, not first contact',
  project: { id: project.id, status: project.status, objective: project.objective, calls: project.modelCalls,
    actions: project.steps.map(s => ({ action: s.action.action, ok: s.result.ok, error: s.error ?? s.result.error })) },
  artifacts: artifacts.list().map(a => ({ id: a.id, name: a.name, status: a.status, sourceHash: a.sourceHash, tests: a.tests,
    sourceHashVerified: artifacts.verify(a.id).ok })), workspaceEntries: readdirSync(workspace), digest: evidence.digest, chain: store.verify(), stateRoot: root }));
