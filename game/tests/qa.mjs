/**
 * Fresh Forecast browser QA.
 * Usage: node tests/qa.mjs [baseUrl]
 * Requires playwright-core (PLAYWRIGHT_CORE_PATH env or installed package)
 * and a Chromium binary (CHROME_PATH env, default /opt/meta-chromium/chrome).
 */
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { readFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
let pw;
try {
  pw = require(process.env.PLAYWRIGHT_CORE_PATH || 'playwright-core');
} catch (e) {
  console.error('playwright-core not found. Set PLAYWRIGHT_CORE_PATH or npm i -D playwright-core');
  process.exit(2);
}
const BASE = process.argv[2] || 'http://localhost:8765/game/index.html';
const here = path.dirname(fileURLToPath(import.meta.url));
const shots = path.join(here, '..', 'screenshots');
mkdirSync(shots, { recursive: true });

const args = ['--no-sandbox', '--disable-gpu', '--hide-scrollbars',
  '--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessSendPreflights',
  '--allow-insecure-localhost'];
const policyPath = '/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt';
try {
  const policy = readFileSync(policyPath);
  args.push(`--hatch-webgl-allowed-domains-file=${policyPath}`);
  args.push(`--hatch-webgl-allowed-domains-sha256=${createHash('sha256').update(policy).digest('hex')}`);
} catch { /* not a Hatch VM */ }

const browser = await pw.chromium.launch({
  executablePath: process.env.CHROME_PATH || '/opt/meta-chromium/chrome',
  headless: true, args
});
const errors = [];
const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
}

async function newPage(viewport) {
  const page = await browser.newPage({ viewport });
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  return page;
}
async function shot(page, name) {
  await page.screenshot({ path: path.join(shots, name) });
  console.log('shot', name);
}
async function overflow(page) {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

/* ---------- desktop full playthrough ---------- */
const page = await newPage({ width: 1440, height: 1000 });
await page.goto(BASE + (BASE.includes('?') ? '&' : '?') + 'tour=1', { waitUntil: 'networkidle' });
try {
  await page.waitForSelector('#tourSkip', { timeout: 4000 });
  await shot(page, 'desktop-onboarding.png');
  await page.click('#tourSkip');
  check('onboarding tour skippable', true);
} catch { check('onboarding tour skippable', false, 'tour did not appear'); }
check('landing renders', await page.locator('text=Play Recruiter Mode').count() > 0);
check('unofficial disclaimer visible', await page.locator('text=unofficial portfolio concept').count() > 0);
await shot(page, 'desktop-landing.png');

await page.click('#playRecruiter');
const correctAnswers = [1, 1, 0];
for (let day = 1; day <= 3; day++) {
  await page.waitForSelector('#toForecast');
  check(`day ${day} briefing`, await page.locator('text=Morning briefing').count() > 0);
  if (day === 1) await shot(page, 'desktop-briefing.png');
  // flagship security incidents: timed, must resolve before Forecast unlocks
  check(`day ${day} security alert present`, await page.locator('.sec-choice').count() === 3);
  if (day === 1) await shot(page, 'desktop-security-incident.png');
  let guard = 0;
  while (await page.locator('.sec-choice').count() && guard++ < 5) {
    await page.locator('.sec-choice').first().click(); // best-practice option
    await page.waitForTimeout(250);
  }
  check(`day ${day} security incidents resolved`, await page.locator('.sec-incident.resolved').count() >= 2);
  const choice = page.locator('.incident-choice, .drift-choice').first();
  if (await choice.count()) await choice.click();
  await page.click('#toForecast');

  await page.waitForSelector('#toDecision');
  check(`day ${day} forecast lab`, await page.locator('text=Model comparison').count() > 0);
  if (day === 3) {
    await page.click('[data-feature="temp"]');       // toggle weather off
    await page.waitForSelector('#toDecision');
    await page.click('[data-feature="temp"]');       // back on
    await page.click('[data-model="movingAverage"]');
    await page.click('[data-model="regression"]');
    await shot(page, 'desktop-forecast.png');
  }
  await page.click('#toDecision');

  await page.waitForSelector('#openStore');
  check(`day ${day} decision board`, await page.locator('.dec-card').count() === 12);
  if (day === 1) { await page.click('[data-coupon="1"]'); await shot(page, 'desktop-decision.png'); }
  await page.click('#openStore');

  await page.waitForSelector('#storeCanvas');
  await page.waitForTimeout(2600);
  check(`day ${day} live store`, await page.locator('#hudRevenue').count() > 0);
  if (day === 1) await shot(page, 'desktop-store.png');
  await page.click('#actCheckout');
  await page.click('#actRestock');
  await page.click('#actFlash');
  await page.click('[data-speed="2.5"]');
  await page.waitForTimeout(1200);
  await page.click('#skipStore');

  await page.waitForSelector('#toBoardroom');
  check(`day ${day} dashboard`, await page.locator('text=Executive').count() > 0);
  if (day === 3) await shot(page, 'desktop-dashboard.png');
  await page.click('#toBoardroom');

  await page.waitForSelector('.board-choice');
  if (day === 3) await shot(page, 'desktop-boardroom.png');
  await page.click(`[data-answer="${correctAnswers[day - 1]}"]`);
  await page.click('#boardNext');
}
await page.waitForSelector('.final-grade');
const grade = (await page.locator('.final-grade').textContent()).trim();
check('final evaluation reached', /^[SABCD]$/.test(grade), 'grade ' + grade);
check('security score in final breakdown', await page.locator('text=Security incidents (15%').count() > 0);
const secScore = await page.evaluate(() => window.__FF_QA__.securitySummary());
check('all 7 pilot incidents resolved', secScore.resolved === 7 && secScore.score >= 90, JSON.stringify(secScore));
const auditOk = await page.evaluate(() => {
  const chain = window.__FF_QA__.auditLog();
  return chain.length > 5;
});
check('audit chain recorded events', auditOk);
await shot(page, 'desktop-final.png');
check('desktop no horizontal overflow', (await overflow(page)) <= 1);

/* ---------- how + data room ---------- */
await page.goto(BASE + '?screen=how', { waitUntil: 'networkidle' });
check('how it works + competency map', await page.locator('text=Competency map').count() > 0);
await page.goto(BASE + '?screen=dataroom', { waitUntil: 'networkidle' });
check('data room architecture', await page.locator('text=Implemented vs simulated').count() > 0);
await shot(page, 'desktop-dataroom.png');
await page.goto(BASE + '?screen=help', { waitUntil: 'networkidle' });
check('help guide searchable', await page.locator('#helpSearch').count() > 0);
await page.fill('#helpSearch', 'MAPE');
await page.waitForTimeout(300);
check('help search filters', (await page.locator('.help-topic').count()) >= 1);
await page.fill('#helpSearch', '');
await shot(page, 'desktop-help.png');
await page.click('.fab-help');
await page.waitForTimeout(300);
check('context help opens', await page.locator('.modal-card').count() > 0);
await page.click('#modalClose');
await page.goto(BASE + '?screen=ops', { waitUntil: 'networkidle' });
check('ops service map', await page.locator('text=Data flow').count() > 0);
await page.click('#opsRefresh');
await page.waitForTimeout(4500);
const logRows = await page.locator('#opsLogBody tr').count();
check('ops log has live API entries', logRows > 1, logRows + ' rows');
await page.click('[data-own-api="forecast"]');
await page.waitForTimeout(900);
check('own API explorer responds', (await page.locator('#own-forecast').textContent()).includes('forecast'));
await page.evaluate(() => window.scrollTo(0, 0));
await page.waitForTimeout(400);
await shot(page, 'desktop-observability.png');
await page.click('#opsIncident');
await page.click('[data-ext-api="weather"]');
await page.waitForTimeout(3500);
const incidentText = await page.locator('#ext-weather').textContent();
check('incident fallback keeps UI alive', /fallback|°C/.test(incidentText), incidentText.slice(0, 90));
await shot(page, 'desktop-observability-incident.png');

/* ---------- security center ---------- */
await page.goto(BASE + '?screen=security&day=2', { waitUntil: 'networkidle' });
check('security center posture', await page.locator('text=Posture by area').count() > 0);
check('security SIEM simulated label', await page.locator('text=Simulated SOC').count() > 0);
check('security STRIDE table', await page.locator('text=STRIDE threat model').count() > 0);
check('security no live SOC claim', await page.locator('text=no live SOC, SIEM or WAF').count() > 0);
await page.evaluate(() => window.scrollTo(0, 0));
await page.waitForTimeout(300);
await shot(page, 'desktop-security.png');
await page.click('[data-drill="data-exfiltration"]');
await page.waitForTimeout(400);
check('incident drill starts with timer', await page.locator('#secTimerText').count() > 0);
await shot(page, 'desktop-security-drill.png');
await page.locator('.sec-choice').first().click();
await page.waitForTimeout(400);
check('drill resolved with explanation', await page.locator('.sec-incident.resolved').count() > 0);
await page.click('#auditVerify');
await page.waitForTimeout(200);
check('audit integrity verify in UI', (await page.locator('#auditResult').textContent()).includes('Chain intact'));
await page.click('#injTest');
await page.waitForTimeout(200);
check('injection guardrail tester blocks', (await page.locator('#injResult').textContent()).includes('Blocked'));
check('desktop security no overflow', (await overflow(page)) <= 1);


/* ---------- intelligence core ---------- */
await page.goto(BASE + '?screen=intelligence&day=3', { waitUntil: 'networkidle' });
check('intelligence ensemble card', await page.locator('text=Ensemble forecast (implemented)').count() > 0);
check('intelligence pareto optimiser', await page.locator('text=Pareto optimiser').count() > 0);
check('intelligence calibrated stockout', await page.locator('text=Stockout risk (calibrated)').count() > 0);
check('intelligence segments', await page.locator('text=Customer segments (k-means++)').count() > 0);
check('intelligence replay proof', await page.locator('text=Deterministic agent core').count() > 0);
check('intelligence honesty label', await page.locator('text=no live LLM').count() > 0);
await shot(page, 'desktop-intelligence.png');
check('desktop intelligence no overflow', (await overflow(page)) <= 1);
await page.goto(BASE + '?screen=forecast&day=3', { waitUntil: 'networkidle' });
check('forecast lab ensemble card', await page.locator('text=Ensemble forecast (implemented)').count() > 0);
await shot(page, 'desktop-forecast-ensemble.png');
await page.goto(BASE + '?screen=store&day=1', { waitUntil: 'networkidle' });
await page.waitForTimeout(2500);
const fpsText = await page.locator('#fpsChip').textContent().catch(() => '');
check('store FPS meter adaptive', /FPS [0-9]/.test(fpsText || ''), fpsText || 'missing');
await shot(page, 'desktop-store-fps.png');

/* ---------- mobile ---------- */
const mob = await newPage({ width: 390, height: 844 });
await mob.goto(BASE, { waitUntil: 'networkidle' });
await shot(mob, 'mobile-landing.png');
check('mobile landing no overflow', (await overflow(mob)) <= 1, 'overflow ' + await overflow(mob));
await mob.goto(BASE + '?screen=store&day=1', { waitUntil: 'networkidle' });
await mob.waitForTimeout(2200);
await shot(mob, 'mobile-store.png');
check('mobile store no overflow', (await overflow(mob)) <= 1, 'overflow ' + await overflow(mob));
await mob.goto(BASE + '?screen=dashboard&day=3', { waitUntil: 'networkidle' });
await shot(mob, 'mobile-dashboard.png');
check('mobile dashboard no overflow', (await overflow(mob)) <= 1, 'overflow ' + await overflow(mob));
await mob.goto(BASE + '?screen=forecast&day=2', { waitUntil: 'networkidle' });
await shot(mob, 'mobile-forecast.png');
check('mobile forecast no overflow', (await overflow(mob)) <= 1, 'overflow ' + await overflow(mob));
for (const scr of ['briefing&day=2', 'decision&day=1', 'boardroom&day=3', 'final', 'how', 'dataroom', 'ops', 'help', 'security&day=1', 'intelligence&day=2']) {
  const name = scr.split('&')[0];
  await mob.goto(BASE + '?screen=' + scr, { waitUntil: 'networkidle' });
  await mob.waitForTimeout(900);
  await shot(mob, 'mobile-' + name + '.png');
  check('mobile ' + name + ' no overflow', (await overflow(mob)) <= 1, 'overflow ' + await overflow(mob));
}

await mob.goto(BASE + '?screen=briefing&day=1', { waitUntil: 'networkidle' });
await mob.waitForTimeout(600);
await mob.evaluate(() => { const el = document.querySelector('.sec-incident'); if (el) el.scrollIntoView(); });
await mob.waitForTimeout(300);
await shot(mob, 'mobile-security-incident.png');
check('mobile security incident no overflow', (await overflow(mob)) <= 1);

const realErrors = errors.filter(e => !/ERR_TUNNEL_CONNECTION_FAILED|ERR_BLOCKED_BY_LOCAL_NETWORK/.test(e));
if (errors.length !== realErrors.length) console.log('NOTE external-API network errors in this sandbox (proxy):', errors.length - realErrors.length);
check('no console/page errors (excl. sandbox proxy)', realErrors.length === 0, realErrors.slice(0, 5).join(' | '));
await browser.close();
const failed = results.filter(r => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
