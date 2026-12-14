import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, expect } from '@playwright/test';
import { decodeAddress, encodeAddress } from '../infinity-core/address.ts';
import { proposeInvestment } from '../infinity-core/civilization.ts';
import { COVENANT_KEY, JOURNAL_KEY, createCovenant, createJournal, restoreFoundry } from '../infinity-core/covenant.ts';
import { currentsDestination, interactWithCurrents } from '../infinity-core/currents.ts';
import { foundryCell } from '../infinity-core/foundry.ts';
import { FRONTIER_ROOT, frontierAnchor, generateFrontier } from '../infinity-core/frontier.ts';
import { interactWithRefuge, pairedRefuge } from '../infinity-core/refuge.ts';
import { openAuthority } from './store.mjs';
import { createUniverseServer } from './server.mjs';
import { loadPortZeroArchive } from './port-zero.mjs';

const portZeroArchive = await loadPortZeroArchive(
  fileURLToPath(new URL('../../../../public/runtime/continuity/I-001.json', import.meta.url)),
  '9b9a3b476813ebffef6522634fbd40616d2fa6e1f99c49ea4c062c18650c382c',
);

const folder = await mkdtemp(join(tmpdir(), 'infinity-connected-'));
const capture = process.env.INFINITY_CONNECTED_CAPTURES;
if (capture) await mkdir(capture, { recursive: true });
const db = join(folder, 'history.sqlite');
const store = openAuthority(db);
const server = createUniverseServer({
  store,
  portZeroArchive,
  webRoot: fileURLToPath(new URL('../infinity-combat-lab/dist/', import.meta.url)),
});
await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
const url = `http://127.0.0.1:${server.address().port}`;
const settlement = encodeAddress({ ...decodeAddress(FRONTIER_ROOT), veil: 3 });
const refuge = pairedRefuge(settlement);

function establishedJourney() {
  const covenant = createCovenant(randomUUID(), 'continue');
  const journal = { ...createJournal(covenant), generatorVersion: 1, checkpoint: 'frontier', address: settlement };
  assert.ok(restoreFoundry(journal, settlement));
  journal.crossings = 4;
  journal.interventions.push(proposeInvestment(journal.foundries[0], journal.crossings, [], 'grid'));
  journal.address = refuge;
  journal.crossings = 10;
  for (const action of ['survey', 'awaken', 'archive']) assert.ok(interactWithRefuge(journal, refuge, action));
  journal.address = currentsDestination(refuge);
  journal.crossings = 12;
  for (const action of ['halt', 'ledger', 'cargo', 'dispatch']) assert.ok(interactWithCurrents(journal, journal.address, action));
  journal.address = settlement;
  journal.crossings = 13;
  return { covenant, journal };
}

const browser = await chromium.launch({ executablePath: process.env.QU4RTER_CHROMIUM });
try {
  const viewport = { width: 390, height: 844 };
  const first = await browser.newContext({ reducedMotion: 'reduce', viewport });
  const second = await browser.newContext({
    viewport, isMobile: true, hasTouch: true, reducedMotion: 'reduce',
    recordVideo: capture ? { dir: capture, size: viewport } : undefined,
  });
  const errors = [];
  const { covenant, journal } = establishedJourney();
  await first.addInitScript(({ covenant, journal, covenantKey, journalKey }) => {
    if (!localStorage.getItem(covenantKey)) {
      localStorage.setItem(covenantKey, JSON.stringify(covenant));
      localStorage.setItem(journalKey, JSON.stringify(journal));
    }
  }, { covenant, journal, covenantKey: COVENANT_KEY, journalKey: JOURNAL_KEY });

  const interpreter = await first.newPage();
  const game = await second.newPage();
  for (const page of [interpreter, game]) page.on('pageerror', error => errors.push(error.message));
  await interpreter.goto(url + '/awakening/');
  await interpreter.getByText('Covenant account', { exact: true }).click();
  await interpreter.getByRole('button', { name: 'Approve upload of this browser journey' }).click();
  await expect(interpreter.locator('#continuity-status')).toHaveText('Covenant connected.');
  const key = await interpreter.getByLabel('New Covenant recovery key').inputValue();
  assert.match(key, /^[A-Za-z0-9_-]{43}$/);

  await game.goto(url + '/awakening/');
  await game.getByText('Covenant account', { exact: true }).tap();
  await game.getByLabel('Recovery key', { exact: true }).fill(key);
  await game.getByRole('button', { name: 'Sign in', exact: true }).tap();
  const arrive = address => expect(game.locator('#arena')).toHaveAttribute('data-region', address);
  await arrive(settlement);
  await expect(game.locator('#arena')).toHaveAttribute('data-generator', '1');
  await game.getByText('Port Zero archive', { exact: true }).tap();
  await game.getByRole('button', { name: 'Read inhabitant record' }).tap();
  await expect(game.locator('#port-zero-status')).toContainText('Historical export');
  await expect(game.locator('#port-zero-record')).toContainText('Noa Lund · I-001');
  await expect(game.locator('#port-zero-record')).toContainText('E-00008');
  if (capture) {
    await game.locator('#port-zero-record').screenshot({ path: join(capture, 'port-zero-archive.png') });
  }
  await game.getByText('Port Zero archive', { exact: true }).tap();

  async function ask(text) {
    await interpreter.getByRole('textbox', { name: 'Ask the Interpreter' }).fill(text);
    await interpreter.getByRole('button', { name: 'Ask', exact: true }).click();
    const report = interpreter.locator('#interpreter-report');
    await expect(report).not.toBeEmpty();
    return report;
  }

  await expect(await ask('What happened to Equilibrium?')).toContainText('Equilibrium');
  await expect(await ask('Talk to Lumen')).toContainText(/Stillwater.*cargo/);
  if (capture) await interpreter.screenshot({ path: join(capture, 'interpreter-memory.png') });
  await expect(await ask('Propose a survey')).toContainText('Proposed action');
  await interpreter.getByRole('button', { name: 'Approve survey' }).click();
  await expect(interpreter.locator('#interpreter-report')).toContainText('Survey approved');
  await game.getByRole('button', { name: 'Refresh universe' }).tap();

  async function walk({ x, z }) {
    const canvas = game.locator('#combat-view');
    await canvas.scrollIntoViewIfNeeded();
    const box = await canvas.boundingBox();
    await game.touchscreen.tap(box.x + x * box.width / 360, box.y + z * box.height / 544);
    await game.waitForFunction(({ x, z }) => {
      const [px, pz] = document.querySelector('#arena').dataset.position.split(',').map(Number);
      return Math.hypot(px - x, pz - z) < 8;
    }, { x, z });
  }

  const foundry = frontierAnchor(foundryCell(generateFrontier(settlement, 1)));
  await walk({ x: foundry.x, z: 512 });
  await walk(foundry);
  if (capture) await game.screenshot({ path: join(capture, 'connected-foundry.png') });
  await game.getByRole('button', { name: 'Follow the Stillwater signal' }).tap();
  await arrive(refuge);
  const chamber = frontierAnchor(96);
  await walk({ x: chamber.x, z: 512 });
  await walk(chamber);
  await expect(game.locator('#survey-status')).toContainText(/Outside ledger · \d+ years. Chamber clock · \d+ hours/);
  if (capture) await game.screenshot({ path: join(capture, 'connected-stillwater.png') });
  await game.getByRole('button', { name: 'Chamber clock', exact: true }).tap();
  await expect(game.locator('#survey-result')).toContainText('Compare the chamber clock');
  await game.getByRole('button', { name: 'Outside ledger', exact: true }).tap();
  await expect(game.locator('#survey-result')).toContainText('Research complete');
  await game.reload();
  await arrive(refuge);
  await expect(game.locator('#survey-status')).toContainText('Clock divergence verified');
  await expect(await ask('Show me my journey history')).toContainText(/clock|time/i);
  await expect(await ask('Talk to Lumen')).toContainText(/stillwater/i);

  await interpreter.getByText('Expedition interests', { exact: true }).click();
  await interpreter.getByLabel('Use this interest for optional expeditions').check();
  const select = interpreter.getByLabel('Optional interest');
  const saveInterest = interpreter.getByRole('button', { name: 'Save interest' });
  await select.selectOption('engineering');
  await saveInterest.click();
  await expect(interpreter.locator('#imprint-status')).toContainText('Engineering');
  const engineering = await (await ask('Plan a five minute expedition')).innerText();
  await select.selectOption('archaeology');
  await saveInterest.click();
  await expect(interpreter.locator('#imprint-status')).toContainText('Archaeology');
  const archaeology = await (await ask('Plan a five minute expedition')).innerText();
  assert.notEqual(engineering, archaeology);
  await interpreter.getByRole('button', { name: 'Delete profile' }).click();
  await expect(interpreter.locator('#imprint-status')).toContainText('deleted');

  const account = store.authenticate(key);
  const snapshot = store.snapshot(account);
  assert.deepEqual(snapshot.covenant, covenant);
  assert.deepEqual(snapshot.journal.refuges, journal.refuges);
  assert.deepEqual(snapshot.journal.currents, journal.currents);
  assert.equal(snapshot.discoveries[0].kind, 'stillwater_survey');
  assert.deepEqual(store.history(account).map(event => event.kind), ['journey_imported', 'start_research', 'visit_region', 'complete_survey']);
  assert.equal(store.getImprint(account), null);
  await game.getByText('Covenant account', { exact: true }).tap();
  await game.getByText('Forge trials', { exact: true }).tap();
  const response = game.waitForResponse(item => item.url().endsWith('/forge/preview'));
  await game.getByRole('button', { name: 'Enter a generated trial' }).tap();
  const { manifest } = await (await response).json();
  await expect(game.locator('#arena')).toHaveAttribute('data-stage', 'architect-trial');
  const region = manifest.region;
  const blocked = new Set(region.blocked);
  let cell = region.entrance;
  for (const marker of manifest.objectives) {
    const paths = new Map([[cell, []]]);
    const queue = [cell];
    for (let head = 0; head < queue.length && !paths.has(marker.cell); head++) {
      const at = queue[head];
      for (const next of [at - 9, at + 9, at % 9 ? at - 1 : -1, at % 9 < 8 ? at + 1 : -1]) {
        if (next < 0 || next >= 117 || blocked.has(next) || paths.has(next)) continue;
        paths.set(next, [...paths.get(at), next]);
        queue.push(next);
      }
    }
    const route = paths.get(marker.cell);
    assert.ok(route);
    for (const next of route) {
      if (marker.action === 'return' && next === marker.cell) {
        // Returning restores the player's pre-Forge position as soon as the ring is reached.
        const canvas = game.locator('#combat-view');
        const point = frontierAnchor(next);
        await canvas.scrollIntoViewIfNeeded();
        const box = await canvas.boundingBox();
        await game.touchscreen.tap(box.x + point.x * box.width / 360, box.y + point.z * box.height / 544);
      } else {
        await walk(frontierAnchor(next));
      }
    }
    cell = marker.cell;
  }
  await expect(game.locator('#architect-status')).toContainText('Trial completed');
  assert.deepEqual(store.snapshot(account), snapshot);
  assert.deepEqual(errors, []);
  const video = game.video();
  await Promise.all([first.close(), second.close()]);
  if (capture && video) await video.saveAs(join(capture, 'connected-touch.webm'));
  console.log('Passed: two isolated browser clients, v5 import, real MCP research, emulated touch survey, archive callback, optional expeditions, profile deletion, and a playable isolated Forge trial.');
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
  store.close();
  await rm(folder, { recursive: true, force: true });
}
