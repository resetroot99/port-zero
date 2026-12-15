import { createHash, createHmac, randomBytes } from 'node:crypto';

// INFINITY-owned SRP transport. Credentials never leave this server process.
export function createSrpClient({ url, keyId, secret }) {
  const origin = new URL(url);
  if (origin.protocol !== 'http:' || !['127.0.0.1', '[::1]'].includes(origin.hostname) ||
      origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash ||
      !/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(keyId ?? '') || typeof secret !== 'string' || secret.length < 32) {
    throw new Error('Invalid private SRP configuration.');
  }
  async function request(path, payload) {
    const method = payload === undefined ? 'GET' : 'POST';
    const body = payload === undefined ? '' : JSON.stringify(payload);
    const timestamp = String(Math.floor(Date.now() / 1000));
    const nonce = randomBytes(18).toString('hex');
    const digest = createHash('sha256').update(body).digest('hex');
    const canonical = ['v1', keyId, timestamp, nonce, method, path, digest].join('\n');
    const signature = createHmac('sha256', secret).update(canonical).digest('hex');
    const response = await fetch(new URL(path, origin), {
      method, redirect: 'error', signal: AbortSignal.timeout(5000),
      headers: { 'content-type': 'application/json', 'x-srp-key-id': keyId,
        'x-srp-timestamp': timestamp, 'x-srp-nonce': nonce, 'x-srp-signature': signature },
      body: payload === undefined ? undefined : body,
    });
    if (!response.ok) { await response.body?.cancel(); throw Object.assign(new Error('SRP request failed.'), { status: response.status }); }
    const chunks = []; let size = 0;
    for await (const chunk of response.body) {
      size += chunk.length;
      if (size > 1024 * 1024) throw new Error('SRP response exceeds limit.');
      chunks.push(chunk);
    }
    return JSON.parse(Buffer.concat(chunks, size).toString('utf8'));
  }
  return {
    capabilities: () => request('/srp/v1/capabilities'),
    message: input => request('/srp/v1/messages', input),
    presence: input => request('/srp/v1/presence', input),
    digest: ({ humanId, afterEvent = 0, afterMessage = 0, limit = 100 }) => {
      const query = new URLSearchParams({ humanId, afterEvent: String(afterEvent), afterMessage: String(afterMessage), limit: String(limit) });
      return request('/srp/v1/digest?' + query);
    },
  };
}
