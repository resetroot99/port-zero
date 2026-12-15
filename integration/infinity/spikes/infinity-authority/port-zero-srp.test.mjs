import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createPortZeroSrp } from './port-zero-srp.mjs';

test('rejects a forged causal event without advancing the saved cursor', async () => {
  const server = createServer((_req, res) => {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ format: 'portzero.srp-digest/1', humanId: 'test-human', cursors: { events: 1, messages: 0 },
      events: [{ id: 'forged', prevHash: '', hash: 'a'.repeat(64) }], messages: [],
      world: { inhabitants: [{ id: 'test-agent', name: 'Test', status: 'active' }], projects: [], availability: { supervisor: 'running' } } }));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const covenantId = '12345678-1234-1234-1234-123456789abc';
  const adapter = createPortZeroSrp({ url: `http://127.0.0.1:${server.address().port}`, keyId: 'test', secret: 'test-secret-at-least-thirty-two-characters',
    covenantId, humanId: 'test-human', humanName: 'Test', inhabitantId: 'test-agent' });
  try { await assert.rejects(adapter.read(covenantId), { status: 409 }); }
  finally { adapter.close(); await new Promise(resolve => server.close(resolve)); }
});
