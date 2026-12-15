import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import { createSrpClient } from './srp-client.mjs';

const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,71}$/;
const fail = (status, message) => Object.assign(new Error(message), { status });

// One configured Covenant and inhabitant. The server authenticates the Covenant
// before calling this adapter; the human routing ID is not an authentication token.
export function createPortZeroSrp({ url, keyId, secret, covenantId, humanId, humanName, inhabitantId, cachePath = ':memory:' }) {
  if (!UUID.test(covenantId ?? '') || !ID.test(humanId ?? '') || !ID.test(inhabitantId ?? '') ||
      typeof humanName !== 'string' || !humanName.trim() || humanName.length > 80) throw new Error('Invalid SRP pairing.');
  const client = createSrpClient({ url, keyId, secret });
  const db = new DatabaseSync(cachePath);
  db.exec('PRAGMA busy_timeout=3000; PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS srp_contact (pairing TEXT PRIMARY KEY, state TEXT NOT NULL) STRICT');
  const pairing = JSON.stringify([new URL(url).origin, covenantId, humanId, inhabitantId]);
  const read = db.prepare('SELECT state FROM srp_contact WHERE pairing=?');
  const write = db.prepare('INSERT INTO srp_contact VALUES (?,?) ON CONFLICT(pairing) DO UPDATE SET state=excluded.state');
  const empty = () => ({ eventsCursor: 0, eventHead: '', messagesCursor: 0, messages: [], events: [], projects: [], relationship: null, syncedAt: null });
  const cached = () => JSON.parse(read.get(pairing)?.state ?? 'null') ?? empty();
  const paired = id => { if (id !== covenantId) throw fail(404, 'No live Port Zero pairing for this Covenant.'); };
  const view = (state, status) => ({ status, relationship: state.relationship, syncedAt: state.syncedAt,
    messages: state.messages, projects: state.projects, events: state.events });
  let syncing;
  async function sync() {
    let state = cached();
    if (typeof state.eventHead !== 'string' || (state.eventsCursor > 0 && !/^[a-f0-9]{64}$/.test(state.eventHead))) throw fail(409, 'Saved SRP cursor has no verified chain head; operator review is required.');
    try {
      for (let page = 0; page < 3; page++) {
        const result = await client.digest({ humanId, afterEvent: state.eventsCursor, afterMessage: state.messagesCursor, limit: 100 });
        const ec = result?.cursors?.events, mc = result?.cursors?.messages;
        if (result?.format !== 'portzero.srp-digest/1' || result.humanId !== humanId || !Array.isArray(result.events) ||
            !Array.isArray(result.messages) || !Number.isSafeInteger(ec) || ec < state.eventsCursor ||
            !Number.isSafeInteger(mc) || mc < state.messagesCursor || !Array.isArray(result.world?.inhabitants) ||
            !Array.isArray(result.world?.projects)) throw fail(502, 'Invalid SRP digest.');
        if (ec !== state.eventsCursor + result.events.length) throw fail(409, 'SRP event cursor diverged.');
        let head = state.eventHead;
        for (const event of result.events) {
          if (!event || typeof event !== 'object' || Array.isArray(event)) throw fail(409, 'Invalid causal event.');
          const { hash, ...payload } = event;
          if (event.prevHash !== head || typeof hash !== 'string' || !/^[a-f0-9]{64}$/.test(hash) ||
              createHash('sha256').update(JSON.stringify(payload)).digest('hex') !== hash) throw fail(409, 'SRP causal chain verification failed.');
          head = hash;
        }
        const inhabitant = result.world.inhabitants.find(item => item.id === inhabitantId);
        if (!inhabitant || typeof inhabitant.name !== 'string') throw fail(502, 'Paired inhabitant is unavailable.');
        const address = 'human.' + humanId;
        const messages = result.messages.filter(m => m?.format === 'portzero.message/1' &&
          ((m.from === address && m.to === inhabitantId) || (m.from === inhabitantId && m.to === address)) &&
          typeof m.id === 'string' && typeof m.body === 'string' && typeof m.at === 'string' && typeof m.causalEventId === 'string');
        const merge = (old, incoming) => [...new Map([...old, ...incoming].map(item => [item.id, item])).values()].slice(-100);
        state = { eventsCursor: ec, eventHead: head, messagesCursor: mc, messages: merge(state.messages, messages),
          events: merge(state.events, result.events.filter(e => e?.actor === inhabitantId && ['project.stepped', 'project.completed'].includes(e.type))
            .map(e => ({ id: e.id, type: e.type, projectId: e.data?.projectId, step: e.data?.step ?? e.data?.steps, status: e.data?.status }))),
          projects: result.world.projects.filter(p => p.inhabitantId === inhabitantId),
          relationship: { inhabitantId, name: inhabitant.name }, syncedAt: new Date().toISOString() };
        write.run(pairing, JSON.stringify(state));
        if (result.events.length < 100 && result.messages.length < 100) return view(state, result.world.availability?.supervisor === 'running' && inhabitant.status === 'active' ? 'live' : 'offline');
      }
      return view(state, 'stale');
    } catch (error) {
      if ([401, 403].includes(error.status)) throw fail(403, 'SRP pairing credential rejected.');
      if (error.status === 409) throw error;
      return view(state, state.syncedAt ? 'stale' : 'offline');
    }
  }
  return {
    available: id => id === covenantId,
    async read(id) { paired(id); return syncing ??= sync().finally(() => { syncing = undefined; }); },
    async ask(id, input) {
      paired(id);
      if (!input || Object.keys(input).length !== 2 || !UUID.test(input.requestId ?? '') || typeof input.text !== 'string' || !input.text.trim() || input.text.length > 500) throw fail(400, 'A request ID and message are required.');
      const response = await client.message({ idempotencyKey: input.requestId, human: { id: humanId, name: humanName },
        toInhabitantId: inhabitantId, subject: 'INFINITY conversation', body: input.text.trim(), thread: 'infinity-' + covenantId });
      const m = response?.message;
      if (!m || m.from !== 'human.' + humanId || m.to !== inhabitantId || m.body !== input.text.trim() || m.thread !== 'infinity-' + covenantId || !m.causalEventId) throw fail(502, 'SRP did not confirm the paired message.');
      return { id: m.id, at: m.at, from: m.from, body: m.body, causalEventId: m.causalEventId };
    },
    async presence(id, input) { paired(id); if (!input || Object.keys(input).length !== 2 || !UUID.test(input.requestId ?? '') || !['entered', 'left'].includes(input.state)) throw fail(400, 'A presence state and request ID are required.');
      return client.presence({ human: { id: humanId, name: humanName }, state: input.state, idempotencyKey: input.requestId }); },
    close() { db.close(); },
  };
}
