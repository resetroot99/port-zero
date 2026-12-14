/**
 * Mulberry32 with a serializable state. The state is part of every snapshot,
 * so replay and recovery do not depend on hidden process state.
 */
export class Rng {
  state: number;

  constructor(seed: number) {
    this.state = seed >>> 0;
  }

  next(): number {
    this.state = (this.state + 0x6d2b79f5) | 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  int(maxExclusive: number): number {
    if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) {
      throw new Error(`Rng.int requires a positive integer, received ${maxExclusive}`);
    }
    return Math.floor(this.next() * maxExclusive);
  }

  pick<T>(items: readonly T[]): T {
    if (items.length === 0) throw new Error("Rng.pick cannot select from an empty list");
    return items[this.int(items.length)];
  }

  chance(probability: number): boolean {
    return this.next() < Math.max(0, Math.min(1, probability));
  }

  weighted<T>(items: readonly { item: T; weight: number }[]): T {
    if (items.length === 0) throw new Error("Rng.weighted cannot select from an empty list");
    const total = items.reduce((sum, entry) => sum + Math.max(0, entry.weight), 0);
    if (total <= 0) return this.pick(items).item;
    let cursor = this.next() * total;
    for (const entry of items) {
      cursor -= Math.max(0, entry.weight);
      if (cursor <= 0) return entry.item;
    }
    return items[items.length - 1].item;
  }
}
