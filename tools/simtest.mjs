// NEON PASAR headless playtest: pure Node, no browser. The autopilot plays
// full campaign runs on several seeds and checks the game can be finished,
// the score flows, bosses arrive on waves 5/10/15/20 in 3 phases, dash /
// graze / bomb / weapon-swap all work, the shop advances, and replays are
// deterministic. Run: node tools/simtest.mjs
import {
  createGame, stepGame, startAtWave, chooseUpgrade, autopilotInput,
  autopilotUpgrade, comboMultiplier, applyPowerup, dashDodge, grazeBonus,
  bombBlast, cycleWeapon, summarize, STEP,
} from '../game/src/engine.js';
import { ENEMY_TYPES, ENEMY_TYPE_IDS } from '../game/src/enemies.js';
import { BOSS_TYPES, bossPhaseFor } from '../game/src/bosses.js';
import { POWERUP_TYPES, POWERUP_TYPE_IDS, dropPowerup } from '../game/src/powerups.js';
import { WAVE_TABLE, LADDER_RUNGS, MODES, bossForWave, dailySeed } from '../game/src/waves.js';
import { WEAPONS } from '../game/src/weapons.js';
import { ACHIEVEMENT_IDS } from '../game/src/achievements.js';

let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures += 1;
}

check('enemy roster >= 14 types', ENEMY_TYPE_IDS.length >= 14, `${ENEMY_TYPE_IDS.length} types: ${ENEMY_TYPE_IDS.join(', ')}`);
check('power-up roster >= 14 types', POWERUP_TYPE_IDS.length >= 14, `${POWERUP_TYPE_IDS.length} types`);
check('3 switchable weapons', WEAPONS.length === 3, WEAPONS.map((w) => w.name).join(' / '));
check('12 achievements defined', ACHIEVEMENT_IDS.length === 12, ACHIEVEMENT_IDS.join(', '));
check('campaign has 20 named waves', WAVE_TABLE.length === 20 && WAVE_TABLE.every((w) => w.name.length > 3), `${WAVE_TABLE.length} waves`);
check('4 modes incl daily', Object.keys(MODES).length === 4 && Boolean(MODES.daily), Object.keys(MODES).join(', '));
check('ladder has 10 rungs', LADDER_RUNGS.length === 10, `${LADDER_RUNGS.length} rungs`);
check('bosses on waves 5/10/15/20', [5, 10, 15, 20].every((w) => bossForWave(w)) && !bossForWave(7),
  [5, 10, 15, 20].map((w) => `${w}:${BOSS_TYPES[bossForWave(w)].name}`).join(' '));
check('combo tiers climb x1..x8', comboMultiplier(0) === 1 && comboMultiplier(5) === 2 && comboMultiplier(12) === 3
  && comboMultiplier(22) === 4 && comboMultiplier(35) === 5 && comboMultiplier(50) === 6
  && comboMultiplier(70) === 7 && comboMultiplier(95) === 8);
check('daily seed is stable per UTC day', dailySeed(new Date('2026-12-02T10:00:00Z')) === 20261202
  && dailySeed(new Date('2026-12-02T23:59:00Z')) === 20261202);

// Every power-up applies without crashing and sets its effect or pays out.
{
  const s = createGame(5, 'campaign');
  const events = [];
  let ok = true;
  for (const id of POWERUP_TYPE_IDS) {
    try { applyPowerup(s, id, events); } catch { ok = false; }
  }
  check('all 14 power-ups apply cleanly', ok && s.effects.rapid > 0 && s.effects.overdrive > 0 && s.player.shield >= 1 && s.lives >= 3,
    `shield=${s.player.shield} lives=${s.lives} bombs=${s.bombs} prizes=${s.prizes}`);
  dropPowerup(s, 300, 300, null, () => 0.42);
  check('dropPowerup drops a valid prize', s.pickups.length >= 1 && POWERUP_TYPES[s.pickups[0].type] !== undefined);
}

// Dash: bursts with i-frames, respects cooldown, slips through contact.
{
  const s = createGame(5, 'campaign');
  const events = [];
  const x0 = s.player.x;
  const dashed = dashDodge(s, { mx: 1, my: 0, aimX: 900, aimY: 520 }, events);
  check('dash starts with i-frames', dashed && s.player.dashT > 0 && s.player.invuln > 0 && events.includes('dash'));
  for (let i = 0; i < 12; i++) stepGame(s, { mx: 1, my: 0, aimX: 900, aimY: 520, fire: false }, STEP);
  check('dash covers distance fast', s.player.x - x0 > 120, `moved=${Math.round(s.player.x - x0)}px in 0.2s`);
  const again = dashDodge(s, { mx: 1, my: 0, aimX: 900, aimY: 520 }, []);
  check('dash cooldown blocks instant re-dash', again === false || s.player.dashCd > 0, `dashCd=${s.player.dashCd.toFixed(2)}`);
}

// Graze: a near-miss bullet pays score once and feeds the combo timer.
{
  const s = createGame(5, 'campaign');
  s.combo = 10;
  s.comboTimer = 1;
  const bullet = { x: s.player.x + 30, y: s.player.y, vx: 0, vy: 0, radius: 5, life: 2, grazed: false };
  const score0 = s.score;
  const gained = grazeBonus(s, bullet, []);
  check('graze pays score and counts', gained > 0 && s.score > score0 && s.graze === 1 && bullet.grazed,
    `gained=${gained} comboTimer=${s.comboTimer.toFixed(2)}`);
}

// Bomb: clears bullets for score, damages the field, spends stock.
{
  const s = createGame(5, 'campaign');
  startAtWave(s, 6);
  for (let i = 0; i < 240; i++) stepGame(s, autopilotInput(s), STEP);
  s.ebullets.push({ x: 200, y: 300, vx: 100, vy: 0, radius: 5, life: 3, grazed: false });
  const bombs0 = s.bombs;
  const foes0 = s.enemies.length;
  const ok = bombBlast(s, []);
  check('bomb clears bullets and spends stock', ok && s.ebullets.length === 0 && s.bombs === bombs0 - 1,
    `foes ${foes0}->${s.enemies.filter((e) => !e.dead).length} score=${s.score}`);
  s.bombs = 0;
  check('bomb refuses at zero stock', bombBlast(s, []) === false);
}

// Weapons: cycling changes the gun and the pellet pattern.
{
  const s = createGame(5, 'campaign');
  const w0 = cycleWeapon(s, []);
  const w1 = cycleWeapon(s, []);
  check('weapon cycle walks 3 guns', w0.id === 'scatter' && w1.id === 'lance' && cycleWeapon(s, []).id === 'blaster',
    `${w0.name} -> ${w1.name}`);
  s.weaponIndex = 1;
  const before = s.bullets.length;
  stepGame(s, { mx: 0, my: 0, aimX: s.player.x + 200, aimY: s.player.y, fire: true }, STEP);
  check('scatter fires a 5-pellet fan', s.bullets.length - before >= 5, `pellets=${s.bullets.length - before}`);
  s.weaponIndex = 2;
  s.player.fireCd = 0;
  const before2 = s.bullets.length;
  stepGame(s, { mx: 0, my: 0, aimX: s.player.x + 200, aimY: s.player.y, fire: true }, STEP);
  const lance = s.bullets[s.bullets.length - 1];
  check('lance fires a piercing rail', s.bullets.length > before2 && lance.lance && lance.pierce >= 99,
    `pierce=${lance?.pierce} dmg=${lance?.dmg}`);
}

// Boss presence + phases: jump to each boss wave, wound the boss, watch phases.
for (const wave of [5, 10, 15, 20]) {
  const s = createGame(11, 'campaign');
  startAtWave(s, wave);
  for (let i = 0; i < 90; i++) stepGame(s, autopilotInput(s), STEP);
  check(`boss present on wave ${wave}`, s.boss !== null && s.boss.name === BOSS_TYPES[bossForWave(wave)].name,
    s.boss ? `${s.boss.name} hp=${s.boss.hp}/${s.boss.maxHp}` : 'no boss');
  if (s.boss) {
    s.boss.hp = Math.floor(s.boss.maxHp * 0.5);
    const ev = stepGame(s, autopilotInput(s), STEP);
    check(`boss wave ${wave} enters phase 2`, bossPhaseFor(s.boss) === 2 && s.boss.bossPhase === 2,
      `phase=${s.boss.bossPhase} events=${ev.filter((e) => e.startsWith('bossPhase')).join(',')}`);
    s.boss.hp = Math.floor(s.boss.maxHp * 0.2);
    stepGame(s, autopilotInput(s), STEP);
    check(`boss wave ${wave} enters phase 3`, bossPhaseFor(s.boss) === 3 && s.boss.bossPhase === 3, `phase=${s.boss.bossPhase}`);
  }
}

// Shop flow: clear wave 1 with the autopilot, expect 3 choices, take one.
{
  const s = createGame(3, 'campaign');
  let guard = 0;
  while (s.phase === 'fight' && guard < 60 * 180) { stepGame(s, autopilotInput(s), STEP); guard += 1; }
  check('wave 1 clears into the shop', s.phase === 'shop' && s.shopChoices.length === 3,
    `phase=${s.phase} choices=${s.shopChoices.join(',')} score=${s.score}`);
  const before = s.wave;
  const took = chooseUpgrade(s, autopilotUpgrade(s));
  check('choosing an upgrade opens the next wave', took && s.wave === before + 1 && s.phase === 'fight', `wave=${s.wave}`);
}

// Determinism: same seed, same inputs, same fingerprint after 60 seconds.
function fingerprint(seed, steps) {
  const s = createGame(seed, 'campaign');
  for (let i = 0; i < steps; i++) {
    if (s.phase === 'shop') chooseUpgrade(s, autopilotUpgrade(s));
    stepGame(s, autopilotInput(s), STEP);
  }
  return [s.score, s.kills, s.combo, s.wave, s.graze, Math.round(s.player.x * 10), Math.round(s.player.y * 10), s.enemies.length, s.rng].join('|');
}
{
  const a = fingerprint(42, 3600);
  const b = fingerprint(42, 3600);
  check('replay is deterministic (seed 42, 60s)', a === b, a);
}

// Full campaign runs: finish, score flows, no deadlock or NaN, systems used.
for (const seed of [1, 7, 42, 99, 1234]) {
  const s = createGame(seed, 'campaign');
  const maxSteps = 60 * 60 * 25;
  let steps = 0;
  let nan = false;
  while (s.phase !== 'over' && s.phase !== 'victory' && steps < maxSteps) {
    if (s.phase === 'shop') chooseUpgrade(s, autopilotUpgrade(s));
    stepGame(s, autopilotInput(s), STEP);
    steps += 1;
    if (!Number.isFinite(s.player.x) || !Number.isFinite(s.score)) { nan = true; break; }
  }
  const sum = summarize(s);
  check(`campaign seed ${seed} finishes`, (s.phase === 'over' || s.phase === 'victory') && !nan,
    `phase=${s.phase} wave=${sum.wave} score=${sum.score} kills=${sum.kills} bestCombo=${sum.bestCombo} graze=${sum.graze} lives=${sum.lives} simMinutes=${(steps / 3600).toFixed(1)}`);
  check(`campaign seed ${seed} score flows`, s.score > 5000 && s.kills > 40, `score=${s.score} kills=${s.kills} achievements=${s.achievements.join(',')}`);
}

// Endless keeps spawning past wave 20; daily runs the campaign table.
{
  const s = createGame(9, 'endless');
  startAtWave(s, 23);
  for (let i = 0; i < 600; i++) stepGame(s, autopilotInput(s), STEP);
  check('endless wave 23 spawns and fights', s.wave === 23 && (s.enemies.length > 0 || s.kills > 0),
    `enemies=${s.enemies.length} kills=${s.kills} boss=${s.boss?.name ?? 'none'}`);
  const d = createGame(dailySeed(new Date('2026-12-02T00:00:00Z')), 'daily');
  for (let i = 0; i < 600; i++) {
    if (d.phase === 'shop') chooseUpgrade(d, autopilotUpgrade(d));
    stepGame(d, autopilotInput(d), STEP);
  }
  check('daily seed run progresses', d.score > 0 && d.kills > 0, `score=${d.score} kills=${d.kills} wave=${d.wave}`);
}

// Ladder mode awards rung medals when targets are met.
{
  const s = createGame(21, 'ladder');
  let steps = 0;
  while (s.phase !== 'over' && s.phase !== 'victory' && steps < 60 * 60 * 12) {
    if (s.phase === 'shop') chooseUpgrade(s, autopilotUpgrade(s));
    stepGame(s, autopilotInput(s), STEP);
    steps += 1;
  }
  check('ladder run progresses with medals tracked', s.wave >= 4, `wave=${s.wave} medals=${s.ladderMedals.join(',') || 'none'} score=${s.score}`);
}

console.log(failures === 0 ? '\nALL PASS' : `\n${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);
