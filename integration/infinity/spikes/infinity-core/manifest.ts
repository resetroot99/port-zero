import registry from './capabilities.json' with { type: 'json' };
import { childRegion, decodeAddress, encodeAddress, regionSeed } from './address.ts';

export type Anchor = Readonly<{ x: number; y: number; z: number }>;
type CapabilityRef = Readonly<{ id: string; version: number }>;
type Egress = Readonly<{ at: Anchor } & ({ segment: string } | { address: string })>;

type RegionBase = Readonly<{
  schemaVersion: 1;
  contentVersion: number;
  generatorVersion: number;
  address: string;
  bounds: Readonly<{ width: number; depth: number }>;
  start: Anchor;
  egress: Egress;
  capabilities: readonly CapabilityRef[];
}>;

export type RegionManifest = RegionBase & Readonly<{
  companion: Anchor;
  hostiles: readonly Anchor[];
  chain: readonly Anchor[];
  gravity: Anchor;
  originRelay?: Readonly<{ console: Anchor; nodes: readonly Anchor[]; passage: Readonly<{ at: Anchor; segment: string }> }>;
}>;

export type InteriorManifest = RegionBase & Readonly<{
  star: Anchor;
  lookout: Anchor;
  secondLook: Anchor;
  distortion: Anchor;
}>;

export type Bearing = 0 | 1 | 2 | 3;
export type RelayManifest = RegionBase & Readonly<{
  interpreter: Anchor;
  source: Anchor;
  receiver: Anchor;
  initial: Readonly<{ source: Bearing; receiver: Bearing }>;
}>;

export type ArchiveManifest = RegionBase & Readonly<{
  record: Readonly<{ at: Anchor; id: string; pulseOrder: readonly number[] }>;
}>;

export type HorizonManifest = RegionBase & Readonly<{ lookout: Anchor }>;

export function relayBearing(from: Anchor, to: Anchor): Bearing | null {
  if (from.x === to.x && from.z !== to.z) return to.z < from.z ? 0 : 2;
  if (from.z === to.z && from.x !== to.x) return to.x > from.x ? 1 : 3;
  return null;
}

const capabilityById = new Map(registry.capabilities.map(entry => [entry.id, entry]));
const baseKeys = ['schemaVersion', 'contentVersion', 'generatorVersion', 'address', 'bounds', 'start', 'egress', 'capabilities'] as const;

function hasShape(value: unknown, fields: readonly string[]): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const present = Object.keys(value);
  return present.length === fields.length && fields.every(key => Object.hasOwn(value, key));
}

function anchorsSeparate(points: readonly Anchor[]) {
  return points.every((a, index) => points.slice(index + 1).every(b => Math.hypot(a.x - b.x, a.z - b.z) >= 64));
}

function validateBase(input: unknown, extraKeys: readonly string[]) {
  if (!hasShape(input, [...baseKeys, ...extraKeys]) || input.schemaVersion !== 1 || input.generatorVersion !== 1 ||
      typeof input.contentVersion !== 'number' || !Number.isSafeInteger(input.contentVersion) || input.contentVersion < 1 ||
      typeof input.address !== 'string') {
    throw new Error('Unsupported or malformed region manifest');
  }
  const address = decodeAddress(input.address);
  const bounds = input.bounds;
  if (!hasShape(bounds, ['width', 'depth']) || typeof bounds.width !== 'number' || typeof bounds.depth !== 'number' ||
      !Number.isSafeInteger(bounds.width) || !Number.isSafeInteger(bounds.depth) ||
      bounds.width < 80 || bounds.depth < 80 || bounds.width > 4096 || bounds.depth > 4096) {
    throw new Error('Invalid region bounds');
  }
  const { width, depth } = bounds;
  const inBounds = (anchor: unknown): anchor is Anchor =>
    hasShape(anchor, ['x', 'y', 'z']) && typeof anchor.x === 'number' && typeof anchor.z === 'number' &&
    Number.isSafeInteger(anchor.x) && Number.isSafeInteger(anchor.z) && anchor.y === 0 &&
    anchor.x >= 20 && anchor.x <= width - 20 && anchor.z >= 22 && anchor.z <= depth - 22;
  const egress = input.egress;
  if (!inBounds(input.start) || (!hasShape(egress, ['at', 'segment']) && !hasShape(egress, ['at', 'address'])) ||
      !inBounds(egress.at)) {
    throw new Error('Invalid or out-of-bounds interaction anchors');
  }
  if (typeof egress.segment === 'string') childRegion(address, egress.segment);
  else if (typeof egress.address === 'string' && egress.address !== input.address) decodeAddress(egress.address);
  else throw new Error('Invalid portal destination');
  if (!Array.isArray(input.capabilities) || input.capabilities.length > capabilityById.size) {
    throw new Error('Invalid capability references');
  }
  const ids = new Set<string>();
  for (const reference of input.capabilities) {
    if (!hasShape(reference, ['id', 'version']) || typeof reference.id !== 'string') {
      throw new Error('Malformed capability reference');
    }
    const capability = capabilityById.get(reference.id);
    if (!capability || capability.version !== reference.version || ids.has(reference.id) ||
        !capability.embodiments.includes('portrait')) throw new Error('Unsupported capability reference');
    ids.add(reference.id);
  }
  for (const id of ids) {
    if (capabilityById.get(id)?.requires.some(dependency => !ids.has(dependency))) {
      throw new Error('Missing capability dependency');
    }
  }
  const base = input as unknown as RegionBase;
  return { base, fields: input, inBounds, ids };
}

export function validateRegion(input: unknown): RegionManifest {
  const openingKeys = ['companion', 'hostiles', 'chain', 'gravity'];
  const hasRelay = input !== null && typeof input === 'object' && Object.hasOwn(input, 'originRelay');
  const { base, fields, inBounds, ids } = validateBase(input, hasRelay ? [...openingKeys, 'originRelay'] : openingKeys);
  if (!inBounds(fields.companion) || !inBounds(fields.gravity) ||
      !Array.isArray(fields.hostiles) || fields.hostiles.length < 1 || fields.hostiles.length > 8 || !fields.hostiles.every(inBounds) ||
      !Array.isArray(fields.chain) || fields.chain.length < 1 || fields.chain.length > 8 || !fields.chain.every(inBounds)) {
    throw new Error('Invalid or out-of-bounds interaction anchors');
  }
  if (Math.hypot(fields.gravity.x - base.egress.at.x, fields.gravity.z - base.egress.at.z) < 64) {
    throw new Error('Egress overlaps the gravity core');
  }
  if (new Set(fields.chain.map(at => `${at.x},${at.z}`)).size !== fields.chain.length) {
    throw new Error('Relay anchors must be distinct');
  }
  if (hasRelay) {
    const relay = fields.originRelay;
    if (!ids.has('relay.align-pulses') || !hasShape(relay, ['console', 'nodes', 'passage']) ||
        !inBounds(relay.console) || !Array.isArray(relay.nodes) || relay.nodes.length !== 7 || ![...relay.nodes].every(inBounds) ||
        !hasShape(relay.passage, ['at', 'segment']) || !inBounds(relay.passage.at) || typeof relay.passage.segment !== 'string' ||
        !anchorsSeparate([base.start, relay.console, relay.passage.at, ...relay.nodes])) {
      throw new Error('Invalid Origin relay layout');
    }
    const hidden = childRegion(decodeAddress(base.address), relay.passage.segment);
    if (encodeAddress(hidden) === encodeAddress(describeRegion(base).destination)) {
      throw new Error('Origin passage must lead to a distinct region');
    }
  } else if (ids.has('relay.align-pulses')) throw new Error('Missing Origin relay layout');
  return input as unknown as RegionManifest;
}

export function validateInterior(input: unknown): InteriorManifest {
  const { base, fields, inBounds, ids } = validateBase(input, ['star', 'lookout', 'secondLook', 'distortion']);
  const { star, lookout, secondLook, distortion } = fields;
  if (!inBounds(star) || !inBounds(lookout) || !inBounds(secondLook) || !inBounds(distortion)) {
    throw new Error('Invalid interior anchors');
  }
  if (!ids.has('observation.distortion') || !ids.has('portal.exit')) throw new Error('Missing interior capability');
  if (!anchorsSeparate([base.start, star, lookout, secondLook, distortion, base.egress.at])) {
    throw new Error('Interior observation sites must be separate');
  }
  return { ...base, star, lookout, secondLook, distortion };
}

export function validateRelay(input: unknown): RelayManifest {
  const { base, fields, inBounds, ids } = validateBase(input, ['interpreter', 'source', 'receiver', 'initial']);
  const { interpreter, source, receiver, initial } = fields;
  if (!inBounds(interpreter) || !inBounds(source) || !inBounds(receiver) ||
      !hasShape(initial, ['source', 'receiver'])) throw new Error('Invalid relay anchors or initial bearings');
  const isBearing = (value: unknown): value is Bearing => value === 0 || value === 1 || value === 2 || value === 3;
  if (!isBearing(initial.source) || !isBearing(initial.receiver)) throw new Error('Invalid relay bearing');
  if (!ids.has('relay.route-signal') || !ids.has('portal.exit')) throw new Error('Missing relay capability');
  if (!anchorsSeparate([base.start, interpreter, source, receiver, base.egress.at])) {
    throw new Error('Relay anchors must be separate');
  }
  const first = relayBearing(source, receiver);
  const last = relayBearing(receiver, base.egress.at);
  if (first === null || last === null || (initial.source === first && initial.receiver === last)) {
    throw new Error('Relay must have a cardinal route that begins unpowered');
  }
  return { ...base, interpreter, source, receiver, initial: { source: initial.source, receiver: initial.receiver } };
}

export function validateArchive(input: unknown): ArchiveManifest {
  const { base, fields, inBounds, ids } = validateBase(input, ['record']);
  const { record } = fields;
  if (!ids.has('archive.resonance-record') || !ids.has('portal.exit')) throw new Error('Missing archive capability');
  if (!hasShape(record, ['at', 'id', 'pulseOrder']) || !inBounds(record.at) ||
      typeof record.id !== 'string' || !/^\d{3}$/.test(record.id) || Number(record.id) < 1 || Number(record.id) > 114) {
    throw new Error('Invalid resonance record');
  }
  const order = record.pulseOrder;
  if (!Array.isArray(order) || order.length !== 7 || new Set(order).size !== 7 ||
      [...order].some(note => !Number.isInteger(note) || note < 0 || note > 6)) {
    throw new Error('Resonance record must order all seven pulses');
  }
  if (!anchorsSeparate([base.start, record.at, base.egress.at])) throw new Error('Archive anchors must be separate');
  return { ...base, record: { at: record.at, id: record.id, pulseOrder: Object.freeze([...order]) } };
}

export function validateHorizon(input: unknown): HorizonManifest {
  const { base, fields, inBounds, ids } = validateBase(input, ['lookout']);
  if (!ids.has('movement.planar') || !ids.has('portal.exit') || !inBounds(fields.lookout) ||
      !anchorsSeparate([base.start, fields.lookout, base.egress.at])) throw new Error('Invalid horizon anchors');
  return { ...base, lookout: fields.lookout };
}

export function describeRegion(manifest: RegionBase) {
  const address = decodeAddress(manifest.address);
  return {
    address,
    seed: regionSeed(address, manifest.generatorVersion),
    destination: 'segment' in manifest.egress ? childRegion(address, manifest.egress.segment) : decodeAddress(manifest.egress.address),
  };
}
