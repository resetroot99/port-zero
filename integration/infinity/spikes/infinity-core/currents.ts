import { encodeAddress } from './address.ts';
import { CIVILIZATION_EVENT_LIMIT, type Intervention } from './civilization.ts';
import type { Journal } from './covenant.ts';
import { FOUNDRY_LIMIT } from './foundry.ts';
import { frontierAddress } from './frontier.ts';
import type { RefugeRecord } from './refuge.ts';

export type EvidenceId = 'halt' | 'ledger' | 'cargo';
export type EvidenceRule<Key extends string> = Readonly<{ id: Key; requires: readonly Key[] }>;
export const CURRENTS_EVIDENCE = [
  { id: 'halt', requires: [] },
  { id: 'ledger', requires: ['halt'] },
  { id: 'cargo', requires: ['halt'] },
] as const satisfies readonly EvidenceRule<EvidenceId>[];

export type EvidenceEvent = Readonly<{ id: EvidenceId; crossing: number }>;
export type CurrentsRecord = Readonly<{ address: string; evidence: readonly EvidenceEvent[]; dispatchedAt: number | null }>;

export function evidenceReachable<Key extends string>(rules: readonly EvidenceRule<Key>[]) {
  const reached = new Set<Key>();
  const ids = new Set(rules.map(rule => rule.id));
  if (ids.size !== rules.length) return false;
  for (let pass = 0; pass < rules.length; pass++) {
    for (const rule of rules) {
      if (rule.requires.every(parent => reached.has(parent))) reached.add(rule.id);
    }
  }
  return reached.size === rules.length;
}

export function canObserve<Key extends string>(rules: readonly EvidenceRule<Key>[], known: ReadonlySet<Key>, id: Key) {
  return !known.has(id) && rules.some(rule => rule.id === id && rule.requires.every(parent => known.has(parent)));
}

export function currentsDestination(refuge: string) {
  return encodeAddress({ ...frontierAddress(refuge), veil: 6 });
}

export function currentsSite(address: string, refuges: readonly RefugeRecord[], crossing: number) {
  const region = frontierAddress(address);
  if (region.veil !== 6) return null;
  const refuge = encodeAddress({ ...region, veil: 4 });
  if (!refuges.some(item => item.address === refuge && item.outcomeAt !== null && item.outcomeAt <= crossing)) return null;
  return { settlement: encodeAddress({ ...region, veil: 3 }), transport: 92, ledger: 96, cargo: 58 };
}

export function decodeCurrents(input: unknown, refuges: readonly RefugeRecord[], crossings: number, interventions: readonly Intervention[]): CurrentsRecord[] {
  if (!Array.isArray(input) || input.length > FOUNDRY_LIMIT) throw new Error('Invalid causal history');
  const addresses = new Set<string>();
  const records = Array.from(input, item => {
    if (!item || typeof item !== 'object' || Object.keys(item).length !== 3 || typeof item.address !== 'string' || addresses.has(item.address) ||
        !Array.isArray(item.evidence) || !item.evidence.length || item.evidence.length > CURRENTS_EVIDENCE.length) {
      throw new Error('Invalid causal record');
    }
    addresses.add(item.address);
    const known = new Set<EvidenceId>();
    let last = 0;
    const address = item.address;
    const evidence = Array.from(item.evidence, entry => {
      if (!entry || typeof entry !== 'object' || Object.keys(entry).length !== 2 ||
          !('crossing' in entry) || typeof entry.crossing !== 'number' || !Number.isSafeInteger(entry.crossing) ||
          entry.crossing < last || entry.crossing > crossings || !currentsSite(address, refuges, entry.crossing) ||
          !('id' in entry) || !canObserve<EvidenceId>(CURRENTS_EVIDENCE, known, entry.id as EvidenceId)) {
        throw new Error('Invalid evidence order');
      }
      const id = entry.id as EvidenceId;
      known.add(id);
      last = entry.crossing;
      return Object.freeze({ id, crossing: entry.crossing });
    });
    const site = currentsSite(address, refuges, crossings)!;
    if (item.dispatchedAt !== null && (!Number.isSafeInteger(item.dispatchedAt) || item.dispatchedAt < last || item.dispatchedAt > crossings ||
        known.size !== CURRENTS_EVIDENCE.length || !interventions.some(event => event.address === site.settlement &&
          event.action === 'cargo' && event.crossing === item.dispatchedAt))) throw new Error('Invalid cargo dispatch');
    return Object.freeze({ address, evidence: Object.freeze(evidence), dispatchedAt: item.dispatchedAt });
  });
  if (interventions.some(event => event.action === 'cargo' && !records.some(record =>
    record.dispatchedAt === event.crossing && record.address === encodeAddress({ ...frontierAddress(event.address), veil: 6 })))) {
    throw new Error('Cargo dispatch has no verified evidence');
  }
  return records;
}

export function interactWithCurrents(journal: Journal, address: string, id: EvidenceId | 'dispatch') {
  if (journal.checkpoint !== 'frontier' || journal.address !== address) return false;
  const site = currentsSite(address, journal.refuges, journal.crossings);
  if (!site) return false;
  const index = journal.currents.findIndex(item => item.address === address);
  const existing = journal.currents[index];
  const known = new Set(existing?.evidence.map(item => item.id));
  if (id === 'dispatch') {
    if (!existing || existing.dispatchedAt !== null || known.size !== CURRENTS_EVIDENCE.length ||
        journal.interventions.length >= CIVILIZATION_EVENT_LIMIT) return false;
    journal.currents[index] = Object.freeze({ ...existing, dispatchedAt: journal.crossings });
    journal.interventions.push(Object.freeze({ address: site.settlement, crossing: journal.crossings, action: 'cargo' }));
  } else {
    if (!canObserve<EvidenceId>(CURRENTS_EVIDENCE, known, id)) return false;
    const evidence = Object.freeze([...(existing?.evidence ?? []), Object.freeze({ id, crossing: journal.crossings })]);
    const record = Object.freeze({ address, evidence, dispatchedAt: null });
    if (index < 0) journal.currents.push(record);
    else journal.currents[index] = record;
  }
  return true;
}
