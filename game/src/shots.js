// NEON PASAR screenshot scenes behind ?shot=cover|action|shop|over. Every
// scene plays the real engine forward with the autopilot from a fixed seed
// until the moment worth photographing, then freezes that frame. Nothing is
// mocked up: the cover is a genuine phase-2 boss fight in a crowd, the
// action shot catches a dash-graze mid-wave.

import { createGame, stepGame, chooseUpgrade, autopilotInput, autopilotUpgrade, comboMultiplier, STEP } from './engine.js';
import { SCREEN_PLAY, SCREEN_SHOP, SCREEN_OVER } from './render.js';

/** The saved-progress backdrop the end screens show in screenshots. */
export function sampleMeta() {
  return {
    best: 312800,
    selectedMode: 'campaign',
    ladderEarned: [1, 2, 3, 4, 5, 6],
    achievements: ['firstBlood', 'combo20', 'graze50', 'bossSlayer', 'wave10'],
    history: [
      { mode: 'campaign', score: 312800, wave: 18, medal: 'GOLD' },
      { mode: 'ladder', score: 214600, wave: 15, medal: 'GOLD' },
      { mode: 'endless', score: 171200, wave: 14, medal: 'SILVER' },
      { mode: 'daily', score: 128400, wave: 12, medal: 'SILVER' },
    ],
  };
}

function cloneState(state) {
  return structuredClone(state);
}

/**
 * Staging pilot: the autopilot, biased to hold the centre of the arena and
 * to let the crowd gather before opening fire — a real player repositioning
 * while the wave pours in. Fire resumes the moment the combo needs feeding
 * or the crowd is thick enough to photograph.
 */
function stagingInput(state) {
  const input = autopilotInput(state);
  const p = state.player;
  input.mx += (640 - p.x) / 320;
  input.my += (470 - p.y) / 320;
  const m = Math.hypot(input.mx, input.my) || 1;
  input.mx /= m;
  input.my /= m;
  input.cycleWeapon = false;
  const crowd = state.enemies.length + (state.boss ? 3 : 0);
  const crowdTarget = state.boss ? 12 : 9;
  if (crowd < crowdTarget && state.comboTimer > 1.1 && state.spawnQueue.length > 0) {
    input.fire = false;
  }
  return input;
}

function visibleEnemies(state) {
  return state.enemies.filter((e) => e.y > 190 && e.x > 80 && e.x < 1200).length;
}

function visibleTypes(state) {
  return new Set(state.enemies.filter((e) => e.y > 190).map((e) => e.type)).size;
}

function enemyQuadrants(state) {
  const quads = new Set();
  for (const e of state.enemies) {
    if (e.y <= 190) continue;
    quads.add(`${e.x < 640 ? 'L' : 'R'}${e.y < 430 ? 'T' : 'B'}`);
  }
  return quads.size;
}

function playerCentral(state) {
  const p = state.player;
  return p.x > 340 && p.x < 940 && p.y > 320 && p.y < 610;
}

/**
 * Cover quality: a phase-2 boss, a crowd of many types in every quadrant,
 * enemy bullets in the air, a hot combo, prizes on the floor, juice flying.
 * v1's cover showed ~4 foes; this bar demands a real market panic.
 */
function coverQuality(state) {
  if (state.phase !== 'fight' || !state.boss || state.banner.t > 0.4) return -1;
  const hpPct = state.boss.hp / state.boss.maxHp;
  let q = 20
    + Math.min(state.combo, 80) * 2
    + visibleEnemies(state) * 13
    + enemyQuadrants(state) * 12
    + visibleTypes(state) * 16
    + state.bullets.length * 1.2
    + state.ebullets.length * 2.2
    + state.pickups.length * 8
    + Math.min(18, state.particles.length / 2.5)
    + state.rings.length * 6
    + (state.player.dashT > 0 ? 14 : 0)
    + comboMultiplier(state.combo) * 6;
  if (hpPct < 0.66 && hpPct > 0.33) q += 44; // phase 2 reads best
  else if (hpPct <= 0.33) q += 22;
  else q -= 12;
  if (playerCentral(state)) q += 20;
  q -= Math.hypot(state.player.x - 640, state.player.y - 470) / 14;
  if (state.player.y > 580) q -= 22;
  if (state.boss.flash > 0.05) q -= 12;
  if (state.boss.x > 360 && state.boss.x < 940) q += 12;
  if (state.boss.y > 240 && state.boss.y < 500) q += 14;
  if (enemyQuadrants(state) === 4) q += 18;
  if (state.lives < 2) q -= 18;
  if (state.bullets.length < 10) q -= 26;
  if (visibleEnemies(state) < 9) q -= 40;
  if (visibleTypes(state) < 4) q -= 30;
  if (enemyQuadrants(state) < 3) q -= 24;
  if (state.ebullets.length < 6) q -= 18;
  return q;
}

function stageCover(seed) {
  let best = null;
  let bestQ = -1;
  for (let attempt = 0; attempt < 18; attempt++) {
    const state = createGame(seed + attempt * 1000, 'campaign');
    const maxSteps = 60 * 60 * 7;
    for (let i = 0; i < maxSteps; i++) {
      if (state.phase === 'shop') chooseUpgrade(state, autopilotUpgrade(state));
      if (state.phase === 'over' || state.phase === 'victory') break;
      // The staging player holds the Lantern Blaster on boss waves: its
      // steady bolts keep the crowd alive long enough to fill the frame.
      if (state.boss) state.weaponIndex = 0;
      stepGame(state, stagingInput(state), STEP);
      if (state.wave >= 10) {
        const q = coverQuality(state);
        if (q > bestQ) {
          bestQ = q;
          best = cloneState(state);
        }
        const hpPct = state.boss ? state.boss.hp / state.boss.maxHp : 1;
        if (state.boss && state.banner.t <= 0.4 && state.combo >= 30
          && visibleEnemies(state) >= 11 && enemyQuadrants(state) >= 4
          && visibleTypes(state) >= 4 && state.bullets.length >= 10
          && state.ebullets.length >= 8 && state.particles.length >= 14
          && playerCentral(state) && state.player.y <= 580
          && state.boss.y > 240 && state.boss.y < 500
          && hpPct < 0.66 && hpPct > 0.3) {
          return state;
        }
      }
    }
  }
  return best ?? createGame(seed, 'campaign');
}

/** Action quality: a dense mid-wave with a dash or graze in flight. */
function actionQuality(state) {
  if (state.phase !== 'fight' || state.boss || state.banner.t > 0.4) return -1;
  let q = visibleEnemies(state) * 13 + visibleTypes(state) * 14
    + enemyQuadrants(state) * 10 + state.bullets.length * 1.4
    + state.ebullets.length * 2 + state.pickups.length * 7
    + Math.min(16, state.particles.length / 2.5)
    + Math.min(state.combo, 60) * 1.6
    + (state.player.dashT > 0 ? 22 : 0)
    + state.rings.length * 8
    + state.ghosts.length * 3;
  if (playerCentral(state)) q += 16;
  if (visibleEnemies(state) < 8) q -= 30;
  if (state.bullets.length < 8) q -= 55; // a hold-fire frame reads as calm
  if (state.player.y > 580) q -= 18;
  if (state.lives < 2) q -= 14;
  return q;
}

function stageAction(seed) {
  let best = null;
  let bestQ = -1;
  for (let attempt = 0; attempt < 12; attempt++) {
    const state = createGame(seed + attempt * 613, 'campaign');
    const maxSteps = 60 * 60 * 6;
    for (let i = 0; i < maxSteps; i++) {
      if (state.phase === 'shop') chooseUpgrade(state, autopilotUpgrade(state));
      if (state.phase === 'over' || state.phase === 'victory') break;
      stepGame(state, stagingInput(state), STEP);
      if (state.wave >= 11 && state.wave <= 16 && !state.boss) {
        const q = actionQuality(state);
        if (q > bestQ) {
          bestQ = q;
          best = cloneState(state);
        }
        if (visibleEnemies(state) >= 10 && visibleTypes(state) >= 4
          && state.ebullets.length >= 6 && state.bullets.length >= 8
          && state.combo >= 18 && enemyQuadrants(state) >= 3
          && (state.player.dashT > 0 || state.rings.length >= 1)
          && playerCentral(state) && state.player.y <= 580) {
          return state;
        }
      }
    }
  }
  return best ?? stageCover(seed);
}

function stageShop(seed) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const state = createGame(seed + attempt * 777, 'campaign');
    const maxSteps = 60 * 60 * 6;
    for (let i = 0; i < maxSteps; i++) {
      if (state.phase === 'shop') {
        if (state.wave >= 10) {
          // Let the wave-clear floaters fade so the cards photograph clean.
          for (let k = 0; k < 50; k++) stepGame(state, { mx: 0, my: 0, aimX: 640, aimY: 300, fire: false }, STEP);
          return state;
        }
        chooseUpgrade(state, autopilotUpgrade(state));
        continue;
      }
      if (state.phase === 'over' || state.phase === 'victory') break;
      stepGame(state, autopilotInput(state), STEP);
    }
  }
  const fallback = createGame(seed, 'campaign');
  for (let i = 0; i < 60 * 180 && fallback.phase === 'fight'; i++) stepGame(fallback, autopilotInput(fallback), STEP);
  return fallback;
}

function stageOver(seed) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const state = createGame(seed + attempt * 555, 'campaign');
    const maxSteps = 60 * 60 * 7;
    let reckless = false;
    for (let i = 0; i < maxSteps; i++) {
      if (state.phase === 'shop') chooseUpgrade(state, autopilotUpgrade(state));
      if (state.phase === 'over') return state;
      if (state.phase === 'victory') break;
      if (state.wave >= 14 && state.score >= 110000) reckless = true;
      stepGame(state, autopilotInput(state, reckless), STEP);
    }
  }
  return createGame(seed, 'campaign');
}

/** Stage one named screenshot scene and return {state, screen, meta}. */
export function stageShot(name, seed) {
  const meta = sampleMeta();
  if (name === 'action') {
    return { state: stageAction(seed), screen: SCREEN_PLAY, meta };
  }
  if (name === 'shop') {
    return { state: stageShop(seed), screen: SCREEN_SHOP, meta };
  }
  if (name === 'over') {
    const state = stageOver(seed);
    const run = { mode: state.mode, score: state.score, wave: state.wave, medal: state.score >= 200000 ? 'GOLD' : state.score >= 90000 ? 'SILVER' : 'BRONZE' };
    meta.history = [run, ...meta.history].slice(0, 5);
    meta.best = Math.max(meta.best, state.score);
    return { state, screen: SCREEN_OVER, meta };
  }
  return { state: stageCover(seed), screen: SCREEN_PLAY, meta };
}
