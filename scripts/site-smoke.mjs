/**
 * Regression test of the actual files that will be served by Nginx.
 * Both browser smoke scripts now load the compiled VPS site, not a development server.
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFile, access, readdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const origin = 'http://127.0.0.1:4199/';
const dist = new URL('../dist/play/index.html', import.meta.url);
const html = await readFile(dist, 'utf8');
assert.match(html, /<html lang="ru">/);
assert.match(html, /<main id="app"/);
assert(!html.includes('/src/main.ts'), 'dist/play/index.html must point to compiled JavaScript, not TypeScript sources');
const asset = html.match(/<script[^>]*src="([^"]+\.js)"/)?.[1];
assert(asset, 'The production index is missing its bundled JavaScript');
await access(new URL('../dist/' + asset.replace(/^(?:\.\/|\/)/, ''), import.meta.url));

const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1',
  '--port', '4199', '--strictPort'], {
  detached: true, // CI-only ephemeral HTTP server for compiled dist/
  stdio: ['ignore', 'pipe', 'pipe'],
});
let output = '';
for (const stream of [server.stdout, server.stderr])
  stream?.on('data', chunk => { output += chunk.toString(); });

async function waitServer() {
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null) throw new Error('Production server exited: ' + output);
    try {
      if ((await fetch(origin)).ok) return;
    } catch { /* starting */ }
    await new Promise(resolve => setTimeout(resolve, 150));
  }
  throw new Error('Production server did not start: ' + output);
}

let browser;
try {
  await waitServer();

  // These public files are resolved from /dist, not via a TypeScript development server.
  for (const file of [
    'index.html', 'remaster/atlas.webp', 'remaster/atlas.json',
    'remaster/harbor.webp', 'art/harbor-scene.svg',
    'characters/volkova.png', 'characters/orlov.png',
  ]) {
    const response = await fetch(new URL(file, origin));
    assert.equal(response.status, 200, 'Missing published asset: ' + file);
    assert(Number(response.headers.get('content-length')) > 0
      || (await response.arrayBuffer()).byteLength > 0, 'Empty published asset: ' + file);
  }

  browser = await chromium.launch({
    headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader'],
  });
  const errors = [];
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('pageerror', e => errors.push(String(e.stack || e)));
  page.on('response', response => {
    if (response.status() >= 400 && /\/(?:assets|remaster|art)\//.test(response.url()))
      errors.push('Missing production resource: ' + response.status() + ' ' + response.url());
  });
  await page.goto(origin + 'play/?renderer=canvas', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__RS_GAME__?.scene?.isActive('Menu'), null, {timeout: 25000});
  const desktop = await page.evaluate(() => ({
    menu: window.__RS_GAME__.scene.isActive('Menu'),
    canvas: document.querySelectorAll('#app canvas').length,
    loaderGone: !document.getElementById('site-loading'),
    images: window.__RS_GAME__.registry.get('remasterTextures') ?? 0,
    viewport: document.documentElement.clientWidth,
  }));
  assert(desktop.menu && desktop.canvas === 1 && desktop.loaderGone
    && desktop.images >= 35 && desktop.viewport > 900,
    'Published site failed to start on desktop: ' + JSON.stringify(desktop));
  await page.waitForFunction(() => {
    const menu = window.__RS_GAME__.scene.getScene('Menu');
    return menu.time.now - menu.startAt >= 500;
  });
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__RS_GAME__?.scene?.isActive('Level'), null, {timeout: 18000});
  assert.equal(errors.length, 0, 'Production browser errors: ' + errors.join('\n'));

  const mobile = await browser.newPage({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
  });
  mobile.on('pageerror', e => errors.push(String(e.stack || e)));
  await mobile.goto(origin + 'play/?renderer=canvas', {waitUntil: 'domcontentloaded'});
  await mobile.waitForFunction(() => window.__RS_GAME__?.scene?.isActive('Menu'), null, {timeout: 25000});
  const mobileState = await mobile.evaluate(() => {
    const canvas = document.querySelector('#app canvas');
    return {
      loading: !!document.getElementById('site-loading'),
      menu: window.__RS_GAME__.scene.isActive('Menu'),
      visible: !!canvas && canvas.getBoundingClientRect().width > 0,
      horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth + 1,
    };
  });
  assert(mobileState.menu && mobileState.visible && !mobileState.loading
    && !mobileState.horizontalOverflow, 'Published mobile website broken: ' + JSON.stringify(mobileState));
  // The encyclopedia is visually usable on phones: every teaser has an image,
  // the original 1200px art does not stretch card columns, and assets decode.
  await mobile.goto(origin + 'encyclopedia/enemies/', {waitUntil: 'load'});
  const encyclopediaMobile = await mobile.evaluate(async () => {
    const images = [...document.querySelectorAll('a.card img')];
    for (const img of images) {
      img.loading = 'eager';
      await img.decode().catch(() => {});
    }
    return {
      cards: document.querySelectorAll('a.card').length,
      images: images.length,
      decoded: images.filter(img => img.naturalWidth > 0).length,
      width: document.documentElement.scrollWidth,
      viewport: window.innerWidth,
    };
  });
  assert(encyclopediaMobile.cards === 7
    && encyclopediaMobile.images === 7
    && encyclopediaMobile.decoded === 7
    && encyclopediaMobile.width <= encyclopediaMobile.viewport + 1,
    'Encyclopedia mobile thumbnails broken: ' + JSON.stringify(encyclopediaMobile));


  // Both languages share the player profile and game data, but have their own URLs.
  const english = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  english.on('pageerror', e => errors.push(String(e.stack || e)));
  // Deterministic API response for the DOM widget; real SQLite/API integration is tested separately.
  await english.route('**/api/leaderboard?*', route => route.fulfill({ json: { entries: [] } }));
  await english.goto(origin, {waitUntil:'domcontentloaded'});
  await english.evaluate(() => {
    localStorage.setItem('rs_best', '12345');
    localStorage.setItem('rs_episode2_unlocked', '1');
  });
  await english.locator('[data-rs-language="en"]').click();
  await english.waitForURL(origin + 'en/');
  assert.equal(await english.locator('html').getAttribute('lang'), 'en');
  assert.match(await english.locator('h1').innerText(), /signal/i);
  assert.equal(await english.evaluate(() => localStorage.getItem('rs_best')), '12345');
  assert.equal(await english.evaluate(() => localStorage.getItem('rs_episode2_unlocked')), '1');
  const emptyLink = english.locator('[role="tabpanel"]:visible .lb-empty-link');
  await emptyLink.waitFor({state:'visible'});
  assert.equal(await emptyLink.getAttribute('href'), '/en/play/');
  assert.equal(await emptyLink.innerText(), 'Open mission →');
  await english.locator('#rs-lb-scope').selectOption('campaign');
  await english.waitForFunction(() => document.querySelector('[role="tabpanel"]:not([hidden]) .lb-empty p')?.textContent?.toLowerCase().includes('mission'));
  await english.locator('a[href="/en/episodes/"]').first().click();
  await english.waitForURL(origin + 'en/episodes/');
  assert(await english.locator('a[href="/en/play/"]').first().isVisible(), 'English Play link missing');
  await english.goto(origin + 'en/play/?renderer=canvas', {waitUntil:'domcontentloaded'});
  await english.waitForFunction(() => window.__RS_GAME__?.scene?.isActive('Menu'), null, {timeout: 25000});
  const menuTexts = await english.evaluate(() => window.__RS_GAME__.scene.getScene('Menu').children.list
    .filter(x => x.type === 'Text').map(x => x.text));
  assert(menuTexts.includes('RUST SIGNAL') && menuTexts.some(t => t.startsWith('MISSION:')), 'English game menu missing');
  assert(menuTexts.includes('BEST: 12345'), 'Saved score not loaded in English game');
  assert(!menuTexts.some(t => /[А-Яа-яЁё]/.test(t)), 'Cyrillic text in English game menu');
  await english.waitForFunction(() => {
    const menu = window.__RS_GAME__.scene.getScene('Menu');
    return menu.time.now - menu.startAt >= 500;
  });
  await english.keyboard.press('Enter');
  await english.waitForFunction(() => window.__RS_GAME__?.scene?.isActive('Level'), null, {timeout:18000});
  const levelTexts = await english.evaluate(() => window.__RS_GAME__.scene.getScene('Level').children.list
    .filter(x => x.type === 'Text').map(x => x.text));
  assert(!levelTexts.some(t => /[А-Яа-яЁё]/.test(t)), 'Cyrillic text in English game HUD');
  english.once('dialog', dialog => dialog.dismiss());
  await english.locator('[data-rs-language="ru"]').click();
  assert(english.url().includes('/en/play/'), 'Cancelling language switch interrupted the mission');
  english.once('dialog', dialog => dialog.accept());
  await english.locator('[data-rs-language="ru"]').click();
  await english.waitForURL(origin + 'play/?renderer=canvas');
  await english.waitForFunction(() => window.__RS_GAME__?.scene?.isActive('Menu'), null, {timeout:25000});
  assert.equal(await english.locator('html').getAttribute('lang'), 'ru');
  assert.equal(await english.evaluate(() => localStorage.getItem('rs_language')), 'ru');
  assert.equal(await english.evaluate(() => localStorage.getItem('rs_best')), '12345');
  assert.equal(await english.evaluate(() => localStorage.getItem('rs_episode2_unlocked')), '1');
  await mobile.goto(origin + 'en/encyclopedia/enemies/', {waitUntil:'load'});
  assert.equal(await mobile.locator('html').getAttribute('lang'), 'en');
  assert(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'English mobile page overflow');
  assert(await mobile.locator('[data-rs-language="ru"]').isVisible(), 'Language switch missing on mobile');
  console.log('PASS: English site, game menu, HUD, language switching, confirmation and mobile layout');

  // Inspect rendered text and responsive width of every published editorial page.
  async function collectPages(dir, prefix = '') {
    const paths = [];
    for (const entry of await readdir(dir, {withFileTypes: true})) {
      if (entry.isDirectory()) paths.push(...await collectPages(new URL(entry.name + '/', dir), prefix + entry.name + '/'));
      else if (entry.name === 'index.html') paths.push(prefix);
    }
    return paths;
  }
  const published = await collectPages(new URL('../dist/', import.meta.url));
  assert.equal(published.length, 100, 'Unexpected number of published localized pages');
  const audit = await browser.newPage({viewport: {width: 390, height: 844}, isMobile: true, hasTouch: true});
  audit.on('pageerror', e => errors.push(String(e.stack || e)));
  await audit.route('**/api/leaderboard?*', route => route.fulfill({json: {entries: []}}));
  const failures = [];
  for (const route of published.filter(r => !/^(?:en\/)?play\/$/.test(r))) {
    const response = await audit.goto(origin + route, {waitUntil:'domcontentloaded'});
    assert.equal(response?.status(), 200, route);
    const state = await audit.evaluate(() => ({
      locale: document.documentElement.lang,
      title: document.title,
      body: document.body.innerText,
      overflow: document.documentElement.scrollWidth > innerWidth + 1,
    }));
    const locale = route.startsWith('en/') ? 'en' : 'ru';
    if (state.locale !== locale || !state.title.trim() || !state.body.trim() ||
        (locale === 'en' && /[А-Яа-яЁё]/.test(state.body)) ||
        /__RS\d+__/.test(state.body) || state.overflow) failures.push({route, locale:state.locale, overflow:state.overflow});
  }
  await audit.close();
  assert.equal(failures.length, 0, 'Rendered editorial pages: ' + JSON.stringify(failures));
  console.log('PASS: all 98 informational pages rendered in mobile Chromium; 2 playable routes tested above');

  assert.equal(errors.length, 0, 'Production site errors: ' + errors.join('\n'));
  console.log('PASS: production dist/play/index.html, assets, real desktop+mobile Chromium and game start');
} finally {
  try { await browser?.close(); } catch { /* browser already closed */ }
  if (server.pid) {
    try { process.kill(-server.pid, 'SIGTERM'); } catch { server.kill(); }
  }
}
