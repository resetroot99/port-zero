import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { mkdir, readFile, stat } from 'node:fs/promises';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { openAuthority } from './store.mjs';
import { lumen, planExpedition, projectMemory } from './memory.mjs';
import { handleMcp, isModernMcp, MCP_SUPPORTED_PROTOCOL_VERSIONS, validateMcpHttp } from './mcp.mjs';
import { createOpenAIArchitectProvider, generateArchitectPreview } from './architect.mjs';
import { openArchitectCatalog } from './architect-catalog.mjs';

const api = '/api/infinity';
const maxBody = 128 * 1024;
const media = new Map([
  ['.html', 'text/html; charset=utf-8'], ['.js', 'text/javascript; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'], ['.json', 'application/json; charset=utf-8'],
  ['.wasm', 'application/wasm'], ['.png', 'image/png'], ['.svg', 'image/svg+xml'],
  ['.webp', 'image/webp'], ['.ico', 'image/x-icon'], ['.mp4', 'video/mp4'],
]);

function failure(status, message) {
  return Object.assign(new Error(message), { status });
}

function json(response, status, value, headers = {}) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...headers,
  });
  response.end(value === undefined ? undefined : JSON.stringify(value));
}

async function body(request) {
  if (request.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    throw failure(415, 'Use application/json.');
  }
  if (Number(request.headers['content-length']) > maxBody) throw failure(413, 'Request too large.');
  let size = 0;
  const parts = [];
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > maxBody) {
      request.resume();
      throw failure(413, 'Request too large.');
    }
    parts.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(parts).toString('utf8')); }
  catch { throw failure(400, 'Malformed JSON.'); }
}

async function staticFile(request, response, route, previewRoot, webRoot) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return false;
  if (route === '/awakening') {
    response.writeHead(308, { Location: '/awakening/' });
    response.end();
    return true;
  }
  const gameRoute = route.startsWith('/awakening/');
  const root = gameRoute ? webRoot : previewRoot;
  if (!root) return false;
  const asset = decodeURIComponent(gameRoute ? route.slice('/awakening/'.length) : route.slice(1));
  if (asset.split('/').some(part => part.startsWith('.') || part.includes('\\') || part.includes('\0'))) return false;
  let path = resolve(root, asset || 'index.html');
  if (!path.startsWith(root + sep)) return false;
  if (path.endsWith(sep) || route.endsWith('/') && asset) path = resolve(path, 'index.html');
  const info = await stat(path).catch(() => null);
  if (!info?.isFile()) return false;
  response.writeHead(200, {
    'Content-Length': info.size,
    'Content-Type': media.get(extname(path)) ?? 'application/octet-stream',
    'Cache-Control': 'no-cache',
  });
  if (request.method === 'HEAD') response.end();
  else createReadStream(path).on('error', () => response.destroy()).pipe(response);
  return true;
}

export function createUniverseServer({
  store, webRoot, previewRoot = null, publicOrigin = null, architectProvider, catalog, editorIds = [],
  portZeroArchive = null,
  portZeroLive = null,
}) {
  webRoot = webRoot && resolve(webRoot);
  previewRoot = previewRoot && resolve(previewRoot);
  const previews = new Map();
  let providerAvailableAt = 0;

  async function forgePreview(accountId, input) {
    if (!input || Object.keys(input).length !== 1 || typeof input.useProvider !== 'boolean') {
      throw failure(400, 'Choose whether to request a provider proposal.');
    }
    const { journal } = store.snapshot(accountId);
    if (!journal.address) throw failure(422, 'Reach the frontier to enter Private Forge.');
    const pin = { address: journal.address, generatorVersion: journal.generatorVersion };
    const now = Date.now();
    const provider = input.useProvider && now >= providerAvailableAt ? architectProvider : undefined;
    const prior = previews.get(accountId);
    if (prior?.expiresAt > now && prior.preview.proposal.address === pin.address &&
        prior.preview.proposal.generatorVersion === pin.generatorVersion && !provider) return prior.preview;
    if (provider) providerAvailableAt = now + 30_000;
    const preview = await generateArchitectPreview(pin, { provider });
    previews.delete(accountId);
    previews.set(accountId, { preview, expiresAt: now + 10 * 60_000 });
    if (previews.size > 32) previews.delete(previews.keys().next().value);
    return preview;
  }

  function publishPreview(accountId, input) {
    if (!catalog || !editorIds.includes(accountId)) throw failure(403, 'Forge publication requires an authorized editor.');
    const draft = previews.get(accountId);
    if (!input || Object.keys(input).length !== 2 || input.confirmed !== true ||
        !draft || draft.expiresAt <= Date.now() || draft.preview.digest !== input.digest) {
      throw failure(422, 'Review the current preview and confirm its exact digest.');
    }
    const { journal } = store.snapshot(accountId);
    if (journal.address !== draft.preview.proposal.address || journal.generatorVersion !== draft.preview.proposal.generatorVersion) {
      throw failure(409, 'Return to the source region or request a new preview.');
    }
    return catalog.publish(draft.preview, {
      authorized: true, address: journal.address, generatorVersion: journal.generatorVersion,
      reviewedDigest: input.digest, reviewerId: accountId,
    });
  }

  function servicesFor(accountId) {
    const snapshot = () => store.snapshot(accountId);
    const history = () => store.history(accountId);
    const getImprint = () => store.getImprint(accountId);
    return {
      snapshot, history, getImprint,
      preview: command => store.preview(accountId, command),
      commit: input => store.commit(accountId, input),
      updateImprint: input => store.setImprint(accountId, input),
      deleteImprint: () => store.setImprint(accountId, null),
      planExpedition: options => planExpedition(snapshot(), getImprint(), options),
      lumen: options => lumen(snapshot(), history(), options),
    };
  }

  return createServer({ requestTimeout: 15000, headersTimeout: 10000 }, async (request, response) => {
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Referrer-Policy', 'no-referrer');
    try {
      const route = new URL(request.url, 'http://infinity.local').pathname;
      if (!route.startsWith(api + '/') && route !== '/mcp') {
        if (await staticFile(request, response, route, previewRoot, webRoot)) return;
        return json(response, 404, { error: 'Page not found.' });
      }
      const origin = request.headers.origin;
      const port = request.socket.localPort;
      const permittedOrigin = origin === publicOrigin || origin === `http://127.0.0.1:${port}` || origin === `http://localhost:${port}`;
      if (origin && !permittedOrigin) {
        throw failure(403, 'Origin is not allowed.');
      }
      if (request.method === 'GET' && route === api + '/health') {
        return json(response, 200, {
          available: true, portZeroArchive: Boolean(portZeroArchive), portZeroContact: Boolean(portZeroLive), portZeroPresence: Boolean(portZeroLive?.presence),
        });
      }
      if (request.method === 'POST' && route === api + '/accounts') {
        const input = await body(request);
        if (!input || Object.keys(input).length !== 3 || input.consent !== true) throw failure(400, 'Approve the journey import first.');
        return json(response, 201, store.createAccount(input.covenant, input.journal));
      }
      const authorization = request.headers.authorization;
      const token = authorization?.match(/^Bearer ([A-Za-z0-9_-]{32,128})$/i)?.[1];
      const accountId = token && store.authenticate(token);
      if (!accountId) {
        return json(response, 401, { error: 'A valid Covenant recovery key is required.' }, { 'WWW-Authenticate': 'Bearer' });
      }
      const services = servicesFor(accountId);
      if (route === api + '/port-zero/contact') {
        const id = services.snapshot().covenant.id;
        if (request.method === 'GET' && portZeroLive?.available(id)) return json(response, 200, await portZeroLive.read(id));
        if (request.method === 'POST' && portZeroLive?.available(id)) return json(response, 201, await portZeroLive.ask(id, await body(request)));
        return json(response, 404, { error: 'No live Port Zero pairing for this Covenant.' });
      }
      if (route === api + '/port-zero/presence' && request.method === 'POST') {
        const id = services.snapshot().covenant.id;
        if (portZeroLive?.available(id) && portZeroLive.presence) return json(response, 200, await portZeroLive.presence(id, await body(request)));
        return json(response, 404, { error: 'No SRP presence pairing for this Covenant.' });
      }
      if (request.method === 'GET' && route.startsWith(api + '/forge/catalog/')) {
        const record = catalog?.get(route.slice((api + '/forge/catalog/').length));
        return record ? json(response, 200, record) : json(response, 404, { error: 'Expedition not found.' });
      }
      if (route === '/mcp') {
        if (request.method !== 'POST') return json(response, 405, { error: 'Use POST.' }, { Allow: 'POST' });
        const accepts = (request.headers.accept ?? '').split(',').map(type => type.trim().split(';')[0]);
        if (!accepts.includes('application/json') || !accepts.includes('text/event-stream')) {
          throw failure(406, 'Accept application/json and text/event-stream.');
        }
        const version = request.headers['mcp-protocol-version'];
        const payload = await body(request);
        const invalid = validateMcpHttp(payload, request.headers);
        if (invalid) return json(response, invalid.status, invalid.body);
        if (version && !MCP_SUPPORTED_PROTOCOL_VERSIONS.has(version)) throw failure(400, 'Unsupported MCP protocol version.');
        const result = await handleMcp(payload, services);
        if (result === null) return json(response, 202);
        return json(response, isModernMcp(payload) && result.error?.code === -32601 ? 404 : 200, result);
      }
      switch (`${request.method} ${route.slice(api.length)}`) {
        case 'GET /state': return json(response, 200, services.snapshot());
        case 'POST /preview': return json(response, 200, services.preview(await body(request)));
        case 'POST /commit': return json(response, 200, services.commit(await body(request)));
        case 'GET /memory': return json(response, 200, projectMemory(services.snapshot(), services.history()));
        case 'GET /port-zero/archive': return portZeroArchive ? json(response, 200, portZeroArchive) :
          json(response, 404, { error: 'No Port Zero archive is available.' });
        case 'GET /imprint': return json(response, 200, services.getImprint());
        case 'PUT /imprint': return json(response, 200, services.updateImprint(await body(request)));
        case 'DELETE /imprint': return json(response, 200, services.deleteImprint());
        case 'POST /expeditions': return json(response, 200, services.planExpedition(await body(request)));
        case 'POST /forge/preview': return json(response, 200, await forgePreview(accountId, await body(request)));
        case 'POST /forge/publish': return json(response, 200, publishPreview(accountId, await body(request)));
        default: return json(response, 404, { error: 'Operation not found.' });
      }
    } catch (error) {
      const status = error.status ?? error.statusCode ?? (error instanceof URIError ? 400 : 500);
      if (status >= 500) console.error('Universe operation failed', error);
      if (!response.headersSent) json(response, status, { error: status >= 500 ? 'The universe is temporarily unavailable.' : error.message });
      else response.destroy();
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const defaultPath = fileURLToPath(new URL('./.data/authority.sqlite', import.meta.url));
  const path = resolve(process.env.INFINITY_DB ?? defaultPath);
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  process.umask(0o077);
  const credential = process.env.INFINITY_PORT_ZERO_URL && process.env.CREDENTIALS_DIRECTORY
    ? await readFile(resolve(process.env.CREDENTIALS_DIRECTORY, 'port-zero-token'), 'utf8')
    : null;
  const liveConfig = {
    url: process.env.INFINITY_PORT_ZERO_URL,
    token: credential?.trim() ?? process.env.INFINITY_PORT_ZERO_TRAVELER_TOKEN,
    covenantId: process.env.INFINITY_PORT_ZERO_COVENANT_ID,
    travelerId: process.env.INFINITY_PORT_ZERO_TRAVELER_ID,
  };
  if (process.env.INFINITY_SRP_URL && Object.values(liveConfig).some(Boolean)) throw new Error('Configure only one Port Zero integration path.');
  const portZeroLive = process.env.INFINITY_SRP_URL
    ? (await import('./port-zero-srp.mjs')).createPortZeroSrp({
      url: process.env.INFINITY_SRP_URL, keyId: process.env.INFINITY_SRP_KEY_ID,
      secret: process.env.CREDENTIALS_DIRECTORY ? (await readFile(resolve(process.env.CREDENTIALS_DIRECTORY, 'srp-secret'), 'utf8')).trim() : process.env.INFINITY_SRP_SECRET,
      covenantId: process.env.INFINITY_SRP_COVENANT_ID, humanId: process.env.INFINITY_SRP_HUMAN_ID,
      humanName: process.env.INFINITY_SRP_HUMAN_NAME, inhabitantId: process.env.INFINITY_SRP_INHABITANT_ID,
      cachePath: path + '.srp.sqlite',
    })
    : Object.values(liveConfig).some(Boolean)
    ? (await import('./port-zero-live.mjs')).createPortZeroLive({
      ...liveConfig, inhabitantId: process.env.INFINITY_PORT_ZERO_INHABITANT_ID, cachePath: path + '.reality.sqlite',
    })
    : null;
  const archivePath = process.env.INFINITY_PORT_ZERO_ARCHIVE;
  const archiveChecksum = process.env.INFINITY_PORT_ZERO_CHECKSUM;
  if (Boolean(archivePath) !== Boolean(archiveChecksum)) throw new Error('Configure both the Port Zero archive path and checksum.');
  const portZeroArchive = archivePath
    ? await (await import('./port-zero.mjs')).loadPortZeroArchive(archivePath, archiveChecksum)
    : null;
  const store = openAuthority(path);
  const catalog = openArchitectCatalog(path + '.forge.sqlite');
  const server = createUniverseServer({
    store,
    catalog,
    portZeroArchive,
    portZeroLive,
    architectProvider: createOpenAIArchitectProvider(),
    editorIds: (process.env.INFINITY_FORGE_EDITORS ?? '').split(',').filter(Boolean),
    webRoot: fileURLToPath(new URL('../infinity-combat-lab/dist/', import.meta.url)),
    previewRoot: process.env.INFINITY_PREVIEW_ROOT,
    publicOrigin: process.env.INFINITY_PUBLIC_ORIGIN,
  });
  const port = Number(process.env.INFINITY_PORT ?? 3108);
  const host = process.env.INFINITY_HOST ?? '127.0.0.1';
  server.listen(port, host, () => console.log(`INFINITY running at http://${host}:${port}/awakening/`));
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => server.close(() => {
    portZeroLive?.close();
    catalog.close();
    store.close();
  }));
}
