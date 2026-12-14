import { frontierAddress, type FrontierRegion } from './frontier.ts';

export const FOUNDRY_LIMIT = 32;
export type Restoration = Readonly<{ address: string; crossing: number }>;
export type FoundryStage = 'dormant' | 'collecting' | 'workshop' | 'settlement';

export function foundryCell(region: FrontierRegion): number | null {
  if (region.veil !== 3) return null;
  return parseInt(region.seed.at(-1)!, 36) % 2 === 0 ? 92 : 96;
}

export function decodeRestorations(input: unknown, crossings: number): Restoration[] {
  if (!Array.isArray(input) || input.length > FOUNDRY_LIMIT) throw new Error('Invalid foundry history');
  const addresses = new Set<string>();
  let previousCrossing = 0;
  return Array.from(input, entry => {
    if (!entry || typeof entry !== 'object' || Object.keys(entry).length !== 2 ||
        typeof entry.address !== 'string' || !Number.isSafeInteger(entry.crossing) ||
        entry.crossing < previousCrossing || entry.crossing > crossings ||
        addresses.has(entry.address) || frontierAddress(entry.address).veil !== 3) {
      throw new Error('Invalid foundry restoration event');
    }
    addresses.add(entry.address);
    previousCrossing = entry.crossing;
    return Object.freeze({ address: entry.address, crossing: entry.crossing });
  });
}

export function foundryState(history: readonly Restoration[], address: string, crossings: number) {
  const event = history.find(item => item.address === address);
  const gathered = event ? Math.min(4, Math.max(0, crossings - event.crossing)) : 0;
  const spent = gathered >= 4 ? 4 : gathered >= 2 ? 2 : 0;
  const stage: FoundryStage = !event ? 'dormant' : spent === 4 ? 'settlement' : spent === 2 ? 'workshop' : 'collecting';
  return { stage, gathered, spent, stock: gathered - spent };
}
