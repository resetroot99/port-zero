import { encodeAddress } from './address.ts';
import type { Journal } from './covenant.ts';
import { FOUNDRY_LIMIT, type Restoration } from './foundry.ts';
import { frontierAddress, type FrontierRegion } from './frontier.ts';

const PHASES = ['scanned', 'charted', 'revealed', 'befriended'] as const;
export type EclipsePhase = typeof PHASES[number];
export type EclipseObservation = Readonly<{ address: string; phase: EclipsePhase }>;

export function unseenSite(region: FrontierRegion, accords: readonly Restoration[]) {
  if (region.veil !== 5) return null;
  const settlement = encodeAddress({ ...frontierAddress(region.address), veil: 3 });
  if (!accords.some(accord => accord.address === settlement)) return null;
  const left = region.trace.note % 2 === 0;
  return { lens: left ? 92 : 96, chart: left ? 96 : 92, settlement };
}

export function orbitPair(region: FrontierRegion) {
  const [inner, outer] = [[3, 4], [4, 5], [3, 5]][region.trace.note % 3];
  const innerOffset = region.trace.note % inner;
  const outerOffset = (region.trace.note + 1) % outer;
  const cycle = inner * outer;
  const eclipse = Array.from({ length: cycle }, (_, watch) => watch).find(watch =>
    (watch + innerOffset) % inner === 0 && (watch + outerOffset) % outer === 0)!;
  return { inner, outer, innerOffset, outerOffset, cycle, eclipse };
}

export function decodeEclipses(input: unknown, accords: readonly Restoration[]): EclipseObservation[] {
  if (!Array.isArray(input) || input.length > FOUNDRY_LIMIT) throw new Error('Invalid eclipse record');
  const addresses = new Set<string>();
  return Array.from(input, item => {
    if (!item || typeof item !== 'object' || Object.keys(item).length !== 2 ||
        typeof item.address !== 'string' || !PHASES.includes(item.phase) || addresses.has(item.address)) {
      throw new Error('Invalid eclipse observation');
    }
    const address = frontierAddress(item.address);
    if (address.veil !== 5 || !accords.some(accord => accord.address === encodeAddress({ ...address, veil: 3 }))) {
      throw new Error('Eclipse observation has no envoy route');
    }
    addresses.add(item.address);
    return Object.freeze({ address: item.address, phase: item.phase });
  });
}

export function eclipsePhase(journal: Journal, address: string) {
  return journal.eclipses.find(item => item.address === address)?.phase ?? null;
}

export function observeEclipse(journal: Journal, region: FrontierRegion, phase: EclipsePhase, watch?: number) {
  if (journal.checkpoint !== 'frontier' || journal.address !== region.address ||
      journal.generatorVersion !== region.generatorVersion || !unseenSite(region, journal.accords)) return false;
  const index = journal.eclipses.findIndex(item => item.address === region.address);
  const current = index < 0 ? -1 : PHASES.indexOf(journal.eclipses[index].phase);
  if (PHASES.indexOf(phase) !== current + 1 || (phase === 'revealed' && watch !== orbitPair(region).eclipse)) return false;
  const observation = Object.freeze({ address: region.address, phase });
  if (index < 0) {
    if (journal.eclipses.length >= FOUNDRY_LIMIT) return false;
    journal.eclipses.push(observation);
  } else {
    journal.eclipses[index] = observation;
  }
  return true;
}
