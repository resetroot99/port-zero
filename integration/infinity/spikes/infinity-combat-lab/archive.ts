import data from './record-019.json' with { type: 'json' };
import { encodeAddress } from '../infinity-core/address.ts';
import { describeRegion, validateArchive } from '../infinity-core/manifest.ts';
import { groundPoint } from './combat.ts';

export const archiveManifest = validateArchive(data);
export const archiveDestination = encodeAddress(describeRegion(archiveManifest).destination);
export const RECORD = {
  id: archiveManifest.record.id,
  at: groundPoint(archiveManifest.record.at),
  pulseOrder: archiveManifest.record.pulseOrder,
  returnGate: groundPoint(archiveManifest.egress.at),
};

export const NOTE_NAMES = ['Ring', 'Pair', 'Triangle', 'Diamond', 'Cross', 'Hexagon', 'Star'] as const;
