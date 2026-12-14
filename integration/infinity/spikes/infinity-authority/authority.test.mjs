import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { decodeAddress, encodeAddress } from '../infinity-core/address.ts';
import { createCovenant, createJournal, decodeJournal } from '../infinity-core/covenant.ts';
import { proposeInvestment, replayCivilization } from '../infinity-core/civilization.ts';
import { currentsDestination, interactWithCurrents } from '../infinity-core/currents.ts';
import { FRONTIER_ROOT, generateFrontier } from '../infinity-core/frontier.ts';
import { interactWithRefuge, pairedRefuge } from '../infinity-core/refuge.ts';
import { openAuthority } from './store.mjs';

const settlement = encodeAddress({ ...decodeAddress(FRONTIER_ROOT), veil: 3 });
const refuge = pairedRefuge(settlement);
const currents = currentsDestination(refuge);
const research = { kind: 'start_research', address: settlement };
const visit = { kind: 'visit_region', address: refuge };
const restoration = { address: settlement, crossing: 0 };

function journey(choice = 'continue') {
  const covenant = createCovenant(randomUUID(), choice);
  const journal = createJournal(covenant);
  Object.assign(journal, {
    generatorVersion: 1, checkpoint: 'frontier', address: settlement, attuned: [FRONTIER_ROOT],
    equipment: 'drive', crossings: 9, foundries: [restoration],
  });
  journal.interventions.push(proposeInvestment(restoration, 4, [], 'stores'));
  journal.address = refuge;
  journal.crossings = 5;
  for (const action of ['survey', 'awaken', 'archive']) assert.ok(interactWithRefuge(journal, refuge, action));
  journal.address = currents;
  journal.crossings = 6;
  for (const action of ['halt', 'ledger', 'cargo', 'dispatch']) assert.ok(interactWithCurrents(journal, currents, action));
  journal.address = settlement;
  journal.crossings = 9;
  return { covenant, journal };
}

function request(command, expectedRevision, idempotencyKey = randomUUID()) {
  return { command, expectedRevision, idempotencyKey, confirmed: true };
}

function temporaryDatabase(t) {
  const directory = mkdtempSync(join(tmpdir(), 'infinity-authority-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  return join(directory, 'journey.db');
}

test('all historical journal formats migrate without changing Covenant or pinned geography', t => {
  const store = openAuthority(':memory:');
  t.after(store.close);
  for (const version of [1, 2, 3, 4, 5]) {
    const { covenant, journal } = journey(version % 2 ? 'promise' : 'continue');
    if (version >= 3) journal.generatorVersion = 2;
    const original = Object.fromEntries(Object.entries(journal).slice(0, [0, 6, 8, 11, 12, 15][version]));
    original.version = version;
    const expected = decodeJournal(original, covenant);
    const { accountId, token, snapshot } = store.createAccount(covenant, original);
    assert.equal(store.authenticate(token), accountId);
    assert.deepEqual(snapshot.journal, expected);
    assert.deepEqual(snapshot.covenant, covenant);
    assert.deepEqual(store.snapshot(accountId), snapshot);
    assert.deepEqual(store.history(accountId).map(event => event.detail), [
      { sourceVersion: version, generatorVersion: version >= 3 ? 2 : 1 },
    ]);
    assert.deepEqual(generateFrontier(snapshot.journal.address, snapshot.journal.generatorVersion),
      generateFrontier(expected.address, expected.generatorVersion));
  }
});

test('one-time import validates ownership and separates recovery credentials and Imprint from history', t => {
  const path = temporaryDatabase(t);
  const store = openAuthority(path);
  t.after(store.close);
  const first = journey('promise');
  const second = journey();
  assert.throws(() => store.createAccount(first.covenant, second.journal), { code: 'invalid_import' });
  const invalid = { ...first.journal, refuges: [] };
  assert.throws(() => store.createAccount(first.covenant, invalid), { code: 'invalid_import' });
  const accounts = [first, second].map(({ covenant, journal }) => store.createAccount(covenant, journal));
  assert.throws(() => store.createAccount(first.covenant, first.journal), { code: 'covenant_exists' });
  assert.equal(store.authenticate('forged'), null);
  assert.equal(store.authenticate(accounts[0].accountId), null);
  assert.equal(store.authenticate(accounts[0].token), accounts[0].accountId);
  assert.equal(store.authenticate(accounts[1].token), accounts[1].accountId);
  assert.throws(() => store.snapshot(randomUUID()), { code: 'account_required' });
  const inspection = new DatabaseSync(path);
  t.after(() => inspection.close());
  const stored = inspection.prepare('SELECT token_digest FROM covenant_account WHERE id = ?').get(accounts[0].accountId);
  assert.match(stored.token_digest, /^[a-f0-9]{64}$/);
  assert.notEqual(stored.token_digest, accounts[0].token);
  store.commit(accounts[0].accountId, request(research, 0));
  assert.equal(store.snapshot(accounts[1].accountId).projects.length, 0);
  assert.equal(store.history(accounts[1].accountId).length, 1);
  const preferences = { version: 1, consent: true, environments: ['celestial'] };
  assert.throws(() => store.setImprint(accounts[0].accountId, { ...preferences, consent: false }), { code: 'invalid_imprint' });
  assert.throws(() => store.setImprint(accounts[0].accountId, { ...preferences, privateHistory: 'test' }), { code: 'invalid_imprint' });
  store.setImprint(accounts[0].accountId, preferences);
  assert.deepEqual(store.getImprint(accounts[0].accountId), preferences);
  assert.equal(store.getImprint(accounts[1].accountId), null);
  assert.equal(store.history(accounts[0].accountId).length, 2);
  assert.equal(store.setImprint(accounts[0].accountId, null), null);
  assert.equal(store.getImprint(accounts[0].accountId), null);
});

test('cross-client survey requires directed travel, a current correct observation, and consumes no settlement resources', t => {
  const path = temporaryDatabase(t);
  const firstClient = openAuthority(path);
  const secondClient = openAuthority(path);
  t.after(firstClient.close);
  t.after(secondClient.close);
  const { covenant, journal } = journey();
  const { accountId, token } = firstClient.createAccount(covenant, journal);
  const session = secondClient.authenticate(token);
  assert.equal(session, accountId);
  const preview = firstClient.preview(accountId, research);
  assert.equal(preview.requiresConfirmation, true);
  assert.equal(preview.effect.target, refuge);
  assert.deepEqual(secondClient.snapshot(session).projects, []);
  assert.throws(() => firstClient.commit(accountId, { ...request(research, 0), confirmed: false }), { code: 'confirmation_required' });
  const start = firstClient.commit(accountId, request(research, 0));
  const project = start.snapshot.projects[0];
  assert.equal(secondClient.snapshot(session).projects[0].id, project.id);
  const complete = { kind: 'complete_survey', projectId: project.id, answer: 'outside' };
  assert.throws(() => secondClient.commit(session, request(complete, 1)), { code: 'survey_site_required' });
  assert.throws(() => secondClient.commit(session, request({ kind: 'visit_region', address: currents }, 1)), {
    code: 'invalid_destination',
  });
  const arrival = secondClient.commit(session, request(visit, 1)).snapshot;
  assert.equal(arrival.journal.address, refuge);
  assert.equal(arrival.journal.crossings, journal.crossings + 1);
  assert.throws(() => secondClient.commit(session, request({ ...complete, answer: 'chamber' }, 2)), { code: 'survey_observation' });
  const completed = secondClient.commit(session, request(complete, 2)).snapshot;
  assert.equal(completed.projects[0].status, 'completed');
  assert.equal(completed.discoveries[0].outsideYears, 318);
  assert.equal(completed.discoveries[0].chamberHours, 6);
  assert.deepEqual(firstClient.snapshot(accountId), completed);
  assert.deepEqual(completed.journal.interventions, journal.interventions);
  assert.deepEqual(replayCivilization(restoration, completed.journal.crossings, completed.journal.interventions),
    replayCivilization(restoration, arrival.journal.crossings, arrival.journal.interventions));
  assert.throws(() => firstClient.commit(accountId, request(complete, 3)), { code: 'survey_unavailable' });
  assert.equal(firstClient.commit(accountId, request({ kind: 'visit_region', address: settlement }, 3)).snapshot.journal.address,
    settlement);
  const reopened = openAuthority(path);
  t.after(reopened.close);
  assert.equal(reopened.authenticate(token), accountId);
  assert.deepEqual(reopened.snapshot(accountId), firstClient.snapshot(accountId));
  assert.deepEqual(reopened.history(accountId).map(event => event.kind),
    ['journey_imported', 'start_research', 'visit_region', 'complete_survey', 'visit_region']);
  assert.deepEqual(reopened.snapshot(accountId).journal.currents, journal.currents);
});

test('conflicting writers, interrupted commits, and acknowledgement retries preserve one append-only history', t => {
  const path = temporaryDatabase(t);
  const firstClient = openAuthority(path);
  const secondClient = openAuthority(path);
  const inspection = new DatabaseSync(path);
  t.after(firstClient.close);
  t.after(secondClient.close);
  t.after(() => inspection.close());
  const { covenant, journal } = journey();
  const { accountId } = firstClient.createAccount(covenant, journal);
  const stalePreview = secondClient.preview(accountId, visit);
  const operation = request(research, 0);
  inspection.exec(`CREATE TRIGGER interrupt_write BEFORE INSERT ON journey_event WHEN NEW.revision = 1 BEGIN
    SELECT RAISE(ABORT, 'Interrupted append');
  END;`);
  assert.throws(() => firstClient.commit(accountId, operation), /Interrupted append/);
  assert.equal(secondClient.snapshot(accountId).revision, 0);
  assert.equal(secondClient.history(accountId).length, 1);
  inspection.exec('DROP TRIGGER interrupt_write');
  const written = firstClient.commit(accountId, operation);
  assert.throws(() => secondClient.commit(accountId, request(stalePreview.command, stalePreview.revision)),
    { code: 'revision_conflict' });
  assert.throws(() => secondClient.commit(accountId, { ...operation, command: visit }), { code: 'idempotency_conflict' });
  assert.throws(() => secondClient.commit(accountId, { ...operation, journal }), { code: 'invalid_request' });
  const retry = secondClient.commit(accountId, operation);
  assert.deepEqual(retry, { ...written, replayed: true });
  assert.equal(secondClient.history(accountId).length, 2);
  assert.throws(() => inspection.exec('UPDATE journey_event SET event = event'), /append-only/);
  assert.throws(() => inspection.exec('DELETE FROM journey_event'), /append-only/);
});
