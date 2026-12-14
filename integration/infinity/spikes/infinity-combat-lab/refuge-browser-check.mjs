import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { decodeAddress, encodeAddress } from '../infinity-core/address.ts';
import { ECLIPSE_JOURNAL_KEY, COVENANT_KEY, JOURNAL_KEY, createCovenant } from '../infinity-core/covenant.ts';
import { replayCivilization } from '../infinity-core/civilization.ts';
import { currentsDestination } from '../infinity-core/currents.ts';
import { foundryCell } from '../infinity-core/foundry.ts';
import { FRONTIER_ROOT, frontierAnchor, generateFrontier } from '../infinity-core/frontier.ts';
import { pairedRefuge } from '../infinity-core/refuge.ts';

const root = decodeAddress(FRONTIER_ROOT);
const settlement = encodeAddress({ ...root, veil: 3 });
const refuge = pairedRefuge(settlement);
const currents = currentsDestination(refuge);
const site = { address: settlement, crossing: 0 };
const event = createCovenant('abba1234-0000-4444-8888-001122334455', 'continue');
const prior = { version: 4, covenantId: event.id, checkpoint: 'frontier', address: settlement, attuned: [], equipment: 'lens', crossings: 4,
  foundries: [site], generatorVersion: 1, beacons: [], accords: [], eclipses: [] };
const capture = process.env.INFINITY_REFUGE_CAPTURES;
const url = process.env.INFINITY_COMBAT_STANDALONE_URL ?? 'http://127.0.0.1:3098/standalone.html';
const browser = await chromium.launch({ executablePath: process.env.QU4RTER_CHROMIUM });

async function scenario(touch) {
  const viewport = { width: 390, height: 844 };
  const context = await browser.newContext({ viewport, isMobile: touch, hasTouch: touch, reducedMotion: 'reduce',
    recordVideo: capture && touch ? { dir: capture, size: viewport } : undefined });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(({ priorKey, prior, eventKey, event }) => {
    if (!localStorage.getItem(eventKey)) {
      localStorage.setItem(eventKey, JSON.stringify(event));
      localStorage.setItem(priorKey, JSON.stringify(prior));
    }
  }, { priorKey: ECLIPSE_JOURNAL_KEY, prior, eventKey: COVENANT_KEY, event });
  await page.goto(url);
  const read = key => page.evaluate(key => JSON.parse(localStorage.getItem(key)), key);
  const arrive = at => page.locator(`#arena[data-stage="frontier"][data-region="${at}"]`).waitFor();
  const use = label => {
    const button = page.getByRole('button', { name: label, exact: true });
    return touch ? button.tap() : button.press('Enter');
  };
  async function walk(x, z) {
    const canvas = page.locator('#combat-view');
    await canvas.scrollIntoViewIfNeeded();
    const box = await canvas.boundingBox();
    assert.ok(box);
    const at = [box.x + x * box.width / 360, box.y + z * box.height / 544];
    if (touch) await page.touchscreen.tap(...at);
    else await page.mouse.click(...at);
    await page.waitForFunction(([x, z]) => {
      const [px, pz] = document.querySelector('#arena').dataset.position.split(',').map(Number);
      return Math.hypot(px - x, pz - z) < 8;
    }, [x, z]);
  }
  const foundry = frontierAnchor(foundryCell(generateFrontier(settlement, 1)));
  async function approachSettlement() {
    await walk(foundry.x, 512);
    await walk(foundry.x, foundry.z);
    const ledger = page.locator('#settlement-panel');
    if ((await ledger.getAttribute('open')) === null) await page.getByText('Settlement ledger', { exact: true }).click();
    await page.locator('#settlement-inventory').waitFor();
  }
  const marker = frontierAnchor(92);
  const chamber = frontierAnchor(96);

  await arrive(settlement);
  await approachSettlement();
  const original = await page.locator('#settlement-inventory').innerText();
  assert.match(original, /Cycle 1 · 12 residents/);
  await use(touch ? 'Fund food stores' : 'Extend the power grid');
  await page.getByText(/has funded a project this cycle/).waitFor();
  const invested = await read(JOURNAL_KEY);
  assert.deepEqual(invested.interventions, [{ address: settlement, crossing: 4, action: touch ? 'stores' : 'grid' }]);
  await use('Visit Stillwater Refuge');
  await arrive(refuge);
  await walk(chamber.x, 512);
  await walk(chamber.x, chamber.z);
  await page.getByText(/Compare the dates at the exchange/).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Wake the sleepers' }).isVisible(), false);
  await walk(marker.x, marker.z);
  await use('Survey exchange plate');
  await page.getByText(/6 hours elapsed.*313 years elapsed/).waitFor();
  if (capture && touch) await page.screenshot({ path: `${capture}/stillwater.png` });
  await walk(chamber.x, chamber.z);
  await use('Wake the sleepers');
  await page.getByText(/Tavi and the other three residents/).waitFor();
  await page.reload();
  await arrive(refuge);
  await walk(marker.x, 512);
  await walk(marker.x, marker.z);
  await use('Try old transit chit');
  await page.getByText(/reader rejects the old transit chit/).waitFor();
  await walk(chamber.x, chamber.z);
  await page.getByText(/Tavi and the other three residents/).waitFor();
  await use(touch ? 'Offer homes in Equilibrium' : 'Support their work at the refuge');
  await page.getByText(touch ? /Four residents were added/ : /copy of their historical archive/).waitFor();
  await use('Follow the freight records');
  await arrive(currents);
  const cargo = frontierAnchor(58);
  await walk(cargo.x, cargo.z);
  await page.getByText(/attendant suspects/).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Check reserve cargo' }).isVisible(), false);
  await walk(marker.x, cargo.z);
  await walk(marker.x, marker.z);
  await use('Inspect halted ferry');
  await walk(chamber.x, chamber.z);
  await use('Read transfer ledger');
  await page.getByText(/records a coolant fault/).waitFor();
  await walk(chamber.x, cargo.z);
  await walk(cargo.x, cargo.z);
  await use('Check reserve cargo');
  await page.getByText(/time stamps match/).waitFor();
  if (capture && touch) await page.screenshot({ path: `${capture}/currents.png` });
  await page.reload();
  await arrive(currents);
  await walk(cargo.x, cargo.z);
  await page.getByText(/time stamps match/).waitFor();
  await use('Send the reserve cargo');
  await page.getByText(/arrival is recorded/).waitFor();
  await use('Return to Equilibrium');
  await arrive(settlement);
  await approachSettlement();
  const final = await read(JOURNAL_KEY);
  const replay = replayCivilization(site, final.crossings, final.interventions);
  assert.match(await page.locator('#settlement-inventory').innerText(), new RegExp(`Cycle 2 · ${replay.population} residents`));
  assert.equal(final.refuges[0].outcome, touch ? 'welcome' : 'archive');
  assert.deepEqual(final.currents[0].evidence.map(item => item.id), ['halt', 'ledger', 'cargo']);
  assert.equal(final.currents[0].dispatchedAt, 6);
  assert.ok(replay.history.some(item => item.kind === 'cargo'));
  assert.equal(final.generatorVersion, 1);
  assert.equal(final.crossings, 7);
  assert.deepEqual(await read(ECLIPSE_JOURNAL_KEY), prior);
  assert.deepEqual(await read(COVENANT_KEY), event);
  assert.deepEqual(errors, []);
  if (capture && touch) await page.screenshot({ path: `${capture}/settlement.png` });
  const video = page.video();
  await context.close();
  if (capture && video) await video.saveAs(`${capture}/stillwater.webm`);
  console.log(`${touch ? 'Emulated touch' : 'Mouse and keyboard'}: invested, resolved temporal displacement with ${touch ? 'resettlement' : 'archive preservation'}, recovered the ferry evidence after reload, and verified cargo in the settlement ledger.`);
}

try {
  await scenario(false);
  await scenario(true);
} finally {
  await browser.close();
}
