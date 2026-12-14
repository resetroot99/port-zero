import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import opening from './awakening.json' with { type: 'json' };
import { CURRENT_GENERATOR, FRONTIER_ROOT, frontierAnchor, generateFrontier } from '../infinity-core/frontier.ts';
import { COVENANT_KEY, JOURNAL_KEY } from '../infinity-core/covenant.ts';

const base = process.env.INFINITY_COMBAT_URL ?? 'http://127.0.0.1:3098/';
const standalone = process.env.INFINITY_COMBAT_STANDALONE_URL;
const captures = process.env.INFINITY_COMBAT_CAPTURES;
const browser = await chromium.launch({
  executablePath: process.env.QU4RTER_CHROMIUM,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
});

async function playOpening(context, url, renderer, touch) {
  const page = await context.newPage();
  const errors = [];
  const dependencies = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    if (request.resourceType() !== 'document') dependencies.push(request.url());
  });
  await page.addInitScript(() => {
    window.seenSignals = new Set();
    document.addEventListener('DOMContentLoaded', () => {
      const caption = document.querySelector('#signal-caption');
      new MutationObserver(() => window.seenSignals.add(caption.textContent))
        .observe(caption, { childList: true });
    }, { once: true });
  });
  await page.goto(url);
  await page.getByRole('heading', { name: 'Before the Beginning' }).waitFor();
  assert.equal(await page.locator('#shield').isVisible(), false);
  if (captures && touch) await page.screenshot({ path: `${captures}/covenant.png` });
  if (touch) await page.getByRole('button', { name: 'Continue without a promise' }).tap();
  else await page.getByRole('button', { name: 'I promise to return' }).click();
  await page.locator(`#arena[data-renderer="${renderer}"][data-stage="awakening"]`).waitFor();
  const covenant = await page.evaluate(key => localStorage.getItem(key), COVENANT_KEY);
  assert.equal(JSON.parse(covenant).choice, touch ? 'continue' : 'promise');
  assert.equal(await page.getByRole('button', { name: 'Begin Journey' }).isVisible(), false);
  assert.equal(await page.getByRole('button', { name: /Dash/ }).isVisible(), false);
  await page.getByText('Follow the spark.', { exact: true }).waitFor();

  async function move(x, y) {
    const box = await page.locator('#combat-view').boundingBox();
    assert.ok(box);
    const target = [box.x + box.width * x / 360, box.y + box.height * y / 544];
    if (touch) await page.touchscreen.tap(...target);
    else {
      await page.mouse.move(box.x + box.width * .5, box.y + box.height * .56);
      await page.mouse.down();
      await page.mouse.move(...target, { steps: 8 });
      await page.mouse.up();
    }
  }

  const started = Date.now();
  await move(180, 354);
  await page.locator('#arena[data-evolved="true"]').waitFor();
  const evolutionMs = Date.now() - started;
  if (captures && !touch) await page.screenshot({ path: `${captures}/awakening.png` });
  await page.locator('#arena[data-stage="guardian"]').waitFor();
  await move(180, 214);
  await page.waitForFunction(() => document.querySelector('#guardian').value < 120);
  await page.locator('#arena[data-stage="escape"]').waitFor();
  const signals = await page.evaluate(() => [...window.seenSignals].filter(Boolean));
  const expected = [['Artifact', 7], ['Guardian', 3], ['Lumen', 4]].flatMap(([sender, count]) =>
    Array.from({ length: count }, (_, index) => `${sender} · Pulse ${index + 1} of ${count}`));
  assert.deepEqual(signals, expected);
  if (captures && !touch) await page.screenshot({ path: `${captures}/escape.png` });
  await move(288, 84);
  await page.locator('#arena[data-stage="interior"][data-observation="entry"]').waitFor();
  assert.equal(await page.locator('#arena').getAttribute('data-region'), '1:11:11:01:01:0');
  await page.getByText('Inside the Artifact', { exact: true }).waitFor();
  assert.equal(await page.getByRole('button', { name: /Dash/ }).isVisible(), false);
  await move(175, 369);
  await page.locator('#arena[data-observation="orbit"]').waitFor();
  if (!touch) {
    await move(67, 176);
    await page.getByText(/Those worlds only look close/).waitFor();
    if (captures) await page.screenshot({ path: `${captures}/interior.png` });
  }
  await move(266, 198);
  await page.locator('#arena[data-observation="presence"]').waitFor();
  assert.equal(await page.locator('#arena').getAttribute('data-second-look'), String(!touch));
  await page.getByText(/Something moved through the light/).waitFor();
  await move(277, 83);
  await page.locator('#arena[data-stage="relay"][data-relay="entry"]').waitFor();
  assert.equal(await page.locator('#arena').getAttribute('data-region'), '1:11:21:01:0');
  await move(105, 384);
  await page.getByText(/Interpreter acquired/).waitFor();
  await move(105, 260);
  const controls = page.getByRole('region', { name: 'Relay controls' });
  await controls.waitFor();
  const rotateSource = page.getByRole('button', { name: /Rotate source/ });
  const rotateReceiver = page.getByRole('button', { name: /Rotate receiver/ });
  if (!touch) {
    await page.getByText('Inspect relay', { exact: true }).press('Space');
    await page.getByText(/Location 1:11:21:01:0/).waitFor();
    if (captures) await page.screenshot({ path: `${captures}/relay.png` });
    await rotateSource.press('Space');
  } else {
    await rotateSource.tap();
  }
  await page.getByText('Signal reaches the receiver.', { exact: true }).waitFor();
  if (touch) await rotateReceiver.tap();
  else await rotateReceiver.press('Enter');
  await page.locator('#arena[data-relay="powered"]').waitFor();
  await controls.waitFor({ state: 'hidden' });
  await move(250, 100);
  await page.locator('#arena[data-stage="archive"]').waitFor();
  assert.equal(await page.locator('#arena').getAttribute('data-region'), '1:11:21:01:01:0');
  const record = page.getByRole('heading', { name: 'Record 019', exact: true });
  assert.equal(await record.isVisible(), false);
  if (touch) await page.getByRole('button', { name: 'Sound on', exact: true }).tap();
  await move(180, 279);
  await record.waitFor();
  assert.equal(await page.locator('#arena').getAttribute('data-record'), '019');
  assert.deepEqual(await page.locator('#record-order li').allTextContents(),
    ['1. Ring', '2. Pair', '3. Diamond', '4. Triangle', '5. Hexagon', '6. Cross', '7. Star']);
  const replay = page.getByRole('button', { name: 'Replay pulses', exact: true });
  if (touch) await replay.tap();
  else await replay.press('Enter');
  await page.waitForFunction(() => window.seenSignals.has('Record 019 · Pulse 7 of 7'));
  assert.deepEqual(await page.evaluate(() => [...window.seenSignals].filter(caption => caption.startsWith('Record 019'))),
    Array.from({ length: 7 }, (_, index) => `Record 019 · Pulse ${index + 1} of 7`));
  await page.locator('#record-order [aria-current]').waitFor({ state: 'detached' });
  if (captures && !touch) await page.screenshot({ path: `${captures}/record.png` });
  await move(180, 107);
  await page.locator('#arena[data-stage="origin-return"][data-alignment="0"]').waitFor();
  assert.equal(await page.locator('#arena').getAttribute('data-region'), '1:11:11:01:0');
  assert.equal(await record.isVisible(), false);
  await move(180, 351);
  await record.waitFor();
  await page.getByText('0 of 7 nodes aligned.', { exact: true }).waitFor();
  const sceneBounds = await page.locator('#combat-view').boundingBox();
  const clueBounds = await page.locator('#archive-controls').boundingBox();
  assert.ok(sceneBounds && clueBounds);
  const bottomNode = Math.max(...opening.originRelay.nodes.map(node => node.z)) + 21;
  const ringBottom = sceneBounds.y + sceneBounds.height * bottomNode / 544;
  assert.ok(clueBounds.y >= ringBottom, `Clue starts at ${clueBounds.y}, above ring bottom ${ringBottom}`);
  const chooseNode = async name => {
    const button = page.getByRole('button', { name: `Tune ${name}`, exact: true });
    if (touch) await button.tap();
    else await button.press('Enter');
  };
  await chooseNode('Ring');
  await page.getByText('1 of 7 nodes aligned.', { exact: true }).waitFor();
  await chooseNode('Ring');
  await page.getByText('Sequence reset. Start again with the first glyph.', { exact: true }).waitFor();
  const route = ['Ring', 'Pair', 'Diamond', 'Triangle', 'Hexagon', 'Cross', 'Star'];
  for (const [index, name] of route.entries()) {
    await chooseNode(name);
    await page.locator(`#arena[data-alignment="${index + 1}"]`).waitFor();
    if (captures && !touch && index === 3) await page.screenshot({ path: `${captures}/alignment.png` });
  }
  await page.getByText(/The hidden passage is open/).waitFor();
  await move(180, 48);
  await page.locator('#arena[data-stage="horizon"][data-horizon="arrival"]').waitFor();
  assert.equal(await page.locator('#arena').getAttribute('data-region'), '1:11:11:01:11:0');
  await move(180, 327);
  await page.locator('#arena[data-horizon="revealed"]').waitFor();
  if (captures && !touch) await page.screenshot({ path: `${captures}/horizon.png` });
  await move(277, 279);
  await page.getByRole('heading', { name: 'Horizon shelter reached', exact: true }).waitFor();
  assert.equal(await page.locator('#arena').getAttribute('data-destination'), '1:11:11:01:11:01:0');
  if (captures && !touch) await page.screenshot({ path: `${captures}/shelter.png` });
  await page.reload();
  await page.getByRole('heading', { name: 'Horizon shelter reached', exact: true }).waitFor();
  assert.equal(await page.locator('#arena').getAttribute('data-record'), '019');
  await page.getByRole('button', { name: 'Explore frontier', exact: true }).click();
  const root = generateFrontier(FRONTIER_ROOT, CURRENT_GENERATOR);
  await page.locator(`#arena[data-stage="frontier"][data-region="${root.address}"]`).waitFor();
  assert.equal(await page.locator('#arena').getAttribute('data-generator'), String(CURRENT_GENERATOR));

  async function walkFrontier(x, z) {
    await move(x, z);
    await page.waitForFunction(([x, z]) => {
      const [playerX, playerZ] = document.querySelector('#arena').dataset.position.split(',').map(Number);
      return Math.hypot(playerX - x, playerZ - z) <= 8;
    }, [x, z]);
  }
  async function use(label) {
    const control = page.getByRole('button', { name: label, exact: true });
    if (touch) await control.tap();
    else await control.press('Enter');
  }

  const trace = frontierAnchor(root.trace.cell);
  await walkFrontier(trace.x, 512);
  await walkFrontier(trace.x, trace.z);
  await use('Attune echo');
  await page.locator('#arena[data-attuned="true"]').waitFor();
  if (captures && touch) await page.screenshot({ path: `${captures}/frontier.png` });
  await page.getByText('Field journal', { exact: true }).click();
  await page.getByLabel('Equipment').selectOption('drive');
  await walkFrontier(20, trace.z);
  await walkFrontier(20, 112);
  await use('Descend west');
  await page.locator(`#arena[data-region="${root.portals.find(portal => portal.kind === 'Descend west').destination}"]`).waitFor();
  await walkFrontier(180, 472);
  await use('Return');
  await page.locator(`#arena[data-region="${root.address}"][data-attuned="true"]`).waitFor();
  await walkFrontier(180, 32);
  await use('Cross Veil');
  await page.getByText('Veil 2 · Frontier', { exact: true }).waitFor();
  const savedJournal = await page.evaluate(key => localStorage.getItem(key), JOURNAL_KEY);
  await page.reload();
  await page.getByText('Veil 2 · Frontier', { exact: true }).waitFor();
  assert.equal(await page.evaluate(key => localStorage.getItem(key), JOURNAL_KEY), savedJournal);
  assert.equal(await page.evaluate(key => localStorage.getItem(key), COVENANT_KEY), covenant);
  assert.equal(JSON.parse(savedJournal).equipment, 'drive');
  assert.deepEqual(JSON.parse(savedJournal).attuned, [FRONTIER_ROOT]);
  assert.deepEqual(errors, []);
  if (standalone && touch) assert.deepEqual(dependencies, []);
  console.log(`${renderer}: ${touch ? 'touch without a promise' : 'mouse and keyboard with a promise'} solved the authored loop, resumed at shelter, attuned a trace, changed equipment, revisited a branch, crossed a Veil, and restored the original Covenant and journal; evolution after ${evolutionMs} ms`);
  if (captures) {
    const video = page.video();
    await context.close();
    await video.saveAs(`${captures}/${touch ? 'mobile' : 'desktop'}.webm`);
  }
}

try {
  const viewport = { width: 424, height: 855 };
  const desktop = await browser.newContext({
    viewport,
    recordVideo: captures ? { dir: captures, size: viewport } : undefined,
  });
  await playOpening(desktop, base, 'webgl2', false);

  const handsetViewport = { width: 390, height: 844 };
  const handset = await browser.newContext({ viewport: handsetViewport, isMobile: true, hasTouch: true,
    reducedMotion: 'reduce', recordVideo: captures ? { dir: captures, size: handsetViewport } : undefined });
  await handset.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type.startsWith('webgl') ? null : original.call(this, type, ...args);
    };
  });
  await playOpening(handset, standalone ?? base, 'canvas2d', true);
} finally {
  await browser.close();
}
