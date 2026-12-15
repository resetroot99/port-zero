import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createHash, createHmac } from 'node:crypto';
import { createSrpClient } from './srp-client.mjs';

test('SRP client signs exact request bytes and uses fresh nonces', async () => {
  const secret = 'test-secret-at-least-thirty-two-characters';
  const nonces = new Set();
  const server = createServer(async (req, res) => {
    const parts = []; for await (const part of req) parts.push(part);
    const body = Buffer.concat(parts);
    const nonce = req.headers['x-srp-nonce'];
    const canonical = ['v1', 'test', req.headers['x-srp-timestamp'], nonce, req.method, req.url, createHash('sha256').update(body).digest('hex')].join('\n');
    const expected = createHmac('sha256', secret).update(canonical).digest('hex');
    const valid = expected === req.headers['x-srp-signature'] && !nonces.has(nonce);
    nonces.add(nonce);
    res.writeHead(valid ? 200 : 401, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: valid }));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const client = createSrpClient({ url: `http://127.0.0.1:${server.address().port}`, keyId: 'test', secret });
    assert.equal((await client.message({ idempotencyKey: 'same-request-key', body: 'hello' })).ok, true);
    assert.equal((await client.message({ idempotencyKey: 'same-request-key', body: 'hello' })).ok, true);
    assert.equal((await client.digest({ humanId: 'test-user', afterEvent: 4 })).ok, true);
    assert.equal(nonces.size, 3);
    assert.throws(() => createSrpClient({ url: 'http://0.0.0.0:8788', keyId: 'test', secret }));
  } finally { await new Promise(resolve => server.close(resolve)); }
});
