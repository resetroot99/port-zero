import { encodeAddress } from './address.ts';
import type { Journal } from './covenant.ts';
import { foundryState } from './foundry.ts';
import { frontierAddress, type FrontierRegion } from './frontier.ts';
import { beaconMotif, runResonance } from './resonance.ts';

function established(journal: Journal, region: FrontierRegion) {
  return journal.checkpoint === 'frontier' && journal.address === region.address &&
    region.veil === 3 && foundryState(journal.foundries, region.address, journal.crossings).stage === 'settlement';
}

export function programBeacon(journal: Journal, region: FrontierRegion, program: string) {
  if (!established(journal, region) || journal.beacons.includes(region.address)) return false;
  const expected = beaconMotif(region.trace.note);
  if (!runResonance(program).every((note, index) => note === expected[index])) return false;
  journal.beacons.push(region.address);
  return true;
}

export function signAccord(journal: Journal, region: FrontierRegion) {
  if (!established(journal, region) || !journal.beacons.includes(region.address) ||
      journal.accords.some(event => event.address === region.address)) return false;
  journal.accords.push(Object.freeze({ address: region.address, crossing: journal.crossings }));
  return true;
}

export function envoyDestination(journal: Journal, region: FrontierRegion): string | null {
  if (!established(journal, region) || !journal.accords.some(event => event.address === region.address)) return null;
  return encodeAddress({ ...frontierAddress(region.address), veil: 5 });
}
