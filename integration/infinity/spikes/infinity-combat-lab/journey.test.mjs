import assert from 'node:assert/strict';
import test from 'node:test';
import { childRegion, decodeAddress, encodeAddress, regionSeed } from '../infinity-core/address.ts';
import { describeRegion, validateArchive, validateHorizon, validateInterior, validateRegion, validateRelay } from '../infinity-core/manifest.ts';
import { unit } from './combat.ts';
import {
  BEAT_TICKS, createJourney, currentNote, destination, ESCAPE_GATE, GRAVITY_WELL, INTERIOR, interiorDestination, interiorManifest,
  journeySignal, LUMEN_SPARK, manifest, ORIGIN_RELAY, retryGuardian, tickJourney,
} from './journey.ts';
import { createRelay, gatePowered, receiverPowered, RELAY, relayDestination, relayManifest, rotateRelay, ROUTE } from './relay.ts';
import { archiveDestination, archiveManifest, RECORD } from './archive.ts';
import { HORIZON, horizonManifest, tuneNode } from './origin-secret.ts';

const idle = { direction: { x: 0, y: 0 }, pulse: false, dash: false };
const toward = (journey, point) => unit({
  x: point.x - journey.combat.player.x,
  y: point.y - journey.combat.player.y,
});
function until(journey, condition, input = () => idle, limit = 1200) {
  for (let count = 0; count < limit && !condition(); count++) tickJourney(journey, input());
  assert.ok(condition(), `Timed out in ${journey.stage}`);
}

test('length-prefixed coordinates keep large integers and allow repeated descent', () => {
  const root = decodeAddress(manifest.address);
  let deep = childRegion(root, '9007199254740993000000');
  for (let i = 0; i < 800; i++) deep = childRegion(deep, String(i));
  assert.deepEqual(decodeAddress(encodeAddress(deep)), deep);
  assert.notEqual(regionSeed(deep, 1), regionSeed(deep, 2));
  assert.deepEqual(describeRegion(structuredClone(manifest)), describeRegion(manifest));
  assert.equal(encodeAddress(describeRegion(manifest).destination), destination);
  for (const bad of ['01:1', '1:11:81:0', '1:11:12:01', '1:11:1-1:0', '1:11:18:0', '1'.repeat(16_385)]) {
    assert.throws(() => decodeAddress(bad));
  }
});

test('typed region rejects unsupported versions, missing dependencies and unsafe anchors', () => {
  const mutated = [
    { ...manifest, generatorVersion: 2 },
    { ...manifest, unexpected: true },
    { ...manifest, capabilities: [{ id: 'unknown.power', version: 1 }] },
    { ...manifest, capabilities: [{ id: 'combat.guardian', version: 1 }] },
    { ...manifest, start: { ...manifest.start, z: 0 } },
    { ...manifest, egress: { ...manifest.egress, at: manifest.gravity } },
  ];
  for (const value of mutated) assert.throws(() => validateRegion(value));
});

test('interior requires spaced landmarks and a supported observation contract', () => {
  assert.equal(interiorManifest.address, destination);
  assert.equal(encodeAddress(describeRegion(interiorManifest).destination), interiorDestination);
  assert.equal(interiorDestination, relayManifest.address);
  assert.equal(decodeAddress(interiorDestination).veil, 2);
  assert.throws(() => validateInterior({ ...interiorManifest, egress: { ...interiorManifest.egress, segment: '0' } }));
  assert.throws(() => validateInterior({ ...interiorManifest, egress: { ...interiorManifest.egress, address: interiorManifest.address } }));
  assert.throws(() => validateInterior({ ...interiorManifest, distortion: interiorManifest.lookout }), /separate/);
  assert.throws(() => validateInterior({ ...interiorManifest, capabilities: manifest.capabilities }), /capability/);
  assert.throws(() => validateInterior({ ...interiorManifest, star: { ...interiorManifest.star, y: 80 } }), /anchors/);
});

test('only one ring configuration routes the relay and invalid operations leave it unchanged', () => {
  const solutions = [];
  for (let source = 0; source < 4; source++) {
    for (let receiver = 0; receiver < 4; receiver++) {
      const relay = { hasInterpreter: true, source, receiver };
      if (gatePowered(relay)) solutions.push({ source, receiver });
    }
  }
  assert.deepEqual(solutions, [ROUTE]);
  const relay = createRelay();
  rotateRelay(relay, RELAY.source, 'source');
  assert.deepEqual(relay, createRelay());
  relay.hasInterpreter = true;
  rotateRelay(relay, RELAY.receiver, 'source');
  rotateRelay(relay, RELAY.source, 'gate');
  assert.equal(relay.source, relayManifest.initial.source);
  rotateRelay(relay, RELAY.source, 'receiver');
  assert.equal(gatePowered(relay), false);
  rotateRelay(relay, RELAY.source, 'source');
  assert.equal(gatePowered(relay), true);
  rotateRelay(relay, RELAY.source, 'source');
  assert.equal(gatePowered(relay), true);
  assert.throws(() => validateRelay({ ...relayManifest, initial: ROUTE }));
  assert.throws(() => validateRelay({ ...relayManifest, initial: { source: -1, receiver: 0 } }));
  assert.throws(() => validateRelay({ ...relayManifest, source: { ...relayManifest.source, z: relayManifest.source.z + 1 } }));
});

test('archive validates its record id, complete pulse order, return address, and playable anchors', () => {
  assert.equal(archiveManifest.address, relayDestination);
  assert.equal(archiveDestination, manifest.address);
  assert.throws(() => validateArchive({ ...archiveManifest, record: { ...archiveManifest.record, id: '115' } }));
  for (const pulseOrder of [[0, 1], [0, 1, 2, 3, 4, 5, 5], [0, 1, 2, 3, 4, 5, 7], [0, 1, 2, 3, 4, , 6]]) {
    assert.throws(() => validateArchive({ ...archiveManifest, record: { ...archiveManifest.record, pulseOrder } }));
  }
  assert.throws(() => validateArchive({ ...archiveManifest, start: archiveManifest.record.at }));
});

test('Origin relay validates seven distinct nodes and a new destination', () => {
  const { originRelay, ...oldManifest } = manifest;
  assert.doesNotThrow(() => validateRegion({ ...oldManifest, contentVersion: 1,
    capabilities: oldManifest.capabilities.filter(entry => entry.id !== 'relay.align-pulses') }));
  assert.equal(encodeAddress(childRegion(decodeAddress(manifest.address), originRelay.passage.segment)), horizonManifest.address);
  assert.throws(() => validateRegion({ ...manifest, originRelay: { ...originRelay, nodes: [originRelay.nodes[0]] } }));
  assert.throws(() => validateRegion({ ...manifest, originRelay: { ...originRelay, nodes: originRelay.nodes.map(() => originRelay.nodes[0]) } }));
  assert.throws(() => validateRegion({ ...manifest, originRelay: { ...originRelay, passage: { ...originRelay.passage, segment: '0' } } }));
  assert.throws(() => validateHorizon({ ...horizonManifest, lookout: horizonManifest.egress.at }));
});

test('Origin alignment rejects missing records, out-of-range actions and invalid notes', () => {
  const alignment = { progress: 0, mismatch: false, tunedAt: null };
  const console = ORIGIN_RELAY.console;
  tuneNode(alignment, console, console, false, RECORD.pulseOrder[0], 1);
  tuneNode(alignment, ORIGIN_RELAY.passage, console, true, RECORD.pulseOrder[0], 2);
  tuneNode(alignment, console, console, true, 8, 3);
  assert.deepEqual(alignment, { progress: 0, mismatch: false, tunedAt: null });
});

test('Journey keeps the authored order through the seven-node secret and first horizon', () => {
  const journey = createJourney();
  assert.equal(journeySignal(journey), null);
  tickJourney(journey, { ...idle, direction: toward(journey, LUMEN_SPARK) });
  const opening = journeySignal(journey).sequence;
  assert.equal(opening.length, 7);
  assert.ok(journey.combat.player.y < manifest.start.z);
  until(journey, () => journey.stage === 'chain', () => ({ ...idle, direction: toward(journey, LUMEN_SPARK) }));
  assert.ok(journey.lumenMet);
  assert.ok(journey.evolved);
  assert.equal(journey.energy, manifest.hostiles.length);
  until(journey, () => journey.stage === 'guardian', () => ({ ...idle, pulse: true }));
  assert.equal(journey.litNodes, 3);
  until(journey, () => journey.combat.status === 'lost');
  retryGuardian(journey);
  assert.equal(journey.litNodes, 3);
  assert.equal(journey.combat.health, 100);
  until(journey, () => journey.stage === 'echo', () => ({
    ...idle, pulse: true, dash: journey.combat.warning?.ticks === 1,
    direction: toward(journey, { x: 180, y: 220 }),
  }));
  const guardian = journeySignal(journey).sequence;
  until(journey, () => journey.note === 'lumen');
  const lumen = journeySignal(journey).sequence;
  assert.equal(guardian.length, 3);
  assert.equal(lumen.length, 4);
  assert.deepEqual([...guardian, ...lumen].sort((a, b) => a - b), opening);
  assert.deepEqual(RECORD.pulseOrder.filter(note => guardian.includes(note)), guardian);
  assert.deepEqual(RECORD.pulseOrder.filter(note => lumen.includes(note)), lumen);
  assert.notDeepEqual(RECORD.pulseOrder, opening);
  until(journey, () => journey.stage === 'escape');
  until(journey, () => journey.fall > 0, () => ({ ...idle, direction: toward(journey, GRAVITY_WELL) }));
  assert.equal(journey.stage, 'escape');
  until(journey, () => journey.stage === 'interior', () => ({ ...idle, direction: toward(journey, ESCAPE_GATE) }));
  assert.equal(journey.combat.status, 'running');
  assert.equal(journey.combat.player.x, interiorManifest.start.x);
  assert.ok(journey.lumenMet && journey.evolved);

  function walk(point) {
    until(journey, () => Math.hypot(point.x - journey.combat.player.x, point.y - journey.combat.player.y) < 4,
      () => ({ ...idle, direction: toward(journey, point) }));
  }
  walk({ x: 313, y: 423 });
  walk(INTERIOR.distortion);
  walk(INTERIOR.egress);
  assert.deepEqual(journey.interior, { observed: false, sawPresence: false, secondLook: false });
  assert.equal(journey.stage, 'interior');
  walk(INTERIOR.lookout);
  assert.equal(journey.interior.observed, true);
  walk(INTERIOR.secondLook);
  assert.equal(journey.interior.secondLook, true);
  walk(INTERIOR.distortion);
  assert.equal(journey.interior.sawPresence, true);
  until(journey, () => journey.stage === 'relay', () => ({ ...idle, direction: toward(journey, INTERIOR.egress) }));
  assert.ok(journey.evolved && journey.lumenMet && journey.interior.sawPresence);
  walk(RELAY.interpreter);
  assert.equal(journey.relay.hasInterpreter, true);
  walk(RELAY.gate);
  assert.equal(journey.stage, 'relay');
  walk(RELAY.source);
  tickJourney(journey, idle, 'source');
  assert.equal(receiverPowered(journey.relay), true);
  assert.equal(gatePowered(journey.relay), false);
  tickJourney(journey, idle, 'receiver');
  assert.equal(gatePowered(journey.relay), true);
  until(journey, () => journey.stage === 'archive', () => ({ ...idle, direction: toward(journey, RELAY.gate) }));
  assert.ok(journey.relay.hasInterpreter);
  tickJourney(journey, idle, 'replay-record');
  assert.equal(journeySignal(journey), null);
  walk({ x: 265, y: 425 });
  walk({ x: 265, y: 135 });
  walk(RECORD.returnGate);
  assert.equal(journey.stage, 'archive');
  assert.equal(journey.archive.recordFound, false);
  walk(RECORD.at);
  assert.ok(journey.archive.recordFound);
  tickJourney(journey, idle, 'replay-record');
  for (const note of RECORD.pulseOrder) {
    assert.equal(currentNote(journeySignal(journey)), note);
    for (let tick = 0; tick < BEAT_TICKS; tick++) tickJourney(journey, idle);
  }
  assert.equal(journeySignal(journey), null);
  tickJourney(journey, idle, 'replay-record');
  assert.equal(currentNote(journeySignal(journey)), RECORD.pulseOrder[0]);
  until(journey, () => journey.stage === 'origin-return', () => ({ ...idle, direction: toward(journey, RECORD.returnGate) }));
  assert.equal(journeySignal(journey), null);
  assert.ok(journey.archive.recordFound && journey.evolved && journey.lumenMet);
  walk(ORIGIN_RELAY.passage);
  assert.equal(journey.stage, 'origin-return');
  walk(ORIGIN_RELAY.console);
  tickJourney(journey, idle, 'replay-record');
  assert.equal(currentNote(journeySignal(journey)), RECORD.pulseOrder[0]);
  const tune = note => tickJourney(journey, idle, { type: 'tune-node', note });
  tune(RECORD.pulseOrder[0]);
  assert.equal(journey.alignment.progress, 1);
  assert.equal(journeySignal(journey), null);
  tune(RECORD.pulseOrder[0]);
  assert.equal(journey.alignment.progress, 0);
  assert.equal(journey.alignment.mismatch, true);
  for (const [index, note] of RECORD.pulseOrder.entries()) {
    tune(note);
    assert.equal(journey.alignment.progress, index + 1);
  }
  tune(RECORD.pulseOrder[0]);
  assert.equal(journey.alignment.progress, 7);
  until(journey, () => journey.stage === 'horizon', () => ({ ...idle, direction: toward(journey, ORIGIN_RELAY.passage) }));
  walk(HORIZON.shelter);
  assert.equal(journey.stage, 'horizon');
  assert.equal(journey.sawHorizon, false);
  walk(HORIZON.lookout);
  assert.equal(journey.sawHorizon, true);
  until(journey, () => journey.stage === 'checkpoint', () => ({ ...idle, direction: toward(journey, HORIZON.shelter) }));
  assert.equal(journey.combat.status, 'won');
});
