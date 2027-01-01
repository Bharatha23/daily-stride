// End-to-end checks against the built app. Run: npm run build && npm run test:e2e
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');

const server = spawn('npx', ['vite', 'preview', '--port', '4173', '--strictPort'], { stdio: 'ignore', detached: true });
const url = 'http://localhost:4173/';
for (let i = 0; i < 50; i++) { try { await fetch(url); break; } catch { await new Promise(r => setTimeout(r, 200)); } }
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stride-'));
const shots = process.env.SHOTS || dir;
let failed = 0, errors = [];
const check = (name, ok, extra = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${extra}`); if (!ok) failed++; };
const phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, permissions: ['geolocation'], geolocation: { latitude: 12.9, longitude: 77.6, accuracy: 5 }, acceptDownloads: true };
const open = async opts => { const c = await chromium.launchPersistentContext(dir, opts); const p = c.pages()[0] ?? await c.newPage(); p.on('pageerror', e => errors.push(e.message)); p.on('console', m => m.type() === 'error' && errors.push(m.text())); p.setDefaultTimeout(6000); return [c, p]; };
const go = async (p, h) => { await p.goto(url + '#/' + h); await p.locator('main h1').first().waitFor(); };
const noOverflow = async p => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
const btn = (p, name) => p.getByRole('button', { name, exact: true });

let [ctx, page] = await open(phone);
try {
  await go(page, 'home');
  check('starts empty with no score', (await page.getByTestId('score').innerText()) === '–');

  // daily entry and score
  await go(page, 'daily');
  const fill = async (label, v) => { const i = page.getByLabel(label, { exact: true }).first(); await i.fill(v); await i.press('Enter'); };
  await fill('Study', '2.5'); await fill('Chess', '45m'); await fill('Reading books', '1:30'); await fill('Sleep', '7'); await fill('Hydration', '2.5'); await fill('Phone screen time', '4');
  await btn(page, 'Gym: No').click(); await btn(page, 'Daily review: Yes').click();
  const first = +(await page.getByTestId('day-score').innerText());
  // daily: eight goals share 100 points, work untracked. habit: no positive habits yet, so 100 minus the 6 point penalty
  const daily = Math.round(100 / 8 * (2.5 / 3 + 0.75 + 0.75 + 0.875 + 2.5 / 3 + 1));
  check('daily performance score', (await page.getByTestId('day-daily').innerText()) === String(daily), `${daily}`);
  check('habit score takes the penalty', (await page.getByTestId('day-habit').innerText()) === '94');
  check('overall combines the two', first === Math.round((daily * 50 + 94 * 30) / 80), `got ${first}`);
  check('penalty explained', await page.getByText('Over by 1h, −6 points').isVisible());
  await page.getByLabel('Main win').fill('Finished chapter'); await page.getByLabel('Problem').fill('Phone'); await page.getByLabel('Tomorrow priority').fill('Gym'); await page.getByLabel('Problem').click();

  // change a target after recording a past day
  await btn(page, 'Previous').click(); await btn(page, 'Add a record for this day').click(); await fill('Study', '3');
  const past = await page.getByTestId('day-score').innerText();
  await go(page, 'habits'); await btn(page, 'Daily goals').click();
  await page.locator('section.habit', { hasText: 'Study' }).getByRole('button', { name: 'Edit' }).click();
  await page.getByLabel('Daily target').fill('6'); await btn(page, 'Save').click();
  await go(page, 'daily'); await btn(page, 'Previous').click();
  check('past day keeps its old target', (await page.getByTestId('day-score').innerText()) === past && await page.getByText('Target 3h').first().isVisible());
  await btn(page, 'Next').click();
  check('today uses the new target', await page.getByText('Target 6h').isVisible());

  // habits: create, mark, edit, archive, delete
  await go(page, 'habits'); await btn(page, 'Habits').click(); await btn(page, 'Add new').click();
  await page.getByLabel('Name').fill('Meditation'); await btn(page, 'Save').click();
  const med = page.locator('section.habit', { hasText: 'Meditation' });
  await med.getByRole('button', { name: 'Done' }).click();
  check('habit created and streak counted', (await med.innerText()).includes('Current streak 1'));
  await med.getByRole('button', { name: 'Edit' }).click(); await page.getByLabel('Name').fill('Meditate'); await btn(page, 'Save').click();
  check('habit edited', await page.getByText('Meditate', { exact: true }).isVisible());
  await btn(page, 'Add new').click(); await page.getByLabel('Name').fill('Temp'); await btn(page, 'Save').click();
  const temp = page.locator('section.habit', { hasText: 'Temp' });
  await temp.getByRole('button', { name: 'Archive' }).click(); await btn(page, 'Archived').click();
  await temp.getByRole('button', { name: 'Delete' }).click(); await temp.getByRole('button', { name: 'Confirm delete' }).click();
  check('habit archived then deleted', (await page.getByText('Temp', { exact: true }).count()) === 0);

  // manual runs
  await go(page, 'run/add');
  await page.getByLabel('Distance (km)').fill('5'); await page.getByLabel('Minutes').fill('35');
  check('pace and speed', await page.getByText('Average pace 7:00/km, average speed 8.6 km/h').isVisible());
  await btn(page, 'Save run').click();
  await btn(page, 'Add manually').click(); await page.getByLabel('Distance (km)').fill('5'); await page.getByLabel('Minutes').fill('35'); await btn(page, 'Save run').click();
  check('duplicate warned', await page.getByText('very similar run').isVisible());
  await page.getByLabel('Distance (km)').fill('3'); await page.getByLabel('Minutes').fill('21'); await btn(page, 'Save run').click();
  check('two runs saved', await page.getByRole('heading', { name: '2 runs' }).isVisible());
  await page.getByRole('checkbox').nth(0).check(); await page.getByRole('checkbox').nth(1).check();
  check('runs compared', await page.getByTestId('compare').isVisible());
  await btn(page, 'Edit').first().click(); await page.getByRole('dialog').getByLabel('Notes').fill('edited run'); await page.getByRole('dialog').getByRole('button', { name: 'Save run' }).click();
  await page.getByLabel('Search notes').fill('edited');
  check('run edited and searchable', await page.getByRole('heading', { name: '1 runs' }).isVisible());

  // GPS with a simulated walk
  await go(page, 'run/gps'); await btn(page, 'Start').click();
  const move = async (from, n) => { for (let i = from; i < from + n; i++) { await ctx.setGeolocation({ latitude: 12.9 + i * 0.0002, longitude: 77.6, accuracy: 5 }); await page.waitForTimeout(2600); } };
  await move(0, 5);
  const d1 = +(await page.getByTestId('gps-dist').innerText());
  check('GPS distance increases', d1 > 0.05 && d1 < 0.12, `${d1} km`);
  await btn(page, 'Pause').click(); await move(5, 1);
  check('no distance while paused', +(await page.getByTestId('gps-dist').innerText()) === d1);
  await btn(page, 'Resume').click(); await move(6, 4);
  await btn(page, 'Stop and save').click();
  await page.getByLabel('Search notes').waitFor();
  check('GPS run saved in the same history', await page.getByRole('heading', { name: '3 runs' }).isVisible());
  await btn(page, 'Route').click();
  check('route drawn', (await page.getByRole('dialog').locator('polyline').count()) === 1);
  await btn(page, 'Close').click();

  // running goal, plan, milestones
  await go(page, 'goals'); await btn(page, 'New goal').click();
  await page.getByLabel('Target distance (km)').fill('5'); await page.getByLabel('Target time').fill('30:00'); await btn(page, 'Save goal').click();
  check('goal current vs target', await page.getByText('Current estimate', { exact: true }).isVisible());
  const sessions = await page.locator('li.session').count();
  check('training plan generated', sessions >= 5, `${sessions} shown`);
  check('milestones marked', (await page.locator('.milestones li.done').count()) >= 3);
  await page.locator('li.session').first().getByRole('button', { name: 'Skip' }).click();
  check('session can be skipped', await page.locator('li.session.skipped').count() === 1);
  await btn(page, 'Update from my runs').click();
  check('update keeps the skipped session', await page.locator('li.session.skipped').count() === 1);
  await page.screenshot({ path: path.join(shots, 'goals-phone.png') });

  await go(page, 'home');
  const dailyBefore = await page.getByTestId('daily-score').innerText();
  check('running has its own score', (await page.getByTestId('run-score').innerText()) !== '–' && dailyBefore === String(await page.getByTestId('daily-score').innerText()));
  await page.screenshot({ path: path.join(shots, 'home-scores.png'), fullPage: true });

  for (const h of ['home', 'goals']) {
    await go(page, h);
    for (const m of ['Weekly', 'Monthly', 'Daily']) await btn(page, m).first().click();
    await btn(page, 'Monthly').first().click();
    check(`${h} graphs show one slot per day of the month`, (await page.locator('.chart').first().locator('svg g[class], svg g:has(> rect > title)').count()) === 31);
  }

  // calendar, analytics, settings
  await go(page, 'calendar'); check('calendar shows reflection', await page.getByText('Main win: Finished chapter').isVisible());
  await go(page, 'progress');
  for (const m of ['Daily', 'Weekly', 'Monthly']) { await btn(page, m).click(); check(`${m} graph drawn`, (await page.locator('.chart svg').count()) === 1); }
  await btn(page, 'Running').click(); await page.getByLabel('Measure').selectOption('pace');
  check('running pace graph', (await page.locator('.chart circle').count()) >= 1);
  for (const h of ['home', 'habits', 'daily', 'run', 'goals', 'calendar', 'progress', 'settings']) {
    await go(page, h); check(`phone layout fits: ${h}`, await noOverflow(page));
    await page.screenshot({ path: path.join(shots, `${h}-phone.png`) });
  }
  await btn(page, 'More').click(); await page.getByRole('dialog').getByRole('link', { name: 'Calendar' }).click();
  check('More menu navigates', page.url().endsWith('#/calendar'));

  await go(page, 'settings');
  const [dl] = await Promise.all([page.waitForEvent('download'), btn(page, 'Export backup (JSON)').click()]);
  const file = path.join(dir, 'backup.json'); await dl.saveAs(file);
  const json = JSON.parse(fs.readFileSync(file, 'utf8'));
  check('backup holds everything', json.runs.length === 3 && json.goals.length === 1 && json.days.length === 2);
  for (const name of ['Daily sheet CSV', 'Runs CSV']) { const [d] = await Promise.all([page.waitForEvent('download'), btn(page, name).click()]); check(name, d.suggestedFilename().endsWith('.csv')); }

  // persistence across a full browser restart, then offline
  await go(page, 'home'); const score = await page.getByTestId('score').innerText();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await ctx.close(); [ctx, page] = await open(phone);
  await go(page, 'home');
  check('data survives browser restart', (await page.getByTestId('score').innerText()) === score && score !== '–');
  await ctx.setOffline(true); await page.reload(); await page.locator('main h1').first().waitFor();
  check('opens offline', (await page.getByTestId('score').innerText()) === score);
  await go(page, 'run/add'); await page.getByLabel('Distance (km)').fill('2'); await page.getByLabel('Minutes').fill('15'); await btn(page, 'Save run').click();
  check('records a run offline', await page.getByRole('heading', { name: '4 runs' }).isVisible());
  await ctx.setOffline(false);

  // a change followed at once by a reload must not be lost
  await go(page, 'home'); await go(page, 'run/add'); await page.getByLabel('Distance (km)').fill('1'); await page.getByLabel('Minutes').fill('9'); await btn(page, 'Save run').click();
  await page.getByText('1 km in 9:00').waitFor(); await page.reload(); await go(page, 'home'); await go(page, 'run');
  await page.getByRole('heading', { name: /runs/ }).waitFor();
  check('run survives an immediate reload', await page.getByRole('heading', { name: '5 runs' }).isVisible());

  // delete all, then restore
  await go(page, 'settings'); await btn(page, 'Delete all my data').click(); await btn(page, 'Confirm delete all my data').click();
  await go(page, 'run'); check('data deleted', await page.getByRole('heading', { name: '0 runs' }).isVisible());
  await go(page, 'settings'); await page.getByLabel('Restore or import a backup file').setInputFiles(file);
  await btn(page, 'Replace everything').click(); await btn(page, 'Confirm replace everything').click();
  await go(page, 'run'); check('backup restored', await page.getByRole('heading', { name: '3 runs' }).isVisible());
  await ctx.close();

  // the file made from the earlier trackers imports cleanly
  if (fs.existsSync('deliver/my-existing-data.json')) {
    const fresh = await chromium.launch(), p = await fresh.newPage();
    p.on('pageerror', e => errors.push(e.message));
    await p.goto(url + '#/settings'); await p.getByLabel('Restore or import a backup file').setInputFiles('deliver/my-existing-data.json');
    await p.getByRole('button', { name: 'Merge with my data' }).click(); await p.getByText('Import finished.').waitFor();
    await p.goto(url + '#/run'); const run = await p.getByText('2 km in 15:32').isVisible();
    await p.goto(url + '#/goals'); const goal = await p.getByRole('heading', { name: '5 km in 20:00' }).isVisible();
    await p.goto(url + '#/habits'); const habit = await p.getByText('Drink 8 glasses of water').isVisible();
    check('existing data imports', run && goal && habit);
    await fresh.close();
  }

  // laptop
  [ctx, page] = await open({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark' });
  for (const h of ['home', 'daily', 'goals', 'progress']) { await go(page, h); check(`laptop layout fits: ${h}`, await noOverflow(page)); await page.screenshot({ path: path.join(shots, `${h}-laptop.png`) }); }
  check('sidebar on laptop', await page.locator('nav.side').isVisible());
  await go(page, 'daily'); await btn(page, 'Sheet').click();
  check('spreadsheet view', await page.getByRole('columnheader', { name: 'Tomorrow Priority' }).isVisible());
  await page.screenshot({ path: path.join(shots, 'sheet-laptop.png') });
} catch (e) { check('test run', false, e.message.slice(0, 2500)); await page.screenshot({ path: path.join(shots, 'failure.png') }).catch(() => {}); }
await ctx.close().catch(() => {});
check('no console errors', errors.length === 0, errors.slice(0, 5).join(' | '));
process.kill(-server.pid);
console.log(failed ? `${failed} FAILED` : 'ALL PASSED');
process.exit(failed ? 1 : 0);
