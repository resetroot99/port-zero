import { frontierAddress } from './frontier.ts';
import type { Restoration } from './foundry.ts';

export const CIVILIZATION_EPOCH_LIMIT = 96;
export const CIVILIZATION_EVENT_LIMIT = 128;
export type Investment = 'stores' | 'grid';
export type CivilAction = Investment | 'welcome' | 'archive' | 'cargo';
export type Intervention = Readonly<{ address: string; crossing: number; action: CivilAction }>;

export function settlementEpoch(settledAt: number, crossing: number) {
  return Math.min(CIVILIZATION_EPOCH_LIMIT, Math.floor(Math.max(0, crossing - settledAt) / 2));
}

export function replayCivilization(restoration: Restoration, crossing: number, events: readonly Intervention[]) {
  const settledAt = restoration.crossing + 4;
  const epoch = settlementEpoch(settledAt, crossing);
  const interventions = events.filter(event => event.address === restoration.address && event.crossing <= crossing);
  const season = Number(frontierAddress(restoration.address).path.at(-1));
  const state = { workers: 8, dependents: 4, food: 8, alloy: 5, storage: 1, grid: 1, knowledge: 0 };
  const history: { epoch: number; kind: 'harvest' | 'shortage' | CivilAction; amount: number }[] = [];

  for (let turn = 0; turn <= epoch; turn++) {
    if (turn) {
      const yieldUnits = [8, 5, 2, 4][(turn - 1 + season) % 4] + (state.grid - 1) * 2;
      state.food = Math.min(state.storage * 6 + 4, state.food + yieldUnits);
      state.alloy = Math.min(24, state.alloy + state.grid);
      const need = Math.ceil((state.workers + state.dependents) / 3);
      if (state.food < need) {
        const departing = Math.min(state.workers - 3, need - state.food);
        state.workers -= departing;
        state.food = 0;
        history.push({ epoch: turn, kind: 'shortage', amount: departing });
      } else {
        state.food -= need;
        if (state.food >= 4 && state.workers + state.dependents < 26) {
          if (turn % 2) state.dependents++;
          else if (state.dependents > 1) { state.workers++; state.dependents--; }
        }
        history.push({ epoch: turn, kind: 'harvest', amount: yieldUnits });
      }
    }

    let invested = false;
    for (const event of interventions) {
      if (settlementEpoch(settledAt, event.crossing) !== turn) continue;
      if (event.action === 'stores' || event.action === 'grid') {
        const cost = event.action === 'stores' ? 2 : 3;
        const field = event.action === 'stores' ? 'storage' : 'grid';
        if (invested || state.alloy < cost || state[field] >= 3) throw new Error('Invalid settlement investment');
        state.alloy -= cost;
        state[field]++;
        invested = true;
        history.push({ epoch: turn, kind: event.action, amount: cost });
      } else if (event.action === 'welcome') {
        state.workers += 3;
        state.dependents++;
        history.push({ epoch: turn, kind: 'welcome', amount: 4 });
      } else if (event.action === 'archive') {
        state.knowledge++;
        history.push({ epoch: turn, kind: 'archive', amount: 1 });
      } else {
        const unloaded = Math.min(4, state.storage * 6 + 4 - state.food);
        state.food += unloaded;
        history.push({ epoch: turn, kind: 'cargo', amount: unloaded });
      }
    }
  }

  const invested = interventions.some(event => (event.action === 'stores' || event.action === 'grid') &&
    settlementEpoch(settledAt, event.crossing) === epoch);
  return { ...state, epoch, settledAt, history, invested,
    population: state.workers + state.dependents, capacity: state.storage * 6 + 4 };
}

export function decodeInterventions(input: unknown, foundries: readonly Restoration[], crossing: number): Intervention[] {
  if (!Array.isArray(input) || input.length > CIVILIZATION_EVENT_LIMIT) throw new Error('Invalid settlement history');
  let last = 0;
  const events = Array.from(input, entry => {
    if (!entry || typeof entry !== 'object' || Object.keys(entry).length !== 3 || typeof entry.address !== 'string' ||
        !Number.isSafeInteger(entry.crossing) || entry.crossing < last || entry.crossing > crossing ||
        !['stores', 'grid', 'welcome', 'archive', 'cargo'].includes(entry.action) ||
        !foundries.some(site => site.address === entry.address && entry.crossing - site.crossing >= 4)) {
      throw new Error('Invalid settlement event');
    }
    last = entry.crossing;
    return Object.freeze({ address: entry.address, crossing: entry.crossing, action: entry.action as CivilAction });
  });
  // Validate at checkpoints, not during every frame of rendering.
  for (const site of foundries) {
    if (!events.some(event => event.address === site.address)) continue;
    if (events.filter(event => event.address === site.address && (event.action === 'welcome' || event.action === 'archive')).length > 1) {
      throw new Error('Refuge outcome already recorded');
    }
    if (events.filter(event => event.address === site.address && event.action === 'cargo').length > 1) throw new Error('Cargo already delivered');
    replayCivilization(site, crossing, events);
  }
  return events;
}

export function proposeInvestment(site: Restoration, crossing: number, events: readonly Intervention[], action: Investment): Intervention | null {
  if ((action !== 'stores' && action !== 'grid') || events.length >= CIVILIZATION_EVENT_LIMIT || crossing - site.crossing < 4) return null;
  const state = replayCivilization(site, crossing, events);
  if (state.invested || (action === 'stores' ? state.alloy < 2 || state.storage >= 3 : state.alloy < 3 || state.grid >= 3)) return null;
  return Object.freeze({ address: site.address, crossing, action });
}
