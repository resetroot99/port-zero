import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { createCovenant, createJournal } from '../infinity-core/covenant.ts';
import { createUniverseServer } from './server.mjs';
import { openAuthority } from './store.mjs';
import { readPortZeroArchive } from './port-zero.mjs';

const bytes = await readFile(new URL('../../../../public/runtime/continuity/I-001.json', import.meta.url));
const approved = '9b9a3b476813ebffef6522634fbd40616d2fa6e1f99c49ea4c062c18650c382c';

function localFixture(edit) {
  const { checksum, ...record } = JSON.parse(bytes);
  edit(record);
  function ordered(value) {
    if (Array.isArray(value)) return value.map(ordered);
    if (value && typeof value === 'object') {
      return Object.fromEntries(Object.entries(value).sort(([left], [right]) => left < right ? -1 : Number(left > right))
        .map(([key, item]) => [key, ordered(item)]));
    }
    return value;
  }
  const pin = createHash('sha256').update(JSON.stringify(ordered(record))).digest('hex');
  return [Buffer.from(JSON.stringify({ ...record, checksum: pin })), pin];
}

test('the published Port Zero export preserves Noa’s source identity and causal records', () => {
  const archive = readPortZeroArchive(bytes, approved);
  assert.deepEqual(archive.identity, { id: 'I-001', name: 'Noa Lund', generation: 1, worldAddress: 'pz://genesis/I-001' });
  const original = JSON.parse(bytes);
  assert.equal(archive.mode, 'historical-record');
  assert.equal(archive.source.checksum, approved);
  assert.deepEqual(archive.events.map(item => item.id), original.events.map(item => item.id));
  assert.deepEqual(archive.memories.map(item => item.id), original.inhabitant.memory.map(item => item.id));
  assert.equal(new Set(archive.memories.map(item => item.index)).size, original.inhabitant.memory.length);
  assert.equal(archive.artifacts[0].codeHash, original.artifacts[0].codeHash);
  assert.equal('code' in archive.artifacts[0], false);
  assert.equal('workspace' in archive, false);
  assert.equal('capabilities' in archive, false);
  assert.equal('data' in archive.events[0], false);
});

test('tampering, unsupported versions and invalid published-schema fields fail closed', () => {
  assert.throws(() => readPortZeroArchive(bytes, '0'.repeat(64)), /checksum/);
  const altered = Buffer.from(bytes.toString().replace('Noa Lund', 'Fake Record'));
  assert.throws(() => readPortZeroArchive(altered, approved), /checksum/);
  assert.throws(() => readPortZeroArchive(...localFixture(packet => packet.version = '0.2.0')), /version/);
  assert.throws(() => readPortZeroArchive(...localFixture(packet => packet.inhabitant.identity.generation = 0)), /schema/);
  assert.throws(() => readPortZeroArchive(Buffer.alloc(257 * 1024), approved), /size limit/);
});

test('approved digests cannot conceal inconsistency or substitute executable artifact source', () => {
  for (const edit of [
    packet => packet.source.worldAddress = 'pz://different',
    packet => packet.events[1].id = packet.events[0].id,
    packet => packet.events.at(-1).tick = 0,
    packet => packet.artifacts[0].code += '\n// changed',
  ]) assert.throws(() => readPortZeroArchive(...localFixture(edit)), /provenance/);
});

test('archive transport needs a Covenant credential and writes no journey or project state', async t => {
  const store = openAuthority(':memory:');
  const covenant = createCovenant(randomUUID(), 'continue');
  const { accountId, token } = store.createAccount(covenant, createJournal(covenant));
  const previous = store.history(accountId);
  const servers = [createUniverseServer({ store }), createUniverseServer({ store, portZeroArchive: readPortZeroArchive(bytes, approved) })];
  t.after(async () => {
    await Promise.all(servers.map(server => new Promise(resolve => server.close(resolve))));
    store.close();
  });
  for (const server of servers) await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = server => `http://127.0.0.1:${server.address().port}/api/infinity/port-zero/archive`;
  const headers = { Authorization: `Bearer ${token}` };
  assert.equal((await fetch(url(servers[0]), { headers })).status, 404);
  assert.equal((await fetch(url(servers[1]))).status, 401);
  assert.equal((await fetch(url(servers[1]), { headers, method: 'POST' })).status, 404);
  const reply = await fetch(url(servers[1]), { headers });
  assert.equal(reply.status, 200);
  assert.equal(reply.headers.get('cache-control'), 'no-store');
  assert.equal((await reply.json()).source.checksum, approved);
  assert.deepEqual(store.history(accountId), previous);
});
