// NEON PASAR boot and main loop: title (4-mode select), twin-stick play
// with fixed 1/60s engine steps, the between-wave upgrade shop, pause and
// help overlays, and the game-over / victory screens with medals, stats
// and match history. Progress persists in localStorage.
//
// ?seed=N fixes the run's randomness. ?shot=cover|action|shop|over stages
// a screenshot scene from the real engine and sets window.__shotReady.

import { createGame, stepGame, chooseUpgrade, STEP, summarize } from './engine.js';
import { createRenderer, SCREEN_TITLE, SCREEN_PLAY, SCREEN_SHOP, SCREEN_OVER, SCREEN_VICTORY, SCREEN_PAUSED, SCREEN_HELP } from './render.js';
import { createInput, ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESTART, ACTION_MUTE, ACTION_DIGIT, ACTION_HELP } from './input.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';
import { MODE_IDS, medalForRun, dailySeed } from './waves.js';

const MAX_FRAME = 0.25;
const SAVE_KEY = 'neonpasar.save.v2';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const baseSeed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = createRenderer(canvas);

function loadMeta() {
  const meta = { best: 0, history: [], ladderEarned: [], achievements: [], selectedMode: 'campaign' };
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (raw) {
      const saved = JSON.parse(raw);
      if (Number.isFinite(saved.best)) meta.best = saved.best;
      if (Array.isArray(saved.history)) meta.history = saved.history.slice(0, 8);
      if (Array.isArray(saved.ladderEarned)) meta.ladderEarned = saved.ladderEarned;
      if (Array.isArray(saved.achievements)) meta.achievements = saved.achievements;
      if (MODE_IDS.includes(saved.selectedMode)) meta.selectedMode = saved.selectedMode;
    }
  } catch {
    // Storage can be off (private windows): progress then lasts this visit only.
  }
  return meta;
}

function saveMeta(meta) {
  try {
    window.localStorage.setItem(SAVE_KEY, JSON.stringify({
      best: meta.best, history: meta.history, ladderEarned: meta.ladderEarned,
      achievements: meta.achievements, selectedMode: meta.selectedMode,
    }));
  } catch {
    // See loadMeta: a failed save never blocks play.
  }
}

function runShot(name) {
  const scene = stageShot(name, baseSeed);
  window.__neon = { summary: { ...summarize(scene.state), screen: scene.screen } };
  let painted = 0;
  function paint() {
    renderer.draw(scene.state, scene.screen, scene.meta);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  const audio = createAudio();
  const meta = loadMeta();
  let state = createGame(baseSeed, meta.selectedMode);
  let screen = SCREEN_TITLE;
  let accumulator = 0;
  let last = performance.now();
  let recorded = false;
  let runCount = 0;

  function announce(message) {
    status.textContent = message;
  }

  function seedForMode(mode) {
    if (mode === 'daily') return dailySeed();
    runCount += 1;
    return (baseSeed + runCount * 7919) >>> 0;
  }

  function startRun(mode) {
    meta.selectedMode = mode;
    saveMeta(meta);
    state = createGame(seedForMode(mode), mode);
    recorded = false;
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    announce(`Playing ${mode}. Wave 1. 3 lives. Shift to dash, E for a bomb, Q to swap weapons.`);
  }

  function recordRun(victory) {
    if (recorded) return;
    recorded = true;
    const medal = medalForRun(state.score, state.wave, victory);
    meta.history.unshift({ mode: state.mode, score: state.score, wave: state.wave, medal: medal.tier });
    meta.history = meta.history.slice(0, 8);
    if (state.score > meta.best) meta.best = state.score;
    for (const rung of state.ladderMedals) {
      if (!meta.ladderEarned.includes(rung)) meta.ladderEarned.push(rung);
    }
    meta.ladderEarned.sort((a, b) => a - b);
    for (const id of state.achievements) {
      if (!meta.achievements.includes(id)) meta.achievements.push(id);
    }
    saveMeta(meta);
    announce(victory ? `Pasar saved. Final score ${state.score}.` : `Game over. Final score ${state.score}.`);
  }

  function modeCardAt(clicks) {
    for (const click of clicks) {
      for (let i = 0; i < 4; i++) {
        const x = 70 + i * 290;
        if (click.x >= x && click.x <= x + 270 && click.y >= 238 && click.y <= 388) return i;
      }
    }
    return -1;
  }

  function shopCardAt(clicks) {
    for (const click of clicks) {
      for (let i = 0; i < 3; i++) {
        const x = 110 + i * 380;
        if (click.x >= x && click.x <= x + 340 && click.y >= 292 && click.y <= 488) return i;
      }
    }
    return -1;
  }

  function handleActions() {
    const { flags, digit } = input.takeActions();
    const clicks = input.takeClicks();
    if (flags & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (screen === SCREEN_TITLE) {
      if (flags & ACTION_DIGIT && digit >= 1 && digit <= 4) startRun(MODE_IDS[digit - 1]);
      else if (flags & ACTION_HELP) screen = SCREEN_HELP;
      else {
        const card = modeCardAt(clicks);
        if (card >= 0) startRun(MODE_IDS[card]);
        else if (flags & ACTION_CONFIRM) startRun(meta.selectedMode);
      }
    } else if (screen === SCREEN_PLAY) {
      if (flags & ACTION_PAUSE) { screen = SCREEN_PAUSED; announce('Paused.'); }
      else if (flags & ACTION_HELP) { screen = SCREEN_HELP; }
      else if (flags & ACTION_RESTART) startRun(state.mode);
    } else if (screen === SCREEN_PAUSED) {
      if (flags & ACTION_HELP) screen = SCREEN_HELP;
      else if (flags & (ACTION_PAUSE | ACTION_CONFIRM)) { screen = SCREEN_PLAY; announce('Playing.'); }
      else if (flags & ACTION_RESTART) startRun(state.mode);
    } else if (screen === SCREEN_HELP) {
      if (flags & (ACTION_HELP | ACTION_PAUSE | ACTION_CONFIRM)) {
        screen = state.phase === 'fight' && state.tick > 0 ? SCREEN_PAUSED : SCREEN_TITLE;
        if (screen === SCREEN_TITLE) announce('Title.');
      }
    } else if (screen === SCREEN_SHOP) {
      let pick = -1;
      if (flags & ACTION_DIGIT && digit >= 1 && digit <= 3) pick = digit - 1;
      else pick = shopCardAt(clicks);
      if (pick >= 0 && chooseUpgrade(state, pick)) {
        screen = SCREEN_PLAY;
        audio.unlock();
        announce(`Wave ${state.wave}. ${state.waveName}.`);
      }
    } else if (screen === SCREEN_OVER || screen === SCREEN_VICTORY) {
      if (flags & ACTION_PAUSE) { screen = SCREEN_TITLE; }
      else if (flags & (ACTION_CONFIRM | ACTION_RESTART)) startRun(state.mode);
    }
  }

  function step() {
    const events = stepGame(state, input.read(), STEP);
    audio.playEvents(events);
    if (state.phase === 'shop' && screen === SCREEN_PLAY) {
      screen = SCREEN_SHOP;
      announce(`Wave ${state.wave} clear. Choose an upgrade: press 1, 2 or 3.`);
    } else if (state.phase === 'over') {
      recordRun(false);
      screen = SCREEN_OVER;
    } else if (state.phase === 'victory') {
      recordRun(true);
      screen = SCREEN_VICTORY;
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_PLAY) {
      accumulator += dt;
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
      if (screen === SCREEN_TITLE) state.time += dt;
    }
    audio.tickMusic(dt, screen === SCREEN_PLAY, Boolean(state.boss));
    renderer.draw(state, screen, meta);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  // A read-only summary hook for headless playtests and tooling.
  window.__neon = {
    getSummary: () => ({ ...summarize(state), screen }),
    getPositions: () => ({
      player: { x: state.player.x, y: state.player.y },
      enemies: state.enemies.map((e) => ({ x: e.x, y: e.y })),
      boss: state.boss ? { x: state.boss.x, y: state.boss.y } : null,
    }),
  };

  announce('Neon Pasar: Night Market Panic. Press 1, 2, 3 or 4 to choose a mode.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
