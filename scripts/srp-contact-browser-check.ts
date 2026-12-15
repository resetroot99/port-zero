// Isolated browser integration test. All identities, state and replies are test-only.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { ContinuumStore } from '../src/continuum/store';
import { ContinuumControlPlane } from '../src/continuum/control-plane';
import { SrpBridge } from '../src/bridge/server';
import { ModelGateway } from '../src/continuum/model-gateway';
import { OpenAICompatibleChat } from '../src/runtime/openai-chat';
import { answerSrpMail } from '../src/continuum/srp-mail';
import { FrontierAgent } from '../src/frontier/agent';
import type { HabitatManager } from '../src/frontier/habitat';
import { ContinuumSupervisor } from '../src/continuum/supervisor';
import { createCovenant, createJournal } from '../integration/infinity/spikes/infinity-core/covenant';
import { FRONTIER_ROOT } from '../integration/infinity/spikes/infinity-core/frontier';
import { openAuthority } from '../integration/infinity/spikes/infinity-authority/store.mjs';
import { createUniverseServer } from '../integration/infinity/spikes/infinity-authority/server.mjs';
import { createPortZeroSrp } from '../integration/infinity/spikes/infinity-authority/port-zero-srp.mjs';

const root = await mkdtemp(resolve(tmpdir(), 'infinity-srp-browser-test-'));
const captures = process.env.INFINITY_TEST_CAPTURES;
if (!captures) throw new Error('Set INFINITY_TEST_CAPTURES to a private test output directory.');
await mkdir(captures, { recursive: true });
const store = new ContinuumStore({ root: resolve(root, 'continuum') });
store.createInhabitant({ id: 'TEST-001', name: 'Test inhabitant', habitatId: 'test-habitat' });
const secret = 'isolated-browser-test-secret-at-least-32-characters';
const upstreamToken = 'isolated-upstream-service-token';
const plane = new ContinuumControlPlane({ store, srpToken: upstreamToken, host: '127.0.0.1', port: 0,
  world: () => store.publicWorld({ host: 'test', processStartedAt: new Date().toISOString(), supervisor: 'running', projects: [], services: 0, artifacts: 0, externalActions: 0, externalAuthorized: 0, activeLeases: 0 }),
  supervisorStatus: () => ({ running: true }) });
await plane.start();
const bridge = new SrpBridge({ host: '127.0.0.1', port: 0, upstreamUrl: `http://127.0.0.1:${plane.address.port}`,
  upstreamToken, secret, keyId: 'test', statePath: resolve(root, 'bridge.json'), bodyLimitBytes: 65536,
  clockSkewSeconds: 300, requestTimeoutMs: 5000, rateLimitPerMinute: 10000 });
await bridge.start();
const authority = openAuthority(resolve(root, 'authority.sqlite'));
const covenant = createCovenant(randomUUID(), 'promise');
const account = authority.createAccount(covenant, { ...createJournal(covenant), checkpoint: 'frontier', address: FRONTIER_ROOT });
const options = { url: `http://127.0.0.1:${bridge.address.port}`, keyId: 'test', secret, covenantId: covenant.id,
  humanId: 'test-human', humanName: 'Test human', inhabitantId: 'TEST-001', cachePath: resolve(root, 'contact.sqlite') };
let adapter = createPortZeroSrp(options);
const contact = { available: (...args: any[]) => adapter.available(...args), read: (...args: any[]) => adapter.read(...args),
  ask: (...args: any[]) => adapter.ask(...args), presence: (...args: any[]) => adapter.presence(...args) };
const server = createUniverseServer({ store: authority, portZeroLive: contact as never, architectProvider: undefined, catalog: undefined,
  webRoot: resolve('integration/infinity/spikes/infinity-combat-lab/dist') });
await new Promise<void>((done, reject) => server.once('error', reject).listen(0, '127.0.0.1', done));
const address = server.address();
if (!address || typeof address === 'string') throw new Error('No test server port');
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true,
  args: ['--use-angle=swiftshader'] });
const errors: string[] = [];
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  await context.addInitScript(token => sessionStorage.setItem('infinity.recovery.session', token), account.token);
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  await page.goto(`http://127.0.0.1:${address.port}/awakening/`);
  await page.locator('#continuity').waitFor({ state: 'visible' });
  await page.locator('#continuity > summary').click();
  await page.locator('#port-zero-contact').waitFor({ state: 'visible' });
  await page.locator('#port-zero-contact > summary').click();
  await page.locator('#port-zero-enter').click();
  await page.getByText('Entry recorded.', { exact: true }).waitFor();
  await page.locator('#port-zero-text').fill('What are you working on?');
  await page.locator('#port-zero-message button[type=submit]').click();
  await page.locator('#port-zero-contact-status').getByText(/Message delivered/).waitFor();
  await page.locator('#port-zero-leave').click();
  await page.getByText('Departure recorded.', { exact: true }).waitFor();
  await page.screenshot({ path: resolve(captures, 'departure.png'), fullPage: true });
  const prior = store.listHumanMessages('test-human');
  assert.equal(prior.messages.length, 1);
  assert.equal(store.listEventsPage().events.filter(e => e.type === 'human.entered').length, 1);
  assert.equal(store.listEventsPage().events.filter(e => e.type === 'human.left').length, 1);
  await page.close();
  // One real supervisor cycle after departure; the test habitat denies terminal
  // execution and does not represent the production Linux isolation boundary.
  const gateway = new ModelGateway(store, [{ id: 'local-test', capabilities: ['mail', 'reasoning'], inputUsdPerMillion: 0, outputUsdPerMillion: 0,
    chat: new OpenAICompatibleChat({ baseUrl: 'http://127.0.0.1:11434/v1', model: 'llama3.1:8b', provider: 'ollama', timeoutMs: 120000 }) }]);
  const workspace = resolve(root, 'workspace'), shared = resolve(root, 'shared');
  await mkdir(workspace); await mkdir(shared);
  const manager = { root: resolve(root, 'frontier'), get: () => ({ status: 'ready', workspace, shared, gatewayAddress: 'none', guestAddress: 'none' }),
    exec: async () => { throw new Error('Terminal execution disabled in browser test.'); } } as unknown as HabitatManager;
  const agent = new FrontierAgent({ manager, chat: gateway.forInhabitant('TEST-001'), maxSteps: 1, maxModelCalls: 1 });
  let supervisor: ContinuumSupervisor;
  supervisor = new ContinuumSupervisor({ store, agentFor: () => agent, maxConcurrent: 1,
    afterCycle: () => answerSrpMail({ store, gateway, humanId: 'test-human', inhabitant: 'TEST-001', projects: supervisor.world().projects }) });
  await supervisor.tick();
  const reply = store.listHumanMessages('test-human').messages.at(-1);
  assert.ok(reply && reply.from === 'TEST-001' && reply.causalEventId);
  adapter.close();
  adapter = createPortZeroSrp(options);
  const returned = await context.newPage();
  returned.on('pageerror', error => errors.push(error.message));
  returned.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  await returned.goto(`http://127.0.0.1:${address.port}/awakening/`);
  await returned.locator('#continuity').waitFor({ state: 'visible' });
  await returned.locator('#continuity > summary').click();
  await returned.locator('#port-zero-contact').waitFor({ state: 'visible' });
  await returned.locator('#port-zero-contact > summary').click();
  await returned.locator('#port-zero-refresh').click();
  await returned.getByText(reply.body, { exact: false }).waitFor();
  await returned.screenshot({ path: resolve(captures, 'return.png'), fullPage: true });
  assert.equal(errors.length, 0, errors.join('\n'));
  assert.equal(store.verify().ok, true);
  console.log(JSON.stringify({ result: 'passed', kind: 'one supervisor cycle with disposable state and restricted test habitat', model: 'llama3.1:8b',
    eventChain: store.verify(), screenshots: ['departure.png', 'return.png'] }));
  await context.close();
} finally {
  await browser.close();
  await new Promise<void>(done => server.close(() => done()));
  adapter.close(); authority.close(); await bridge.stop(); await plane.stop();
}
