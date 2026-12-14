import { replayCivilization } from '../infinity-core/civilization.ts';
import { foundryState } from '../infinity-core/foundry.ts';
import { IMPRINT_OPTIONS, projectMemory, validateImprint } from './memory.mjs';
import { AuthorityError } from './store.mjs';

export const MCP_PROTOCOL_VERSION = '2026-07-28';
export const MCP_SUPPORTED_PROTOCOL_VERSIONS = new Set([MCP_PROTOCOL_VERSION, '2025-11-25', '2025-06-18']);
const legacyVersion = '2025-11-25';
const protocolKey = 'io.modelcontextprotocol/protocolVersion';
const capabilitiesKey = 'io.modelcontextprotocol/clientCapabilities';
const serverInfo = { name: 'infinity-interpreter', title: 'INFINITY Interpreter', version: '0.1.0' };
const instructions = 'Explore the signed-in traveler’s journal and settlement. Show the effect and cost of a proposed action and ask the traveler to approve that exact action before calling commit_action.';
const namespaces = { 'tools/call': 'name', 'prompts/get': 'name', 'resources/read': 'uri' };
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const validId = id => typeof id === 'string' || Number.isSafeInteger(id);
const rpcError = (id, code, message, data) => ({ jsonrpc: '2.0', id, error: { code, message, ...(data && { data }) } });
const unsupportedVersion = (id, requested) => rpcError(id, -32022, 'Unsupported protocol version', {
  supported: [...MCP_SUPPORTED_PROTOCOL_VERSIONS], requested,
});

export function isModernMcp(payload) {
  return isObject(payload?.params?._meta) && Object.hasOwn(payload.params._meta, protocolKey);
}

function decodeName(header) {
  if (typeof header !== 'string' || !/^[\x20-\x7e]+$/.test(header)) return undefined;
  if (!(header.startsWith('=?base64?') && header.endsWith('?='))) return header;
  const encoded = header.slice(9, -2);
  const bytes = Buffer.from(encoded, 'base64');
  if (bytes.toString('base64') !== encoded) return undefined;
  try { return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes); }
  catch { return undefined; }
}

// Transport and authorization are handled by the calling server. No account is read from RPC input.
export function validateMcpHttp(payload, headers) {
  const version = headers['mcp-protocol-version'];
  const meta = payload?.params?._meta;
  const id = validId(payload?.id) ? payload.id : null;
  const failure = (code, message) => ({ status: 400, body: rpcError(id, code, message) });
  const modern = isModernMcp(payload) || version === MCP_PROTOCOL_VERSION ||
    (version !== undefined && (headers['mcp-method'] !== undefined || !MCP_SUPPORTED_PROTOCOL_VERSIONS.has(version)));
  if (!modern) {
    if (version === undefined && payload?.method !== 'initialize') return failure(-32020, 'MCP-Protocol-Version is required after initialization.');
    return null;
  }
  if (version !== undefined && !MCP_SUPPORTED_PROTOCOL_VERSIONS.has(version)) {
    return { status: 400, body: unsupportedVersion(id, version) };
  }
  if (version === undefined || (meta?.[protocolKey] !== undefined && meta[protocolKey] !== version) ||
      typeof payload?.method !== 'string' || headers['mcp-method'] !== payload.method) {
    return failure(-32020, 'Missing or inconsistent MCP-Protocol-Version or Mcp-Method header.');
  }
  if (typeof meta?.[protocolKey] !== 'string' || !isObject(meta[capabilitiesKey])) {
    return failure(-32602, 'Protocol version and client capabilities are required in request metadata.');
  }
  if (version !== MCP_PROTOCOL_VERSION) return { status: 400, body: unsupportedVersion(id, version) };
  if (Object.hasOwn(namespaces, payload.method)) {
    const name = decodeName(headers['mcp-name']);
    if (name === undefined || name !== payload.params?.[namespaces[payload.method]]) {
      return failure(-32020, 'Missing or inconsistent Mcp-Name header.');
    }
  }
  return null;
}

const object = (properties = {}, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
const string = (maxLength, minLength = 1) => ({ type: 'string', minLength, maxLength });
const integer = (minimum, maximum) => ({ type: 'integer', minimum, maximum });
const oneOf = (...values) => ({ enum: values });
const addressSchema = { ...string(255), pattern: '^[0-9:]+$' };
const limit = integer(1, 30);
const researchCommand = object({ kind: oneOf('start_research'), address: addressSchema }, ['kind', 'address']);
const approvedImprint = object({ version: oneOf(1), consent: oneOf(true),
  ...Object.fromEntries(Object.entries(IMPRINT_OPTIONS).map(([key, choices]) => [key,
    key === 'challenge' || key === 'atmosphere' ? oneOf(...choices) :
      { type: 'array', maxItems: 6, uniqueItems: true, items: oneOf(...choices) },
  ])),
}, ['version', 'consent']);

// Only schema constructs used by this registry are supported. Validate against the advertised fields.
function matches(schema, value) {
  if (schema.enum) return schema.enum.includes(value);
  switch (schema.type) {
    case 'object': return isObject(value) && schema.required.every(key => Object.hasOwn(value, key)) &&
      Object.keys(value).every(key => Object.hasOwn(schema.properties, key) && matches(schema.properties[key], value[key]));
    case 'string': return typeof value === 'string' && value.length >= schema.minLength && value.length <= schema.maxLength &&
      (!schema.pattern || new RegExp(schema.pattern).test(value));
    case 'integer': return Number.isSafeInteger(value) && value >= schema.minimum && value <= schema.maximum;
    case 'boolean': return typeof value === 'boolean';
    case 'array': return Array.isArray(value) && value.length <= schema.maxItems &&
      (!schema.uniqueItems || new Set(value).size === value.length) && value.every(item => matches(schema.items, item));
    default: return false;
  }
}

function tool(name, description, inputSchema, run, { write = false, destructive = false } = {}) {
  return { definition: { name, description, inputSchema, annotations: {
    readOnlyHint: !write,
    ...(write && { destructiveHint: destructive, idempotentHint: true }),
    openWorldHint: false,
  } }, run };
}

class ToolError extends Error {}

function civilization(journal, address) {
  if (!journal) return { address: address ?? null, found: false };
  const foundry = address ? journal.foundries.find(site => site.address === address) : journal.foundries.at(-1);
  if (!foundry) return { address: address ?? null, found: false };
  const status = foundryState(journal.foundries, foundry.address, journal.crossings);
  const report = { found: true, name: 'Equilibrium', address: foundry.address, ...status };
  if (status.stage !== 'settlement') return report;
  const state = replayCivilization(foundry, journal.crossings, journal.interventions);
  return { ...report, ...state, history: state.history.slice(-12) };
}

async function memories(services) {
  return projectMemory(await services.snapshot(), await services.history());
}

function toolsFor(services) {
  const tools = [
    tool('get_traveler', 'Show the traveler’s Covenant, current checkpoint, and generator version.', object(), async () => {
      const { covenant, journal, revision } = await services.snapshot();
      return { covenant, revision, checkpoint: journal.checkpoint, address: journal.address, generatorVersion: journal.generatorVersion };
    }),
    tool('get_universe_status', 'Show progression totals and discovered settlement addresses from the traveler’s journal.', object(), async () => {
      const { journal, revision } = await services.snapshot();
      return { revision, checkpoint: journal.checkpoint, address: journal.address, generatorVersion: journal.generatorVersion,
        crossings: journal.crossings, discoveries: journal.attuned.length, civilizations: journal.foundries.map(site => site.address) };
    }),
    tool('get_civilization', 'Show state and recent history from a foundry the traveler restored. Defaults to the last restoration.',
      object({ address: addressSchema }), async ({ address }) => {
        const { journal, revision } = await services.snapshot();
        return { revision, ...civilization(journal, address) };
      }),
    tool('get_inventory', 'Show equipped travel equipment, unlocked gear, and recorded traces.', object(), async () => {
      const { journal, revision } = await services.snapshot();
      return { revision, equipped: journal.equipment, unlocked: journal.attuned.length ? ['lens', 'drive'] : ['lens'], traces: journal.attuned.length };
    }),
    tool('get_active_projects', 'Show active research projects and their playable destinations.',
      object({ address: addressSchema }), async ({ address }) => {
        const { projects, revision } = await services.snapshot();
        return { revision, projects: projects.filter(project => project.status === 'active' && (!address || project.address === address)) };
      }),
  ];
  if (services.history) tools.push(
    tool('get_journey_memory', 'Read the traveler’s recorded memories and the event IDs that support them.',
      object({ address: addressSchema, limit }), async ({ address, limit = 10 }) => ({
        memories: (await memories(services)).filter(item => !address || item.address === address).slice(0, limit),
      })),
    tool('search_archive', 'Search recorded discoveries and history in the signed-in traveler’s archive.',
      object({ query: string(120), limit }, ['query']), async ({ query, limit = 10 }) => {
        const terms = query.toLowerCase().trim().split(/\s+/);
        if (!terms[0]) throw new ToolError('Enter a search term.');
        const snapshot = await services.snapshot();
        const records = projectMemory(snapshot, await services.history());
        const entries = records.filter(record => terms.every(term =>
          `${record.summary} ${record.address} ${record.type}`.toLowerCase().includes(term))).slice(0, limit);
        const hasRecord = snapshot.journal.checkpoint !== 'awakening' &&
          terms.every(term => 'record 019 origin resonance archive'.includes(term));
        return { entries, records: hasRecord ? [{ id: '019', title: 'Record 019', checkpoint: snapshot.journal.checkpoint }] : [] };
      }),
  );
  if (services.lumen) tools.push(tool('speak_to_companion', 'Ask Lumen to recall confirmed events. Assistance can be turned off.',
    object({ assistance: { type: 'boolean' } }), options => services.lumen(options)));
  if (services.preview) tools.push(
    tool('start_research', 'Preview an Equilibrium research commission. Show the project and ask for approval before committing.',
      object({ address: addressSchema }, ['address']), ({ address }) => services.preview({ kind: 'start_research', address })),
    tool('preview_action', 'Preview a validated research action and get the revision to confirm.',
      object({ command: researchCommand }, ['command']), ({ command }) => services.preview(command)),
  );
  if (services.commit) tools.push(tool('commit_action', 'Commission the exact previewed research only after the traveler approves it. Keep the same idempotency key on an uncertain retry.',
    object({ command: researchCommand, expectedRevision: integer(0, Number.MAX_SAFE_INTEGER),
      idempotencyKey: { ...string(128, 8), pattern: '^[A-Za-z0-9_-]+$' }, confirmed: oneOf(true),
    }, ['command', 'expectedRevision', 'idempotencyKey', 'confirmed']), async input => {
      const { snapshot, event, replayed } = await services.commit(input);
      return { revision: snapshot.revision, event, replayed };
    }, { write: true }));
  if (services.getImprint) tools.push(tool('get_imprint', 'Read or export the approved, optional personalization profile.',
    object(), async () => ({ profile: await services.getImprint() })));
  if (services.updateImprint) tools.push(tool('update_imprint', 'Replace optional personalization with the exact structured selections approved by the traveler.',
    object({ profile: approvedImprint, confirmed: oneOf(true) }, ['profile', 'confirmed']), async ({ profile }) => ({
      profile: await services.updateImprint(validateImprint(profile)),
    }), { write: true, destructive: true }));
  if (services.deleteImprint) tools.push(tool('delete_imprint', 'Delete the optional personalization profile after the traveler confirms removal.',
    object({ confirmed: oneOf(true) }, ['confirmed']), async () => {
      await services.deleteImprint();
      return { deleted: true };
    }, { write: true, destructive: true }));
  if (services.planExpedition) tools.push(tool('plan_expedition', 'Find a short optional expedition using the signed-in traveler’s current geography and approved interests.',
    object({ minutes: integer(1, 10) }), async options => ({ expedition: await services.planExpedition(options) })));
  return tools;
}

export const mcpTools = services => toolsFor(services).map(entry => entry.definition);

function toolResult(value, isError = false) {
  const structuredContent = isObject(value) ? value : { value };
  return { content: [{ type: 'text', text: JSON.stringify(structuredContent) }], structuredContent, ...(isError && { isError: true }) };
}

export async function handleMcp(payload, services) {
  const id = validId(payload?.id) ? payload.id : null;
  const error = (code, message) => rpcError(id, code, message);
  if (!isObject(payload) || payload.jsonrpc !== '2.0' || typeof payload.method !== 'string' ||
      (Object.hasOwn(payload, 'id') && id === null)) return error(-32600, 'Invalid request');
  if (!Object.hasOwn(payload, 'id')) {
    // No notifications may call tools or mutate state.
    return null;
  }
  const { method } = payload;
  const params = Object.hasOwn(payload, 'params') ? payload.params : {};
  if (!isObject(params)) return error(-32602, 'Invalid params');
  const modern = isModernMcp(payload);
  const version = params._meta?.[protocolKey];
  if (modern && (typeof version !== 'string' || !isObject(params._meta[capabilitiesKey]))) return error(-32602, 'Invalid protocol metadata');
  if (modern && version !== MCP_PROTOCOL_VERSION) return unsupportedVersion(id, version);
  const result = value => ({ jsonrpc: '2.0', id, result: modern ? {
    resultType: 'complete', _meta: { 'io.modelcontextprotocol/serverInfo': serverInfo }, ...value,
  } : value });
  switch (method) {
    case 'server/discover':
      return modern ? result({ supportedVersions: [...MCP_SUPPORTED_PROTOCOL_VERSIONS], capabilities: { tools: {} }, instructions })
        : error(-32601, 'Method not found');
    case 'initialize':
      if (modern) return error(-32601, 'Method not found');
      if (typeof params.protocolVersion !== 'string' || !isObject(params.capabilities) ||
          typeof params.clientInfo?.name !== 'string' || typeof params.clientInfo?.version !== 'string') {
        return error(-32602, 'Invalid initialization parameters');
      }
      return result({ protocolVersion: params.protocolVersion !== MCP_PROTOCOL_VERSION && MCP_SUPPORTED_PROTOCOL_VERSIONS.has(params.protocolVersion)
        ? params.protocolVersion : legacyVersion, capabilities: { tools: {} }, serverInfo, instructions });
    case 'ping':
      return result({});
    case 'tools/list':
      if (params.cursor !== undefined) return error(-32602, 'Invalid cursor');
      return result({ tools: mcpTools(services) });
    case 'tools/call': {
      if (typeof params.name !== 'string' || (Object.hasOwn(params, 'arguments') && !isObject(params.arguments))) {
        return error(-32602, 'Invalid tool call parameters');
      }
      const entry = toolsFor(services).find(item => item.definition.name === params.name);
      if (!entry) return error(-32602, 'Unknown tool');
      const args = params.arguments ?? {};
      if (!matches(entry.definition.inputSchema, args)) return result(toolResult({ error: 'Arguments do not match the tool schema.' }, true));
      try { return result(toolResult(await entry.run(args))); }
      catch (failure) {
        if (failure instanceof ToolError || failure instanceof AuthorityError) {
          return result(toolResult({ error: failure.message, ...(failure.code && { code: failure.code }) }, true));
        }
        return error(-32603, 'The universe is temporarily unavailable.');
      }
    }
    default:
      return error(-32601, 'Method not found');
  }
}
