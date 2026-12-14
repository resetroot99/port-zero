import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import Ajv from 'ajv';
import identitySchema from '../../../../protocol/schemas/identity.schema.json' with { type: 'json' };
import eventSchema from '../../../../protocol/schemas/event.schema.json' with { type: 'json' };
import artifactSchema from '../../../../protocol/schemas/artifact.schema.json' with { type: 'json' };
import capabilitySchema from '../../../../protocol/schemas/capability.schema.json' with { type: 'json' };
import continuitySchema from '../../../../protocol/schemas/continuity.schema.json' with { type: 'json' };

const MAX_BYTES = 256 * 1024;
const SHA256 = /^[a-f0-9]{64}$/;
const ajv = new Ajv({ strict: true, allowUnionTypes: true });
ajv.addSchema([identitySchema, eventSchema, artifactSchema, capabilitySchema]);
const validPacket = ajv.compile(continuitySchema);

const boundedText = maxLength => ({ type: 'string', minLength: 1, maxLength });
const tick = { type: 'integer', minimum: 0, maximum: Number.MAX_SAFE_INTEGER };
const recordList = (properties, maxItems) => ({
  type: 'array', maxItems,
  items: { type: 'object', properties, required: Object.keys(properties) },
});
const validRecord = ajv.compile({
  type: 'object', required: ['memory', 'objectives'], properties: {
    memory: recordList({ id: boundedText(128), kind: boundedText(64), tick, text: boundedText(2000), salience: { type: 'number', minimum: 0, maximum: 1 } }, 256),
    objectives: recordList({ id: boundedText(128), kind: boundedText(64), text: boundedText(2000), formedAt: tick, status: boundedText(64) }, 128),
  },
});

function canonical(value, depth = 0) {
  if (depth > 24) throw new Error('Port Zero packet exceeds the nesting limit.');
  if (Array.isArray(value)) return '[' + value.map(item => canonical(item, depth + 1)).join(',') + ']';
  if (value && typeof value === 'object') {
    return '{' + Object.keys(value).sort().map(key =>
      JSON.stringify(key) + ':' + canonical(value[key], depth + 1),
    ).join(',') + '}';
  }
  if (typeof value === 'number' && !Number.isFinite(value)) throw new Error('Port Zero packet contains an invalid number.');
  return JSON.stringify(value);
}

const digest = value => createHash('sha256').update(value).digest('hex');

function distinct(values) {
  return new Set(values).size === values.length;
}

// An operator pins a known export. The checksum verifies bytes-as-data under the published
// canonical JSON convention. It is not a signature or a credential for the inhabitant.
export function readPortZeroArchive(bytes, approvedChecksum) {
  if (!Buffer.isBuffer(bytes) || bytes.length > MAX_BYTES) throw new Error('Port Zero packet exceeds the size limit.');
  if (typeof approvedChecksum !== 'string' || !SHA256.test(approvedChecksum)) throw new Error('An approved Port Zero checksum is required.');
  const packet = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  if (!packet || typeof packet !== 'object' || Array.isArray(packet)) throw new Error('Port Zero packet fails continuity schema validation.');
  // Bound recursion even in arbitrary extension fields before invoking schema validation.
  const { checksum, ...payload } = packet;
  const encoded = canonical(payload);
  if (!validPacket(packet) || !validRecord(packet.inhabitant)) throw new Error('Port Zero packet fails continuity schema validation.');
  if (packet.version !== '0.1.0' || packet.source.protocol !== '0.1.0' || packet.source.runtime !== '0.1.0') {
    throw new Error('Unsupported Port Zero continuity version.');
  }
  if (checksum !== approvedChecksum || checksum !== digest(encoded)) throw new Error('Port Zero packet checksum does not match the approved export.');

  const { source, inhabitant, artifacts, capabilities, events, exportedAt } = packet;
  const { identity, memory, objectives } = inhabitant;
  if (source.worldAddress !== identity.worldAddress || !source.worldAddress.startsWith('pz://') ||
      source.worldAddress.length > 255 || identity.id.length > 128 || !Number.isSafeInteger(source.eventCount) ||
      !Number.isSafeInteger(identity.generation) || !Number.isSafeInteger(identity.createdAtTick) ||
      !Number.isFinite(Date.parse(exportedAt)) || events.length > 256 || events.length > source.eventCount ||
      artifacts.length > 64 || capabilities.length > 128 || !distinct(events.map(item => item.id)) ||
      !distinct(artifacts.map(item => item.id)) || !distinct(capabilities.map(item => item.id)) ||
      events.some((item, index) => !Number.isSafeInteger(item.tick) || item.id.length > 128 ||
        (index > 0 && item.tick < events[index - 1].tick)) ||
      artifacts.some(item => digest(item.code) !== item.codeHash)) {
    throw new Error('Port Zero packet has inconsistent provenance.');
  }

  return {
    mode: 'historical-record',
    issuer: 'port-zero',
    identity: { id: identity.id, name: identity.name, generation: identity.generation, worldAddress: identity.worldAddress },
    source: { ...source, exportedAt, checksum },
    // Genesis has repeated memory IDs. Keep the original ID and its position in this export.
    memories: memory.map(({ id, kind, tick, text }, index) => ({ id, kind, tick, text, index })),
    objectives: objectives.map(({ id, kind, text, formedAt, status }) => ({ id, kind, text, formedAt, status })),
    events: events.map(({ id, tick, type, summary }) => ({ id, tick, type, summary })),
    artifacts: artifacts.map(({ id, name, version, creatorId, codeHash, status }) => ({ id, name, version, creatorId, codeHash, status })),
  };
}

export async function loadPortZeroArchive(path, approvedChecksum) {
  const chunks = [];
  let size = 0;
  for await (const chunk of createReadStream(path)) {
    size += chunk.length;
    if (size > MAX_BYTES) throw new Error('Port Zero packet exceeds the size limit.');
    chunks.push(chunk);
  }
  return readPortZeroArchive(Buffer.concat(chunks, size), approvedChecksum);
}
