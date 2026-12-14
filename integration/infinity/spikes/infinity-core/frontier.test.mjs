import assert from 'node:assert/strict';
import test from 'node:test';
import { ACCORD_JOURNAL_BACKUP_KEY, ACCORD_JOURNAL_KEY, attune, createCovenant, createJournal, decodeCovenant, decodeJournal, JOURNAL_BACKUP_KEY, JOURNAL_KEY, restoreFoundry } from './covenant.ts';
import { decodeAddress, encodeAddress } from './address.ts';
import { envoyDestination, programBeacon, signAccord } from './accord.ts';
import { forgePreview } from './forge.ts';
import { loadJournal, writeJournal } from './journal-store.ts';
import { beaconMotif, runResonance } from './resonance.ts';
import { eclipsePhase, observeEclipse, orbitPair, unseenSite } from './eclipse.ts';
import { proposeInvestment, replayCivilization } from './civilization.ts';
import { interactWithRefuge, pairedRefuge, refugeClock } from './refuge.ts';
import { CURRENTS_EVIDENCE, currentsDestination, evidenceReachable, interactWithCurrents } from './currents.ts';
import { foundryCell, foundryState } from './foundry.ts';
import { FRONTIER_ROOT, FRONTIER_MAX_DEPTH, frontierAnchor, frontierReachable, frontierWalkable, generateFrontier, previewFrontierProposal } from './frontier.ts';
import { enterFrontier, frontierInteraction, moveFrontier } from '../infinity-combat-lab/frontier-play.ts';

test('generated routes return to an identical parent and can branch and cross into another Veil', () => {
  const root = generateFrontier(FRONTIER_ROOT);
  assert.ok(frontierReachable(root));
  const west = generateFrontier(root.portals.find(portal => portal.kind === 'Descend west').destination);
  const east = generateFrontier(root.portals.find(portal => portal.kind === 'Descend east').destination);
  assert.notEqual(west.seed, east.seed);
  assert.deepEqual(generateFrontier(west.portals[0].destination), root);
  assert.equal(generateFrontier(west.portals.find(portal => portal.kind === 'Cross Veil').destination).veil, 2);
  let node = west;
  while (node.depth < FRONTIER_MAX_DEPTH) node = generateFrontier(node.portals.find(portal => portal.kind === 'Descend west').destination);
  assert.deepEqual(node.portals.map(portal => portal.kind), ['Return', 'Cross Veil']);
});

test('Covenant roundtrips apart from the scoped journal, with monotonic discovery and equipment constraints', () => {
  const covenant = createCovenant('abba1234-0000-4444-8888-001122334455', 'continue');
  assert.ok(Object.isFrozen(covenant));
  assert.deepEqual(decodeCovenant(JSON.parse(JSON.stringify(covenant))), covenant);
  const journal = createJournal(covenant);
  journal.checkpoint = 'frontier';
  journal.address = FRONTIER_ROOT;
  assert.throws(() => decodeJournal({ ...journal, equipment: 'drive' }, covenant));
  assert.ok(attune(journal, FRONTIER_ROOT));
  assert.equal(attune(journal, FRONTIER_ROOT), false);
  journal.equipment = 'drive';
  assert.deepEqual(decodeJournal(JSON.parse(JSON.stringify(journal)), covenant), journal);
  assert.throws(() => decodeJournal({ ...journal, covenantId: 'unrelated' }, covenant));
  assert.throws(() => decodeJournal({ ...journal, address: covenant.origin }, covenant));
  assert.equal(covenant.choice, 'continue');
});

test('local input walks generated cells and equipment changes how the trace can be reached', () => {
  const { region, state } = enterFrontier(FRONTIER_ROOT);
  const start = { ...state.player };
  moveFrontier(region, state, { x: 1, y: 0 }, 'lens');
  const ordinary = state.player.x - start.x;
  state.player = { ...start };
  moveFrontier(region, state, { x: 1, y: 0 }, 'drive');
  assert.ok(state.player.x - start.x > ordinary);
  const journal = createJournal(createCovenant('abba1234-0000-4444-8888-001122334455', 'promise'));
  assert.equal(frontierInteraction(region, start, journal), null);
  const trace = { x: 20 + region.trace.cell % 9 * 40 + 37, y: 32 + Math.floor(region.trace.cell / 9) * 40 };
  assert.equal(frontierInteraction(region, trace, journal)?.kind, 'trace');
  assert.equal(frontierInteraction(region, trace, { ...journal, equipment: 'drive' })?.kind, undefined);
});

test('world proposal validates an isolated visual preview, rejecting authority and budget changes', () => {
  const proposal = { schemaVersion: 1, address: FRONTIER_ROOT, palette: 'ice' };
  assert.equal(previewFrontierProposal(proposal).palette, 1);
  assert.throws(() => previewFrontierProposal({ ...proposal, covenant: 'invalidate' }));
  assert.throws(() => previewFrontierProposal({ ...proposal, address: '0'.repeat(1024) }));
  assert.throws(() => previewFrontierProposal({ ...proposal, palette: 'uploaded-code' }));
  assert.equal(generateFrontier(FRONTIER_ROOT).address, FRONTIER_ROOT);
});

test('legacy journal resumes under the same Covenant and only real restoration events mature', () => {
  const covenant = createCovenant('abba1234-0000-4444-8888-001122334455', 'continue');
  const address = encodeAddress({ ...decodeAddress(FRONTIER_ROOT), veil: 3 });
  const old = { version: 1, covenantId: covenant.id, checkpoint: 'frontier', address, attuned: [FRONTIER_ROOT], equipment: 'drive' };
  const journal = decodeJournal(old, covenant);
  assert.equal(journal.version, 5);
  assert.equal(journal.generatorVersion, 1);
  assert.equal(journal.covenantId, covenant.id);
  assert.deepEqual(journal.attuned, old.attuned);
  assert.equal(journal.equipment, old.equipment);
  const region = generateFrontier(address);
  const site = frontierAnchor(foundryCell(region));
  assert.ok(frontierWalkable(region, site.x, site.z));
  assert.notEqual(foundryCell(region), region.trace.cell);
  assert.equal(frontierInteraction(region, { x: site.x, y: site.z }, journal)?.kind, 'foundry');
  assert.equal(foundryState(journal.foundries, address, 100).stage, 'dormant');
  assert.equal(restoreFoundry(journal, FRONTIER_ROOT), false);
  journal.crossings = 3;
  assert.ok(restoreFoundry(journal, address));
  assert.equal(restoreFoundry(journal, address), false);
  assert.equal(foundryState(journal.foundries, address, 3).stage, 'collecting');
  assert.equal(foundryState(journal.foundries, address, 5).stage, 'workshop');
  assert.deepEqual(foundryState(journal.foundries, address, 6), { stage: 'workshop', gathered: 3, spent: 2, stock: 1 });
  const settled = foundryState(journal.foundries, address, 7);
  assert.equal(settled.stage, 'settlement');
  assert.deepEqual(foundryState(journal.foundries, address, Number.MAX_SAFE_INTEGER), settled);
  assert.deepEqual(decodeJournal(JSON.parse(JSON.stringify(journal)), covenant), journal);
  assert.throws(() => decodeJournal({ ...journal, crossings: 2 }, covenant));
  assert.throws(() => decodeJournal({ ...journal, foundries: [...journal.foundries, ...journal.foundries] }, covenant));
  const { generatorVersion, beacons, accords, eclipses, interventions, refuges, currents, ...previous } = journal;
  const migrated = decodeJournal({ ...previous, version: 2 }, covenant);
  assert.deepEqual(migrated, journal);
});

test('settlement catch-up conserves materials and investment changes the harvest or storage', () => {
  const covenant = createCovenant('abba1234-0000-4444-8888-001122334455', 'continue');
  const address = encodeAddress({ ...decodeAddress(FRONTIER_ROOT), veil: 3 });
  const site = { address, crossing: 0 };
  const baseline = replayCivilization(site, 4, []);
  const stores = proposeInvestment(site, 4, [], 'stores');
  const grid = proposeInvestment(site, 4, [], 'grid');
  const stored = replayCivilization(site, 4, [stores]);
  assert.equal(stored.alloy, baseline.alloy - 2);
  assert.ok(stored.capacity > baseline.capacity);
  assert.equal(proposeInvestment(site, 5, [stores], 'grid'), null);
  const later = replayCivilization(site, 14, [grid]);
  assert.equal(later.epoch, 5);
  assert.ok(later.history.find(event => event.kind === 'harvest').amount > replayCivilization(site, 14, []).history[0].amount);
  assert.deepEqual(later, replayCivilization(site, 14, [grid]));
  assert.ok(later.food <= later.capacity && later.alloy >= 0 && later.population >= 3);
  assert.equal(replayCivilization(site, Number.MAX_SAFE_INTEGER, []).epoch, 96);
  const journal = { ...createJournal(covenant), checkpoint: 'frontier', address, crossings: 14, foundries: [site], interventions: [grid] };
  assert.deepEqual(decodeJournal(journal, covenant), journal);
  assert.throws(() => decodeJournal({ ...journal, interventions: [stores, grid] }, covenant), /investment/);
});

test('refuge time and NPC outcomes are versioned, voluntary, ordered and replay across both sites', () => {
  const covenant = createCovenant('abba1234-0000-4444-8888-001122334455', 'promise');
  const settlement = encodeAddress({ ...decodeAddress(FRONTIER_ROOT), veil: 3 });
  const site = { address: settlement, crossing: 0 };
  const address = pairedRefuge(settlement);
  const journal = { ...createJournal(covenant), checkpoint: 'frontier', address, crossings: 14, foundries: [site] };
  assert.deepEqual(refugeClock(site, 14), { chamberHours: 6, outsideYears: 322 });
  assert.deepEqual(refugeClock(site, 46), { chamberHours: 7, outsideYears: 354 });
  assert.equal(interactWithRefuge(journal, address, 'awaken'), false);
  assert.ok(interactWithRefuge(journal, address, 'survey'));
  assert.ok(interactWithRefuge(journal, address, 'awaken'));
  const rebooted = decodeJournal(JSON.parse(JSON.stringify(journal)), covenant);
  assert.equal(rebooted.refuges[0].outcome, null);
  assert.ok(interactWithRefuge(journal, address, 'welcome'));
  assert.equal(interactWithRefuge(journal, address, 'welcome'), false);
  assert.equal(replayCivilization(site, 14, journal.interventions).population - replayCivilization(site, 14, []).population, 4);
  assert.ok(interactWithRefuge(rebooted, address, 'archive'));
  assert.equal(replayCivilization(site, 14, rebooted.interventions).knowledge, 1);
  assert.equal(replayCivilization(site, 14, rebooted.interventions).population, replayCivilization(site, 14, []).population);
  assert.deepEqual(decodeJournal(JSON.parse(JSON.stringify(journal)), covenant), journal);
  assert.throws(() => decodeJournal({ ...journal, refuges: [] }, covenant), /no refuge/);
});

test('independent evidence revises the ferry account and gates a single causal delivery', () => {
  const identity = createCovenant('abba1234-0000-4444-8888-001122334455', 'continue');
  const settlement = encodeAddress({ ...decodeAddress(FRONTIER_ROOT), veil: 3 });
  const refuge = pairedRefuge(settlement);
  const address = currentsDestination(refuge);
  const site = { address: settlement, crossing: 0 };
  const journal = { ...createJournal(identity), checkpoint: 'frontier', address: refuge, crossings: 10, foundries: [site] };
  assert.ok(evidenceReachable(CURRENTS_EVIDENCE));
  assert.equal(evidenceReachable([{ id: 'one', requires: ['two'] }, { id: 'two', requires: ['one'] }]), false);
  for (const step of ['survey', 'awaken', 'archive']) assert.ok(interactWithRefuge(journal, refuge, step));
  journal.address = address;
  assert.equal(interactWithCurrents(journal, address, 'cargo'), false);
  assert.ok(interactWithCurrents(journal, address, 'halt'));
  assert.ok(interactWithCurrents(journal, address, 'cargo'));
  assert.equal(interactWithCurrents(journal, address, 'dispatch'), false);
  const loaded = decodeJournal(JSON.parse(JSON.stringify(journal)), identity);
  assert.deepEqual(loaded.currents[0].evidence.map(item => item.id), ['halt', 'cargo']);
  assert.ok(interactWithCurrents(loaded, address, 'ledger'));
  const before = replayCivilization(site, journal.crossings, loaded.interventions);
  assert.ok(interactWithCurrents(loaded, address, 'dispatch'));
  assert.equal(interactWithCurrents(loaded, address, 'dispatch'), false);
  const after = replayCivilization(site, journal.crossings, loaded.interventions);
  assert.equal(after.food, Math.min(before.capacity, before.food + 4));
  assert.deepEqual(decodeJournal(JSON.parse(JSON.stringify(loaded)), identity), loaded);
  assert.throws(() => decodeJournal({ ...loaded, currents: [] }, identity), /no verified evidence/);
});

test('the eclipse needs an accord, scan, chart and the correct watch in order', () => {
  const covenant = createCovenant('abba1234-0000-4444-8888-001122334455', 'continue');
  const settlement = encodeAddress({ ...decodeAddress(FRONTIER_ROOT), veil: 3 });
  const address = encodeAddress({ ...decodeAddress(FRONTIER_ROOT), veil: 5 });
  const prior = { version: 3, covenantId: covenant.id, checkpoint: 'frontier', address, attuned: [], equipment: 'lens',
    crossings: 4, foundries: [{ address: settlement, crossing: 0 }], generatorVersion: 1, beacons: [settlement],
    accords: [{ address: settlement, crossing: 4 }] };
  const journal = decodeJournal(prior, covenant);
  const interrupted = { getItem: key => key === ACCORD_JOURNAL_KEY ? '{' :
    key === ACCORD_JOURNAL_BACKUP_KEY ? JSON.stringify(prior) : null };
  const recovered = loadJournal(interrupted, covenant);
  assert.equal(recovered.recovered, true);
  assert.deepEqual(recovered.journal, journal);
  assert.equal(journal.generatorVersion, 1);
  assert.deepEqual(journal.eclipses, []);
  const region = generateFrontier(address, 1);
  assert.equal(unseenSite(region, []), null);
  const site = unseenSite(region, journal.accords);
  assert.equal(site.settlement, settlement);
  assert.notEqual(site.lens, site.chart);
  for (const cell of [site.lens, site.chart]) {
    const { x, z } = frontierAnchor(cell);
    assert.ok(frontierWalkable(region, x, z));
  }
  for (let note = 0; note < 7; note++) {
    const pair = orbitPair({ ...region, trace: { ...region.trace, note } });
    const matches = Array.from({ length: pair.cycle }, (_, watch) => watch).filter(watch =>
      (watch + pair.innerOffset) % pair.inner === 0 && (watch + pair.outerOffset) % pair.outer === 0);
    assert.deepEqual(matches, [pair.eclipse]);
  }
  const pair = orbitPair(region);
  assert.equal(observeEclipse(journal, region, 'charted'), false);
  assert.equal(observeEclipse(journal, generateFrontier(address, 2), 'scanned'), false);
  assert.equal(observeEclipse(journal, region, 'scanned'), true);
  assert.equal(observeEclipse(journal, region, 'revealed', pair.eclipse), false);
  assert.equal(observeEclipse(journal, region, 'charted'), true);
  assert.equal(observeEclipse(journal, region, 'revealed', (pair.eclipse + 1) % pair.cycle), false);
  assert.equal(eclipsePhase(journal, address), 'charted');
  assert.equal(observeEclipse(journal, region, 'revealed', pair.eclipse), true);
  assert.equal(eclipsePhase(decodeJournal(JSON.parse(JSON.stringify(journal)), covenant), address), 'revealed');
  assert.equal(observeEclipse(journal, region, 'befriended'), true);
  assert.equal(observeEclipse(journal, region, 'befriended'), false);
  assert.throws(() => decodeJournal({ ...journal, accords: [] }, covenant), /envoy route/);
});

test('fixed generator versions share links but keep their own reproducible surface', () => {
  const v1 = generateFrontier(FRONTIER_ROOT, 1);
  const v2 = generateFrontier(FRONTIER_ROOT, 2);
  assert.equal(v1.address, v2.address);
  assert.notEqual(v1.seed, v2.seed);
  assert.deepEqual(v1.portals, v2.portals);
  for (const region of [v1, v2]) {
    assert.ok(frontierReachable(region));
    assert.deepEqual(generateFrontier(region.address, region.generatorVersion), region);
  }
  assert.throws(() => generateFrontier(FRONTIER_ROOT, 9));
});

test('a corrupt checkpoint recovers the previous valid journal and keeps its Covenant and generator', () => {
  const covenant = createCovenant('abba1234-0000-4444-8888-001122334455', 'continue');
  const other = createCovenant('abba1234-0000-4444-8888-001122334456', 'promise');
  const memory = new Map();
  const storage = { getItem: key => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, value) };
  const original = createJournal(covenant);
  original.checkpoint = 'archive';
  const written = writeJournal(storage, covenant, original, null, null);
  const updated = { ...original, checkpoint: 'shelter' };
  const current = writeJournal(storage, covenant, updated, written, written);
  assert.equal(storage.getItem(JOURNAL_BACKUP_KEY), written);
  storage.setItem(JOURNAL_KEY, '{');
  assert.throws(() => writeJournal(storage, covenant, updated, current, current), /changed/);
  assert.throws(() => loadJournal(storage, other));
  const recovered = loadJournal(storage, covenant);
  assert.equal(recovered.recovered, true);
  assert.deepEqual(recovered.journal, original);
  writeJournal(storage, covenant, recovered.journal, recovered.current, written);
  assert.deepEqual(loadJournal(storage, covenant).journal, original);
});

test('the fictional beacon runs three known notes and a voluntary accord opens Veil 5', () => {
  assert.throws(() => runResonance('EMIT ring\nEMIT pair'));
  assert.throws(() => runResonance('EMIT ring\nSTORE pair\nEMIT cross'));
  assert.throws(() => runResonance('EMIT ring\n'.repeat(9)));
  const covenant = createCovenant('abba1234-0000-4444-8888-001122334455', 'promise');
  const journal = createJournal(covenant);
  const address = encodeAddress({ ...decodeAddress(FRONTIER_ROOT), veil: 3 });
  const region = generateFrontier(address, journal.generatorVersion);
  journal.checkpoint = 'frontier';
  journal.address = address;
  const program = beaconMotif(region.trace.note).map(note => `EMIT ${note}`).join('\n');
  assert.equal(programBeacon(journal, region, program), false);
  assert.equal(signAccord(journal, region), false);
  assert.ok(restoreFoundry(journal, address));
  journal.crossings = 4;
  assert.equal(programBeacon(journal, region, 'EMIT ring\nEMIT ring\nEMIT ring'), false);
  assert.ok(programBeacon(journal, region, program));
  assert.equal(programBeacon(journal, region, program), false);
  assert.equal(envoyDestination(journal, region), null);
  assert.ok(signAccord(journal, region));
  assert.equal(signAccord(journal, region), false);
  assert.equal(decodeAddress(envoyDestination(journal, region)).veil, 5);
  assert.deepEqual(decodeJournal(JSON.parse(JSON.stringify(journal)), covenant), journal);
});

test('Forge accepts a provider fixture while unsupported drafts and outages fall back safely', async () => {
  const valid = await forgePreview(FRONTIER_ROOT, 'ice', 2, async request => ({ ...request, palette: 'ember' }));
  assert.equal(valid.source, 'provider');
  assert.equal(valid.region.palette, 2);
  assert.equal(valid.region.generatorVersion, 2);
  const fallback = await forgePreview(FRONTIER_ROOT, 'ice', 2);
  assert.equal(fallback.source, 'offline');
  assert.deepEqual(await forgePreview(FRONTIER_ROOT, 'ice', 2, async request => ({ ...request, writeHistory: true })), fallback);
  assert.deepEqual(await forgePreview(FRONTIER_ROOT, 'ice', 2, async () => { throw new Error('provider offline'); }), fallback);
  assert.deepEqual(await forgePreview(FRONTIER_ROOT, 'ice', 2, () => new Promise(() => {})), fallback);
});
