import { childRegion, decodeAddress, encodeAddress, regionSeed } from './address.ts';

export const FRONTIER_ROOT = '1:11:11:01:11:01:0';
export const FRONTIER_MAX_DEPTH = 32;
const root = decodeAddress(FRONTIER_ROOT);
const COLS = 9;
const ROWS = 13;
const entrance = 112;
export const frontierAnchor = (cell: number) => ({ x: 20 + cell % COLS * 40, y: 0, z: 32 + Math.floor(cell / COLS) * 40 });
export type PortalKind = 'Return' | 'Descend west' | 'Descend east' | 'Cross Veil';
export type GeneratorVersion = 1 | 2;
export const CURRENT_GENERATOR = 2;

export function frontierAddress(key: string) {
  if (key.length > 256) throw new Error('Frontier address exceeds its budget');
  const address = decodeAddress(key);
  if (address.local !== '0' || address.path.length < root.path.length ||
      address.path.length - root.path.length > FRONTIER_MAX_DEPTH ||
      !root.path.every((part, index) => address.path[index] === part) ||
      address.path.slice(root.path.length).some(part => part !== '0' && part !== '1')) {
    throw new Error('Address is outside the frontier grammar');
  }
  return address;
}

export function generateFrontier(key: string, generatorVersion: GeneratorVersion = 1) {
  const address = frontierAddress(key);
  if (generatorVersion !== 1 && generatorVersion !== 2) throw new Error('Unsupported frontier generator');
  const seed = regionSeed(address, generatorVersion);
  let random = 0;
  for (const char of seed) random = (Math.imul(random, 36) + parseInt(char, 36)) >>> 0;
  const draw = (count: number) => {
    random = (Math.imul(random, 1664525) + 1013904223) >>> 0;
    return Math.floor(random / 4294967296 * count);
  };
  const blocked: number[] = [];
  for (let row = 1; row < ROWS - 1; row += 2) {
    for (let col = 1; col < COLS - 1; col += 2) {
      if (draw(5) < (generatorVersion === 2 && row < 7 ? 4 : 3)) blocked.push(row * COLS + col);
    }
  }
  const depth = address.path.length - root.path.length;
  const portals: { kind: PortalKind; cell: number; destination: string | null }[] = [{
    kind: 'Return', cell: 103,
    destination: depth ? encodeAddress({ ...address, path: address.path.slice(0, -1) }) : null,
  }];
  if (depth < FRONTIER_MAX_DEPTH) {
    portals.push({ kind: 'Descend west', cell: 18, destination: encodeAddress(childRegion(address, '0')) },
      { kind: 'Descend east', cell: 26, destination: encodeAddress(childRegion(address, '1')) });
  }
  portals.push({ kind: 'Cross Veil', cell: 4, destination: encodeAddress({ ...address, veil: address.veil % 7 + 1 }) });
  return {
    schemaVersion: 1, generatorVersion, address: key, veil: address.veil, depth, seed,
    capabilities: ['movement.planar', 'portal.exit', 'frontier.listen'],
    entrance, blocked, portals, trace: { cell: (4 + draw(3) * 2) * COLS + (2 + draw(3) * 2), note: draw(7) },
    palette: draw(4),
  };
}

export type FrontierRegion = ReturnType<typeof generateFrontier>;

export function frontierReachable(region: FrontierRegion) {
  const walls = new Set(region.blocked);
  if (walls.has(region.entrance)) return false;
  const reached = new Set([region.entrance]);
  const queue = [region.entrance];
  for (let i = 0; i < queue.length; i++) {
    const cell = queue[i];
    const col = cell % COLS;
    for (const next of [cell - COLS, cell + COLS, col ? cell - 1 : -1, col < COLS - 1 ? cell + 1 : -1]) {
      if (next < 0 || next >= COLS * ROWS || reached.has(next) || walls.has(next)) continue;
      reached.add(next);
      queue.push(next);
    }
  }
  return reached.has(region.trace.cell) && region.portals.every(portal => reached.has(portal.cell));
}

export function frontierWalkable(region: FrontierRegion, x: number, z: number) {
  const col = Math.round((x - 20) / 40);
  const row = Math.round((z - 32) / 40);
  return col >= 0 && col < COLS && row >= 0 && row < ROWS && !region.blocked.includes(row * COLS + col);
}

// Only an isolated world preview. Authored destinations and profile state are not inputs.
export const FORGE_PALETTES = ['dusk', 'ice', 'ember', 'verdant'] as const;
export type ForgePalette = typeof FORGE_PALETTES[number];

export function previewFrontierProposal(input: unknown, generatorVersion: GeneratorVersion = 1) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Expected a world proposal');
  const proposal = input as Record<string, unknown>;
  if (Object.keys(proposal).length !== 3 || !['schemaVersion', 'address', 'palette'].every(key => Object.hasOwn(proposal, key)) ||
      proposal.schemaVersion !== 1 || typeof proposal.address !== 'string' ||
      (proposal.palette !== 'dusk' && proposal.palette !== 'ice' && proposal.palette !== 'ember' && proposal.palette !== 'verdant')) {
    throw new Error('Unsupported world proposal');
  }
  const region = generateFrontier(proposal.address, generatorVersion);
  if (!frontierReachable(region)) throw new Error('Proposed region could not be traversed');
  return { ...region, palette: FORGE_PALETTES.indexOf(proposal.palette) };
}
