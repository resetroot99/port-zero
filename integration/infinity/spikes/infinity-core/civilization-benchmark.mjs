import assert from 'node:assert/strict';
import { decodeAddress, encodeAddress } from './address.ts';
import { FRONTIER_ROOT } from './frontier.ts';
import { CIVILIZATION_EPOCH_LIMIT, replayCivilization } from './civilization.ts';

if (typeof globalThis.gc !== 'function') throw new Error('Run Node with --expose-gc');
const root = decodeAddress(FRONTIER_ROOT);
const sites = Array.from({ length: 32 }, (_, index) => ({ crossing: 0,
  address: encodeAddress({ ...root, veil: 3, path: [...root.path, ...(index + 32).toString(2)] }) }));
const events = sites.flatMap(site => [{ ...site, crossing: 4, action: 'stores' }, { ...site, crossing: 6, action: 'grid' }]);
const heap = () => { globalThis.gc(); return process.memoryUsage().heapUsed; };
const startHeap = heap();
let maxHeap = startHeap;
const times = [];
for (let pass = 0; pass < 100; pass++) {
  for (const site of sites) {
    const before = performance.now();
    const latest = replayCivilization(site, 10_000, events);
    times.push(performance.now() - before);
    assert.equal(latest.epoch, CIVILIZATION_EPOCH_LIMIT);
    assert.ok(latest.food >= 0 && latest.food <= latest.capacity && latest.alloy >= 0);
    if (pass === 0) assert.deepEqual(latest, replayCivilization(site, 50_000, events));
  }
  if (pass % 10 === 9) maxHeap = Math.max(maxHeap, heap());
}
times.sort((a, b) => a - b);
const percentile = p => Number(times[Math.ceil(times.length * p) - 1].toFixed(5));
console.log(JSON.stringify({ node: process.version, platform: process.platform, architecture: process.arch,
  settlements: sites.length, replays: times.length, maxEpochsPerReplay: CIVILIZATION_EPOCH_LIMIT,
  replayMs: { p50: percentile(.5), p95: percentile(.95), p99: percentile(.99) },
  retainedHeapBytes: { start: startHeap, maxSampled: maxHeap, finish: heap() } }, null, 2));
