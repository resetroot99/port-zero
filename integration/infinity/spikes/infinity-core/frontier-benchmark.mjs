import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { decodeAddress, encodeAddress } from './address.ts';
import { FRONTIER_ROOT, frontierReachable, generateFrontier as generate } from './frontier.ts';

const count = 10_000;
const version = Number(process.argv[2] ?? 1);
assert.ok(version === 1 || version === 2, 'Use generator version 1 or 2');
const generateFrontier = key => generate(key, version);
const root = decodeAddress(FRONTIER_ROOT);
const keyAt = index => encodeAddress({ ...root, veil: index % 7 + 1, path: [...root.path, ...index.toString(2)] });
const heap = () => { globalThis.gc(); return process.memoryUsage().heapUsed; };
if (typeof globalThis.gc !== 'function') throw new Error('Run Node with --expose-gc');

const startHeap = heap();
let maxRetainedHeap = startHeap;
const timings = [];
const start = performance.now();
let checks = 0;
const digest = createHash('sha256');
for (let index = 0; index < count; index++) {
  const key = keyAt(index);
  const before = performance.now();
  const region = generateFrontier(key);
  timings.push(performance.now() - before);
  assert.equal(region.address, key);
  assert.ok(frontierReachable(region));
  digest.update(JSON.stringify(region));
  if (index % 20 === 0) {
    assert.deepEqual(generateFrontier(key), region);
    for (const portal of region.portals) {
      if (portal.destination) assert.ok(frontierReachable(generateFrontier(portal.destination)));
    }
    checks++;
  }
  if (index % 500 === 499) maxRetainedHeap = Math.max(maxRetainedHeap, heap());
}
const elapsed = performance.now() - start;
const finishHeap = heap();
const travelStartHeap = finishHeap;
let travelMaxHeap = travelStartHeap;
let active = generateFrontier(FRONTIER_ROOT);
const travelStarted = performance.now();
for (let step = 0; step < count; step++) {
  const candidates = active.portals.filter(portal => portal.destination);
  const destination = candidates[(step ^ (step >>> 3)) % candidates.length].destination;
  active = generateFrontier(destination);
  assert.ok(frontierReachable(active));
  if (step % 500 === 499) travelMaxHeap = Math.max(travelMaxHeap, heap());
}
const travelElapsed = performance.now() - travelStarted;
const travelFinishHeap = heap();
const sorted = timings.sort((a, b) => a - b);
const percentile = fraction => Number(sorted[Math.ceil(fraction * count) - 1].toFixed(5));
console.log(JSON.stringify({
  node: process.version, platform: process.platform, arch: process.arch, generatorVersion: version, manifests: count,
  reachable: count, deterministicRevisits: checks, elapsedMsWithChecksAndGc: Math.round(elapsed),
  generationMs: { p50: percentile(.5), p95: percentile(.95), p99: percentile(.99) },
  retainedHeapBytes: { start: startHeap, finish: finishHeap, maxSampled: maxRetainedHeap },
  streamedPortalTransitions: { count, elapsedMs: Math.round(travelElapsed), startHeapBytes: travelStartHeap,
    finishHeapBytes: travelFinishHeap, maxSampledHeapBytes: travelMaxHeap },
  sha256: digest.digest('hex'),
}, null, 2));
