import horizonData from './first-horizon.json' with { type: 'json' };
import { encodeAddress } from '../infinity-core/address.ts';
import { describeRegion, validateHorizon } from '../infinity-core/manifest.ts';
import { RECORD } from './archive.ts';
import { distance, groundPoint, type Point } from './combat.ts';

export const horizonManifest = validateHorizon(horizonData);
export const horizonDestination = encodeAddress(describeRegion(horizonManifest).destination);
export const HORIZON = { lookout: groundPoint(horizonManifest.lookout), shelter: groundPoint(horizonManifest.egress.at) };

export type Alignment = { progress: number; mismatch: boolean; tunedAt: number | null };

export function canTune(alignment: Alignment, player: Point, console: Point, hasRecord: boolean) {
  return hasRecord && alignment.progress < RECORD.pulseOrder.length && distance(player, console) <= 37;
}

export function tuneNode(alignment: Alignment, player: Point, console: Point, hasRecord: boolean, note: number, tick: number) {
  if (!Number.isInteger(note) || note < 0 || note >= RECORD.pulseOrder.length ||
      !canTune(alignment, player, console, hasRecord)) return;
  alignment.mismatch = note !== RECORD.pulseOrder[alignment.progress];
  alignment.progress = alignment.mismatch ? 0 : alignment.progress + 1;
  alignment.tunedAt = tick;
}
