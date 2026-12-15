/* Fury Birds — automated solvability check.
 *
 * Uses the game's own debug hooks (debugLaunch / triggerAbility / step) inside
 * Chromium to beam-search a winning shot sequence for every level. The physics
 * are fully deterministic, so a sequence that wins here also wins in the UI.
 *
 * Each shot is { a: angle in degrees, p: power 0..1, t: ability tick or null }.
 * Between shots the world is allowed to settle (90 ticks) just like a player
 * lining up the next shot, which keeps the found solutions robust to timing.
 *
 * Usage:
 *   npm install
 *   npx playwright install chromium        # or set CHROME_PATH to a Chromium/Chrome binary
 *   node solve.mjs
 */
import { chromium } from 'playwright-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8'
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

const LAUNCH = { args: ['--no-sandbox'] };
if (process.env.CHROME_PATH) LAUNCH.executablePath = process.env.CHROME_PATH;

const { server, url } = await startServer();
const browser = await chromium.launch(LAUNCH);
let failures = 0;

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('pageerror', (err) => {
    failures++;
    console.error('pageerror:', err.message);
  });
  await page.goto(url + '/index.html', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => !!(window.__furyGame && window.__furyGame.debugLaunch), null, { timeout: 10000 });

  const levelCount = await page.evaluate(() => window.FB.MAX_LEVELS);

  for (let idx = 0; idx < levelCount; idx++) {
    const started = Date.now();
    const res = await page.evaluate((levelIdx) => {
      const g = window.__furyGame;
      const FB = window.FB;
      const queue = FB.LEVELS[levelIdx].birds;

      function settle(ticks) {
        for (let k = 0; k < ticks && g.phase === 'aiming'; k++) {
          g.step();
          g.update(1 / 60);
        }
      }

      function replay(shots) {
        g.startLevel(levelIdx);
        settle(45);
        let state = g.debugState();
        for (const shot of shots) {
          if (g.phase !== 'aiming') break;
          g.debugLaunch(shot.a, shot.p);
          let ticks = 0;
          let done = shot.t == null;
          while (g.phase === 'flying' && ticks < 900) {
            g.step();
            g.update(1 / 60);
            ticks++;
            if (!done && ticks === shot.t) {
              g.triggerAbility();
              done = true;
            }
          }
          state = g.debugState();
          if (state.phase === 'won' || state.phase === 'lost') break;
          settle(90);
          state = g.debugState();
        }
        return state;
      }

      function scoreState(st) {
        if (st.phase === 'won') return 1e9 + st.score;
        return (
          st.pigsDefeated * 100000 +
          (1 - st.pigsHpFrac) * 40000 +
          (1 - st.blocksHpFrac) * 5000 +
          st.score * 0.5
        );
      }

      const initial = replay([]);
      let beam = [{ shots: [], state: initial, score: scoreState(initial) }];
      let wins = [];
      let winDepth = -1;

      for (let depth = 0; depth < queue.length; depth++) {
        const hasAbility = !!FB.BIRDS[queue[depth]].ability;
        const angles = [12, 18, 24, 30, 36, 42, 48, 54, 60];
        const powers = [0.65, 0.8, 0.92, 1.0];
        const taps = hasAbility ? [null, 24] : [null];
        const candidates = [];

        for (const parent of beam) {
          if (parent.state.phase !== 'aiming') continue;
          for (const a of angles) {
            for (const p of powers) {
              for (const t of taps) {
                const shots = parent.shots.concat([{ a, p, t }]);
                const st = replay(shots);
                const cand = { shots, state: st, score: scoreState(st) };
                candidates.push(cand);
                if (st.phase === 'won') wins.push(cand);
              }
            }
          }
        }

        candidates.sort((x, y) => y.score - x.score);
        const next = [];
        for (const c of candidates) {
          if (next.some((x) => JSON.stringify(x.shots) === JSON.stringify(c.shots))) continue;
          next.push(c);
          if (next.length >= 2) break;
        }
        beam = next;

        if (wins.length) {
          winDepth = depth + 1;
          break;
        }
      }

      const unique = [];
      wins.sort((a, b) => b.state.score - a.state.score).forEach((w) => {
        if (!unique.some((u) => JSON.stringify(u.shots) === JSON.stringify(w.shots))) unique.push(w);
      });
      const best = unique[0];
      return {
        name: FB.LEVELS[levelIdx].name,
        queue,
        starScores: FB.LEVELS[levelIdx].starScores,
        winDepth,
        winCount: unique.length,
        best: best ? { shots: best.shots, score: best.state.score } : null
      };
    }, idx);

    if (!res.best) {
      failures++;
      console.log(`✗ 레벨 ${idx + 1} (${res.name}): 해를 찾지 못했습니다.`);
      continue;
    }
    const score = res.best.score;
    const stars = score >= res.starScores[1] ? 3 : score >= res.starScores[0] ? 2 : 1;
    const seq = res.best.shots
      .map((s) => `${s.a}°/${Math.round(s.p * 100)}%${s.t == null ? '' : ' + 탭@' + s.t}`)
      .join(' → ');
    console.log(
      `✓ 레벨 ${idx + 1} (${res.name}): ${res.winDepth}마리로 클리어, ${score.toLocaleString('en-US')}점 ★${stars} ` +
        `(${((Date.now() - started) / 1000).toFixed(1)}s) — ${seq}`
    );
  }
} finally {
  await browser.close();
  server.close();
}

console.log(failures ? `\n✗ ${failures} failure(s).` : '\n✓ 모든 레벨을 클리어할 수 있습니다.');
process.exit(failures ? 1 : 0);
