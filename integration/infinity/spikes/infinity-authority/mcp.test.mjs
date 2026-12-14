import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import test from 'node:test';
import { decodeAddress, encodeAddress } from '../infinity-core/address.ts';
import { replayCivilization } from '../infinity-core/civilization.ts';
import { createCovenant, createJournal } from '../infinity-core/covenant.ts';
import { FRONTIER_ROOT } from '../infinity-core/frontier.ts';
import { interactWithRefuge, pairedRefuge } from '../infinity-core/refuge.ts';
import { MCP_PROTOCOL_VERSION, handleMcp } from './mcp.mjs';
import { createUniverseServer } from './server.mjs';
import { openAuthority } from './store.mjs';

const clientInfo = { name: 'infinity-test-client', version: '1.0.0' };
const settlement = encodeAddress({ ...decodeAddress(FRONTIER_ROOT), veil: 3 });
const stillwater = pairedRefuge(settlement);
const research = { kind: 'start_research', address: settlement };

function frontierJourney() {
  const covenant = createCovenant(randomUUID(), 'continue');
  const journal = { ...createJournal(covenant), generatorVersion: 1, checkpoint: 'frontier', address: stillwater,
    attuned: [FRONTIER_ROOT], equipment: 'drive', crossings: 6, foundries: [{ address: settlement, crossing: 0 }] };
  assert.ok(interactWithRefuge(journal, stillwater, 'survey'));
  journal.address = settlement;
  return { covenant, journal };
}

async function startServer(t) {
  const store = openAuthority(':memory:');
  const server = createUniverseServer({ store, publicOrigin: 'https://infinity.example' });
  const listening = once(server, 'listening');
  server.listen(0, '127.0.0.1');
  await listening;
  t.after(async () => {
    try { await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())); }
    finally { store.close(); }
  });
  return { store, url: `http://127.0.0.1:${server.address().port}` };
}

// A wire client, independent of the MCP handler, with stateless and handshake request modes.
function makeClient(url, token, { version = MCP_PROTOCOL_VERSION } = {}) {
  let id = 0;
  const modern = version === MCP_PROTOCOL_VERSION;
  async function send(method, params = {}, { notification = false, headers = {} } = {}) {
    const rpc = { jsonrpc: '2.0', ...(!notification && { id: ++id }), method, params };
    const requestHeaders = { 'content-type': 'application/json', accept: 'application/json, text/event-stream',
      ...(token && { authorization: `Bearer ${token}` }) };
    if (modern) {
      rpc.params = { _meta: { 'io.modelcontextprotocol/protocolVersion': version,
        'io.modelcontextprotocol/clientInfo': clientInfo, 'io.modelcontextprotocol/clientCapabilities': {} }, ...params };
      requestHeaders['mcp-method'] = method;
      if (method === 'tools/call') requestHeaders['mcp-name'] = params.name;
    }
    if (method !== 'initialize') requestHeaders['mcp-protocol-version'] = version;
    const response = await fetch(`${url}/mcp`, { method: 'POST', headers: { ...requestHeaders, ...headers }, body: JSON.stringify(rpc) });
    const body = response.status !== 202 ? await response.json() : await response.text();
    if (response.ok && response.status !== 202) assert.equal(body.id, rpc.id);
    return { status: response.status, headers: response.headers, body };
  }
  const call = async (name, args = {}, options) => {
    const response = await send('tools/call', { name, arguments: args }, options);
    assert.equal(response.status, 200);
    return response.body.result;
  };
  return { send, call };
}

function readData(result) {
  assert.equal(result.isError, undefined);
  assert.deepEqual(JSON.parse(result.content[0].text), result.structuredContent);
  return result.structuredContent;
}

async function apiAction(url, token, action, expectedRevision) {
  const response = await fetch(`${url}/api/infinity/commit`, {
    method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ command: action, expectedRevision, idempotencyKey: randomUUID(), confirmed: true }),
  });
  assert.equal(response.status, 200);
  return response.json();
}

test('modern and handshake clients discover tools over authenticated Streamable HTTP', async t => {
  const { store, url } = await startServer(t);
  const { covenant, journal } = frontierJourney();
  const { token } = store.createAccount(covenant, journal);
  const modern = makeClient(url, token);
  const discovery = await modern.send('server/discover');
  assert.equal(discovery.status, 200);
  assert.equal(discovery.headers.get('mcp-session-id'), null);
  assert.equal(discovery.headers.get('cache-control'), 'no-store');
  assert.equal(discovery.body.result.resultType, 'complete');
  assert.deepEqual(discovery.body.result.capabilities.tools, {});
  assert.ok(discovery.body.result.supportedVersions.includes('2025-11-25'));
  assert.equal((await modern.send('ping')).body.result.resultType, 'complete');
  const tools = (await modern.send('tools/list')).body.result.tools;
  assert.ok(tools.find(tool => tool.name === 'get_civilization').annotations.readOnlyHint);
  assert.equal(tools.find(tool => tool.name === 'commit_action').annotations.readOnlyHint, false);
  assert.equal(tools.some(tool => tool.name === 'dispatch_expedition'), false);

  const legacy = makeClient(url, token, { version: '2025-11-25' });
  const init = await legacy.send('initialize', { protocolVersion: '2025-11-25', capabilities: {}, clientInfo });
  assert.equal(init.body.result.protocolVersion, '2025-11-25');
  assert.equal(init.body.result.resultType, undefined);
  const previous = await legacy.send('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo });
  assert.equal(previous.body.result.protocolVersion, '2025-06-18');
  const unimplemented = await legacy.send('initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo });
  assert.equal(unimplemented.body.result.protocolVersion, '2025-11-25');
  const acknowledgement = await legacy.send('notifications/initialized', {}, { notification: true });
  assert.equal(acknowledgement.status, 202);
  assert.equal(acknowledgement.body, '');
  assert.deepEqual((await legacy.send('tools/list')).body.result.tools, tools);
  assert.equal((await fetch(`${url}/mcp`, {
    headers: { authorization: `Bearer ${token}`, accept: 'text/event-stream' },
  })).status, 405);
});

test('confirmed MCP research appears in the web API and a web discovery becomes a grounded conversational callback', async t => {
  const { store, url } = await startServer(t);
  const { covenant, journal } = frontierJourney();
  const { token, accountId } = store.createAccount(covenant, journal);
  const mcp = makeClient(url, token);
  const report = readData(await mcp.call('get_civilization', { address: settlement }));
  const expected = replayCivilization(journal.foundries[0], journal.crossings, []);
  assert.equal(report.population, expected.population);
  assert.equal(report.food, expected.food);
  assert.match(readData(await mcp.call('speak_to_companion')).message, /Equilibrium.*Stillwater/);
  const preview = readData(await mcp.call('start_research', { address: settlement }));
  assert.equal(preview.effect.target, stillwater);
  assert.equal(preview.requiresConfirmation, true);
  assert.equal(store.history(accountId).length, 1);
  const operation = { command: preview.command, expectedRevision: preview.revision, idempotencyKey: randomUUID(), confirmed: true };
  const committed = readData(await mcp.call('commit_action', operation));
  assert.equal(committed.revision, 1);
  assert.equal(committed.replayed, false);
  assert.equal(readData(await mcp.call('commit_action', operation)).replayed, true);
  const web = await fetch(`${url}/api/infinity/state`, { headers: { authorization: `Bearer ${token}` } }).then(response => response.json());
  assert.equal(web.projects[0].id, committed.event.detail.id);
  assert.equal(web.projects[0].target, stillwater);
  assert.equal(readData(await mcp.call('get_active_projects')).projects[0].id, web.projects[0].id);

  await apiAction(url, token, { kind: 'visit_region', address: stillwater }, 1);
  const finished = await apiAction(url, token, { kind: 'complete_survey', projectId: web.projects[0].id, answer: 'outside' }, 2);
  const archive = readData(await mcp.call('search_archive', { query: 'new stillwater survey' }));
  assert.equal(archive.entries.length, 1);
  assert.deepEqual(archive.entries[0].sourceEventIds, [finished.event.id]);
  const callback = readData(await mcp.call('speak_to_companion')).callback;
  assert.deepEqual(callback.sourceEventIds, [store.history(accountId)[0].id, finished.event.id]);
  assert.equal(readData(await mcp.call('get_active_projects')).projects.length, 0);
});

test('invalid and unconfirmed operations cannot write or cross account boundaries', async t => {
  const { store, url } = await startServer(t);
  const { covenant, journal } = frontierJourney();
  const first = store.createAccount(covenant, journal);
  const other = createCovenant(randomUUID(), 'promise');
  const second = store.createAccount(other, createJournal(other));
  const mcp = makeClient(url, first.token);
  const isolated = makeClient(url, second.token);
  const operation = { command: research, expectedRevision: 0, idempotencyKey: randomUUID(), confirmed: true };
  assert.equal((await makeClient(url).send('tools/list')).status, 401);
  assert.equal((await mcp.send('tools/list', {}, { headers: { origin: 'https://untrusted.example' } })).status, 403);
  assert.equal((await mcp.send('tools/list', {}, { headers: { origin: 'http://attacker.example', host: 'attacker.example' } })).status, 403);
  assert.equal((await mcp.call('commit_action', { ...operation, confirmed: false })).isError, true);
  assert.equal((await mcp.call('commit_action', { ...operation, accountId: second.accountId })).isError, true);
  assert.equal((await mcp.call('commit_action', { ...operation, command: { kind: 'visit_region', address: stillwater } })).isError, true);
  assert.equal((await mcp.send('tools/call', { name: 'commit_action', arguments: operation }, { notification: true })).status, 202);
  assert.equal((await mcp.call('update_imprint', { confirmed: true, profile: { version: 1, consent: true, history: ['private'] } })).isError, true);
  assert.equal((await mcp.call('get_journey_memory', { limit: 1000 })).isError, true);
  assert.equal((await isolated.call('commit_action', operation)).structuredContent.code, 'research_unavailable');
  assert.equal(readData(await isolated.call('get_civilization', { address: settlement })).found, false);
  assert.equal(store.history(first.accountId).length, 1);
  assert.equal(store.history(second.accountId).length, 1);
  assert.equal(store.getImprint(first.accountId), null);
});

test('approved MCP profiles change optional expedition suggestions without changing the journey', async t => {
  const { store, url } = await startServer(t);
  const { covenant, journal } = frontierJourney();
  const { token, accountId } = store.createAccount(covenant, journal);
  const mcp = makeClient(url, token);
  const saved = store.snapshot(accountId);
  const profile = { version: 1, consent: true, interests: ['astronomy'] };
  assert.equal((await mcp.call('update_imprint', { profile, confirmed: false })).isError, true);
  assert.equal(readData(await mcp.call('get_imprint')).profile, null);
  assert.deepEqual(readData(await mcp.call('update_imprint', { profile, confirmed: true })).profile, profile);
  assert.deepEqual(readData(await mcp.call('get_imprint')).profile, profile);
  const first = readData(await mcp.call('plan_expedition', { minutes: 5 })).expedition;
  assert.equal(first.interest, 'astronomy');
  assert.equal(first.generatorVersion, saved.journal.generatorVersion);
  await mcp.call('update_imprint', { profile: { ...profile, interests: ['engineering'] }, confirmed: true });
  const second = readData(await mcp.call('plan_expedition', { minutes: 5 })).expedition;
  assert.equal(second.interest, 'engineering');
  assert.notEqual(second.objective, first.objective);
  assert.equal(second.origin, first.origin);
  assert.equal((await mcp.call('delete_imprint', { confirmed: false })).isError, true);
  assert.equal(readData(await mcp.call('delete_imprint', { confirmed: true })).deleted, true);
  assert.equal(readData(await mcp.call('get_imprint')).profile, null);
  assert.deepEqual(store.snapshot(accountId), saved);
  assert.equal(store.history(accountId).length, 1);
});

test('modern protocol rejects missing or conflicting metadata and supports encoded names', async t => {
  const { store, url } = await startServer(t);
  const { covenant, journal } = frontierJourney();
  const { token } = store.createAccount(covenant, journal);
  const mcp = makeClient(url, token);
  const statelessUnknown = await mcp.send('not/a/method');
  assert.equal(statelessUnknown.status, 404);
  assert.equal(statelessUnknown.body.error.code, -32601);
  const unsupported = await mcp.send('server/discover', {}, { headers: { 'mcp-protocol-version': '2030-01-01' } });
  assert.equal(unsupported.status, 400);
  assert.equal(unsupported.body.error.code, -32022);
  assert.ok(unsupported.body.error.data.supported.includes(MCP_PROTOCOL_VERSION));
  const wrongMethod = await mcp.send('tools/list', {}, { headers: { 'mcp-method': 'tools/call' } });
  assert.equal(wrongMethod.status, 400);
  assert.equal(wrongMethod.body.error.code, -32020);
  const missingCapabilities = await mcp.send('server/discover', { _meta: { 'io.modelcontextprotocol/protocolVersion': MCP_PROTOCOL_VERSION } });
  assert.equal(missingCapabilities.status, 400);
  assert.equal(missingCapabilities.body.error.code, -32602);
  const wrongName = await mcp.send('tools/call', { name: 'get_civilization', arguments: {} }, { headers: { 'mcp-name': 'get_traveler' } });
  assert.equal(wrongName.status, 400);
  assert.equal(wrongName.body.error.code, -32020);
  const encodedName = `=?base64?${Buffer.from('get_civilization').toString('base64')}?=`;
  assert.equal(readData(await mcp.call('get_civilization', {}, { headers: { 'mcp-name': encodedName } })).address, settlement);
});

test('intraprocess handler has a bounded tool surface and keeps unexpected errors private', async () => {
  const toolsList = await handleMcp({ jsonrpc: '2.0', id: 'list', method: 'tools/list' }, { snapshot() {} });
  assert.equal(toolsList.result.tools.some(tool => tool.name === 'commit_action'), false);
  assert.equal(toolsList.result.tools.some(tool => tool.name === 'get_imprint'), false);
  const result = await handleMcp({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'get_inventory' } }, {
    snapshot() { throw new Error('an internal path and diagnostics'); },
  });
  assert.equal(result.error.code, -32603);
  assert.doesNotMatch(result.error.message, /internal path/);
  assert.equal((await handleMcp([{ jsonrpc: '2.0', method: 'ping', id: 1 }], {})).error.code, -32600);
});
