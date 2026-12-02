// NEON PASAR engine: pure deterministic game state, no DOM, no rendering.
// createGame(seed, mode) builds a run; stepGame(state, input, dt) advances it
// one fixed step and returns event names for sound and UI. The same seed and
// the same inputs always replay the same run, which the sim tests and the
// screenshot scenes rely on.
//
// The risk ladder: kills inside a 3-second window raise the combo multiplier
// up to x8; taking a hit drops it to zero. Dashing through bullets grazes
// them for score and keeps the combo alive, so the bravest line pays best.
// Three switchable weapons, a bomb stock, 3-phase bosses and 14 foes deep.

import { ENEMY_TYPES, spawnEnemy, updateEnemy, rollElite } from './enemies.js';
import { spawnBoss, updateBoss, bossPhaseFor } from './bosses.js';
import { POWERUP_TYPES, dropPowerup } from './powerups.js';
import { buildWave, bossForWave, hpScaleForWave, ladderRungForWave, LADDER_RUNGS, CAMPAIGN_WAVES } from './waves.js';
import { weaponAt, pelletAngles, pelletDamage, fireInterval } from './weapons.js';
import { unlockAchievement } from './achievements.js';
import { burstParticles, shockRing, addFloater, dashGhost, addShake, hitStop, updateJuice } from './juice.js';

export const FIELD = { width: 1280, height: 720 };
export const ARENA = { left: 36, right: 1244, top: 116, bottom: 688 };
export const STEP = 1 / 60;
export const COMBO_WINDOW = 3.0;
export const MAX_LIVES = 5;
export const MAX_BOMBS = 5;
export const DASH_TIME = 0.16;
export const GRAZE_RADIUS = 36;

export const UPGRADES = [
  { id: 'damage', name: 'HEAVY ROUNDS', blurb: '+1 damage per pellet', max: 5 },
  { id: 'rate', name: 'FAST TRIGGER', blurb: '+18% fire rate', max: 5 },
  { id: 'speed', name: 'LIGHT SHOES', blurb: '+10% move speed', max: 4 },
  { id: 'magnet', name: 'PRIZE MAGNET', blurb: 'Prizes fly to you from farther', max: 3 },
  { id: 'armor', name: 'STALL ARMOR', blurb: 'Start each wave with a shield', max: 2 },
  { id: 'life', name: 'EXTRA LIFE', blurb: '+1 life (max 5)', max: 99 },
  { id: 'combo', name: 'COMBO KEEPER', blurb: 'Combo window +0.7s', max: 3 },
  { id: 'greed', name: 'GOLDEN TILL', blurb: '+25% score from kills', max: 3 },
  { id: 'dash', name: 'SILK DASH', blurb: 'Dash recharges 18% faster', max: 3 },
  { id: 'bomb', name: 'PETASAN CRATE', blurb: '+1 bomb now, +1 max stock', max: 3 },
];

/** Combo multiplier tiers x1..x8: the risk ladder that drives the chase. */
export function comboMultiplier(combo) {
  if (combo >= 95) return 8;
  if (combo >= 70) return 7;
  if (combo >= 50) return 6;
  if (combo >= 35) return 5;
  if (combo >= 22) return 4;
  if (combo >= 12) return 3;
  if (combo >= 5) return 2;
  return 1;
}

/** Seeded random in [0,1): mulberry32 carried inside the state for replays. */
export function rand(state) {
  state.rng = (state.rng + 0x6d2b79f5) >>> 0;
  let t = state.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function createGame(seed = 1, mode = 'campaign') {
  const state = {
    seed, rng: seed >>> 0 || 1, mode,
    tick: 0, time: 0,
    phase: 'fight', // fight | shop | over | victory
    wave: 0, waveName: '', spawnQueue: [], spawnTimer: 0, spawnInterval: 0.8,
    waveKills: 0, waveHit: false, waveBonus: 0, bossNoHit: true,
    player: {
      x: 640, y: 520, vx: 0, vy: 0, radius: 16, aimAngle: -Math.PI / 2,
      fireCd: 0, invuln: 0, shield: 0,
      dashCd: 0, dashT: 0, dashDx: 0, dashDy: -1, muzzle: 0,
    },
    lives: 3, score: 0, coins: 0, kills: 0, shotsFired: 0, shotsHit: 0,
    combo: 0, comboTimer: 0, bestCombo: 0, lastMult: 1,
    graze: 0, prizes: 0, dashes: 0, bombsUsed: 0, bombs: 2,
    weaponIndex: 0,
    enemies: [], bullets: [], ebullets: [], pickups: [],
    particles: [], floaters: [], rings: [], ghosts: [],
    boss: null, bossDefeated: 0,
    upgrades: { damage: 0, rate: 0, speed: 0, magnet: 0, armor: 0, combo: 0, greed: 0, dash: 0, bomb: 0 },
    effects: { rapid: 0, triple: 0, penta: 0, pierce: 0, ricochet: 0, power: 0, magnet: 0, boots: 0, slowmo: 0, overdrive: 0 },
    shopChoices: [], ladderMedals: [], achievements: [],
    banner: { text: '', sub: '', t: 0 },
    toast: { text: '', sub: '', t: 0 },
    tutorial: { moved: false, fired: false, dashed: false, swapped: false },
    shake: 0, hitStop: 0, nextId: 1, overReason: '',
  };
  startWave(state, 1);
  return state;
}

/** Jump straight to a wave (screenshot scenes and tests); clears the field. */
export function startAtWave(state, wave) {
  state.enemies = [];
  state.bullets = [];
  state.ebullets = [];
  state.pickups = [];
  state.boss = null;
  state.phase = 'fight';
  startWave(state, wave);
}

function startWave(state, wave) {
  state.wave = wave;
  const built = buildWave(wave, () => rand(state));
  state.waveName = built.name;
  state.spawnQueue = built.queue;
  state.spawnInterval = built.interval;
  state.spawnTimer = 0.4;
  state.waveKills = 0;
  state.waveHit = false;
  state.bossNoHit = true;
  if (state.upgrades.armor > 0) state.player.shield = Math.max(state.player.shield, state.upgrades.armor);
  const bossId = bossForWave(wave);
  if (bossId) {
    bossWave(state, bossId);
    state.banner = { text: `WAVE ${wave} — BOSS`, sub: `${state.boss.name} · 3 phases`, t: 2.6 };
  } else {
    state.banner = { text: `WAVE ${wave}`, sub: built.name, t: 2.0 };
  }
}

/** Spawn the boss guarding a boss wave; minions trickle in from the queue. */
export function bossWave(state, bossId) {
  const bossScale = 1 + (state.wave - 1) * 0.06;
  state.boss = spawnBoss(state, bossId, bossScale);
  state.boss.entered = true;
}

/** Spawn one queued enemy at a random arena edge, away from the player. */
export function spawnWave(state) {
  const type = state.spawnQueue.shift();
  if (!type) return;
  const p = state.player;
  let x = 640;
  let y = 200;
  for (let tries = 0; tries < 8; tries++) {
    const side = Math.floor(rand(state) * 4);
    if (side === 0) { x = ARENA.left + rand(state) * (ARENA.right - ARENA.left); y = ARENA.top + 24; }
    else if (side === 1) { x = ARENA.left + rand(state) * (ARENA.right - ARENA.left); y = ARENA.bottom - 24; }
    else if (side === 2) { x = ARENA.left + 24; y = ARENA.top + rand(state) * (ARENA.bottom - ARENA.top); }
    else { x = ARENA.right - 24; y = ARENA.top + rand(state) * (ARENA.bottom - ARENA.top); }
    if (Math.hypot(x - p.x, y - p.y) > 240) break;
  }
  if (type === 'turret') {
    x = Math.min(ARENA.right - 90, Math.max(ARENA.left + 90, x));
    y = Math.min(ARENA.bottom - 90, Math.max(ARENA.top + 90, y));
  }
  const elite = rollElite(state, state.wave, () => rand(state));
  state.enemies.push(spawnEnemy(state, type, x, y, hpScaleForWave(state.wave, state.mode), elite));
}

function fireEnemyBullet(state, from, angle, speed) {
  if (state.ebullets.length > 260) return;
  state.ebullets.push({
    x: from.x + Math.cos(angle) * (from.radius + 4),
    y: from.y + Math.sin(angle) * (from.radius + 4),
    vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
    radius: 5, life: 4, grazed: false,
  });
}

function summonMinion(state, boss) {
  const types = ['chaser', 'darter', 'mini', 'splitter'];
  const type = types[Math.floor(rand(state) * types.length)];
  const angle = rand(state) * Math.PI * 2;
  state.enemies.push(spawnEnemy(
    state, type,
    boss.x + Math.cos(angle) * (boss.radius + 32),
    boss.y + Math.sin(angle) * (boss.radius + 32),
    hpScaleForWave(state.wave, state.mode),
  ));
}

function carrierMinion(state, carrier) {
  const type = rand(state) < 0.6 ? 'mini' : 'darter';
  state.enemies.push(spawnEnemy(
    state, type,
    carrier.x + (rand(state) - 0.5) * 50,
    carrier.y + (rand(state) - 0.5) * 50,
    hpScaleForWave(state.wave, state.mode),
  ));
  burstParticles(state, carrier.x, carrier.y, carrier.color, 5, 150, () => rand(state));
}

function awardScore(state, base, x, y, color = '#ffffff') {
  const mult = comboMultiplier(state.combo);
  const greed = 1 + state.upgrades.greed * 0.25;
  const gained = Math.round(base * mult * greed);
  state.score += gained;
  addFloater(state, x, y, `+${gained}`, color, mult >= 6 ? 28 : mult >= 4 ? 25 : 20);
  return gained;
}

/** Combo milestone banners: x4, x6 and the x8 MAX GLOW moment. */
function checkComboMilestone(state, events) {
  const mult = comboMultiplier(state.combo);
  if (mult > state.lastMult) {
    if (mult === 4) state.banner = { text: 'COMBO x4!', sub: 'The market is watching', t: 1.1 };
    if (mult === 6) state.banner = { text: 'COMBO x6!', sub: 'Lanterns blazing', t: 1.1 };
    if (mult === 8) {
      state.banner = { text: 'MAX GLOW x8!', sub: '95-kill combo — hold the line', t: 1.4 };
      shockRing(state, state.player.x, state.player.y, '#ff2e88', 150, 5);
    }
    events.push(`comboTier:${mult}`);
  }
  state.lastMult = mult;
  if (state.combo >= 22) unlockAchievement(state, 'combo20', events);
  if (state.combo >= 50) unlockAchievement(state, 'combo50', events);
  if (state.combo >= 95) unlockAchievement(state, 'comboMax', events);
}

/** Apply a collected power-up: timed mods refresh, instants pay out now. */
export function applyPowerup(state, typeId, events) {
  const def = POWERUP_TYPES[typeId];
  const p = state.player;
  state.prizes += 1;
  if (state.prizes >= 25) unlockAchievement(state, 'collector', events);
  if (def.duration > 0) state.effects[typeId] = def.duration;
  if (typeId === 'shield') p.shield = Math.min(3, p.shield + 1);
  if (typeId === 'life') state.lives = Math.min(MAX_LIVES, state.lives + 1);
  if (typeId === 'bombstock') state.bombs = Math.min(maxBombs(state), state.bombs + 1);
  if (typeId === 'nova') {
    addShake(state, 10);
    shockRing(state, p.x, p.y, '#ff5964', 270, 6);
    burstParticles(state, p.x, p.y, '#ff5964', 44, 430, () => rand(state));
    for (const e of [...state.enemies]) {
      if (Math.hypot(e.x - p.x, e.y - p.y) < 265) damageEnemy(state, e, 7, events, true);
    }
    if (state.boss && Math.hypot(state.boss.x - p.x, state.boss.y - p.y) < 330) {
      damageEnemy(state, state.boss, 7, events, true);
    }
  }
  addFloater(state, p.x, p.y - 46, def.name, def.color, 19);
  events.push(`pickup:${typeId}`);
}

export function maxBombs(state) {
  return MAX_BOMBS + state.upgrades.bomb;
}

function damageEnemy(state, enemy, dmg, events, fromNova = false) {
  if (enemy.dead) return;
  if (enemy.shield > 0 && !fromNova) {
    enemy.shield -= dmg;
    enemy.flash = 0.08;
    burstParticles(state, enemy.x, enemy.y, '#a0e7ff', 3, 150, () => rand(state));
    if (enemy.shield < 0) enemy.hp += enemy.shield;
    if (enemy.shield <= 0) enemy.shield = 0;
  } else {
    enemy.hp -= dmg;
    enemy.flash = 0.1;
  }
  if (enemy.hp > 0) return;
  enemy.dead = true;
  state.kills += 1;
  state.waveKills += 1;
  state.combo += 1;
  state.comboTimer = COMBO_WINDOW + state.upgrades.combo * 0.7;
  state.bestCombo = Math.max(state.bestCombo, state.combo);
  checkComboMilestone(state, events);
  unlockAchievement(state, 'firstBlood', events);
  if (state.player.dashT > 0) unlockAchievement(state, 'dashKill', events);
  awardScore(state, enemy.score, enemy.x, enemy.y - enemy.radius, enemy.color);
  state.coins += enemy.boss ? 25 : enemy.elite ? 5 : 1;
  burstParticles(state, enemy.x, enemy.y, enemy.color, enemy.boss ? 70 : enemy.elite ? 26 : 13,
    enemy.boss ? 400 : 240, () => rand(state));
  if (enemy.elite || enemy.boss) shockRing(state, enemy.x, enemy.y, enemy.color, enemy.boss ? 190 : 90, 4);
  events.push(enemy.boss ? 'bossDown' : 'kill');

  const def = ENEMY_TYPES[enemy.type];
  if (def?.splitsInto) {
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + rand(state);
      state.enemies.push(spawnEnemy(state, def.splitsInto,
        enemy.x + Math.cos(a) * 18, enemy.y + Math.sin(a) * 18,
        hpScaleForWave(state.wave, state.mode)));
    }
  }
  if (enemy.type === 'bomber' && !fromNova) explodeBomber(state, enemy, events);
  if (enemy.boss) {
    state.bossDefeated += 1;
    state.boss = null;
    addShake(state, 15);
    hitStop(state, 0.09);
    unlockAchievement(state, 'bossSlayer', events);
    dropPowerup(state, enemy.x - 34, enemy.y, null, () => rand(state));
    dropPowerup(state, enemy.x + 34, enemy.y, null, () => rand(state));
    dropPowerup(state, enemy.x, enemy.y + 30, 'bombstock', () => rand(state));
    state.banner = { text: 'BOSS DOWN!', sub: `+${enemy.score} x${comboMultiplier(state.combo)}${state.bossNoHit ? ' · flawless' : ''}`, t: 2.2 };
  } else if (enemy.elite) {
    dropPowerup(state, enemy.x, enemy.y, null, () => rand(state));
  } else if (rand(state) < 0.16) {
    dropPowerup(state, enemy.x, enemy.y, null, () => rand(state));
  }
}

function explodeBomber(state, bomber, events) {
  burstParticles(state, bomber.x, bomber.y, '#ff5964', 24, 340, () => rand(state));
  shockRing(state, bomber.x, bomber.y, '#ff5964', 100, 4);
  events.push('explode');
  const p = state.player;
  if (Math.hypot(p.x - bomber.x, p.y - bomber.y) < 98 + p.radius) hurtPlayer(state, events, bomber.x, bomber.y);
}

function hurtPlayer(state, events, fromX, fromY) {
  const p = state.player;
  if (p.invuln > 0 || p.dashT > 0 || state.phase !== 'fight') return;
  const dx = p.x - fromX;
  const dy = p.y - fromY;
  const d = Math.hypot(dx, dy) || 1;
  p.x += (dx / d) * 26;
  p.y += (dy / d) * 26;
  if (p.shield > 0) {
    p.shield -= 1;
    p.invuln = 1.2;
    events.push('shieldBlock');
    burstParticles(state, p.x, p.y, '#a0e7ff', 15, 250, () => rand(state));
    return;
  }
  state.lives -= 1;
  state.waveHit = true;
  state.bossNoHit = false;
  state.combo = 0;
  state.comboTimer = 0;
  state.lastMult = 1;
  p.invuln = 2.5;
  addShake(state, 12);
  hitStop(state, 0.05);
  burstParticles(state, p.x, p.y, '#ff4d6d', 26, 310, () => rand(state));
  events.push('playerHit');
  if (state.lives <= 0) {
    state.phase = 'over';
    state.overReason = 'lives';
    events.push('gameover');
  }
}

/** Start a dash: a 0.16s burst with i-frames along the move (or aim) line. */
export function dashDodge(state, input, events) {
  const p = state.player;
  if (p.dashCd > 0 || p.dashT > 0 || state.phase !== 'fight') return false;
  let dx = input.mx;
  let dy = input.my;
  const m = Math.hypot(dx, dy);
  if (m < 0.1) {
    dx = Math.cos(p.aimAngle);
    dy = Math.sin(p.aimAngle);
  } else {
    dx /= m;
    dy /= m;
  }
  p.dashDx = dx;
  p.dashDy = dy;
  p.dashT = DASH_TIME;
  p.invuln = Math.max(p.invuln, DASH_TIME + 0.04);
  const baseCd = 1.1 * Math.pow(0.82, state.upgrades.dash);
  p.dashCd = state.effects.overdrive > 0 ? 0.12 : baseCd;
  state.dashes += 1;
  state.tutorial.dashed = true;
  dashGhost(state, p.x, p.y, Math.atan2(dy, dx));
  events.push('dash');
  return true;
}

/** Graze: an enemy bullet that shaves past pays score and feeds the combo. */
export function grazeBonus(state, bullet, events) {
  bullet.grazed = true;
  state.graze += 1;
  const mult = comboMultiplier(state.combo);
  const gained = 15 * mult;
  state.score += gained;
  state.comboTimer = Math.min(COMBO_WINDOW + state.upgrades.combo * 0.7, state.comboTimer + 0.18);
  addFloater(state, state.player.x, state.player.y - 30, `GRAZE +${gained}`, '#a0e7ff', 16);
  shockRing(state, state.player.x, state.player.y, '#a0e7ff', 46, 2.5);
  if (state.graze >= 50) unlockAchievement(state, 'graze50', events);
  events.push('graze');
  return gained;
}

/** Bomb: clears every enemy bullet for score and blasts the whole arena. */
export function bombBlast(state, events) {
  if (state.bombs <= 0 || state.phase !== 'fight') return false;
  state.bombs -= 1;
  state.bombsUsed += 1;
  const p = state.player;
  const cleared = state.ebullets.length;
  state.score += cleared * 5 * comboMultiplier(state.combo);
  state.ebullets = [];
  addShake(state, 16);
  hitStop(state, 0.07);
  shockRing(state, p.x, p.y, '#ffb703', 620, 7);
  burstParticles(state, p.x, p.y, '#ffb703', 60, 520, () => rand(state));
  let bombKills = 0;
  for (const e of [...state.enemies]) {
    const wasAlive = !e.dead;
    damageEnemy(state, e, 9, events, true);
    if (wasAlive && e.dead) bombKills += 1;
  }
  if (state.boss) damageEnemy(state, state.boss, 14, events, true);
  if (bombKills >= 8) unlockAchievement(state, 'bombMaster', events);
  state.banner = { text: 'PETASAN BOMB!', sub: `${cleared} bullets cleared · ${bombKills} foes down`, t: 1.2 };
  events.push('bomb');
  return true;
}

/** Cycle to the next of the 3 weapons (Q / wheel). */
export function cycleWeapon(state, events) {
  state.weaponIndex = (state.weaponIndex + 1) % 3;
  state.player.fireCd = Math.min(state.player.fireCd, 0.08);
  state.tutorial.swapped = true;
  const w = weaponAt(state.weaponIndex);
  addFloater(state, state.player.x, state.player.y - 38, w.name, w.color, 20);
  events.push(`weapon:${w.id}`);
  return w;
}

function firePlayerBullets(state) {
  const p = state.player;
  const weapon = weaponAt(state.weaponIndex);
  const dmg = pelletDamage(weapon, state.upgrades, state.effects);
  const angles = pelletAngles(weapon, state.effects);
  for (const off of angles) {
    const a = p.aimAngle + off + (weapon.id === 'scatter' ? (rand(state) - 0.5) * 0.05 : 0);
    state.bullets.push({
      x: p.x + Math.cos(a) * 24, y: p.y + Math.sin(a) * 24,
      px: p.x + Math.cos(a) * 24, py: p.y + Math.sin(a) * 24,
      vx: Math.cos(a) * weapon.bulletSpeed, vy: Math.sin(a) * weapon.bulletSpeed,
      radius: weapon.id === 'lance' ? 5 : 4, dmg,
      pierce: weapon.pierce + (state.effects.pierce > 0 ? 3 : 0),
      ricochet: state.effects.ricochet > 0 ? 1 : 0,
      life: weapon.bulletLife, hitIds: [], color: weapon.color, lance: weapon.id === 'lance',
    });
    state.shotsFired += 1;
  }
  p.muzzle = 0.06;
  if (state.bullets.length > 380) state.bullets.splice(0, state.bullets.length - 380);
}

function rollShopChoices(state) {
  const pool = UPGRADES.filter((u) => u.id === 'life' || (state.upgrades[u.id] ?? 0) < u.max);
  const choices = [];
  const bag = [...pool];
  while (choices.length < 3 && bag.length > 0) {
    const idx = Math.floor(rand(state) * bag.length);
    choices.push(bag.splice(idx, 1)[0].id);
  }
  return choices;
}

/** Take one of the three between-wave upgrades, then open the next wave. */
export function chooseUpgrade(state, choiceIndex) {
  if (state.phase !== 'shop') return false;
  const id = state.shopChoices[choiceIndex];
  if (!id) return false;
  if (id === 'life') state.lives = Math.min(MAX_LIVES, state.lives + 1);
  else {
    state.upgrades[id] = (state.upgrades[id] ?? 0) + 1;
    if (id === 'bomb') state.bombs = Math.min(maxBombs(state), state.bombs + 1);
  }
  state.phase = 'fight';
  state.shopChoices = [];
  startWave(state, state.wave + 1);
  return true;
}

function finishWave(state, events) {
  state.bullets = [];
  state.ebullets = [];
  const noHit = !state.waveHit;
  const bonus = 100 * state.wave * (noHit ? 2 : 1);
  state.waveBonus = bonus;
  state.score += bonus;
  state.coins += 5;
  if (noHit) unlockAchievement(state, 'noHitWave', events);
  events.push('waveClear');

  if (state.mode === 'ladder' && state.wave % 2 === 0) {
    const rung = LADDER_RUNGS[ladderRungForWave(state.wave) - 1];
    if (state.score >= rung.target && !state.ladderMedals.includes(rung.rung)) {
      state.ladderMedals.push(rung.rung);
      events.push(`ladderMedal:${rung.rung}`);
    }
  }
  if (state.wave >= 10) unlockAchievement(state, 'wave10', events);

  if (state.mode !== 'endless' && state.wave >= CAMPAIGN_WAVES) {
    state.phase = 'victory';
    unlockAchievement(state, 'pasarSaved', events);
    state.banner = { text: 'PASAR SAVED!', sub: 'The Neon Night King falls', t: 4 };
    events.push('victory');
    return;
  }
  state.phase = 'shop';
  state.shopChoices = rollShopChoices(state);
  state.banner = { text: `WAVE ${state.wave} CLEAR!`, sub: `Bonus +${bonus}${noHit ? ' (no-hit x2)' : ''} — pick an upgrade`, t: 3 };
  events.push('shop');
}

function onBossPhaseChange(state, boss, phase) {
  const events = state._phaseEvents ?? [];
  shockRing(state, boss.x, boss.y, boss.color, 170, 5);
  burstParticles(state, boss.x, boss.y, boss.color, 34, 340, () => rand(state));
  addShake(state, 8);
  state.banner = { text: `${boss.name} — PHASE ${phase}`, sub: phase === 3 ? 'Final fury!' : 'The pattern shifts', t: 1.6 };
  for (let i = 0; i < 10; i++) fireEnemyBullet(state, boss, (i / 10) * Math.PI * 2, 230);
  events.push(`bossPhase:${phase}`);
}

/**
 * Advance the game one fixed step. input = {mx, my, aimX, aimY, fire, dash,
 * bomb, cycleWeapon} with mx/my in -1..1. Returns the event names raised.
 */
export function stepGame(state, input, dt = STEP) {
  const events = [];
  state._phaseEvents = events;
  if (state.phase === 'over' || state.phase === 'victory') {
    updateJuice(state, dt);
    return events;
  }
  state.tick += 1;
  state.time += dt;
  if (state.banner.t > 0) state.banner.t -= dt;
  if (state.toast.t > 0) state.toast.t -= dt;
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 28);
  if (state.hitStop > 0) {
    state.hitStop -= dt;
    updateJuice(state, dt);
    return events;
  }

  for (const key of Object.keys(state.effects)) {
    if (state.effects[key] > 0) state.effects[key] = Math.max(0, state.effects[key] - dt);
  }
  if (state.comboTimer > 0) {
    state.comboTimer -= dt;
    if (state.comboTimer <= 0) {
      state.combo = 0;
      state.lastMult = 1;
    }
  }

  const p = state.player;
  if (p.invuln > 0) p.invuln -= dt;
  if (p.fireCd > 0) p.fireCd -= dt;
  if (p.dashCd > 0) p.dashCd -= dt;
  if (p.muzzle > 0) p.muzzle -= dt;

  if (state.phase === 'shop') {
    updateJuice(state, dt);
    updatePickups(state, dt, events);
    return events;
  }

  if (input.cycleWeapon) cycleWeapon(state, events);
  if (input.dash) dashDodge(state, input, events);
  if (input.bomb) bombBlast(state, events);

  // Player movement: dash burst overrides the stick while it lasts.
  const speed = 282 * (1 + state.upgrades.speed * 0.1) * (state.effects.boots > 0 ? 1.35 : 1);
  const mag = Math.hypot(input.mx, input.my);
  const nx = mag > 1 ? input.mx / mag : input.mx;
  const ny = mag > 1 ? input.my / mag : input.my;
  if (mag > 0.1) state.tutorial.moved = true;
  if (p.dashT > 0) {
    p.dashT -= dt;
    p.vx = p.dashDx * 990;
    p.vy = p.dashDy * 990;
    dashGhost(state, p.x, p.y, Math.atan2(p.dashDy, p.dashDx));
  } else {
    p.vx = nx * speed;
    p.vy = ny * speed;
  }
  p.x = Math.min(ARENA.right - p.radius, Math.max(ARENA.left + p.radius, p.x + p.vx * dt));
  p.y = Math.min(ARENA.bottom - p.radius, Math.max(ARENA.top + p.radius, p.y + p.vy * dt));
  p.aimAngle = Math.atan2(input.aimY - p.y, input.aimX - p.x);

  if (input.fire && p.fireCd <= 0) {
    state.tutorial.fired = true;
    firePlayerBullets(state);
    p.fireCd = fireInterval(weaponAt(state.weaponIndex), state.upgrades, state.effects);
    events.push('shoot');
  }

  // Spawning trickle.
  if (state.spawnQueue.length > 0) {
    state.spawnTimer -= dt;
    const cap = 34;
    if (state.spawnTimer <= 0 && state.enemies.length < cap) {
      spawnWave(state);
      state.spawnTimer = state.spawnInterval;
    }
  }

  // Enemies and boss.
  for (const e of state.enemies) {
    if (e.dead) continue;
    const signal = updateEnemy(state, e, dt, fireEnemyBullet, carrierMinion);
    if (signal === 'explode' && !e.dead) {
      e.dead = true;
      explodeBomber(state, e, events);
    }
  }
  if (state.boss && !state.boss.dead) {
    updateBoss(state, state.boss, dt, fireEnemyBullet, summonMinion, onBossPhaseChange);
  }
  clampToArena(state);

  // Player bullets vs enemies and boss.
  const targets = state.boss && !state.boss.dead ? [...state.enemies, state.boss] : state.enemies;
  for (const b of state.bullets) {
    b.px = b.x;
    b.py = b.y;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
    for (const e of targets) {
      if (e.dead || b.life <= 0) continue;
      if (b.hitIds.includes(e.id)) continue;
      const rr = e.radius + b.radius;
      if (Math.abs(e.x - b.x) > rr || Math.abs(e.y - b.y) > rr) continue;
      if (Math.hypot(e.x - b.x, e.y - b.y) > rr) continue;
      b.hitIds.push(e.id);
      state.shotsHit += 1;
      damageEnemy(state, e, b.dmg, events);
      burstParticles(state, b.x, b.y, '#ffffff', 2, 130, () => rand(state));
      if (b.ricochet > 0) {
        b.ricochet -= 1;
        let nearest = null;
        let nd = Infinity;
        for (const other of targets) {
          if (other.dead || other.id === e.id) continue;
          const d = Math.hypot(other.x - b.x, other.y - b.y);
          if (d < nd) { nd = d; nearest = other; }
        }
        if (nearest) {
          const a = Math.atan2(nearest.y - b.y, nearest.x - b.x);
          const spd = Math.hypot(b.vx, b.vy);
          b.vx = Math.cos(a) * spd;
          b.vy = Math.sin(a) * spd;
          b.life = Math.max(b.life, 0.5);
          break;
        }
      }
      if (b.pierce > 0) b.pierce -= 1;
      else b.life = 0;
      break;
    }
  }
  state.bullets = state.bullets.filter((b) => b.life > 0 && b.x > ARENA.left - 30 && b.x < ARENA.right + 30 && b.y > ARENA.top - 30 && b.y < ARENA.bottom + 30);

  // Enemy bullets vs player, with graze detection on near misses.
  for (const b of state.ebullets) {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
    if (b.life <= 0) continue;
    const d = Math.hypot(p.x - b.x, p.y - b.y);
    if (d < p.radius + b.radius) {
      b.life = 0;
      hurtPlayer(state, events, b.x - b.vx * 0.05, b.y - b.vy * 0.05);
    } else if (!b.grazed && d < GRAZE_RADIUS + b.radius) {
      grazeBonus(state, b, events);
    }
  }
  state.ebullets = state.ebullets.filter((b) => b.life > 0 && b.x > ARENA.left - 20 && b.x < ARENA.right + 20 && b.y > ARENA.top - 20 && b.y < ARENA.bottom + 20);

  // Enemy contact with the player (a dash slips straight through).
  if (p.dashT <= 0) {
    for (const e of targets) {
      if (e.dead) continue;
      if (Math.hypot(p.x - e.x, p.y - e.y) < p.radius + e.radius * 0.82) {
        if (e.type === 'bomber') {
          e.dead = true;
          explodeBomber(state, e, events);
        } else {
          hurtPlayer(state, events, e.x, e.y);
          if (!e.boss) {
            const kx = e.x - p.x;
            const ky = e.y - p.y;
            const kd = Math.hypot(kx, ky) || 1;
            e.x += (kx / kd) * 64;
            e.y += (ky / kd) * 64;
            damageEnemy(state, e, 2, events);
          }
        }
      }
    }
  }
  state.enemies = state.enemies.filter((e) => !e.dead);

  updatePickups(state, dt, events);
  updateJuice(state, dt);

  if (state.phase === 'fight' && state.spawnQueue.length === 0 && state.enemies.length === 0 && !state.boss) {
    finishWave(state, events);
  }
  return events;
}

function clampToArena(state) {
  for (const e of state.enemies) {
    e.x = Math.min(ARENA.right - e.radius * 0.5, Math.max(ARENA.left + e.radius * 0.5, e.x));
    e.y = Math.min(ARENA.bottom - e.radius * 0.5, Math.max(ARENA.top + e.radius * 0.5, e.y));
  }
  if (state.boss) {
    const b = state.boss;
    b.x = Math.min(ARENA.right - b.radius * 0.6, Math.max(ARENA.left + b.radius * 0.6, b.x));
    b.y = Math.min(ARENA.bottom - b.radius * 0.6, Math.max(ARENA.top + b.radius * 0.6, b.y));
  }
}

function updatePickups(state, dt, events) {
  const p = state.player;
  const magnetR = 85 + state.upgrades.magnet * 55 + (state.effects.magnet > 0 ? 195 : 0);
  for (const pk of state.pickups) {
    pk.age += dt;
    pk.life -= dt;
    const dx = p.x - pk.x;
    const dy = p.y - pk.y;
    const d = Math.hypot(dx, dy) || 1;
    if (state.phase === 'fight' && d < magnetR) {
      pk.vx += (dx / d) * 1550 * dt;
      pk.vy += (dy / d) * 1550 * dt;
    }
    pk.vx *= 0.92;
    pk.vy *= 0.92;
    pk.x += pk.vx * dt;
    pk.y += pk.vy * dt;
    if (state.phase === 'fight' && d < p.radius + pk.radius + 4) {
      pk.life = 0;
      applyPowerup(state, pk.type, events);
    }
  }
  state.pickups = state.pickups.filter((pk) => pk.life > 0);
}

/**
 * The autopilot that screenshot scenes and sim tests drive with: it aims at
 * the nearest foe with a little lead, keeps a fighting distance, sidesteps
 * enemy bullets, dashes when a bullet is about to land, bombs when cornered,
 * swaps to the Lance for bosses, and detours for prizes when clear.
 */
export function autopilotInput(state, reckless = false) {
  const p = state.player;
  const foes = state.boss && !state.boss.dead ? [...state.enemies, state.boss] : state.enemies;
  let target = null;
  let td = Infinity;
  for (const e of foes) {
    if (e.dead) continue;
    const d = Math.hypot(e.x - p.x, e.y - p.y) - (e.boss ? 60 : 0);
    if (d < td) { td = d; target = e; }
  }
  const base = { mx: 0, my: 0, aimX: p.x, aimY: p.y - 100, fire: false, dash: false, bomb: false, cycleWeapon: false };
  if (!target) return base;
  const lead = Math.min(0.35, td / 830);
  const aimX = target.x + (target.vx ?? 0) * lead;
  const aimY = target.y + (target.vy ?? 0) * lead;
  if (reckless) {
    const dx = target.x - p.x;
    const dy = target.y - p.y;
    const d = Math.hypot(dx, dy) || 1;
    return { ...base, mx: dx / d, my: dy / d, aimX, aimY };
  }
  let mx = 0;
  let my = 0;
  const dx = p.x - target.x;
  const dy = p.y - target.y;
  const dist = Math.hypot(dx, dy) || 1;
  const want = target.boss ? 300 : 230;
  if (dist < want) { mx += (dx / dist) * 1.2; my += (dy / dist) * 1.2; }
  else if (dist > want + 130) { mx -= (dx / dist) * 0.7; my -= (dy / dist) * 0.7; }
  mx += (-dy / dist) * 0.55 * Math.sin(state.time * 1.3);
  my += (dx / dist) * 0.55 * Math.sin(state.time * 1.3);
  let danger = 0;
  for (const b of state.ebullets) {
    const bx = p.x - b.x;
    const by = p.y - b.y;
    const bd = Math.hypot(bx, by);
    if (bd > 115 || bd === 0) continue;
    const closing = (b.vx * bx + b.vy * by) / bd;
    if (closing < 60) continue;
    danger += 1;
    const side = (b.vx * by - b.vy * bx) > 0 ? 1 : -1;
    mx += (-b.vy / 300) * side * 1.6;
    my += (b.vx / 300) * side * 1.6;
  }
  if (dist > 190 && state.pickups.length > 0) {
    const pk = state.pickups[0];
    const pd = Math.hypot(pk.x - p.x, pk.y - p.y) || 1;
    mx += ((pk.x - p.x) / pd) * 0.9;
    my += ((pk.y - p.y) / pd) * 0.9;
  }
  if (p.x < ARENA.left + 90) mx += 0.8;
  if (p.x > ARENA.right - 90) mx -= 0.8;
  if (p.y < ARENA.top + 80) my += 0.8;
  if (p.y > ARENA.bottom - 80) my -= 0.8;
  const m = Math.hypot(mx, my) || 1;
  const wantWeapon = target.boss ? 2 : state.enemies.length >= 7 ? 1 : 0;
  return {
    mx: mx / m, my: my / m, aimX, aimY, fire: true,
    dash: danger >= 2 && p.dashCd <= 0,
    bomb: danger >= 5 && state.bombs > 0 && state.ebullets.length > 14,
    cycleWeapon: state.weaponIndex !== wantWeapon && state.tick % 90 === 0,
  };
}

/** Pick the autopilot's shop choice: damage first, then survival systems. */
export function autopilotUpgrade(state) {
  const rank = { damage: 0, rate: 1, life: 2, bomb: 3, dash: 4, combo: 5, greed: 6, armor: 7, speed: 8, magnet: 9 };
  let best = 0;
  let bestRank = Infinity;
  state.shopChoices.forEach((id, i) => {
    const r = rank[id] ?? 10;
    if (r < bestRank) { bestRank = r; best = i; }
  });
  return best;
}

/** A compact run summary for screenshot tooling and tests. */
export function summarize(state) {
  return {
    mode: state.mode, phase: state.phase, wave: state.wave, waveName: state.waveName,
    score: state.score, coins: state.coins, lives: state.lives, kills: state.kills,
    combo: state.combo, multiplier: comboMultiplier(state.combo), bestCombo: state.bestCombo,
    graze: state.graze, bombs: state.bombs, weapon: weaponAt(state.weaponIndex).id,
    enemies: state.enemies.length, ebullets: state.ebullets.length, bullets: state.bullets.length,
    enemyTypes: new Set(state.enemies.map((e) => e.type)).size,
    boss: state.boss ? state.boss.name : null,
    bossPhase: state.boss ? bossPhaseFor(state.boss) : null,
    bossHpPct: state.boss ? Math.round((state.boss.hp / state.boss.maxHp) * 100) : null,
    pickups: state.pickups.length, particles: state.particles.length,
    achievements: state.achievements.length, time: Math.round(state.time),
  };
}
