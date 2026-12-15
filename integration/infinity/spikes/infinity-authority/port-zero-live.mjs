import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';

const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/;
const HASH = /^[a-f0-9]{64}$/;
const ROUTE = '/api/integration/infinity/v1';

function failure(status, message) {
  return Object.assign(new Error(message), { status });
}

export function createPortZeroLive({ url, token, covenantId, travelerId, inhabitantId = 'I-001', cachePath = ':memory:' }) {
  const origin = new URL(url);
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(origin.hostname);
  if ((origin.protocol !== 'https:' && !(local && origin.protocol === 'http:')) ||
      origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash ||
      !UUID.test(covenantId) || typeof travelerId !== 'string' || !ID.test(travelerId) ||
      typeof inhabitantId !== 'string' || !ID.test(inhabitantId) || travelerId === inhabitantId ||
      typeof token !== 'string' || !token) throw new Error('Invalid Port Zero live pairing configuration.');

  const db = new DatabaseSync(cachePath);
  db.exec(`
    PRAGMA busy_timeout=3000;
    PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS reality_links (
      pairing TEXT PRIMARY KEY,
      state TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS reality_events (
      pairing TEXT NOT NULL,
      id TEXT NOT NULL,
      payload TEXT NOT NULL,
      PRIMARY KEY (pairing, id)
    ) STRICT;
  `);
  const key = JSON.stringify([origin.origin, covenantId, travelerId, inhabitantId]);
  const expectedThread = 'infinity-' + createHash('sha256').update(JSON.stringify([travelerId, inhabitantId])).digest('hex').slice(0, 32);
  const get = db.prepare('SELECT state FROM reality_links WHERE pairing=?');
  const save = db.prepare('INSERT INTO reality_links VALUES (?,?) ON CONFLICT(pairing) DO UPDATE SET state=excluded.state');
  const getEvent = db.prepare('SELECT payload FROM reality_events WHERE pairing=? AND id=?');
  const saveEvent = db.prepare('INSERT OR IGNORE INTO reality_events VALUES (?,?,?)');
  const recent = db.prepare('SELECT payload FROM reality_events WHERE pairing=? ORDER BY rowid DESC LIMIT 20');
  const cached = () => JSON.parse(get.get(key)?.state ?? 'null');

  async function request(path, input) {
    let response;
    try {
      response = await fetch(new URL(path, origin), {
        method: input ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.timeout(5000),
        headers: { Authorization: `Bearer ${token}`, ...(input && { 'Content-Type': 'application/json' }) },
        body: input && JSON.stringify(input),
      });
      if (!response.ok) {
        await response.body?.cancel();
        if ([401, 403].includes(response.status)) throw failure(403, 'Port Zero rejected the pairing credential.');
        if (response.status === 409) throw failure(409, 'Port Zero rejected the request or the saved causal cursor.');
        throw new Error('Upstream request failed');
      }
      const parts = [];
      let size = 0;
      for await (const part of response.body) {
        size += part.length;
        if (size > 1024 * 1024) throw new Error('Upstream response exceeds limit');
        parts.push(part);
      }
      return JSON.parse(Buffer.concat(parts, size).toString('utf8'));
    } catch (error) {
      if ([403, 409].includes(error.status)) throw error;
      throw failure(502, 'Port Zero is unreachable or returned an invalid response.');
    }
  }

  function paired(id) {
    if (id !== covenantId) throw failure(404, 'No live Port Zero pairing for this Covenant.');
  }

  function visible(message, thread) {
    return message?.format === 'portzero.message/1' && message.thread === thread &&
      typeof message.id === 'string' && typeof message.causalEventId === 'string' &&
      typeof message.at === 'string' && typeof message.body === 'string' && message.body.length <= 8000 &&
      ((message.from === travelerId && message.to === inhabitantId) ||
       (message.from === inhabitantId && message.to === travelerId));
  }

  const view = ({ id, at, from, body, causalEventId }) => ({ id, at, from, body, causalEventId });

  function merge(page, previous) {
    const { relationship, cursor, more, supervisor, messages, projects, events } = page;
    if (page.format !== 'portzero.infinity-link/1' || relationship?.relayId !== travelerId ||
        relationship.inhabitantId !== inhabitantId || typeof relationship.name !== 'string' ||
        !['active', 'paused', 'retired'].includes(relationship.status) ||
        relationship.thread !== expectedThread ||
        (previous && previous.relationship.thread !== relationship.thread) ||
        !Number.isSafeInteger(cursor?.offset) || cursor.offset < (previous?.cursor.offset ?? 0) ||
        (cursor.offset ? !HASH.test(cursor.hash) : cursor.hash !== '') ||
        (previous && cursor.offset === previous.cursor.offset && cursor.hash !== previous.cursor.hash) ||
        typeof more !== 'boolean' || !['running','stopped'].includes(supervisor) ||
        !Array.isArray(messages) || !Array.isArray(projects) || !Array.isArray(events) ||
        events.some(event => typeof event?.id !== 'string' || !HASH.test(event.hash))) {
      throw failure(502, 'Port Zero returned an invalid synchronization page.');
    }
    const state = {
      relationship, cursor, projects, supervisor, more,
      messages: messages.filter(message => visible(message, relationship.thread)).map(view),
      syncedAt: new Date().toISOString(),
    };
    db.exec('BEGIN IMMEDIATE');
    try {
      for (const event of events) {
        const stored = getEvent.get(key, event.id);
        if (stored && JSON.parse(stored.payload).hash !== event.hash) throw failure(409, 'A previously seen Port Zero event changed.');
        saveEvent.run(key, event.id, JSON.stringify(event));
      }
      save.run(key, JSON.stringify(state));
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    return state;
  }

  function result(state, status) {
    return { status, relationship: state?.relationship ?? null, syncedAt: state?.syncedAt ?? null,
      messages: state?.messages ?? [], projects: state?.projects ?? [],
      events: recent.all(key).reverse().map(row => JSON.parse(row.payload)) };
  }

  let syncing;
  async function sync() {
    let state = cached();
    try {
      for (let page = 0; page < 3; page++) {
        const { offset, hash } = state?.cursor ?? { offset: 0, hash: '' };
        state = merge(await request(ROUTE + '?' + new URLSearchParams({ offset, hash })), state);
        if (!state.more) return result(state, state.supervisor === 'running' && state.relationship.status === 'active' ? 'live' : 'offline');
      }
      return result(state, 'stale');
    } catch (error) {
      if (error.status !== 502) throw error;
      return result(state, state ? 'stale' : 'offline');
    }
  }

  return {
    available: id => id === covenantId,
    async read(id) {
      paired(id);
      return syncing ??= sync().finally(() => { syncing = undefined; });
    },
    async ask(id, input) {
      paired(id);
      if (!input || typeof input.requestId !== 'string' || !UUID.test(input.requestId) ||
          typeof input.text !== 'string' || !input.text.trim() || input.text.length > 500 || Object.keys(input).length !== 2) {
        throw failure(400, 'A request ID and a message of up to 500 characters are required.');
      }
      const { message } = await request(ROUTE, { inhabitantId, requestId: input.requestId, text: input.text.trim() });
      if (!visible(message, expectedThread) || message.from !== travelerId || message.body !== input.text.trim()) {
        throw failure(502, 'Port Zero did not confirm the request.');
      }
      return view(message);
    },
    close() { db.close(); },
  };
}
