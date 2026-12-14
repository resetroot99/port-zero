import { CURRENT_GENERATOR, frontierAddress, type GeneratorVersion } from './frontier.ts';
import { decodeRestorations, FOUNDRY_LIMIT, type Restoration } from './foundry.ts';
import { decodeEclipses, type EclipseObservation } from './eclipse.ts';
import { decodeInterventions, type Intervention } from './civilization.ts';
import { decodeRefuges, type RefugeRecord } from './refuge.ts';
import { decodeCurrents, type CurrentsRecord } from './currents.ts';

export const ORIGIN_ADDRESS = '1:11:11:01:0';
export const COVENANT_KEY = 'infinity.covenant.v1';
export const LEGACY_JOURNAL_KEY = 'infinity.journey.v1';
export const FOUNDRY_JOURNAL_KEY = 'infinity.journey.v2';
export const ACCORD_JOURNAL_KEY = 'infinity.journey.v3';
export const ACCORD_JOURNAL_BACKUP_KEY = 'infinity.journey.backup.v3';
export const ECLIPSE_JOURNAL_KEY = 'infinity.journey.v4';
export const ECLIPSE_JOURNAL_BACKUP_KEY = 'infinity.journey.backup.v4';
export const JOURNAL_KEY = 'infinity.journey.v5';
export const JOURNAL_BACKUP_KEY = 'infinity.journey.backup.v5';
export const TRACE_BUDGET = 256;
export type Choice = 'promise' | 'continue';
export type Covenant = Readonly<{ version: 1; id: string; choice: Choice; origin: typeof ORIGIN_ADDRESS; motif: 'origin-seven-v1' }>;
export type Journal = {
  version: 5;
  covenantId: string;
  checkpoint: 'awakening' | 'archive' | 'shelter' | 'frontier';
  address: string | null;
  attuned: string[];
  equipment: 'lens' | 'drive';
  crossings: number;
  foundries: Restoration[];
  generatorVersion: GeneratorVersion;
  beacons: string[];
  accords: Restoration[];
  eclipses: EclipseObservation[];
  interventions: Intervention[];
  refuges: RefugeRecord[];
  currents: CurrentsRecord[];
};

export function createCovenant(id: string, choice: Choice): Covenant {
  if (!/^[0-9a-f-]{36}$/.test(id) || (choice !== 'promise' && choice !== 'continue')) throw new Error('Invalid opening choice');
  return Object.freeze({ version: 1, id, choice, origin: ORIGIN_ADDRESS, motif: 'origin-seven-v1' });
}

export function decodeCovenant(input: unknown): Covenant {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Invalid Covenant');
  const fields = input as Record<string, unknown>;
  if (Object.keys(fields).length !== 5 || fields.version !== 1 || typeof fields.id !== 'string' ||
      fields.origin !== ORIGIN_ADDRESS || fields.motif !== 'origin-seven-v1' ||
      (fields.choice !== 'promise' && fields.choice !== 'continue')) throw new Error('Unsupported Covenant');
  return createCovenant(fields.id, fields.choice);
}

export function createJournal(covenant: Covenant): Journal {
  return { version: 5, covenantId: covenant.id, checkpoint: 'awakening', address: null, attuned: [], equipment: 'lens', crossings: 0,
    foundries: [], generatorVersion: CURRENT_GENERATOR, beacons: [], accords: [], eclipses: [], interventions: [], refuges: [], currents: [] };
}

export function decodeJournal(input: unknown, covenant: Covenant): Journal {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Invalid journal');
  const fields = input as Record<string, unknown>;
  const { checkpoint, address, attuned, equipment } = fields;
  const original = fields.version === 1;
  const current = fields.version === 5;
  const hasEclipses = current || fields.version === 4;
  const hasAccords = fields.version === 3 || hasEclipses;
  if (Object.keys(fields).length !== (current ? 15 : hasEclipses ? 12 : hasAccords ? 11 : original ? 6 : 8) ||
      (!original && !hasAccords && fields.version !== 2) || fields.covenantId !== covenant.id ||
      (checkpoint !== 'awakening' && checkpoint !== 'archive' && checkpoint !== 'shelter' && checkpoint !== 'frontier') ||
      (checkpoint === 'frontier' ? typeof address !== 'string' : address !== null) || !Array.isArray(attuned) ||
      attuned.length > TRACE_BUDGET || new Set(attuned).size !== attuned.length ||
      (equipment !== 'lens' && equipment !== 'drive') || (equipment === 'drive' && !attuned.length) ||
      ((checkpoint === 'awakening' || checkpoint === 'archive') && attuned.length)) throw new Error('Unsupported journal');
  if (typeof address === 'string') frontierAddress(address);
  for (const key of attuned) {
    if (typeof key !== 'string') throw new Error('Invalid discovery address');
    frontierAddress(key);
  }
  const crossings = original ? 0 : fields.crossings;
  if (typeof crossings !== 'number' || !Number.isSafeInteger(crossings) || crossings < 0) throw new Error('Invalid crossing count');
  const foundries = original ? [] : decodeRestorations(fields.foundries, crossings);
  if ((checkpoint === 'awakening' || checkpoint === 'archive') && (crossings || foundries.length)) {
    throw new Error('World history precedes frontier access');
  }
  const generatorVersion = hasAccords ? fields.generatorVersion : 1;
  if (generatorVersion !== 1 && generatorVersion !== 2) throw new Error('Unsupported saved generator');
  const beacons = hasAccords ? fields.beacons : [];
  if (!Array.isArray(beacons) || beacons.length > FOUNDRY_LIMIT || new Set(beacons).size !== beacons.length ||
      Array.from(beacons).some(address => !foundries.some(site => site.address === address && crossings - site.crossing >= 4))) {
    throw new Error('Beacon has no established settlement');
  }
  const accords = hasAccords ? decodeRestorations(fields.accords, crossings) : [];
  if (accords.some(accord => !beacons.includes(accord.address) ||
      !foundries.some(site => site.address === accord.address && accord.crossing - site.crossing >= 4))) throw new Error('Invalid settlement accord');
  const eclipses = hasEclipses ? decodeEclipses(fields.eclipses, accords) : [];
  const interventions = current ? decodeInterventions(fields.interventions, foundries, crossings) : [];
  const refuges = current ? decodeRefuges(fields.refuges, foundries, crossings, interventions) : [];
  const currents = current ? decodeCurrents(fields.currents, refuges, crossings, interventions) : [];
  return { version: 5, covenantId: covenant.id, checkpoint, address: address as string | null, attuned: [...attuned], equipment, crossings, foundries,
    generatorVersion, beacons: [...beacons], accords, eclipses, interventions, refuges, currents };
}

export function attune(journal: Journal, address: string) {
  if (journal.checkpoint !== 'frontier' || journal.address !== address ||
      journal.attuned.includes(address) || journal.attuned.length >= TRACE_BUDGET) return false;
  journal.attuned.push(address);
  return true;
}

export function restoreFoundry(journal: Journal, address: string) {
  if (journal.checkpoint !== 'frontier' || journal.address !== address || journal.foundries.length >= FOUNDRY_LIMIT ||
      journal.foundries.some(item => item.address === address) || frontierAddress(address).veil !== 3) return false;
  journal.foundries.push(Object.freeze({ address, crossing: journal.crossings }));
  return true;
}
