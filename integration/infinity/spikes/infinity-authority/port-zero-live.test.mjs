import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { createPortZeroLive } from './port-zero-live.mjs';

test('live relay rejects responses for a different conversation thread', async () => {
  const travelerId = 'test-relay';
  const inhabitantId = 'test-inhabitant';
  const covenantId = '12345678-1234-1234-1234-123456789abc';
  const thread = 'infinity-' + createHash('sha256').update(JSON.stringify([travelerId, inhabitantId])).digest('hex').slice(0, 32);
  let wrong = false;
  const server = createServer((req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ message: {
      format: 'portzero.message/1', id: 'm1', causalEventId: 'e1', at: '2026-01-01T00:00:00Z',
      from: travelerId, to: inhabitantId, thread: wrong ? 'infinity-' + '0'.repeat(32) : thread, body: 'Hello',
    } }));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const client = createPortZeroLive({ url: `http://127.0.0.1:${server.address().port}`, token: 'test-only', covenantId, travelerId, inhabitantId });
  try {
    const input = { requestId: 'abcdefab-cdef-abcd-efab-cdefabcdefab', text: 'Hello' };
    assert.equal((await client.ask(covenantId, input)).id, 'm1');
    wrong = true;
    await assert.rejects(client.ask(covenantId, input), { status: 502 });
  } finally {
    client.close();
    await new Promise(resolve => server.close(resolve));
  }
});
