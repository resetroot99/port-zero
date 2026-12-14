import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { decodeAddress, encodeAddress } from '../infinity-core/address.ts';
import { proposeInvestment } from '../infinity-core/civilization.ts';
import { createCovenant, createJournal, decodeJournal, restoreFoundry } from '../infinity-core/covenant.ts';
import { currentsDestination, interactWithCurrents } from '../infinity-core/currents.ts';
import { FRONTIER_ROOT, frontierReachable, generateFrontier } from '../infinity-core/frontier.ts';
import { interactWithRefuge, pairedRefuge } from '../infinity-core/refuge.ts';
import { lumen, planExpedition, projectMemory, validateImprint } from './memory.mjs';
import { openAuthority } from './store.mjs';

const settlement = encodeAddress({ ...decodeAddress(FRONTIER_ROOT), veil: 3 });
const refuge = pairedRefuge(settlement);
const currents = currentsDestination(refuge);

function priorJourney({ outcome = 'archive', dispatch = true } = {}) {
  const covenant = createCovenant(randomUUID(), 'continue');
  const journal = { ...createJournal(covenant), generatorVersion: 1, checkpoint: 'frontier', address: settlement };
  assert.ok(restoreFoundry(journal, settlement));
  journal.crossings = 4;
  const investment = proposeInvestment(journal.foundries[0], journal.crossings, journal.interventions, 'grid');
  assert.ok(investment);
  journal.interventions.push(investment);
  journal.address = refuge;
  journal.crossings = 10;
  for (const action of ['survey', 'awaken', outcome]) assert.ok(interactWithRefuge(journal, refuge, action));
  journal.address = currents;
  journal.crossings = 12;
  for (const action of dispatch ? ['halt', 'ledger', 'cargo', 'dispatch'] : ['halt', 'cargo']) {
    assert.ok(interactWithCurrents(journal, currents, action));
  }
  journal.address = settlement;
  journal.crossings = 13;
  return { covenant, journal: decodeJournal(journal, covenant) };
}

function command(store, accountId, operation) {
  const preview = store.preview(accountId, operation);
  return store.commit(accountId, {
    command: operation, expectedRevision: preview.revision, idempotencyKey: randomUUID(), confirmed: true,
  });
}

test('MIRROR and Lumen remember only evidenced Equilibrium, Stillwater and ferry events', t => {
  const store = openAuthority(':memory:');
  t.after(() => store.close());
  const { covenant, journal } = priorJourney();
  const { accountId } = store.createAccount(covenant, journal);
  const snapshot = store.snapshot(accountId);
  const history = store.history(accountId);
  const memories = projectMemory(snapshot, history);
  assert.deepEqual(memories, projectMemory(structuredClone(snapshot), structuredClone(history)));
  assert.equal(new Set(memories.map(record => record.id)).size, memories.length);
  assert.ok(memories.every(record => record.provenance === 'imported' && record.visibility === 'traveler' &&
    record.recordedAt === history[0].recordedAt && record.sourceEventIds[0] === history[0].id));
  assert.deepEqual(new Set(memories.filter(record => record.type === 'evidence').map(record => record.id.split('/').at(-1))),
    new Set(['halt', 'ledger', 'cargo']));
  assert.match(lumen(snapshot, history).message, /Equilibrium.*Stillwater.*cargo/);
  assert.match(memories.find(record => record.type === 'covenant').summary, /without a promise/);
  const callback = lumen(snapshot, history).callback;
  assert.match(callback.text, /route.*Stillwater.*Equilibrium/);
  assert.equal(callback.memoryIds.length, 2);
  assert.equal(callback.sourceEventIds.length, 1); // Both legacy facts came from the same imported checkpoint.
  assert.deepEqual(projectMemory(snapshot, []), []);
  assert.match(lumen(snapshot, []).message, /confirmed expedition memories/);
});

test('partial evidence cannot create a ferry resolution and hints can be switched off', t => {
  const store = openAuthority(':memory:');
  t.after(() => store.close());
  const { covenant, journal } = priorJourney({ outcome: 'welcome', dispatch: false });
  const { accountId } = store.createAccount(covenant, journal);
  const snapshot = store.snapshot(accountId);
  const history = store.history(accountId);
  const companion = lumen(snapshot, history);
  assert.match(companion.message, /Four Stillwater residents joined Equilibrium/);
  assert.doesNotMatch(companion.message, /coolant|sent to Equilibrium|ruined/);
  assert.equal(companion.callback, null);
  assert.ok(companion.hint);
  assert.equal(lumen(snapshot, history, { assistance: false }).hint, null);
});

test('a completed server survey links a new discovery to the original visit and cites both', t => {
  const store = openAuthority(':memory:');
  t.after(() => store.close());
  const { covenant, journal } = priorJourney();
  const { accountId } = store.createAccount(covenant, journal);
  const started = command(store, accountId, { kind: 'start_research', address: settlement });
  command(store, accountId, { kind: 'visit_region', address: refuge });
  const completed = command(store, accountId, { kind: 'complete_survey', projectId: started.event.detail.id, answer: 'outside' });
  const history = store.history(accountId);
  const memories = projectMemory(completed.snapshot, history);
  assert.deepEqual(memories.find(record => record.type === 'discovery').sourceEventIds, [completed.event.id]);
  assert.equal(memories.find(record => record.type === 'discovery').provenance, 'authoritative');
  assert.deepEqual(lumen(completed.snapshot, history).callback.sourceEventIds, [history[0].id, completed.event.id]);
  assert.deepEqual(lumen(completed.snapshot, history).callback.memoryIds.map(id => id.split('/')[0]), ['survey', 'discovery']);
  assert.equal(lumen(completed.snapshot, history.filter(event => event.id !== completed.event.id)).recollections
    .some(record => record.type === 'discovery'), false);
});

test('IMPRINT requires approval and limits structured data to supported choices', () => {
  for (const input of [
    null,
    { version: 1, interests: ['engineering'] },
    { version: 1, consent: false },
    { version: 1, consent: true, location: 'private location' },
    { version: 1, consent: true, interests: ['a player biography'] },
    { version: 1, consent: true, interests: ['engineering', 'engineering'] },
    { version: 1, consent: true, interests: Array(3) },
    JSON.parse('{"version":1,"consent":true,"__proto__":{"metadata":"anything"}}'),
  ]) {
    assert.throws(() => validateImprint(input), /IMPRINT/);
  }
  const selection = { version: 1, consent: true, interests: ['engineering'], accessibility: ['large-text'], challenge: 'relaxed' };
  const profile = validateImprint(selection);
  assert.deepEqual(profile, selection);
  assert.ok(Object.isFrozen(profile.interests));
  assert.throws(() => profile.interests.push('biology'), TypeError);
  selection.interests[0] = 'biology';
  assert.equal(profile.interests[0], 'engineering');
});

test('optional expedition plans vary by interest without affecting the universe and reset on deletion', t => {
  const store = openAuthority(':memory:');
  t.after(() => store.close());
  const { covenant, journal } = priorJourney();
  const { accountId } = store.createAccount(covenant, journal);
  const before = store.snapshot(accountId);
  const history = store.history(accountId);
  const neutral = planExpedition(before);
  assert.equal(neutral.address, settlement);
  assert.equal(neutral.interest, null);
  const initialProfile = validateImprint({ version: 1, consent: true, interests: ['astronomy'] });
  store.setImprint(accountId, initialProfile);
  const stargazer = planExpedition(before, store.getImprint(accountId));
  assert.deepEqual(stargazer, planExpedition(before, initialProfile));
  assert.equal(stargazer.generatorVersion, 1);
  assert.equal(stargazer.minutes, 5);
  assert.ok(stargazer.optional);
  const scholar = planExpedition(before, validateImprint({ version: 1, consent: true, interests: ['archaeology'] }));
  assert.notEqual(scholar.address, stargazer.address);
  assert.notEqual(scholar.objective, stargazer.objective);
  assert.equal(scholar.address, refuge);
  assert.ok(frontierReachable(generateFrontier(stargazer.address, 1)));
  assert.ok(frontierReachable(generateFrontier(scholar.address, 1)));
  for (const plan of [stargazer, scholar]) {
    const preview = store.preview(accountId, { kind: 'visit_region', address: plan.address });
    assert.equal(preview.effect.address, plan.address);
    assert.equal(preview.effect.generatorVersion, plan.generatorVersion);
  }
  store.setImprint(accountId, null);
  assert.equal(store.getImprint(accountId), null);
  assert.deepEqual(planExpedition(store.snapshot(accountId), store.getImprint(accountId)), neutral);
  assert.deepEqual(store.snapshot(accountId), before);
  assert.deepEqual(store.history(accountId), history);
  assert.equal(planExpedition({ covenant, journal: createJournal(covenant) }, initialProfile), null);
  assert.throws(() => planExpedition(before, null, null), { status: 400 });
  assert.throws(() => planExpedition(before, null, { minutes: 11 }), { status: 400 });
});
