/* Fury Birds — end-to-end smoke test.
 *
 * Runs the real game in Chromium via Playwright and verifies the whole player
 * journey: title → level select locking → how-to → drag launch → pause/restart →
 * ability → win + stars + bonus → persistence → fail flow → mobile viewports.
 *
 * Usage:
 *   npm install
 *   npx playwright install chromium        # or set CHROME_PATH to a Chromium/Chrome binary
 *   node smoke.mjs
 */
import { chromium } from 'playwright-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

/* Level 1 clear with two birds (red + yellow). Verified by tests/solve.mjs. */
const WIN_LEVEL1 = [
  { a: 12, p: 1.0, t: null },
  { a: 18, p: 1.0, t: null }
];

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.md': 'text/markdown; charset=utf-8'
};

function startServer() {
  const server = http.createServer((req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      let rel = decodeURIComponent(url.pathname);
      if (rel === '/' || rel === '') rel = '/index.html';
      const file = path.join(ROOT, rel);
      if (!file.startsWith(ROOT)) {
        res.writeHead(403);
        res.end('forbidden');
        return;
      }
      const data = fs.readFileSync(file);
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
      res.end(data);
    } catch (err) {
      res.writeHead(404);
      res.end('not found');
    }
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, url: 'http://127.0.0.1:' + server.address().port });
    });
  });
}

let checks = 0;
let failures = 0;
function check(name, cond, extra) {
  checks++;
  if (cond) {
    console.log('  ✓ ' + name);
  } else {
    failures++;
    console.log('  ✗ FAIL ' + name + (extra !== undefined ? ' — ' + extra : ''));
  }
}

async function newPage(browser, options) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  const errors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push('console: ' + msg.text());
  });
  page.on('pageerror', (err) => errors.push('pageerror: ' + err.message));
  return { context, page, errors };
}

async function ready(page) {
  await page.waitForFunction(
    () => !!(window.__furyGame && window.__furyUI && window.Matter) && window.__furyUI.screen === 'title',
    null,
    { timeout: 10000 }
  );
  await page.waitForTimeout(150);
}

async function dragSling(page, pullDx, pullDy) {
  const box = await page.locator('#game').boundingBox();
  const pt = (x, y) => ({
    x: box.x + (x / 1440) * box.width,
    y: box.y + (y / 810) * box.height
  });
  const start = pt(200, 515);
  const end = pt(200 + pullDx, 515 + pullDy);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 6 });
  await page.waitForTimeout(70);
  const dragging = await page.evaluate(() => window.__furyGame.phase === 'dragging');
  await page.mouse.up();
  return dragging;
}

async function playShots(page, levelIndex, shots, settleTicks) {
  return await page.evaluate(
    ({ levelIndex, shots, settleTicks }) => {
      const g = window.__furyGame;
      // Always start from a freshly built world: the exact number of physics
      // ticks matters for rigid-body outcomes, and the real-time loop may have
      // advanced the world by an unpredictable amount before this runs.
      g.startLevel(levelIndex);
      // Freeze the real-time loop for the whole sequence so the settle counts
      // below (and therefore the physics outcome) are fully deterministic.
      g.paused = true;
      const settle = (n) => {
        for (let k = 0; k < n && g.phase === 'aiming'; k++) {
          g.step();
          g.update(1 / 60);
        }
      };
      settle(20);
      let tick = 0;
      for (const s of shots) {
        if (g.phase !== 'aiming') break;
        g.debugLaunch(s.a, s.p);
        let skillTick = 0;
        let done = s.t == null;
        while (g.phase === 'flying' && skillTick < 900) {
          g.step();
          g.update(1 / 60);
          skillTick++;
          if (!done && skillTick === s.t) {
            g.triggerAbility();
            done = true;
          }
        }
        settle(settleTicks == null ? 90 : settleTicks);
        tick++;
      }
      return g.debugState();
    },
    { levelIndex, shots, settleTicks: settleTicks == null ? 90 : settleTicks }
  );
}

const LAUNCH = { args: ['--no-sandbox'] };
if (process.env.CHROME_PATH) LAUNCH.executablePath = process.env.CHROME_PATH;

const { server, url } = await startServer();
const browser = await chromium.launch(LAUNCH);

try {
  /* ================================================================ */
  console.log('\n[1] Title, menus and unlocked/locked levels (fresh profile)');
  /* ================================================================ */
  const desktop = await newPage(browser, { viewport: { width: 1440, height: 900 } });
  const page = desktop.page;
  page.setDefaultTimeout(8000);
  await page.goto(url + '/index.html', { waitUntil: 'networkidle' });
  await ready(page);

  check('title screen is visible', await page.locator('#screen-title').isVisible());
  check('HUD is hidden on title', !(await page.locator('#hud').isVisible()));
  check('title star counter starts at 0 / 24', (await page.locator('#title-stars').textContent()).trim() === '0 / 24');
  check('canvas is 16:9 within the frame', await page.evaluate(() => {
    const r = document.querySelector('#frame').getBoundingClientRect();
    return Math.abs(r.width / r.height - 16 / 9) < 0.001;
  }));

  await page.click('#btn-levels');
  await page.waitForTimeout(250);
  check('level select opens', await page.evaluate(() => window.__furyUI.screen === 'levels'));
  check('8 level cards rendered', (await page.locator('.level-card').count()) === 8);
  check('only level 1 unlocked on fresh profile', (await page.locator('.level-card:not(.locked)').count()) === 1);
  await page.locator('.level-card').nth(1).click({ force: true });
  await page.waitForTimeout(150);
  check('locked level cannot be opened', await page.evaluate(() => window.__furyUI.screen === 'levels' && window.__furyGame.phase === 'menu'));
  await page.click('#btn-levels-back');
  await page.waitForTimeout(150);

  await page.click('#btn-howto');
  await page.waitForTimeout(200);
  check('how-to screen opens', await page.evaluate(() => window.__furyUI.screen === 'howto'));
  check('how-to lists all five birds', (await page.locator('#bird-guide .bird-card').count()) === 5);
  await page.click('#btn-howto-back');
  await page.waitForTimeout(150);
  check('how-to back returns to title', await page.evaluate(() => window.__furyUI.screen === 'title'));

  /* ================================================================ */
  console.log('\n[2] Start level 1 with a real pointer drag, then restart');
  /* ================================================================ */
  await page.click('#btn-play');
  await page.waitForTimeout(350);
  check('play button starts level 1', await page.evaluate(() => window.__furyGame.levelIndex === 0 && window.__furyGame.phase === 'aiming'));
  check('HUD becomes visible', await page.locator('#hud').isVisible());
  check('HUD shows level name', (await page.locator('#hud-level-name').textContent()).includes('첫 번째 둥지'));
  check('HUD shows 3 bird icons', (await page.locator('#hud-birds svg').count()) === 3);
  check('HUD restart/pause buttons have icons', await page.evaluate(() => {
    return document.querySelector('#btn-hud-restart svg') !== null && document.querySelector('#btn-hud-pause svg') !== null;
  }));

  const dragging = await dragSling(page, -70, 33);
  check('pointer down on the bird starts dragging', dragging);
  check('release launches the bird', await page.evaluate(() => window.__furyGame.phase === 'flying' && window.__furyGame.currentBird && Math.hypot(window.__furyGame.currentBird.velocity.x, window.__furyGame.currentBird.velocity.y) > 2));
  await page.waitForTimeout(450);
  check('camera stays fixed while the bird is flying', await page.evaluate(() => window.__furyGame.camera.x === 0));
  await page.waitForFunction(() => {
    const p = window.__furyGame.phase;
    return p === 'aiming' || p === 'won' || p === 'lost';
  }, null, { timeout: 9000 });
  check('turn completes and a next bird loads (or level ends)', await page.evaluate(() => {
    const g = window.__furyGame;
    return g.currentBirdIndex >= 1 || g.phase === 'won' || g.phase === 'lost';
  }));
  check('camera stays fixed when lining up the next bird', await page.evaluate(() => window.__furyGame.camera.x === 0));
  check('previous-shot trajectory dots are not retained', await page.evaluate(() => {
    const g = window.__furyGame;
    return g.prevTrail === undefined && g.currentTrail === undefined;
  }));

  await page.keyboard.press('KeyR');
  await page.waitForTimeout(300);
  check('R restarts the current level', await page.evaluate(() => {
    const g = window.__furyGame;
    return g.phase === 'aiming' && g.score === 0 && g.currentBirdIndex === 0 && g.stats.shots === 0 && g.levelIndex === 0;
  }));

  /* ================================================================ */
  console.log('\n[3] Yellow bird ability via Space key');
  /* ================================================================ */
  await page.evaluate(() => window.__furyGame.startLevel(1));
  await page.waitForTimeout(250);
  check('level 2 starts on yellow bird', await page.evaluate(() => window.__furyGame.currentBird && window.__furyGame.currentBird.game.type === 'yellow'));
  await dragSling(page, -100, 50);
  await page.waitForFunction(() => window.__furyGame.phase === 'flying', null, { timeout: 2000 });
  await page.waitForTimeout(220);
  const speedBefore = await page.evaluate(() => {
    const b = window.__furyGame.currentBird;
    return Math.hypot(b.velocity.x, b.velocity.y);
  });
  await page.keyboard.press('Space');
  await page.waitForTimeout(60);
  const ability = await page.evaluate(() => {
    const g = window.__furyGame;
    const b = g.currentBird;
    return {
      used: b ? b.game.abilityUsed : false,
      speed: b ? Math.hypot(b.velocity.x, b.velocity.y) : 0,
      phase: g.phase
    };
  });
  check('Space triggers the bird ability once', ability.used === true, JSON.stringify(ability));
  check('boost increases flight speed', ability.speed > speedBefore, speedBefore.toFixed(2) + ' → ' + ability.speed.toFixed(2));
  check('camera stays fixed during boosted flight', await page.evaluate(() => window.__furyGame.camera.x === 0));
  await page.waitForFunction(() => {
    const p = window.__furyGame.phase;
    return p !== 'flying';
  }, null, { timeout: 9000 });

  /* ================================================================ */
  console.log('\n[4] Winning level 1, result screen and unlock');
  /* ================================================================ */
  await page.evaluate(() => window.__furyGame.startLevel(0));
  await page.waitForTimeout(150);
  const winState = await playShots(page, 0, WIN_LEVEL1, 90);
  check('winning sequence clears level 1', winState.phase === 'won' && winState.pigsAlive === 0, JSON.stringify(winState));
  await page.waitForFunction(() => window.__furyUI.screen === 'result', null, { timeout: 5000 });
  check('result overlay shows clear title', (await page.locator('#result-title').textContent()).trim() === '레벨 클리어!');
  check('result shows score', /^[\d,]+$/.test((await page.locator('#result-score').textContent()).trim()));
  const starCount = await page.locator('#result-stars .rstar.earned').count();
  const savedLevel1 = await page.evaluate(() => window.FB.Storage.getLevel(1));
  check('stars awarded match saved progress', starCount === savedLevel1.stars && starCount >= 1, 'stars=' + starCount + ' saved=' + JSON.stringify(savedLevel1));
  check('level 2 is now unlocked', await page.evaluate(() => window.FB.Storage.isUnlocked(1)));
  check('primary button offers the next level', (await page.locator('#btn-result-primary').textContent()).trim() === '다음 레벨');

  await page.click('#btn-result-primary');
  await page.waitForTimeout(350);
  check('next-level button opens level 2', await page.evaluate(() => window.__furyGame.levelIndex === 1 && window.__furyGame.phase === 'aiming' && window.__furyUI.screen === null));

  /* ================================================================ */
  console.log('\n[5] Pause, restart and level select from pause');
  /* ================================================================ */
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  check('Escape opens pause overlay', await page.evaluate(() => window.__furyUI.screen === 'pause' && window.__furyGame.paused === true));
  const tickA = await page.evaluate(() => window.__furyGame.tick);
  await page.waitForTimeout(350);
  const tickB = await page.evaluate(() => window.__furyGame.tick);
  check('simulation is frozen while paused', tickA === tickB, tickA + ' vs ' + tickB);
  await page.click('#btn-resume');
  await page.waitForTimeout(250);
  const tickC = await page.evaluate(() => window.__furyGame.tick);
  check('resume hides pause and simulation continues', await page.evaluate(() => window.__furyUI.screen === null && !window.__furyGame.paused) && tickC > tickB);

  await page.click('#btn-hud-pause');
  await page.waitForTimeout(150);
  await page.click('#btn-pause-restart');
  await page.waitForTimeout(300);
  check('restart from pause resets the level', await page.evaluate(() => {
    const g = window.__furyGame;
    return g.levelIndex === 1 && g.phase === 'aiming' && g.score === 0 && g.currentBirdIndex === 0 && window.__furyUI.screen === null;
  }));

  await page.click('#btn-hud-pause');
  await page.waitForTimeout(150);
  await page.click('#btn-pause-levels');
  await page.waitForTimeout(250);
  check('level select from pause shows 2 unlocked levels', (await page.locator('.level-card:not(.locked)').count()) === 2);
  check('level 1 card shows earned stars', (await page.locator('.level-card').first().locator('.level-stars .on').count()) === starCount);

  await page.locator('.level-card').first().click();
  await page.waitForTimeout(300);
  check('level card starts the level', await page.evaluate(() => window.__furyGame.levelIndex === 0 && window.__furyGame.phase === 'aiming'));

  /* ================================================================ */
  console.log('\n[6] Sound toggle + persistence across reload');
  /* ================================================================ */
  await page.click('#btn-hud-sound');
  await page.waitForTimeout(120);
  check('HUD sound button mutes audio', await page.evaluate(() => window.FB.Audio.isEnabled() === false && window.FB.Storage.getSound() === false));
  check('mute state stored', await page.evaluate(() => JSON.parse(localStorage.getItem('fury-birds-save-v1')).sound === false));

  await page.reload({ waitUntil: 'networkidle' });
  await ready(page);
  check('progress survives reload', await page.evaluate(() => window.FB.Storage.getLevel(1).stars >= 1) && (await page.locator('#title-stars').textContent()).trim() !== '0 / 24');
  check('sound preference survives reload', await page.evaluate(() => window.FB.Audio.isEnabled() === false && window.__furyUI.el.btnTitleSound.textContent.includes('꺼짐')));
  await page.click('#btn-title-sound');
  await page.waitForTimeout(120);
  check('title sound button unmutes again', await page.evaluate(() => window.FB.Audio.isEnabled() === true));
  await page.click('#btn-title-sound'); // restore muted=false? toggles to false; toggle back once more
  await page.click('#btn-title-sound');
  await page.waitForTimeout(100);

  await page.click('#btn-levels');
  await page.waitForTimeout(250);
  check('reload keeps level 2 unlocked in level select', (await page.locator('.level-card:not(.locked)').count()) === 2);
  await page.click('#btn-levels-back');
  await page.waitForTimeout(150);

  /* ================================================================ */
  console.log('\n[7] Failing a level shows retry flow');
  /* ================================================================ */
  await page.click('#btn-play');
  await page.waitForTimeout(250);
  // With level 1 cleared, the play button continues with level 2; go back to level 1 directly.
  const missState = await playShots(page, 0, [
    { a: 5, p: 0.3, t: null },
    { a: 5, p: 0.3, t: null },
    { a: 5, p: 0.3, t: null }
  ], 60);
  check('three misses run out of birds', missState.phase === 'lost', JSON.stringify(missState));
  await page.waitForFunction(() => window.__furyUI.screen === 'result', null, { timeout: 4000 });
  check('fail overlay shows retry title', (await page.locator('#result-title').textContent()).trim() === '아쉬워요!');
  check('fail primary button retries', (await page.locator('#btn-result-primary').textContent()).trim() === '다시 도전');
  await page.click('#btn-result-primary');
  await page.waitForTimeout(300);
  check('retry restarts the same level', await page.evaluate(() => window.__furyGame.levelIndex === 0 && window.__furyGame.phase === 'aiming' && window.__furyGame.score === 0));

  check('desktop: no console or page errors', desktop.errors.length === 0, desktop.errors.join(' | '));
  await desktop.context.close();

  /* ================================================================ */
  console.log('\n[8] Mobile landscape and portrait');
  /* ================================================================ */
  const mobile = await newPage(browser, {
    viewport: { width: 844, height: 390 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true
  });
  mobile.page.setDefaultTimeout(8000);
  await mobile.page.goto(url + '/index.html', { waitUntil: 'networkidle' });
  await ready(mobile.page);
  const frameBox = await mobile.page.locator('#frame').boundingBox();
  check('mobile landscape: 16:9 frame fits the viewport', Math.abs(frameBox.width / frameBox.height - 16 / 9) < 0.01 && frameBox.height <= 390.5 && frameBox.width <= 844.5, JSON.stringify(frameBox));
  check('mobile landscape: title menu button is on screen', await mobile.page.evaluate(() => {
    const r = document.querySelector('#btn-play').getBoundingClientRect();
    return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight;
  }));
  check('mobile landscape: no page scroll overflow', await mobile.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight));
  await mobile.page.locator('#btn-play').tap();
  await mobile.page.waitForTimeout(350);
  check('mobile landscape: tapping play starts the game', await mobile.page.evaluate(() => window.__furyGame.phase === 'aiming' && window.__furyUI.screen === null));
  await mobile.page.locator('#btn-hud-pause').tap();
  await mobile.page.waitForTimeout(200);
  check('mobile landscape: pause works with touch', await mobile.page.evaluate(() => window.__furyUI.screen === 'pause'));
  check('mobile landscape: no console or page errors', mobile.errors.length === 0, mobile.errors.join(' | '));
  await mobile.context.close();

  const portrait = await newPage(browser, {
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true
  });
  portrait.page.setDefaultTimeout(8000);
  await portrait.page.goto(url + '/index.html', { waitUntil: 'networkidle' });
  await ready(portrait.page);
  check('portrait phone: rotate hint is displayed', await portrait.page.locator('#rotate-hint').isVisible());
  check('portrait phone: no console or page errors', portrait.errors.length === 0, portrait.errors.join(' | '));
  await portrait.context.close();
} finally {
  await browser.close();
  server.close();
}

console.log('\n' + (failures ? '✗ ' : '✓ ') + checks + ' checks, ' + failures + ' failure(s).');
process.exit(failures ? 1 : 0);
