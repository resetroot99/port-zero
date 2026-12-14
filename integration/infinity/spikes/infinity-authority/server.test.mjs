import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { createCovenant, createJournal } from '../infinity-core/covenant.ts';
import { FRONTIER_ROOT } from '../infinity-core/frontier.ts';
import { openArchitectCatalog } from './architect-catalog.mjs';
import { createUniverseServer } from './server.mjs';
import { openAuthority } from './store.mjs';

test('Forge HTTP isolates a preview, requires the assigned editor and persists an approved digest', async t => {
  const store = openAuthority(':memory:');
  const catalog = openArchitectCatalog();
  const traveler = () => {
    const covenant = createCovenant(randomUUID(), 'promise');
    return store.createAccount(covenant, { ...createJournal(covenant), checkpoint: 'frontier', address: FRONTIER_ROOT });
  };
  const editor = traveler();
  const other = traveler();
  let proposed = 0;
  const architectProvider = {
    name: 'fixture',
    async propose(pin) {
      proposed++;
      return { modelVersion: 'fixture-v1', proposal: { schemaVersion: 1, ...pin, palette: 'ember', composition: 'survey-crossing' } };
    },
  };
  const server = createUniverseServer({ store, catalog, architectProvider, editorIds: [editor.accountId] });
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    store.close();
    catalog.close();
  });
  async function request(actor, path, data, expected) {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/infinity/forge/${path}`, {
      method: data ? 'POST' : 'GET',
      headers: { Authorization: `Bearer ${actor.token}`, 'Content-Type': 'application/json' },
      body: data && JSON.stringify(data),
    });
    assert.equal(response.status, expected);
    return response.json();
  }

  const draft = await request(editor, 'preview', { useProvider: true }, 200);
  assert.equal(proposed, 1);
  assert.equal(draft.provenance.modelVersion, 'fixture-v1');
  assert.equal(draft.scope, 'private-preview');
  await request(other, 'catalog/' + draft.digest, null, 404);
  const operation = { confirmed: true, digest: draft.digest };
  await request(other, 'publish', operation, 403);
  await request(editor, 'publish', { ...operation, digest: '0'.repeat(64) }, 422);
  const approval = await request(editor, 'publish', operation, 200);
  assert.equal(approval.reviewerId, editor.accountId);
  assert.equal(approval.scope, 'local-expedition-catalog');
  assert.deepEqual(await request(other, 'catalog/' + draft.digest, null, 200), approval);
  assert.deepEqual(store.snapshot(editor.accountId), editor.snapshot);
  assert.deepEqual(store.history(editor.accountId).map(event => event.kind), ['journey_imported']);
  const fallback = await request(other, 'preview', { useProvider: true }, 200);
  assert.equal(fallback.provenance.source, 'deterministic');
  assert.equal(proposed, 1);
});
