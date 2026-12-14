import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from '@playwright/test';

const base = process.env.INFINITY_COMBAT_URL ?? 'http://127.0.0.1:3098/';
const standalone = process.env.INFINITY_COMBAT_STANDALONE_URL;
const captures = process.env.INFINITY_COMBAT_CAPTURES;
const browser = await chromium.launch({
  executablePath: process.env.QU4RTER_CHROMIUM,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
});

function trialUrl(url) {
  const practice = new URL(url);
  practice.searchParams.set('mode', 'trial');
  return practice.href;
}

async function tryTrial(page, url, renderer, touch = false) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(trialUrl(url));
  await page.locator(`#arena[data-renderer="${renderer}"]`).waitFor();
  await page.getByRole('button', { name: 'Begin trial', exact: true }).click();
  const canvas = await page.locator('#combat-view').boundingBox();
  assert.ok(canvas);
  const [x, y] = [canvas.x + canvas.width / 2, canvas.y + canvas.height * .38];
  if (touch) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
  await page.getByText('Blast incoming', { exact: true }).waitFor();
  await page.getByRole('button', { name: /Pulse/ }).click();
  await page.waitForFunction(() => document.querySelector('#guardian').value < 120);
  if (captures) await page.screenshot({ path: `${captures}/${renderer}-trial.png` });
  await page.getByRole('button', { name: /Dash/ }).click();
  assert.deepEqual(errors, []);
  console.log(`${renderer}: movement, telegraph, pulse damage and dash passed`);
}

try {
  const desktop = await browser.newContext({ viewport: { width: 464, height: 842 }, recordVideo: captures ? {
    dir: captures, size: { width: 464, height: 842 },
  } : undefined });
  const desktopPage = await desktop.newPage();
  await tryTrial(desktopPage, base, 'webgl2');

  if (captures) {
    for (let count = 0; count < 7; count++) {
      const marker = await desktopPage.locator('#combat-view').boundingBox();
      await desktopPage.mouse.click(marker.x + marker.width * (.37 + .22 * (count % 2)), marker.y + marker.height * .4);
      await desktopPage.getByRole('button', { name: /Pulse/ }).click();
      await delay(590);
    }
  }
  const video = desktopPage.video();
  await desktop.close();
  if (video) await video.saveAs(`${captures}/relay-trial.webm`);

  const handset = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const handsetPage = await handset.newPage();
  await handsetPage.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type.startsWith('webgl') ? null : original.call(this, type, ...args);
    };
  });
  await tryTrial(handsetPage, base, 'canvas2d', true);
  await handsetPage.getByRole('heading', { name: 'Shield depleted' }).waitFor({ timeout: 28_000 });
  await handsetPage.getByRole('button', { name: 'Play again' }).click();
  assert.equal(await handsetPage.locator('#shield').getAttribute('value'), '100');
  assert.equal(await handsetPage.locator('#guardian').getAttribute('value'), '120');
  console.log('canvas2d: defeat and retry passed');
  await handset.close();

  if (standalone) {
    const filePage = await browser.newPage();
    const dependencies = [];
    filePage.on('request', request => {
      if (request.resourceType() !== 'document') dependencies.push(request.url());
    });
    await filePage.goto(trialUrl(standalone));
    await filePage.locator('#arena[data-renderer="canvas2d"]').waitFor();
    await filePage.getByRole('button', { name: 'Begin trial', exact: true }).click();
    await filePage.keyboard.down('w');
    await delay(820);
    await filePage.keyboard.up('w');
    await filePage.getByText('Blast incoming', { exact: true }).waitFor();
    await filePage.keyboard.press('Space');
    await filePage.waitForFunction(() => document.querySelector('#guardian').value < 120);
    assert.deepEqual(dependencies, []);
    console.log('standalone HTML: keyboard movement and pulse passed without resource requests');
  }
} finally {
  await browser.close();
}
