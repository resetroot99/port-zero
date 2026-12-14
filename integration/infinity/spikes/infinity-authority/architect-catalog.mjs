import { DatabaseSync } from 'node:sqlite';
import { authorizeArchitectPublication } from './architect.mjs';

const APPLICATION_ID = 0x494e4643;
const STORE_VERSION = 1;
const DIGEST = /^[0-9a-f]{64}$/;
const EDITOR_ID = /^[A-Za-z0-9_-]{1,128}$/;

export function openArchitectCatalog(path = ':memory:') {
  const db = new DatabaseSync(path);
  try {
    db.exec('PRAGMA busy_timeout = 3000');
    db.exec('BEGIN IMMEDIATE');
    const application = db.prepare('PRAGMA application_id').get().application_id;
    const version = db.prepare('PRAGMA user_version').get().user_version;
    if (application === 0 && version === 0 && !db.prepare('SELECT 1 FROM sqlite_schema LIMIT 1').get()) {
      db.exec(`
        CREATE TABLE architect_publication (
          digest TEXT PRIMARY KEY CHECK (length(digest) = 64),
          address TEXT NOT NULL,
          generator_version INTEGER NOT NULL CHECK (generator_version IN (1, 2)),
          reviewer_id TEXT NOT NULL,
          published_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
          candidate TEXT NOT NULL CHECK (json_valid(candidate))
        ) STRICT, WITHOUT ROWID;
        CREATE TRIGGER architect_publication_no_duplicate_insert BEFORE INSERT ON architect_publication
        WHEN EXISTS (SELECT 1 FROM architect_publication WHERE digest = NEW.digest) BEGIN
          SELECT RAISE(ABORT, 'Architect publication is immutable');
        END;
        CREATE TRIGGER architect_publication_no_update BEFORE UPDATE ON architect_publication BEGIN
          SELECT RAISE(ABORT, 'Architect publication is immutable');
        END;
        CREATE TRIGGER architect_publication_no_delete BEFORE DELETE ON architect_publication BEGIN
          SELECT RAISE(ABORT, 'Architect publication is immutable');
        END;
        PRAGMA application_id = ${APPLICATION_ID};
        PRAGMA user_version = ${STORE_VERSION};
      `);
    } else if (application !== APPLICATION_ID || version !== STORE_VERSION) {
      throw new Error('Unsupported Architect catalog database');
    }
    db.exec('COMMIT');
  } catch (error) {
    db.close();
    throw error;
  }

  const read = db.prepare('SELECT * FROM architect_publication WHERE digest = ?');
  const insert = db.prepare(`
    INSERT INTO architect_publication (digest, address, generator_version, reviewer_id, candidate)
    SELECT ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM architect_publication WHERE digest = ?)
  `);

  function get(digest) {
    if (typeof digest !== 'string' || !DIGEST.test(digest)) return null;
    const row = read.get(digest);
    if (!row) return null;
    const stored = JSON.parse(row.candidate);
    if (stored.scope !== 'publication-candidate') throw new Error('Invalid stored Architect publication');
    const candidate = authorizeArchitectPublication({ ...stored, scope: 'private-preview' }, {
      authorized: true,
      reviewedDigest: row.digest,
      address: row.address,
      generatorVersion: row.generator_version,
    });
    return {
      schemaVersion: 1,
      scope: 'local-expedition-catalog',
      digest: row.digest,
      reviewerId: row.reviewer_id,
      publishedAt: row.published_at,
      candidate,
    };
  }

  return {
    get,
    publish(preview, review) {
      const candidate = authorizeArchitectPublication(preview, review);
      if (typeof review.reviewerId !== 'string' || !EDITOR_ID.test(review.reviewerId)) {
        throw new Error('An authenticated Architect editor identity is required');
      }
      const { address, generatorVersion } = candidate.proposal;
      insert.run(candidate.digest, address, generatorVersion, review.reviewerId, JSON.stringify(candidate), candidate.digest);
      return get(candidate.digest);
    },
    close() { db.close(); },
  };
}
