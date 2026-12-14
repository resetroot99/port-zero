import { encodeAddress } from './address.ts';
import { CIVILIZATION_EVENT_LIMIT, type Intervention } from './civilization.ts';
import type { Journal } from './covenant.ts';
import { FOUNDRY_LIMIT, type Restoration } from './foundry.ts';
import { frontierAddress } from './frontier.ts';

export type RefugeOutcome = 'welcome' | 'archive';
export type RefugeRecord = Readonly<{ address: string; surveyedAt: number; awakenedAt: number | null;
  outcome: RefugeOutcome | null; outcomeAt: number | null }>;

export function pairedRefuge(settlement: string) {
  return encodeAddress({ ...frontierAddress(settlement), veil: 4 });
}

export function refugeSite(address: string, foundries: readonly Restoration[], crossing: number) {
  const region = frontierAddress(address);
  if (region.veil !== 4) return null;
  const key = encodeAddress({ ...region, veil: 3 });
  const settlement = foundries.find(site => site.address === key && crossing - site.crossing >= 4);
  return settlement ? { settlement, marker: 92, chamber: 96 } : null;
}

export function refugeClock(site: Restoration, crossing: number) {
  const travelYears = Math.max(0, Math.min(192, crossing - site.crossing - 4));
  return { outsideYears: 312 + travelYears, chamberHours: 6 + Math.floor(travelYears / 32) };
}

export function decodeRefuges(input: unknown, foundries: readonly Restoration[], crossing: number, events: readonly Intervention[]): RefugeRecord[] {
  if (!Array.isArray(input) || input.length > FOUNDRY_LIMIT) throw new Error('Invalid refuge history');
  const addresses = new Set<string>();
  const decoded = Array.from(input, entry => {
    if (!entry || typeof entry !== 'object' || Object.keys(entry).length !== 5 || typeof entry.address !== 'string' ||
        !Number.isSafeInteger(entry.surveyedAt) || entry.surveyedAt > crossing || addresses.has(entry.address)) {
      throw new Error('Invalid refuge survey');
    }
    const site = refugeSite(entry.address, foundries, entry.surveyedAt);
    if (!site || (entry.awakenedAt !== null && (!Number.isSafeInteger(entry.awakenedAt) ||
        entry.awakenedAt < entry.surveyedAt || entry.awakenedAt > crossing))) throw new Error('Invalid refuge awakening');
    if (entry.outcome === null) {
      if (entry.outcomeAt !== null) throw new Error('Invalid refuge outcome');
    } else if ((entry.outcome !== 'welcome' && entry.outcome !== 'archive') || entry.awakenedAt === null ||
        !Number.isSafeInteger(entry.outcomeAt) || entry.outcomeAt < entry.awakenedAt || entry.outcomeAt > crossing ||
        !events.some(event => event.address === site.settlement.address && event.crossing === entry.outcomeAt && event.action === entry.outcome)) {
      throw new Error('Invalid refuge outcome');
    }
    addresses.add(entry.address);
    return Object.freeze({ address: entry.address, surveyedAt: entry.surveyedAt, awakenedAt: entry.awakenedAt,
      outcome: entry.outcome, outcomeAt: entry.outcomeAt });
  });
  if (events.some(event => (event.action === 'welcome' || event.action === 'archive') &&
      !decoded.some(record => record.address === pairedRefuge(event.address) && record.outcome === event.action && record.outcomeAt === event.crossing))) {
    throw new Error('Settlement consequence has no refuge record');
  }
  return decoded;
}

export function interactWithRefuge(journal: Journal, address: string, action: 'survey' | 'awaken' | RefugeOutcome) {
  if (journal.checkpoint !== 'frontier' || journal.address !== address) return false;
  const site = refugeSite(address, journal.foundries, journal.crossings);
  if (!site) return false;
  const index = journal.refuges.findIndex(record => record.address === address);
  const old = journal.refuges[index];
  if (action === 'survey') {
    if (old || journal.refuges.length >= FOUNDRY_LIMIT) return false;
    journal.refuges.push(Object.freeze({ address, surveyedAt: journal.crossings, awakenedAt: null, outcome: null, outcomeAt: null }));
  } else {
    if (!old) return false;
    if (action === 'awaken') {
      if (old.awakenedAt !== null) return false;
      journal.refuges[index] = Object.freeze({ ...old, awakenedAt: journal.crossings });
    } else {
      if ((action !== 'welcome' && action !== 'archive') || old.awakenedAt === null || old.outcome !== null ||
          journal.interventions.length >= CIVILIZATION_EVENT_LIMIT) return false;
      journal.refuges[index] = Object.freeze({ ...old, outcome: action, outcomeAt: journal.crossings });
      journal.interventions.push(Object.freeze({ address: site.settlement.address, crossing: journal.crossings, action }));
    }
  }
  return true;
}
