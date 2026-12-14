import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { decodeAddress, encodeAddress } from '../infinity-core/address.ts';
import { ACCORD_JOURNAL_KEY, COVENANT_KEY, JOURNAL_KEY, createCovenant } from '../infinity-core/covenant.ts';
import { orbitPair, unseenSite } from '../infinity-core/eclipse.ts';
import { FRONTIER_ROOT, frontierAnchor, generateFrontier } from '../infinity-core/frontier.ts';

const root = decodeAddress(FRONTIER_ROOT);
const address = encodeAddress({ ...root, veil: 5 });
const settlement = encodeAddress({ ...root, veil: 3 });
const event = createCovenant('abba1234-0000-4444-8888-001122334455', 'continue');
const prior = { version: 3, covenantId: event.id, checkpoint: 'frontier', address, attuned: [], equipment: 'lens', crossings: 5,
  foundries: [{ address: settlement, crossing: 0 }], generatorVersion: 1, beacons: [settlement], accords: [{ address: settlement, crossing: 4 }] };
const region = generateFrontier(address, 1);
const site = unseenSite(region, prior.accords);
const pair = orbitPair(region);
const capture = process.env.INFINITY_ECLIPSE_CAPTURES;
const browser = await chromium.launch({ executablePath: process.env.QU4RTER_CHROMIUM });
const viewport = { width: 390, height: 844 };
const context = await browser.newContext({ viewport, isMobile: true, hasTouch: true, reducedMotion: 'reduce',
  recordVideo: capture ? { dir: capture, size: viewport } : undefined });

try {
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(({ priorKey, prior, eventKey, event }) => {
    if (!localStorage.getItem(eventKey)) {
      localStorage.setItem(eventKey, JSON.stringify(event));
      localStorage.setItem(priorKey, JSON.stringify(prior));
    }
  }, { priorKey: ACCORD_JOURNAL_KEY, prior, eventKey: COVENANT_KEY, event });
  await page.goto(process.env.INFINITY_COMBAT_STANDALONE_URL ?? 'http://127.0.0.1:3098/standalone.html');
  const read = key => page.evaluate(key => JSON.parse(localStorage.getItem(key)), key);
  const arrive = at => page.locator(`#arena[data-stage="frontier"][data-region="${at}"]`).waitFor();
  const use = label => page.getByRole('button', { name: label, exact: true }).tap();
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
  const lens = frontierAnchor(site.lens);
  const chart = frontierAnchor(site.chart);

  await arrive(address);
  await walk(chart.x, 512);
  await walk(chart.x, chart.z);
  await page.getByText(/identify the orbit pair/).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Read eclipse chart' }).isVisible(), false);
  await walk(lens.x, lens.z);
  await use('Scan bent starlight');
  await page.getByText(/measures one orbit/).waitFor();
  await walk(chart.x, chart.z);
  await use('Read eclipse chart');
  await page.getByText(new RegExp(`together at Watch ${pair.eclipse + 1}\\.`)).waitFor();
  if (capture) await page.screenshot({ path: `${capture}/orbital-archive.png` });
  await walk(lens.x, lens.z);
  await page.getByLabel('Observation watch').selectOption(String((pair.eclipse + 1) % pair.cycle));
  await use('Observe at this watch');
  await page.getByText(/No eclipse at that watch/).waitFor();
  assert.deepEqual((await read(JOURNAL_KEY)).eclipses, [{ address, phase: 'charted' }]);
  await page.getByLabel('Observation watch').selectOption(String(pair.eclipse));
  await use('Observe at this watch');
  await page.getByText(/My name is Ember/).waitFor();
  if (capture) await page.screenshot({ path: `${capture}/ember.png` });
  await page.reload();
  await arrive(address);
  await walk(lens.x, 512);
  await walk(lens.x, lens.z);
  await page.getByText(/My name is Ember/).waitFor();
  assert.deepEqual((await read(JOURNAL_KEY)).eclipses, [{ address, phase: 'revealed' }]);
  await use('Greet Ember');
  await page.getByText(/Ember remembers your greeting/).waitFor();
  await use('Follow Ember’s signal');
  await arrive(settlement);
  const journal = await read(JOURNAL_KEY);
  assert.deepEqual(journal.eclipses, [{ address, phase: 'befriended' }]);
  assert.deepEqual(journal.accords, prior.accords);
  assert.deepEqual(await read(ACCORD_JOURNAL_KEY), prior);
  assert.deepEqual(await read(COVENANT_KEY), event);
  assert.deepEqual(errors, []);
  console.log('390×844 touch: migrated the accord save, read both eclipse clues, rejected a wrong watch, reloaded before greeting Ember, and returned through Ember’s signal.');
  if (capture) {
    const video = page.video();
    await context.close();
    await video.saveAs(`${capture}/eclipse.webm`);
  }
} finally {
  await browser.close();
}
