import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { FRONTIER_ROOT, generateFrontier } from '../infinity-core/frontier.ts';
import { generateArchitectPreview } from './architect.mjs';
import { openArchitectCatalog } from './architect-catalog.mjs';

const pin = { address: FRONTIER_ROOT, generatorVersion: 2 };

function filePath(t) {
  const dir = mkdtempSync(join(tmpdir(), 'infinity-architect-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return join(dir, 'catalog.sqlite');
}

function approval(preview) {
  return { ...pin, reviewedDigest: preview.digest, authorized: true, reviewerId: 'editor-1' };
}

test('reviewed local publications survive reopens with their original model or seed provenance', async t => {
  const path = filePath(t);
  const preview = await generateArchitectPreview(pin);
  const writer = openArchitectCatalog(path);
  const reader = openArchitectCatalog(path);
  let published;
  try {
    assert.equal(reader.get(preview.digest), null);
    published = writer.publish(preview, approval(preview));
    assert.equal(published.scope, 'local-expedition-catalog');
    assert.equal(published.reviewerId, 'editor-1');
    assert.match(published.publishedAt, /^\d{4}-\d{2}-\d{2}T/);
    assert.deepEqual(published.candidate.provenance, preview.provenance);
    assert.deepEqual(published.candidate.manifest.region, generateFrontier(pin.address, pin.generatorVersion));
    assert.deepEqual(reader.publish(preview, { ...approval(preview), reviewerId: 'editor-2' }), published);
  } finally {
    writer.close();
    reader.close();
  }
  const reopened = openArchitectCatalog(path);
  try {
    assert.deepEqual(reopened.get(preview.digest), published);
  } finally {
    reopened.close();
  }
});

test('unapproved, unpinned and modified candidates remain unpublished', async () => {
  const preview = await generateArchitectPreview(pin);
  const catalog = openArchitectCatalog();
  try {
    const reviewed = approval(preview);
    assert.throws(() => catalog.publish(preview, { ...reviewed, authorized: false }), /authority/);
    assert.throws(() => catalog.publish(preview, { ...reviewed, reviewerId: '' }), /editor identity/);
    assert.throws(() => catalog.publish(preview, { ...reviewed, generatorVersion: 1 }), /pinned/);
    assert.throws(() => catalog.publish(preview, { ...reviewed, reviewedDigest: '0'.repeat(64) }), /reviewed/);
    const changed = structuredClone(preview);
    changed.manifest.region.portals[0].cell = 0;
    assert.throws(() => catalog.publish(changed, reviewed), /revalidation/);
    assert.equal(catalog.get(preview.digest), null);
  } finally {
    catalog.close();
  }
});

test('the local SQLite catalog rejects updates, deletions and replacement writes', async t => {
  const path = filePath(t);
  const preview = await generateArchitectPreview(pin);
  const catalog = openArchitectCatalog(path);
  const inspector = new DatabaseSync(path);
  try {
    const published = catalog.publish(preview, approval(preview));
    for (const mutation of [
      "UPDATE architect_publication SET reviewer_id = 'other'",
      'DELETE FROM architect_publication',
      'INSERT OR REPLACE INTO architect_publication SELECT * FROM architect_publication',
    ]) {
      assert.throws(() => inspector.exec(mutation), /immutable/);
    }
    assert.deepEqual(catalog.get(preview.digest), published);
  } finally {
    catalog.close();
    inspector.close();
  }
});

test('opening the catalog rejects an unrelated SQLite database', t => {
  const path = filePath(t);
  const other = new DatabaseSync(path);
  try {
    other.exec('CREATE TABLE unrelated (id INTEGER PRIMARY KEY); INSERT INTO unrelated VALUES (42);');
    assert.throws(() => openArchitectCatalog(path), /Unsupported Architect catalog database/);
    assert.equal(other.prepare('SELECT id FROM unrelated').get().id, 42);
  } finally {
    other.close();
  }
});
