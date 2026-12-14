import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { decodeAddress, encodeAddress } from '../infinity-core/address.ts';
import { COVENANT_KEY, JOURNAL_BACKUP_KEY, JOURNAL_KEY, LEGACY_JOURNAL_KEY, createCovenant } from '../infinity-core/covenant.ts';
import { foundryCell } from '../infinity-core/foundry.ts';
import { FRONTIER_ROOT, frontierAnchor, generateFrontier } from '../infinity-core/frontier.ts';
import { beaconMotif } from '../infinity-core/resonance.ts';

const address = encodeAddress({ ...decodeAddress(FRONTIER_ROOT), veil: 3 });
const region = generateFrontier(address);
const legacy = { version: 1, covenantId: 'abba1234-0000-4444-8888-001122334455', checkpoint: 'frontier', address, attuned: [FRONTIER_ROOT], equipment: 'drive' };
const event = createCovenant(legacy.covenantId, 'continue');
const capture = process.env.INFINITY_FOUNDRY_CAPTURES;
const browser = await chromium.launch({ executablePath: process.env.QU4RTER_CHROMIUM });
const viewport = { width: 390, height: 844 };
const context = await browser.newContext({ viewport, isMobile: true, hasTouch: true, reducedMotion: 'reduce',
  recordVideo: capture ? { dir: capture, size: viewport } : undefined });

try {
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(({ legacyKey, legacy, eventKey, event }) => {
    if (!localStorage.getItem(eventKey)) {
      localStorage.setItem(eventKey, JSON.stringify(event));
      localStorage.setItem(legacyKey, JSON.stringify(legacy));
    }
  }, { legacyKey: LEGACY_JOURNAL_KEY, legacy, eventKey: COVENANT_KEY, event });
  await page.goto(process.env.INFINITY_COMBAT_STANDALONE_URL ?? 'http://127.0.0.1:3098/standalone.html');
  const resume = (at = address) => page.locator(`#arena[data-stage="frontier"][data-region="${at}"]`).waitFor();
  const read = key => page.evaluate(key => JSON.parse(localStorage.getItem(key)), key);
  async function walk(x, z) {
    const canvas = page.locator('#combat-view');
    await canvas.scrollIntoViewIfNeeded();
    const box = await canvas.boundingBox();
    assert.ok(box);
    await page.touchscreen.tap(box.x + x * box.width / 360, box.y + z * box.height / 544);
    await page.waitForFunction(([x, z]) => {
      const [px, pz] = document.querySelector('#arena').dataset.position.split(',').map(Number);
      return Math.hypot(px - x, pz - z) < 8;
    }, [x, z]);
  }
  const use = label => page.getByRole('button', { name: label, exact: true }).tap();
  const approach = async () => {
    const place = frontierAnchor(foundryCell(region));
    await walk(place.x, 512);
    await walk(place.x, place.z);
  };
  const branch = async () => {
    const place = frontierAnchor(foundryCell(region));
    await walk(place.x, 432);
    await walk(20, 432);
    await walk(20, 112);
    await use('Descend west');
    await resume(region.portals.find(portal => portal.kind === 'Descend west').destination);
    await walk(180, 472);
    await use('Return');
    await resume();
    await approach();
  };

  await resume();
  assert.equal((await read(JOURNAL_KEY)).version, 5);
  assert.equal(await page.locator('#arena').getAttribute('data-generator'), '1');
  await approach();
  await page.getByText(/Dormant foundry/).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Take shelter link' }).isVisible(), false);
  await use('Reactivate foundry');
  await page.getByText(/Collecting alloy/).waitFor();
  await page.reload();
  await resume();
  await approach();
  await page.getByText(/Collecting alloy/).waitFor();
  assert.equal((await read(JOURNAL_KEY)).crossings, 0);
  await branch();
  await page.getByText(/Workshop online/).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Take shelter link' }).isVisible(), false);
  await branch();
  await page.getByText(/Settlement established/).waitFor();
  if (capture) await page.screenshot({ path: `${capture}/settlement.png` });
  await page.reload();
  await resume();
  await approach();
  await page.getByText(/We remember who woke the foundry/).waitFor();
  const saved = await read(JOURNAL_KEY);
  assert.equal(saved.crossings, 4);
  assert.deepEqual(saved.foundries, [{ address, crossing: 0 }]);
  assert.deepEqual(saved.attuned, legacy.attuned);
  assert.equal(saved.equipment, legacy.equipment);
  assert.deepEqual(await read(COVENANT_KEY), event);
  assert.deepEqual(await read(LEGACY_JOURNAL_KEY), legacy);

  await use('Test beacon');
  await page.getByText(/The beacon stayed dark/).waitFor();
  const labels = ['First pulse', 'Second pulse', 'Third pulse'];
  for (const [index, value] of beaconMotif(region.trace.note).entries()) await page.getByLabel(labels[index]).selectOption(value);
  await use('Test beacon');
  await page.getByText(/Beacon lit/).waitFor();
  await use('Accept relay accord');
  await page.getByText(/Relay accord recorded/).waitFor();
  if (capture) await page.screenshot({ path: `${capture}/accord.png` });
  const signed = await read(JOURNAL_KEY);
  assert.deepEqual(signed.beacons, [address]);
  assert.deepEqual(signed.accords, [{ address, crossing: 4 }]);

  await page.getByText('Private Forge', { exact: true }).click();
  await page.getByLabel('Preview palette').selectOption('ice');
  await use('Preview region');
  await page.locator('#arena[data-stage="forge"]').waitFor();
  await walk(180, 432);
  assert.deepEqual(await read(JOURNAL_KEY), signed);
  await use('Leave private Forge');
  await resume();
  await use('Follow envoy signal');
  await page.getByText('Veil 5 · Frontier', { exact: true }).waitFor();
  assert.deepEqual(await read(JOURNAL_BACKUP_KEY), signed);
  await page.evaluate(key => localStorage.setItem(key, '{'), JOURNAL_KEY);
  await page.reload();
  await resume();
  await page.getByText('Recovered the previous valid checkpoint.', { exact: true }).waitFor();
  assert.deepEqual(await read(JOURNAL_KEY), signed);
  assert.deepEqual(await read(COVENANT_KEY), event);
  await approach();
  await page.getByText(/Relay accord recorded/).waitFor();
  await use('Take shelter link');
  await page.getByRole('heading', { name: 'Horizon shelter reached' }).waitFor();
  assert.equal((await read(JOURNAL_KEY)).checkpoint, 'shelter');
  assert.deepEqual(errors, []);
  console.log('390×844 touch: kept the v1 world, restored the foundry, programmed a beacon, signed the accord, explored private Forge, used the envoy route, recovered a corrupt checkpoint, and returned to shelter.');
  if (capture) {
    const video = page.video();
    await context.close();
    await video.saveAs(`${capture}/milestones.webm`);
  }
} finally {
  await browser.close();
}
