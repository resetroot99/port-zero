import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { encodeAddress } from '../infinity-core/address.ts';
import { FORGE_PALETTES, frontierAddress, frontierReachable, generateFrontier, previewFrontierProposal } from '../infinity-core/frontier.ts';

const COMPOSITIONS = ['trace-and-return', 'survey-crossing'];
const PROPOSAL_KEYS = ['schemaVersion', 'address', 'generatorVersion', 'palette', 'composition'];
const PROVENANCE_KEYS = ['source', 'provider', 'modelVersion', 'fallbackReason', 'seed'];
const FALLBACK_REASONS = [null, 'timeout', 'provider-error', 'proposal-rejected'];
const GRID_COLUMNS = 9;
const GRID_CELLS = 117;
const MAX_TRAVEL_STEPS = 96;
const MAX_PROVIDER_BYTES = 65_536;

function exactRecord(value, keys) {
  return value !== null && typeof value === 'object' &&
    [Object.prototype, null].includes(Object.getPrototypeOf(value)) &&
    Reflect.ownKeys(value).length === keys.length && keys.every(key =>
      Object.getOwnPropertyDescriptor(value, key)?.enumerable &&
      Object.hasOwn(Object.getOwnPropertyDescriptor(value, key), 'value'));
}

function normalizePin({ address, generatorVersion }) {
  if (typeof address !== 'string' || encodeAddress(frontierAddress(address)) !== address) {
    throw new Error('Expected a canonical frontier address');
  }
  if (generatorVersion !== 1 && generatorVersion !== 2) throw new Error('Unsupported generator pin');
  return { address, generatorVersion };
}

function validateProposal(proposal, pin) {
  if (!exactRecord(proposal, PROPOSAL_KEYS) || proposal.schemaVersion !== 1 ||
      !FORGE_PALETTES.includes(proposal.palette) || !COMPOSITIONS.includes(proposal.composition)) {
    throw new Error('Unsupported Architect proposal');
  }
  if (proposal.address !== pin.address || proposal.generatorVersion !== pin.generatorVersion) {
    throw new Error('Architect proposal changed the pinned region');
  }
  return { schemaVersion: 1, ...pin, palette: proposal.palette, composition: proposal.composition };
}

function shortestPath(start, end, blocked) {
  const distance = new Int16Array(GRID_CELLS).fill(-1);
  distance[start] = 0;
  const queue = [start];
  for (let head = 0; head < queue.length; head += 1) {
    const cell = queue[head];
    if (cell === end) return distance[cell];
    const column = cell % GRID_COLUMNS;
    const next = [cell - GRID_COLUMNS, cell + GRID_COLUMNS,
      column === 0 ? -1 : cell - 1, column === GRID_COLUMNS - 1 ? -1 : cell + 1];
    for (const candidate of next) {
      if (candidate < 0 || candidate >= GRID_CELLS || distance[candidate] !== -1 || blocked.has(candidate)) continue;
      distance[candidate] = distance[cell] + 1;
      queue.push(candidate);
    }
  }
  throw new Error('Architect objective is unreachable');
}

function buildManifest(proposal, base) {
  const region = previewFrontierProposal({
    schemaVersion: 1, address: proposal.address, palette: proposal.palette,
  }, proposal.generatorVersion);

  // The palette is presentation. Layout, anchors, capabilities and link destinations stay pinned.
  if (!isDeepStrictEqual({ ...region, palette: base.palette }, base) || !frontierReachable(region)) {
    throw new Error('Architect manifest failed canonical consistency');
  }
  const returnPortal = region.portals.find(portal => portal.kind === 'Return');
  const crossVeil = region.portals.find(portal => portal.kind === 'Cross Veil');
  if (!returnPortal || !crossVeil || region.trace.note < 0 || region.trace.note > 6) {
    throw new Error('Architect manifest failed the return and resonance checks');
  }

  const trace = { capability: 'frontier.listen', action: 'attune', cell: region.trace.cell, note: region.trace.note };
  const exit = { capability: 'portal.exit', action: 'return', cell: returnPortal.cell };
  const objectives = proposal.composition === 'trace-and-return'
    ? [trace, exit]
    : [{ capability: 'movement.planar', action: 'survey', cell: crossVeil.cell }, trace, exit];
  const blocked = new Set(region.blocked);
  let at = region.entrance;
  let travelSteps = 0;
  for (const objective of objectives) {
    if (!region.capabilities.includes(objective.capability)) throw new Error('Architect objective uses an unsupported capability');
    travelSteps += shortestPath(at, objective.cell, blocked);
    at = objective.cell;
  }
  if (travelSteps > MAX_TRAVEL_STEPS) throw new Error('Architect manifest exceeded the travel budget');

  return {
    manifest: { schemaVersion: 1, region, objectives },
    validation: {
      schemaVersion: 1, constitutionVersion: 1, canonicalPin: true, returnPreserved: true,
      reachable: true, simulation: { travelSteps, maxTravelSteps: MAX_TRAVEL_STEPS, maxGridCellsPerLeg: GRID_CELLS },
    },
  };
}

function previewFor(proposal, base, provenance) {
  const { manifest, validation } = buildManifest(proposal, base);
  const content = { schemaVersion: 1, scope: 'private-preview', proposal, manifest, validation, provenance };
  const digest = createHash('sha256').update(JSON.stringify(content)).digest('hex');
  return { ...content, digest };
}

function fallbackPreview(pin, base, fallbackReason) {
  const proposal = {
    schemaVersion: 1,
    ...pin,
    palette: FORGE_PALETTES[base.palette],
    composition: COMPOSITIONS[base.trace.note % COMPOSITIONS.length],
  };
  return previewFor(proposal, base, {
    source: 'deterministic', provider: 'frontier', modelVersion: null, fallbackReason, seed: base.seed,
  });
}

const MODEL_ID = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,119}$/;

/**
 * A trusted provider adapter supplies a static name and propose(pin, signal).
 * The returned envelope carries the proposal and the provider-reported model version.
 */
export async function generateArchitectPreview(request, { provider, timeoutMs = 2_500 } = {}) {
  const pin = normalizePin(request);
  const base = generateFrontier(pin.address, pin.generatorVersion);
  if (!provider) return fallbackPreview(pin, base, null);
  if (!MODEL_ID.test(provider.name ?? '') || typeof provider.name !== 'string' || typeof provider.propose !== 'function' ||
      !Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 15_000) {
    throw new Error('Invalid Architect provider configuration');
  }

  const controller = new AbortController();
  let timer;
  let timedOut = false;
  let supplied;
  try {
    supplied = await Promise.race([
      Promise.resolve().then(() => provider.propose(Object.freeze({ ...pin }), controller.signal)),
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          timedOut = true;
          controller.abort();
          reject(new Error('Architect provider timeout'));
        }, timeoutMs);
      }),
    ]);
  } catch {
    return fallbackPreview(pin, base, timedOut ? 'timeout' : 'provider-error');
  } finally {
    clearTimeout(timer);
    controller.abort();
  }

  try {
    if (!exactRecord(supplied, ['proposal', 'modelVersion']) || typeof supplied.modelVersion !== 'string' ||
        !MODEL_ID.test(supplied.modelVersion)) throw new Error('Invalid Architect provider result');
    return previewFor(validateProposal(supplied.proposal, pin), base, {
      source: 'provider', provider: provider.name, modelVersion: supplied.modelVersion,
      fallbackReason: null, seed: base.seed,
    });
  } catch {
    return fallbackPreview(pin, base, 'proposal-rejected');
  }
}

/**
 * The authority supplies the server-owned pin and the exact digest an editor reviewed.
 * The return value is a verified candidate. Only the authority's storage transaction can publish it.
 */
export function authorizeArchitectPublication(preview, { authorized, address, generatorVersion, reviewedDigest }) {
  if (authorized !== true) throw new Error('Architect publication requires editor authority');
  if (!exactRecord(preview, ['schemaVersion', 'scope', 'proposal', 'manifest', 'validation', 'provenance', 'digest']) ||
      preview.schemaVersion !== 1 || preview.scope !== 'private-preview' ||
      typeof reviewedDigest !== 'string' || reviewedDigest !== preview.digest) {
    throw new Error('Architect approval does not match the reviewed preview');
  }

  const pin = normalizePin({ address, generatorVersion });
  const base = generateFrontier(address, generatorVersion);
  const proposal = validateProposal(preview.proposal, pin);
  const provenance = preview.provenance;
  if (!exactRecord(provenance, PROVENANCE_KEYS) || provenance.seed !== base.seed) {
    throw new Error('Invalid Architect provenance');
  }

  let verified;
  if (provenance.source === 'deterministic' && FALLBACK_REASONS.includes(provenance.fallbackReason)) {
    verified = fallbackPreview(pin, base, provenance.fallbackReason);
  } else if (provenance.source === 'provider' && typeof provenance.provider === 'string' &&
      MODEL_ID.test(provenance.provider) && typeof provenance.modelVersion === 'string' &&
      MODEL_ID.test(provenance.modelVersion) && provenance.fallbackReason === null) {
    verified = previewFor(proposal, base, {
      source: 'provider', provider: provenance.provider, modelVersion: provenance.modelVersion, fallbackReason: null, seed: base.seed,
    });
  }
  if (!verified || !isDeepStrictEqual(preview, verified)) throw new Error('Architect preview failed revalidation');
  return { ...verified, scope: 'publication-candidate' };
}

async function boundedResponse(response) {
  if (!response.ok || !response.body) throw new Error('Architect inference unavailable');
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0;
  let body = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return JSON.parse(body + decoder.decode());
      bytes += value.byteLength;
      if (bytes > MAX_PROVIDER_BYTES) throw new Error('Architect inference response exceeded its byte budget');
      body += decoder.decode(value, { stream: true });
    }
  } finally {
    void reader.cancel().catch(() => {});
  }
}

/**
 * Official Responses structured-output shape:
 * https://github.com/openai/openai-node/blob/main/examples/responses/structured-outputs.ts
 */
export function createOpenAIArchitectProvider(env = process.env, transport = fetch) {
  if (env.INFINITY_ARCHITECT_OPENAI !== '1') return undefined;
  const model = env.INFINITY_ARCHITECT_MODEL;
  const key = env.OPENAI_API_KEY;
  if (!key || typeof model !== 'string' || !MODEL_ID.test(model)) {
    throw new Error('Configure an API key and model for the enabled Architect provider');
  }
  return Object.freeze({
    name: 'openai',
    async propose(pin, signal) {
      const schema = {
        type: 'object',
        properties: {
          schemaVersion: { type: 'integer', enum: [1] },
          address: { type: 'string', enum: [pin.address] },
          generatorVersion: { type: 'integer', enum: [pin.generatorVersion] },
          palette: { type: 'string', enum: FORGE_PALETTES },
          composition: { type: 'string', enum: COMPOSITIONS },
        },
        required: PROPOSAL_KEYS,
        additionalProperties: false,
      };
      const response = await transport('https://api.openai.com/v1/responses', {
        method: 'POST',
        redirect: 'error',
        signal,
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          instructions: 'Choose a visual palette and one walking expedition from the supplied schema. Keep the region and version pinned. Produce only the structured proposal.',
          input: 'Create one optional frontier expedition.',
          text: { format: { type: 'json_schema', name: 'infinity_architect_proposal', strict: true, schema } },
          max_output_tokens: 512,
          store: false,
        }),
      });
      const result = await boundedResponse(response);
      if (result.status !== 'completed' || !Array.isArray(result.output)) throw new Error('Incomplete Architect response');
      const messages = result.output.filter(item => item?.type === 'message' && item.role === 'assistant');
      const content = messages.flatMap(message => message.content);
      if (content.length !== 1 || content[0]?.type !== 'output_text' || typeof content[0].text !== 'string') {
        throw new Error('Expected one Architect proposal');
      }
      return { proposal: JSON.parse(content[0].text), modelVersion: result.model };
    },
  });
}
