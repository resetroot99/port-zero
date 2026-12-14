import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { envoyDestination } from '../infinity-core/accord.ts';
import { currentsDestination } from '../infinity-core/currents.ts';
import { decodeCovenant, decodeJournal } from '../infinity-core/covenant.ts';
import { foundryState } from '../infinity-core/foundry.ts';
import { frontierAddress, frontierReachable, generateFrontier } from '../infinity-core/frontier.ts';
import { pairedRefuge, refugeClock, refugeSite } from '../infinity-core/refuge.ts';
import { validateImprint } from './memory.mjs';

const STORE_VERSION = 1;
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const REQUEST_KEY = /^[A-Za-z0-9_-]{8,128}$/;
const UUID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/;

export class AuthorityError extends Error {
  constructor(code, message, status = 400) {
    super(message);
    this.name = 'AuthorityError';
    this.code = code;
    this.status = status;
  }
}

function fields(value, names) {
  return value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === names.length && names.every(name => Object.hasOwn(value, name));
}

function decodeCommand(value) {
  if ((value?.kind === 'start_research' || value?.kind === 'visit_region') &&
      fields(value, ['kind', 'address']) && typeof value.address === 'string') {
    try {
      frontierAddress(value.address);
    } catch {
      throw new AuthorityError('invalid_command', 'A canonical frontier address is required.');
    }
    return { kind: value.kind, address: value.address };
  }
  if (value?.kind === 'complete_survey' && fields(value, ['kind', 'projectId', 'answer']) &&
      typeof value.projectId === 'string' && UUID.test(value.projectId) &&
      (value.answer === 'outside' || value.answer === 'chamber')) {
    return { kind: value.kind, projectId: value.projectId, answer: value.answer };
  }
  throw new AuthorityError('invalid_command', 'Unsupported authority command.');
}

function validateVisit({ journal, projects }, address) {
  const current = journal.address;
  if (journal.checkpoint !== 'frontier' || !current) {
    throw new AuthorityError('invalid_destination', 'Start from an imported frontier checkpoint.', 422);
  }
  const local = generateFrontier(current, journal.generatorVersion);
  const refuge = local.veil === 4 && journal.refuges.some(record => record.address === current && record.outcome !== null)
    ? refugeSite(current, journal.foundries, journal.crossings) : null;
  const foundry = local.veil === 3 && foundryState(journal.foundries, current, journal.crossings).stage === 'settlement';
  const targets = local.portals.map(portal => portal.destination);
  targets.push(envoyDestination(journal, local));
  if (foundry) targets.push(pairedRefuge(current));
  const survey = projects.find(project => project.target === current);
  if (survey) targets.push(survey.address);
  if (refuge) targets.push(refuge.settlement.address, currentsDestination(current));
  if (!targets.includes(address) || !frontierReachable(generateFrontier(address, journal.generatorVersion)) ||
      journal.crossings === Number.MAX_SAFE_INTEGER) {
    throw new AuthorityError('invalid_destination', 'That destination is unavailable from the current frontier region.', 422);
  }
  return { from: current, address, crossing: journal.crossings + 1, generatorVersion: journal.generatorVersion };
}

function evaluate(state, command, id) {
  const { journal, projects } = state;
  if (command.kind === 'visit_region') return validateVisit(state, command.address);
  if (command.kind === 'start_research') {
    if (foundryState(journal.foundries, command.address, journal.crossings).stage !== 'settlement') {
      throw new AuthorityError('research_unavailable', 'A mature Equilibrium settlement is required.', 422);
    }
    if (projects.some(project => project.address === command.address)) {
      throw new AuthorityError('research_exists', 'This settlement already has a survey project.', 409);
    }
    return { id, address: command.address, target: pairedRefuge(command.address), kind: 'survey', status: 'active' };
  }
  const project = projects.find(item => item.id === command.projectId);
  if (!project || project.status !== 'active') {
    throw new AuthorityError('survey_unavailable', 'An active survey project is required.', 422);
  }
  if (journal.checkpoint !== 'frontier' || journal.address !== project.target ||
      state.lastVisitRevision <= project.startedRevision) {
    throw new AuthorityError('survey_site_required', 'Reach the marked Stillwater site after starting this survey.', 422);
  }
  const site = refugeSite(project.target, journal.foundries, journal.crossings);
  if (!site || command.answer !== 'outside') {
    throw new AuthorityError('survey_observation', 'Compare the chamber clock with the outside ledger.', 422);
  }
  return { id, address: project.target, kind: 'stillwater_survey', projectId: project.id, settlement: project.address,
    crossing: journal.crossings, ...refugeClock(site.settlement, journal.crossings) };
}

function applyEvent(state, event) {
  switch (event.kind) {
    case 'journey_imported':
      break;
    case 'visit_region':
      state.journal.address = event.detail.address;
      state.journal.crossings = event.detail.crossing;
      state.lastVisitRevision = event.revision;
      break;
    case 'start_research':
      state.projects.push({ ...event.detail, startedRevision: event.revision });
      break;
    case 'complete_survey': {
      const project = state.projects.find(item => item.id === event.detail.projectId);
      if (!project || project.status !== 'active') throw new Error('Invalid persisted survey completion');
      project.status = 'completed';
      state.discoveries.push(event.detail);
      break;
    }
    default:
      throw new Error('Unsupported persisted authority event');
  }
  state.revision = event.revision;
}

function responseState({ covenant, journal, revision, projects, discoveries }) {
  return { covenant, journal, revision, projects, discoveries };
}

const digestToken = token => createHash('sha256').update(token).digest('hex');

export function openAuthority(path) {
  const db = new DatabaseSync(path);
  db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;');

  function transaction(work, write = false) {
    db.exec(write ? 'BEGIN IMMEDIATE' : 'BEGIN');
    try {
      const result = work();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  try {
    transaction(() => {
      const version = db.prepare('PRAGMA user_version').get().user_version;
      if (version === STORE_VERSION) return;
      if (version !== 0) throw new Error('Unsupported authority database version');
      db.exec(`
        CREATE TABLE covenant_account (
          id TEXT PRIMARY KEY,
          covenant_id TEXT NOT NULL UNIQUE,
          token_digest TEXT NOT NULL UNIQUE,
          covenant TEXT NOT NULL,
          checkpoint TEXT NOT NULL,
          revision INTEGER NOT NULL CHECK (revision >= 0)
        ) STRICT;
        CREATE TABLE journey_event (
          account_id TEXT NOT NULL REFERENCES covenant_account(id),
          revision INTEGER NOT NULL CHECK (revision >= 0),
          idempotency_key TEXT,
          event TEXT NOT NULL,
          PRIMARY KEY (account_id, revision),
          UNIQUE (account_id, idempotency_key)
        ) STRICT;
        CREATE TRIGGER journey_event_no_update BEFORE UPDATE ON journey_event BEGIN
          SELECT RAISE(ABORT, 'Journey history is append-only');
        END;
        CREATE TRIGGER journey_event_no_delete BEFORE DELETE ON journey_event BEGIN
          SELECT RAISE(ABORT, 'Journey history is append-only');
        END;
        CREATE TABLE imprint (
          account_id TEXT PRIMARY KEY REFERENCES covenant_account(id),
          profile TEXT NOT NULL
        ) STRICT;
        PRAGMA user_version = ${STORE_VERSION};
      `);
    }, true);
  } catch (error) {
    db.close();
    throw error;
  }

  const existing = db.prepare('SELECT id FROM covenant_account WHERE covenant_id = ?');
  const addAccount = db.prepare('INSERT INTO covenant_account VALUES (?, ?, ?, ?, ?, 0)');
  const getAccount = db.prepare('SELECT covenant, checkpoint, revision FROM covenant_account WHERE id = ?');
  const tokenAccount = db.prepare('SELECT id FROM covenant_account WHERE token_digest = ?');
  const advance = db.prepare('UPDATE covenant_account SET revision = ? WHERE id = ? AND revision = ?');
  const events = db.prepare('SELECT event FROM journey_event WHERE account_id = ? ORDER BY revision');
  const byKey = db.prepare('SELECT event FROM journey_event WHERE account_id = ? AND idempotency_key = ?');
  const append = db.prepare('INSERT INTO journey_event VALUES (?, ?, ?, ?)');
  const getProfile = db.prepare('SELECT profile FROM imprint WHERE account_id = ?');
  const upsertProfile = db.prepare('INSERT INTO imprint VALUES (?, ?) ON CONFLICT(account_id) DO UPDATE SET profile = excluded.profile');
  const deleteProfile = db.prepare('DELETE FROM imprint WHERE account_id = ?');

  function account(accountId) {
    const row = typeof accountId === 'string' ? getAccount.get(accountId) : null;
    if (!row) throw new AuthorityError('account_required', 'A Covenant account is required.', 401);
    return row;
  }

  function readHistory(accountId) {
    return events.all(accountId).map(row => JSON.parse(row.event));
  }

  function replay(accountId, row = account(accountId)) {
    const covenant = decodeCovenant(JSON.parse(row.covenant));
    const journal = decodeJournal(JSON.parse(row.checkpoint), covenant);
    const state = { covenant, journal, revision: -1, lastVisitRevision: -1, projects: [], discoveries: [] };
    for (const persisted of events.iterate(accountId)) {
      const event = JSON.parse(persisted.event);
      if (event.revision !== state.revision + 1) throw new Error('Incomplete journey history');
      applyEvent(state, event);
    }
    if (state.revision !== row.revision) throw new Error('Journey revision does not match history');
    return state;
  }

  return {
    createAccount(covenantInput, journalInput) {
      let covenant;
      let journal;
      try {
        covenant = decodeCovenant(covenantInput);
        journal = decodeJournal(journalInput, covenant);
      } catch {
        throw new AuthorityError('invalid_import', 'The Covenant and checkpoint failed migration validation.');
      }
      const accountId = randomUUID();
      const token = randomBytes(32).toString('base64url');
      return transaction(() => {
        if (existing.get(covenant.id)) {
          throw new AuthorityError('covenant_exists', 'This Covenant has already been linked. Recover it with the account key.', 409);
        }
        addAccount.run(accountId, covenant.id, digestToken(token), JSON.stringify(covenant), JSON.stringify(journal));
        const event = { id: randomUUID(), revision: 0, kind: 'journey_imported', recordedAt: new Date().toISOString(),
          address: journal.address, detail: { sourceVersion: journalInput.version, generatorVersion: journal.generatorVersion } };
        append.run(accountId, event.revision, null, JSON.stringify(event));
        return { accountId, token, snapshot: { covenant, journal, revision: 0, projects: [], discoveries: [] } };
      }, true);
    },

    authenticate(token) {
      if (typeof token !== 'string' || !TOKEN.test(token)) return null;
      return tokenAccount.get(digestToken(token))?.id ?? null;
    },

    snapshot(accountId) {
      return transaction(() => responseState(replay(accountId)));
    },

    history(accountId) {
      return transaction(() => {
        account(accountId);
        return readHistory(accountId);
      });
    },

    preview(accountId, input) {
      const command = decodeCommand(input);
      return transaction(() => {
        const state = replay(accountId);
        const effect = evaluate(state, command, null);
        return { revision: state.revision, command, requiresConfirmation: true, effect };
      });
    },

    commit(accountId, input) {
      const command = decodeCommand(input?.command);
      if (!fields(input, ['command', 'expectedRevision', 'idempotencyKey', 'confirmed']) ||
          !Number.isSafeInteger(input.expectedRevision) || input.expectedRevision < 0 ||
          typeof input.idempotencyKey !== 'string' || !REQUEST_KEY.test(input.idempotencyKey)) {
        throw new AuthorityError('invalid_request', 'A revision and idempotency key are required.');
      }
      if (input.confirmed !== true) {
        throw new AuthorityError('confirmation_required', 'Review and confirm the operation before writing it.', 422);
      }
      return transaction(() => {
        const row = account(accountId);
        const prior = byKey.get(accountId, input.idempotencyKey);
        if (prior) {
          const event = JSON.parse(prior.event);
          if (JSON.stringify(event.command) !== JSON.stringify(command) || event.revision - 1 !== input.expectedRevision) {
            throw new AuthorityError('idempotency_conflict', 'That key was used for a different operation.', 409);
          }
          return { snapshot: responseState(replay(accountId, row)), event, replayed: true };
        }
        if (row.revision !== input.expectedRevision) {
          throw new AuthorityError('revision_conflict', 'Journey changed in another client. Refresh before retrying.', 409);
        }
        const state = replay(accountId, row);
        const id = randomUUID();
        const detail = evaluate(state, command, id);
        const event = { id, revision: state.revision + 1, kind: command.kind, address: detail.address,
          recordedAt: new Date().toISOString(), command, detail };
        if (advance.run(event.revision, accountId, state.revision).changes !== 1) {
          throw new AuthorityError('revision_conflict', 'Journey changed in another client. Refresh before retrying.', 409);
        }
        append.run(accountId, event.revision, input.idempotencyKey, JSON.stringify(event));
        applyEvent(state, event);
        return { snapshot: responseState(state), event, replayed: false };
      }, true);
    },

    getImprint(accountId) {
      account(accountId);
      const row = getProfile.get(accountId);
      return row ? JSON.parse(row.profile) : null;
    },

    setImprint(accountId, profile) {
      return transaction(() => {
        account(accountId);
        if (profile === null) {
          deleteProfile.run(accountId);
          return null;
        }
        let approved;
        try {
          approved = validateImprint(profile);
        } catch (error) {
          throw new AuthorityError('invalid_imprint', error.message);
        }
        upsertProfile.run(accountId, JSON.stringify(approved));
        return approved;
      }, true);
    },

    close() {
      db.close();
    },
  };
}
