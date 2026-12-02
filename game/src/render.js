// NEON PASAR rendering: one 1280x720 canvas, all vector-drawn. Score sits
// on top, lives in the left corner, wave and combo on the right — the
// classic arcade frame — with weapon, dash and bomb readouts underneath.
// Every foe has its own silhouette, elites wear crowns, bosses carry a
// 3-segment phase bar, and the market glows brighter than v1 so the game
// reads at contact-sheet size.

import { FIELD, ARENA, comboMultiplier, maxBombs } from './engine.js';
import { POWERUP_TYPES } from './powerups.js';
import { MODES, MODE_IDS, LADDER_RUNGS, ladderRungForWave, medalForRun } from './waves.js';
import { weaponAt } from './weapons.js';
import { ACHIEVEMENTS, ACHIEVEMENT_IDS } from './achievements.js';
import { bossPhaseFor } from './bosses.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_SHOP = 'shop';
export const SCREEN_OVER = 'over';
export const SCREEN_VICTORY = 'victory';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_HELP = 'help';

const FONT = "'Arial Black', Arial, sans-serif";
const FONT2 = "Arial, Helvetica, sans-serif";

function text(ctx, str, x, y, size, color, align = 'center', font = FONT) {
  ctx.fillStyle = color;
  ctx.font = `${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function outlinedText(ctx, str, x, y, size, color, align = 'center') {
  ctx.font = `${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(3, size / 7);
  ctx.strokeStyle = 'rgba(10,4,30,0.9)';
  ctx.strokeText(str, x, y);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function glowCircle(ctx, x, y, r, color, alpha = 0.35) {
  const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, color);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function formatScore(n) {
  return n.toLocaleString('en-US');
}

/** The neon night-market arena: stalls, string lights, glowing floor. */
export function drawArena(ctx, state) {
  const t = state.time;
  const bg = ctx.createLinearGradient(0, 0, 0, FIELD.height);
  bg.addColorStop(0, '#160a33');
  bg.addColorStop(0.55, '#1d0b3d');
  bg.addColorStop(1, '#12072a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  glowCircle(ctx, 220, 320, 360, '#ff2e88', 0.17);
  glowCircle(ctx, 1080, 280, 360, '#00d5ff', 0.16);
  glowCircle(ctx, 640, 620, 440, '#7b2eff', 0.13);
  glowCircle(ctx, 640, 400, 520, '#3d1a78', 0.10);

  // Floor grid, brighter than v1 so movement reads at thumbnail size.
  ctx.strokeStyle = 'rgba(140,110,255,0.16)';
  ctx.lineWidth = 1;
  for (let x = ARENA.left; x <= ARENA.right; x += 60) {
    ctx.beginPath(); ctx.moveTo(x, ARENA.top); ctx.lineTo(x, ARENA.bottom); ctx.stroke();
  }
  for (let y = ARENA.top; y <= ARENA.bottom; y += 60) {
    ctx.beginPath(); ctx.moveTo(ARENA.left, y); ctx.lineTo(ARENA.right, y); ctx.stroke();
  }

  // Market name along the bottom edge, clear of the HUD and the action.
  ctx.save();
  ctx.globalAlpha = 0.6;
  text(ctx, '★ NEON PASAR ★ 24 JAM', 640, 668, 17, '#ffd23f');
  ctx.restore();
  // Stall sign stacked at the top-left: the game's name, readable at
  // contact-sheet size, drawn behind the action like painted scenery.
  ctx.save();
  ctx.globalAlpha = 0.5;
  text(ctx, 'NEON', 108, 154, 26, '#00e5ff');
  text(ctx, 'PASAR', 108, 182, 26, '#ff2e88');
  ctx.restore();

  // String lights across the top of the arena, gently swaying.
  const bulbColors = ['#ff5964', '#ffd23f', '#4dd8ff', '#7bf56b', '#ff9de2', '#ffb703'];
  for (let row = 0; row < 2; row++) {
    const baseY = ARENA.top + 14 + row * 26;
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(ARENA.left, baseY);
    for (let x = ARENA.left; x <= ARENA.right; x += 40) {
      ctx.lineTo(x, baseY + Math.sin(x / 180 + row) * 10);
    }
    ctx.stroke();
    for (let i = 0; i < 22; i++) {
      const x = ARENA.left + 30 + i * 54 + (row ? 26 : 0);
      const y = baseY + Math.sin(x / 180 + row) * 10 + 12;
      const c = bulbColors[(i + row * 3) % bulbColors.length];
      glowCircle(ctx, x, y, 20, c, 0.35 + Math.sin(t * 3 + i) * 0.08);
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.ellipse(x, y, 5.5, 8, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Arena frame with a double neon edge.
  ctx.strokeStyle = '#00e5ff';
  ctx.lineWidth = 3;
  roundRect(ctx, ARENA.left, ARENA.top, ARENA.right - ARENA.left, ARENA.bottom - ARENA.top, 14);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,46,136,0.55)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, ARENA.left + 5, ARENA.top + 5, ARENA.right - ARENA.left - 10, ARENA.bottom - ARENA.top - 10, 10);
  ctx.stroke();

  // Stall awnings along the bottom edge.
  const awnColors = ['#ff2e88', '#00c2d1', '#ffb703', '#ff5964', '#7b2eff'];
  for (let i = 0; i < 10; i++) {
    const x = i * 128;
    ctx.fillStyle = awnColors[i % awnColors.length];
    ctx.beginPath();
    ctx.moveTo(x, 720);
    ctx.lineTo(x + 14, 692);
    ctx.lineTo(x + 114, 692);
    ctx.lineTo(x + 128, 720);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (let s = 0; s < 3; s++) ctx.fillRect(x + 30 + s * 26, 696, 12, 20);
  }
}

function drawHeart(ctx, x, y, s, filled) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.beginPath();
  ctx.moveTo(0, 10);
  ctx.bezierCurveTo(-16, -4, -9, -16, 0, -7);
  ctx.bezierCurveTo(9, -16, 16, -4, 0, 10);
  ctx.closePath();
  ctx.fillStyle = filled ? '#ff2e63' : 'rgba(255,255,255,0.14)';
  ctx.fill();
  if (filled) {
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.ellipse(-5, -6, 3.4, 2.2, -0.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Top HUD: score centred, lives left, wave right, systems below.
 *  minimal=true draws only the top band (shop / end screens). */
export function drawHUD(ctx, state, meta, minimal = false) {
  ctx.fillStyle = 'rgba(8,3,24,0.9)';
  ctx.fillRect(0, 0, FIELD.width, 100);
  ctx.fillStyle = '#ff2e88';
  ctx.fillRect(0, 100, FIELD.width, 3);

  text(ctx, 'LIVES', 92, 24, 16, '#ffb3c9');
  for (let i = 0; i < Math.max(3, state.lives); i++) {
    drawHeart(ctx, 40 + i * 38, 56, 1.15, i < state.lives);
  }
  if (state.player.shield > 0) text(ctx, `SHIELD x${state.player.shield}`, 92, 86, 14, '#a0e7ff');

  text(ctx, 'SCORE', 640, 22, 17, '#ffe66d');
  outlinedText(ctx, formatScore(state.score), 640, 56, 42, '#ffffff');
  text(ctx, `HI ${formatScore(Math.max(meta.best, state.score))}`, 640, 88, 14, '#9d8cff');

  const waveLabel = state.mode === 'endless' ? `WAVE ${state.wave}` : `WAVE ${state.wave}/20`;
  outlinedText(ctx, waveLabel, 1090, 40, 33, '#4dd8ff');
  text(ctx, state.waveName.toUpperCase(), 1090, 70, 14, '#cdbfff');
  text(ctx, `KILLS ${state.kills} · GRAZE ${state.graze}`, 1090, 90, 13, '#ffd23f');

  if (minimal) return;
  // Combo meter: the x8 risk ladder, big on the right edge.
  const mult = comboMultiplier(state.combo);
  if (state.combo >= 2) {
    ctx.fillStyle = 'rgba(8,3,24,0.66)';
    roundRect(ctx, 1096, 150, 142, 110, 12);
    ctx.fill();
    const pulse = 1 + Math.sin(state.time * 8) * 0.04;
    ctx.save();
    ctx.translate(1167, 188);
    ctx.scale(pulse, pulse);
    outlinedText(ctx, `x${mult}`, 0, 0, 54, mult >= 7 ? '#ff2e88' : mult >= 4 ? '#ffb703' : '#ffe66d');
    ctx.restore();
    text(ctx, `COMBO ${state.combo}`, 1167, 226, 18, '#ffffff');
    const frac = Math.max(0, state.comboTimer / 3);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(1107, 240, 120, 9);
    ctx.fillStyle = mult >= 6 ? '#ff2e88' : '#ffd23f';
    ctx.fillRect(1107, 240, 120 * frac, 9);
  }

  // Weapon / dash / bomb readouts, bottom-right above hostiles.
  const weapon = weaponAt(state.weaponIndex);
  ctx.fillStyle = 'rgba(8,3,24,0.66)';
  roundRect(ctx, 1036, 566, 202, 76, 10);
  ctx.fill();
  text(ctx, weapon.name, 1137, 584, 15, weapon.color);
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i === state.weaponIndex ? weaponAt(i).color : 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.arc(1107 + i * 30, 604, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  const dashReady = state.player.dashCd <= 0;
  text(ctx, dashReady ? 'DASH READY' : 'DASH …', 1082, 626, 12, dashReady ? '#7bf56b' : '#8a7fb8');
  text(ctx, `BOMBS x${state.bombs}`, 1180, 626, 12, state.bombs > 0 ? '#ffb703' : '#8a7fb8');

  // Active power-up chips, bottom-left.
  let chipX = 48;
  for (const [id, left] of Object.entries(state.effects)) {
    if (left <= 0) continue;
    const def = POWERUP_TYPES[id];
    ctx.fillStyle = 'rgba(8,3,24,0.82)';
    roundRect(ctx, chipX, 646, 62, 34, 7);
    ctx.fill();
    ctx.strokeStyle = def.color;
    ctx.lineWidth = 2;
    ctx.stroke();
    text(ctx, def.short, chipX + 31, 660, 15, def.color);
    ctx.fillStyle = def.color;
    ctx.fillRect(chipX + 5, 673, 52 * Math.min(1, left / def.duration), 3);
    chipX += 70;
  }

  const hostiles = state.enemies.length + state.spawnQueue.length + (state.boss ? 1 : 0);
  text(ctx, `HOSTILES ${hostiles}`, 1170, 656, 16, '#ff8fab');
  text(ctx, MODES[state.mode].name, 1170, 676, 12, '#9d8cff');
}

/** Boss bar split into 3 phase segments, name and phase written inside. */
export function drawBossBar(ctx, state) {
  const boss = state.boss;
  if (!boss) return;
  const w = 760;
  const x = 640 - w / 2;
  const y = 108;
  ctx.fillStyle = 'rgba(0,0,0,0.75)';
  roundRect(ctx, x, y, w, 26, 10);
  ctx.fill();
  const frac = Math.max(0, boss.hp / boss.maxHp);
  const phase = bossPhaseFor(boss);
  const grad = ctx.createLinearGradient(x, 0, x + w, 0);
  grad.addColorStop(0, '#ff2e63');
  grad.addColorStop(1, '#ffb703');
  ctx.fillStyle = grad;
  if (frac > 0) {
    roundRect(ctx, x + 2, y + 2, (w - 4) * frac, 22, 8);
    ctx.fill();
  }
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, 26, 10);
  ctx.stroke();
  // Phase ticks at the thirds.
  ctx.strokeStyle = 'rgba(10,4,30,0.85)';
  ctx.lineWidth = 3;
  for (const f of [1 / 3, 2 / 3]) {
    ctx.beginPath();
    ctx.moveTo(x + w * f, y + 2);
    ctx.lineTo(x + w * f, y + 24);
    ctx.stroke();
  }
  outlinedText(ctx, `${boss.name} · PHASE ${phase}/3`, 640, y + 14, 16, '#ffffff');
}

function drawEyes(ctx, x, y, gap, r = 3.2, angry = false) {
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(x - gap, y, r + 1.6, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x + gap, y, r + 1.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#14102a';
  ctx.beginPath(); ctx.arc(x - gap, y + 0.6, r, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x + gap, y + 0.6, r, 0, Math.PI * 2); ctx.fill();
  if (angry) {
    ctx.strokeStyle = '#14102a';
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(x - gap - 5, y - 8); ctx.lineTo(x - gap + 4, y - 4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + gap + 5, y - 8); ctx.lineTo(x + gap - 4, y - 4); ctx.stroke();
  }
}

function drawCrown(ctx, x, y, s) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = '#ffd23f';
  ctx.beginPath();
  ctx.moveTo(-10, 4);
  ctx.lineTo(-10, -5);
  ctx.lineTo(-4, 0);
  ctx.lineTo(0, -8);
  ctx.lineTo(4, 0);
  ctx.lineTo(10, -5);
  ctx.lineTo(10, 4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawHpBar(ctx, e) {
  if (e.hp >= e.maxHp || e.boss) return;
  const w = e.radius * 2;
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(e.x - w / 2, e.y - e.radius - 12, w, 5);
  ctx.fillStyle = e.elite ? '#ffd23f' : '#7bf56b';
  ctx.fillRect(e.x - w / 2, e.y - e.radius - 12, w * Math.max(0, e.hp / e.maxHp), 5);
}

/** One silhouette per foe: lantern, kite, drum, melon, turret and friends. */
export function drawEnemy(ctx, state, e) {
  const t = state.time;
  const flash = e.flash > 0.055;
  const body = flash ? '#ffffff' : e.color;
  glowCircle(ctx, e.x, e.y, e.radius * 2.5, e.color, e.elite ? 0.32 : 0.22);
  ctx.save();
  ctx.translate(e.x, e.y);
  ctx.scale(e.elite ? 1.32 : 1.18, e.elite ? 1.32 : 1.18);

  if (e.type === 'chaser') {
    ctx.fillStyle = body;
    roundRect(ctx, -16, -20, 32, 40, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(20,16,42,0.5)';
    ctx.lineWidth = 2;
    for (const off of [-8, 0, 8]) { ctx.beginPath(); ctx.moveTo(off, -19); ctx.lineTo(off, 19); ctx.stroke(); }
    ctx.fillStyle = '#14102a';
    ctx.fillRect(-5, -25, 10, 5);
    drawEyes(ctx, 0, -2, 7);
  } else if (e.type === 'darter') {
    ctx.rotate(Math.atan2(e.vy, e.vx) + Math.PI / 2);
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(0, -21); ctx.lineTo(14, 2); ctx.lineTo(0, 17); ctx.lineTo(-14, 2);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = body;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 17);
    ctx.quadraticCurveTo(8 * Math.sin(t * 9 + e.phase), 31, 0, 42);
    ctx.stroke();
    drawEyes(ctx, 0, -4, 5, 2.6);
  } else if (e.type === 'brute') {
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.arc(0, 0, 32, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff3d6';
    ctx.beginPath(); ctx.arc(0, 0, 22, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#b3541e';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, 27, 0, Math.PI * 2); ctx.stroke();
    drawEyes(ctx, 0, -4, 8, 3.4, true);
    ctx.strokeStyle = '#14102a';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 9, 7, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
  } else if (e.type === 'sniper') {
    const aim = Math.atan2(state.player.y - e.y, state.player.x - e.x);
    if (e.fireCd < 0.45) {
      ctx.save();
      ctx.rotate(aim);
      ctx.strokeStyle = 'rgba(255,46,99,0.55)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath(); ctx.moveTo(20, 0); ctx.lineTo(250, 0); ctx.stroke();
      ctx.restore();
    }
    ctx.rotate(aim + Math.PI / 2);
    ctx.fillStyle = body;
    roundRect(ctx, -11, -21, 22, 40, 6);
    ctx.fill();
    ctx.fillStyle = '#fff3d6';
    ctx.fillRect(-11, -6, 22, 6);
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(0, -21); ctx.quadraticCurveTo(6, -29, 3, -35); ctx.stroke();
    glowCircle(ctx, 3, -35, 10, '#ffd23f', 0.8);
    drawEyes(ctx, 0, 4, 5, 2.6, true);
  } else if (e.type === 'splitter' || e.type === 'mini') {
    const r = e.radius;
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(20,80,20,0.55)';
    ctx.lineWidth = 2.4;
    for (const off of [-0.55, 0, 0.55]) {
      ctx.beginPath();
      ctx.ellipse(off * r, 0, r * 0.32, r * 0.92, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    drawEyes(ctx, 0, -2, r * 0.34, r > 15 ? 3 : 2.2);
  } else if (e.type === 'dasher') {
    const aim = e.dashState === 1
      ? Math.atan2(e.dashY - e.y, e.dashX - e.x)
      : Math.atan2(e.vy, e.vx);
    if (e.dashState === 1) {
      ctx.save();
      ctx.rotate(aim);
      ctx.strokeStyle = `rgba(255,46,99,${0.5 + Math.sin(t * 30) * 0.3})`;
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 6]);
      ctx.beginPath(); ctx.moveTo(20, 0); ctx.lineTo(310, 0); ctx.stroke();
      ctx.restore();
    }
    ctx.rotate(aim + Math.PI / 2);
    ctx.fillStyle = e.dashState === 1 && Math.sin(t * 30) > 0 ? '#ffffff' : body;
    ctx.beginPath();
    ctx.moveTo(0, -23); ctx.lineTo(16, 15); ctx.lineTo(-16, 15);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#14102a';
    ctx.beginPath(); ctx.arc(-13, 16, 5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(13, 16, 5, 0, Math.PI * 2); ctx.fill();
    drawEyes(ctx, 0, -2, 5, 2.6, true);
  } else if (e.type === 'orbiter') {
    ctx.strokeStyle = body;
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(0, 0, 18, t * 2.4 + e.phase, t * 2.4 + e.phase + 4.4); ctx.stroke();
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.arc(0, 0, 12, 0, Math.PI * 2); ctx.fill();
    drawEyes(ctx, 0, -1, 4.5, 2.4);
  } else if (e.type === 'guard') {
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.arc(0, 4, 18, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2ec4b6';
    ctx.beginPath();
    ctx.arc(0, -4, 25, Math.PI, 0);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#14102a';
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(0, -29); ctx.lineTo(0, -35); ctx.stroke();
    drawEyes(ctx, 0, 4, 6, 2.8);
    if (e.shield > 0) {
      const aim = Math.atan2(state.player.y - e.y, state.player.x - e.x);
      ctx.save();
      ctx.rotate(aim);
      ctx.strokeStyle = 'rgba(160,231,255,0.9)';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(0, 0, 28, -0.9, 0.9); ctx.stroke();
      ctx.restore();
    }
  } else if (e.type === 'healer') {
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.arc(0, 2, 17, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(0, -14, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-2.4, -6, 4.8, 13);
    ctx.fillRect(-6.5, -2, 13, 4.8);
    if (e.healCd > 1.35) {
      ctx.strokeStyle = 'rgba(138,255,209,0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, 26 + Math.sin(t * 6) * 3, 0, Math.PI * 2); ctx.stroke();
    }
  } else if (e.type === 'bomber') {
    const armed = e.dashTimer > 0;
    ctx.fillStyle = armed && Math.sin(t * 26) > 0 ? '#ffffff' : body;
    ctx.beginPath(); ctx.arc(0, 2, 16, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(0, -13); ctx.quadraticCurveTo(7, -22, 4, -28); ctx.stroke();
    glowCircle(ctx, 4, -28, 11, '#ffd23f', 0.85);
    drawEyes(ctx, 0, 0, 5.5, 2.7, true);
    if (armed) {
      ctx.strokeStyle = 'rgba(255,89,100,0.6)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, 98, 0, Math.PI * 2); ctx.stroke();
    }
  } else if (e.type === 'weaver') {
    ctx.strokeStyle = body;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-20, 10 * Math.sin(t * 5 + e.phase));
    ctx.quadraticCurveTo(0, -16, 20, 10 * Math.cos(t * 5 + e.phase));
    ctx.stroke();
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.arc(0, 0, 13, 0, Math.PI * 2); ctx.fill();
    drawEyes(ctx, 0, -1, 5, 2.5);
  } else if (e.type === 'turret') {
    ctx.fillStyle = '#3a2a12';
    ctx.beginPath(); ctx.arc(0, 0, 21, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = body;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, 21, 0, Math.PI * 2); ctx.stroke();
    ctx.save();
    ctx.rotate(e.age * 0.7 + e.phase);
    ctx.fillStyle = body;
    for (let i = 0; i < 6; i++) {
      ctx.save();
      ctx.rotate((i / 6) * Math.PI * 2);
      ctx.fillRect(12, -3, 12, 6);
      ctx.restore();
    }
    ctx.restore();
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.arc(0, 0, 11, 0, Math.PI * 2); ctx.fill();
    drawEyes(ctx, 0, -1, 4.5, 2.3, true);
  } else if (e.type === 'carrier') {
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(0, -28); ctx.lineTo(20, 0); ctx.lineTo(0, 22); ctx.lineTo(-20, 0);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(20,16,42,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-20, 0); ctx.lineTo(20, 0); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -28); ctx.lineTo(0, 22); ctx.stroke();
    ctx.fillStyle = '#ff9de2';
    ctx.beginPath(); ctx.arc(-9, 14, 5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(9, 14, 5, 0, Math.PI * 2); ctx.fill();
    drawEyes(ctx, 0, -5, 6, 2.6);
  } else {
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.arc(0, 0, e.radius, 0, Math.PI * 2); ctx.fill();
    drawEyes(ctx, 0, -1, 6);
  }

  ctx.restore();
  if (e.elite) drawCrown(ctx, e.x, e.y - e.radius - 16, 1);
  drawHpBar(ctx, e);
}

/** Bosses: bigger silhouettes with a phase-coloured aura and telegraphs. */
export function drawBoss(ctx, state, boss) {
  const t = state.time;
  const phase = bossPhaseFor(boss);
  const flash = boss.flash > 0.055;
  const body = flash ? '#ffffff' : boss.color;
  const aura = phase === 3 ? '#ff2e63' : phase === 2 ? '#ffb703' : boss.color;
  glowCircle(ctx, boss.x, boss.y, boss.radius * 2.8, aura, 0.3 + Math.sin(t * 4) * 0.06);
  ctx.save();
  ctx.translate(boss.x, boss.y);
  ctx.scale(1.12, 1.12);

  if (boss.type === 'barongsai') {
    // Lion-dance mane: spiked ring around a fanged mask.
    ctx.fillStyle = '#ff2e63';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + Math.sin(t * 3) * 0.05;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a - 0.16) * 44, Math.sin(a - 0.16) * 44);
      ctx.lineTo(Math.cos(a) * 66, Math.sin(a) * 66);
      ctx.lineTo(Math.cos(a + 0.16) * 44, Math.sin(a + 0.16) * 44);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.arc(0, 0, 50, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff3d6';
    ctx.beginPath(); ctx.arc(0, 8, 34, 0, Math.PI * 2); ctx.fill();
    drawEyes(ctx, 0, -6, 14, 5.5, true);
    ctx.fillStyle = '#14102a';
    ctx.beginPath(); ctx.ellipse(0, 16, 15, 8, 0, 0, Math.PI); ctx.fill();
    ctx.fillStyle = '#ffffff';
    for (const fx of [-10, -3, 4, 11]) {
      ctx.beginPath();
      ctx.moveTo(fx - 3, 13); ctx.lineTo(fx, 21); ctx.lineTo(fx + 3, 13);
      ctx.closePath(); ctx.fill();
    }
    if (boss.dashState === 1) {
      ctx.strokeStyle = `rgba(255,46,99,${0.55 + Math.sin(t * 30) * 0.3})`;
      ctx.lineWidth = 4;
      ctx.setLineDash([10, 7]);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(boss.dashX - boss.x, boss.dashY - boss.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  } else if (boss.type === 'dragon') {
    ctx.save();
    ctx.rotate(Math.sin(t * 1.4) * 0.2);
    // Horns and whiskers.
    ctx.strokeStyle = '#ffe66d';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(-34, -30); ctx.quadraticCurveTo(-52, -48, -44, -62); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(34, -30); ctx.quadraticCurveTo(52, -48, 44, -62); ctx.stroke();
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(-24, 8); ctx.quadraticCurveTo(-52, 14, -62, 4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(24, 8); ctx.quadraticCurveTo(52, 14, 62, 4); ctx.stroke();
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.ellipse(0, 0, 58, 42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe66d';
    ctx.beginPath(); ctx.arc(-30, -20, 11, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(30, -20, 11, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    drawEyes(ctx, 0, -8, 15, 5.5, true);
    ctx.fillStyle = '#14102a';
    ctx.beginPath(); ctx.ellipse(0, 14, 17, 9, 0, 0, Math.PI); ctx.fill();
    ctx.fillStyle = '#ffffff';
    for (const fx of [-12, -4, 4, 12]) {
      ctx.beginPath();
      ctx.moveTo(fx - 3, 11); ctx.lineTo(fx, 20); ctx.lineTo(fx + 3, 11);
      ctx.closePath(); ctx.fill();
    }
  } else if (boss.type === 'warlord') {
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.arc(0, 0, 58, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff3d6';
    ctx.beginPath(); ctx.arc(0, 0, 40, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#6d28a8';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(0, 0, 49, 0, Math.PI * 2); ctx.stroke();
    ctx.save();
    ctx.rotate(-0.6 + Math.sin(t * 6) * 0.3);
    ctx.fillStyle = '#ffb703';
    ctx.fillRect(-62, -4, 26, 8);
    ctx.restore();
    ctx.save();
    ctx.rotate(0.6 - Math.sin(t * 6) * 0.3);
    ctx.fillStyle = '#ffb703';
    ctx.fillRect(36, -4, 26, 8);
    ctx.restore();
    drawEyes(ctx, 0, -8, 14, 5.5, true);
    ctx.fillStyle = '#14102a';
    ctx.beginPath(); ctx.ellipse(0, 14, 15, 8, 0, 0, Math.PI); ctx.fill();
    ctx.fillStyle = '#ffffff';
    for (const fx of [-9, -2, 5]) {
      ctx.beginPath();
      ctx.moveTo(fx - 3, 11); ctx.lineTo(fx, 19); ctx.lineTo(fx + 3, 11);
      ctx.closePath(); ctx.fill();
    }
  } else {
    // Night King: dark mask, glowing eyes, jagged crown, fanged grin.
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.arc(0, 0, 64, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#0a1c38';
    ctx.beginPath(); ctx.arc(0, 4, 46, 0, Math.PI * 2); ctx.fill();
    drawCrown(ctx, 0, -56, 2.4);
    ctx.fillStyle = '#4dd8ff';
    glowCircle(ctx, -16, -8, 16, '#4dd8ff', 0.7);
    glowCircle(ctx, 16, -8, 16, '#4dd8ff', 0.7);
    ctx.beginPath(); ctx.arc(-16, -8, 5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(16, -8, 5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#4dd8ff';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-24, -20); ctx.lineTo(-9, -14); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(24, -20); ctx.lineTo(9, -14); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(0, 16, 18, 9, 0, 0, Math.PI); ctx.fill();
    ctx.fillStyle = '#0a1c38';
    for (const fx of [-12, -4, 4, 12]) ctx.fillRect(fx - 1.5, 10, 3, 12);
  }

  ctx.restore();
  // Phase pips above the boss.
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i < phase ? aura : 'rgba(255,255,255,0.2)';
    ctx.beginPath();
    ctx.arc(boss.x - 22 + i * 22, boss.y - boss.radius - 16, 6, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** The player: a lantern-kite ship with flame, shield ring and dash ghosts. */
export function drawPlayer(ctx, state) {
  const p = state.player;
  const weapon = weaponAt(state.weaponIndex);
  for (const g of state.ghosts) {
    ctx.save();
    ctx.globalAlpha = 0.35 * (g.life / g.maxLife);
    ctx.translate(g.x, g.y);
    ctx.rotate(g.angle + Math.PI / 2);
    ctx.fillStyle = '#4dd8ff';
    ctx.beginPath();
    ctx.moveTo(0, -18); ctx.lineTo(12, 12); ctx.lineTo(0, 6); ctx.lineTo(-12, 12);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  if (p.invuln > 0 && p.dashT <= 0 && Math.sin(state.time * 24) > 0.3) return;
  glowCircle(ctx, p.x, p.y, 56, weapon.color, 0.3);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.aimAngle + Math.PI / 2);
  // Engine flame.
  const flame = 12 + Math.sin(state.time * 22) * 4 + (p.dashT > 0 ? 16 : 0);
  ctx.fillStyle = '#ffb703';
  ctx.beginPath();
  ctx.moveTo(-6, 14); ctx.lineTo(0, 14 + flame); ctx.lineTo(6, 14);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ff5964';
  ctx.beginPath();
  ctx.moveTo(-3.5, 14); ctx.lineTo(0, 14 + flame * 0.6); ctx.lineTo(3.5, 14);
  ctx.closePath(); ctx.fill();
  // Hull.
  ctx.fillStyle = '#4dd8ff';
  ctx.beginPath();
  ctx.moveTo(0, -20); ctx.lineTo(13, 13); ctx.lineTo(0, 7); ctx.lineTo(-13, 13);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(0, -4, 5.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = weapon.color;
  ctx.fillRect(-2, -26, 4, 9);
  if (p.muzzle > 0) glowCircle(ctx, 0, -30, 16, weapon.color, 0.85);
  ctx.restore();
  if (p.shield > 0) {
    ctx.strokeStyle = `rgba(160,231,255,${0.65 + Math.sin(state.time * 5) * 0.2})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(p.x, p.y, 27, 0, Math.PI * 2); ctx.stroke();
  }
  // Graze ring hint while dashing.
  if (p.dashT > 0) {
    ctx.strokeStyle = 'rgba(160,231,255,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(p.x, p.y, 36, 0, Math.PI * 2); ctx.stroke();
  }
}

function drawBullets(ctx, state) {
  for (const b of state.bullets) {
    ctx.strokeStyle = b.color;
    ctx.lineWidth = b.lance ? 4.5 : 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(b.px - (b.x - b.px) * 0.8, b.py - (b.y - b.py) * 0.8);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    glowCircle(ctx, b.x, b.y, b.lance ? 13 : 9, b.color, 0.5);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(b.x, b.y, b.lance ? 3.2 : 2.5, 0, Math.PI * 2); ctx.fill();
  }
  for (const b of state.ebullets) {
    glowCircle(ctx, b.x, b.y, 15, '#ff2e63', 0.5);
    ctx.fillStyle = '#ff2e63';
    ctx.beginPath(); ctx.arc(b.x, b.y, 5.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(b.x, b.y, 2.2, 0, Math.PI * 2); ctx.fill();
  }
}

function drawPickups(ctx, state) {
  const labelled = [];
  for (const pk of state.pickups) {
    if (pk.life < 3 && Math.sin(state.time * 14) > 0.4) continue;
    glowCircle(ctx, pk.x, pk.y, 30, pk.color, 0.4);
    ctx.save();
    ctx.translate(pk.x, pk.y);
    ctx.rotate(Math.PI / 4 + Math.sin(pk.age * 3) * 0.15);
    ctx.fillStyle = 'rgba(10,4,30,0.9)';
    ctx.fillRect(-13, -13, 26, 26);
    ctx.strokeStyle = pk.color;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(-13, -13, 26, 26);
    ctx.restore();
    text(ctx, pk.short, pk.x, pk.y + 1, 11, pk.color);
    // Name labels de-overlap: skip when another label sits within 56px.
    if (!labelled.some((q) => Math.hypot(q.x - pk.x, q.y - pk.y) < 56)) {
      labelled.push(pk);
      text(ctx, pk.name, pk.x, pk.y + 26, 10, pk.color, 'center', FONT2);
    }
  }
}

function drawFx(ctx, state) {
  for (const ring of state.rings) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, ring.life / ring.maxLife) * 0.85;
    ctx.strokeStyle = ring.color;
    ctx.lineWidth = ring.width;
    ctx.beginPath(); ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
  for (const pt of state.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.color;
    ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  for (const f of state.floaters.slice(-12)) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, f.life / 0.4);
    outlinedText(ctx, f.text, f.x, Math.max(136, f.y), f.size, f.color);
    ctx.restore();
  }
}

/** Wave banners, achievement toasts and wave-1 tutorial prompts. */
export function drawBanner(ctx, state) {
  if (state.banner.t > 0 && state.banner.text) {
    const a = Math.min(1, state.banner.t / 0.4);
    ctx.save();
    ctx.globalAlpha = a;
    outlinedText(ctx, state.banner.text, 640, 330, 52, '#ffffff');
    text(ctx, state.banner.sub, 640, 372, 21, '#ffe66d');
    ctx.restore();
  }
  if (state.toast.t > 0 && state.toast.text) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, state.toast.t / 0.4);
    ctx.fillStyle = 'rgba(8,3,24,0.85)';
    roundRect(ctx, 470, 140, 340, 52, 10);
    ctx.fill();
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 2;
    ctx.stroke();
    text(ctx, state.toast.text, 640, 158, 18, '#ffd23f');
    text(ctx, state.toast.sub, 640, 178, 12, '#ffffff', 'center', FONT2);
    ctx.restore();
  }
  if (state.wave === 1 && state.phase === 'fight') {
    const prompts = [];
    if (!state.tutorial.moved) prompts.push('WASD / ARROWS — MOVE');
    else if (!state.tutorial.fired) prompts.push('HOLD CLICK — FIRE');
    else if (!state.tutorial.dashed) prompts.push('SHIFT — DASH THROUGH BULLETS FOR GRAZE');
    else if (!state.tutorial.swapped) prompts.push('Q — SWAP WEAPON · E — BOMB');
    if (prompts.length) {
      ctx.fillStyle = 'rgba(8,3,24,0.75)';
      roundRect(ctx, 390, 618, 500, 36, 9);
      ctx.fill();
      text(ctx, prompts[0], 640, 637, 17, '#7bf56b');
    }
  }
}

function drawLadder(ctx, state, meta, cx, y, scale = 1) {
  text(ctx, 'LADDER PROGRESSION', cx, y, 17 * scale, '#ffe66d');
  const earned = new Set([...(meta?.ladderEarned ?? []), ...state.ladderMedals]);
  const current = ladderRungForWave(state.wave);
  for (let i = 0; i < 10; i++) {
    const x = cx - 340 * scale + i * 75 * scale;
    const yy = y + 34 * scale;
    if (i > 0) {
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - 75 * scale + 14, yy);
      ctx.lineTo(x - 14, yy);
      ctx.stroke();
    }
    const done = earned.has(i + 1);
    ctx.fillStyle = done ? '#ffd23f' : 'rgba(255,255,255,0.12)';
    ctx.beginPath(); ctx.arc(x, yy, 14 * scale, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = i + 1 === current ? '#7bf56b' : '#9d8cff';
    ctx.lineWidth = 2;
    ctx.stroke();
    text(ctx, done ? '★' : String(i + 1), x, yy + 1, 13 * scale, done ? '#14102a' : '#cdbfff');
    text(ctx, LADDER_RUNGS[i].waves, x, yy + 26 * scale, 10 * scale, '#9d8cff', 'center', FONT2);
  }
}

function drawHistory(ctx, meta, x, y, w) {
  text(ctx, 'MATCH HISTORY', x + w / 2, y, 16, '#ffe66d');
  const rows = (meta?.history ?? []).slice(0, 5);
  rows.forEach((h, i) => {
    const yy = y + 22 + i * 22;
    ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.1)';
    ctx.fillRect(x, yy - 10, w, 20);
    text(ctx, `${i + 1}.`, x + 16, yy, 13, '#9d8cff', 'left', FONT2);
    text(ctx, MODES[h.mode]?.name ?? h.mode.toUpperCase(), x + 44, yy, 13, '#ffffff', 'left', FONT2);
    text(ctx, formatScore(h.score), x + w - 130, yy, 13, '#ffd23f', 'right', FONT2);
    text(ctx, `W${h.wave}`, x + w - 84, yy, 13, '#4dd8ff', 'right', FONT2);
    text(ctx, h.medal, x + w - 10, yy, 12, h.medal === 'GOLD' || h.medal === 'NEON' ? '#ffd23f' : '#cdbfff', 'right', FONT2);
  });
  if (!rows.length) text(ctx, 'No runs yet — light the first lantern.', x + w / 2, y + 24, 13, '#9d8cff', 'center', FONT2);
}

function drawTitle(ctx, state, meta) {
  drawArena(ctx, state);
  outlinedText(ctx, 'NEON', 400, 118, 92, '#00e5ff');
  outlinedText(ctx, 'PASAR', 880, 118, 92, '#ff2e88');
  text(ctx, 'NIGHT MARKET PANIC — TWIN-STICK WAVE SHOOTER', 640, 172, 21, '#ffe66d');
  text(ctx, '14 FOES · 14 POWER-UPS · 3 WEAPONS · 4 BOSSES x 3 PHASES · 20 NAMED WAVES · COMBO x8', 640, 198, 14, '#cdbfff', 'center', FONT2);
  text(ctx, 'DASH through bullets to GRAZE · BOMB stock · elites · achievements · daily seed', 640, 218, 13, '#8affd1', 'center', FONT2);

  const cards = [
    { mode: 'campaign', x: 70, key: '1' },
    { mode: 'endless', x: 360, key: '2' },
    { mode: 'ladder', x: 650, key: '3' },
    { mode: 'daily', x: 940, key: '4' },
  ];
  for (const card of cards) {
    const def = MODES[card.mode];
    const selected = meta.selectedMode === card.mode;
    ctx.fillStyle = selected ? 'rgba(43,16,92,0.95)' : 'rgba(16,8,40,0.92)';
    roundRect(ctx, card.x, 238, 270, 150, 14);
    ctx.fill();
    ctx.strokeStyle = selected ? '#ffd23f' : '#6d5bd0';
    ctx.lineWidth = selected ? 3.5 : 2;
    ctx.stroke();
    text(ctx, def.name, card.x + 135, 272, 24, '#ffffff');
    const words = def.blurb.split(' ');
    let line = '';
    let ly = 302;
    for (const word of words) {
      if ((line + ' ' + word).length > 30) {
        text(ctx, line, card.x + 135, ly, 13, '#cdbfff', 'center', FONT2);
        line = word;
        ly += 17;
      } else line = line ? `${line} ${word}` : word;
    }
    if (line) text(ctx, line, card.x + 135, ly, 13, '#cdbfff', 'center', FONT2);
    text(ctx, `PRESS ${card.key} OR CLICK`, card.x + 135, 366, 14, '#4dd8ff');
  }

  ctx.fillStyle = 'rgba(16,8,40,0.92)';
  roundRect(ctx, 70, 404, 1140, 196, 14);
  ctx.fill();
  ctx.strokeStyle = '#6d5bd0';
  ctx.lineWidth = 2;
  ctx.stroke();
  drawLadder(ctx, state, meta, 640, 430, 0.95);
  text(ctx, `HI-SCORE ${formatScore(meta.best)}`, 230, 540, 20, '#ffd23f');
  text(ctx, `RUNGS CLEARED ${(meta.ladderEarned ?? []).length}/10 · ACHIEVEMENTS ${(meta.achievements ?? []).length}/${ACHIEVEMENT_IDS.length}`, 230, 566, 13, '#9d8cff', 'center', FONT2);
  drawHistory(ctx, meta, 560, 516, 580);

  text(ctx, 'WASD move · MOUSE aim · HOLD CLICK fire · SHIFT dash · E bomb · Q weapon · P pause · H help · M mute', 640, 632, 16, '#ffffff');
  text(ctx, 'Kills within 3s raise the combo to x8. One hit drops it to zero — dash close, graze bullets, risk pays.', 640, 656, 14, '#ff9de2', 'center', FONT2);
}

function drawShop(ctx, state, meta) {
  drawArena(ctx, state);
  drawPickups(ctx, state);
  drawFx(ctx, state);
  drawPlayer(ctx, state);
  drawHUD(ctx, state, meta, true);
  ctx.fillStyle = 'rgba(8,3,24,0.55)';
  ctx.fillRect(ARENA.left, ARENA.top, ARENA.right - ARENA.left, ARENA.bottom - ARENA.top);

  outlinedText(ctx, `WAVE ${state.wave} CLEAR!`, 640, 196, 54, '#7bf56b');
  text(ctx, `Wave bonus +${formatScore(state.waveBonus)} · Score ${formatScore(state.score)} · Lives ${state.lives} · Bombs x${state.bombs}`, 640, 238, 18, '#ffffff');
  text(ctx, 'CHOOSE AN UPGRADE FOR THE NEXT WAVE', 640, 266, 17, '#ffe66d');

  const upgradeDefs = {
    damage: { name: 'HEAVY ROUNDS', blurb: '+1 damage per pellet', icon: 'DMG' },
    rate: { name: 'FAST TRIGGER', blurb: '+18% fire rate', icon: 'RTE' },
    speed: { name: 'LIGHT SHOES', blurb: '+10% move speed', icon: 'SPD' },
    magnet: { name: 'PRIZE MAGNET', blurb: 'Prizes fly to you from farther', icon: 'MAG' },
    armor: { name: 'STALL ARMOR', blurb: 'Start each wave with a shield', icon: 'ARM' },
    life: { name: 'EXTRA LIFE', blurb: '+1 life (max 5)', icon: '1UP' },
    combo: { name: 'COMBO KEEPER', blurb: 'Combo window +0.7s', icon: 'CMB' },
    greed: { name: 'GOLDEN TILL', blurb: '+25% score from kills', icon: 'GLD' },
    dash: { name: 'SILK DASH', blurb: 'Dash recharges 18% faster', icon: 'DSH' },
    bomb: { name: 'PETASAN CRATE', blurb: '+1 bomb now, +1 max stock', icon: 'BMB' },
  };
  state.shopChoices.forEach((id, i) => {
    const def = upgradeDefs[id];
    const x = 110 + i * 380;
    ctx.fillStyle = 'rgba(16,8,40,0.96)';
    roundRect(ctx, x, 292, 340, 196, 14);
    ctx.fill();
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath(); ctx.arc(x + 42, 332, 22, 0, Math.PI * 2); ctx.fill();
    text(ctx, String(i + 1), x + 42, 333, 24, '#14102a');
    text(ctx, def.icon, x + 286, 332, 16, '#4dd8ff');
    text(ctx, def.name, x + 170, 384, 25, '#ffffff');
    text(ctx, def.blurb, x + 170, 416, 15, '#cdbfff', 'center', FONT2);
    const lvl = id === 'life' ? state.lives : (state.upgrades[id] ?? 0);
    const max = id === 'life' ? 5 : 5;
    for (let d = 0; d < max; d++) {
      ctx.fillStyle = d < lvl ? '#7bf56b' : 'rgba(255,255,255,0.18)';
      ctx.beginPath(); ctx.arc(x + 130 + d * 20, 450, 6, 0, Math.PI * 2); ctx.fill();
    }
    text(ctx, id === 'life' ? `LIVES ${state.lives}/5` : `LEVEL ${lvl}`, x + 170, 470, 13, '#9d8cff', 'center', FONT2);
  });

  const u = state.upgrades;
  text(ctx, `YOUR BUILD — DMG +${u.damage} · RATE +${u.rate} · SPEED +${u.speed} · MAGNET ${u.magnet} · ARMOR ${u.armor} · COMBO+ ${u.combo} · GREED ${u.greed} · DASH ${u.dash} · BOMB MAX ${maxBombs(state)}`, 640, 518, 14, '#ffffff', 'center', FONT2);
  const nextWave = state.wave + 1;
  const nextBoss = nextWave % 5 === 0;
  text(ctx, nextBoss ? `NEXT: WAVE ${nextWave} — BOSS INCOMING` : `NEXT: WAVE ${nextWave}`, 640, 542, 15, nextBoss ? '#ff5964' : '#4dd8ff');
  drawLadder(ctx, state, meta, 640, 562, 0.85);
  text(ctx, 'Press 1, 2 or 3 — or click a card', 640, 662, 16, '#4dd8ff');
}

function drawEnd(ctx, state, meta, victory) {
  drawArena(ctx, state);
  drawPickups(ctx, state);
  drawFx(ctx, state);
  drawHUD(ctx, state, meta, true);
  ctx.fillStyle = 'rgba(8,3,24,0.8)';
  ctx.fillRect(ARENA.left, ARENA.top, ARENA.right - ARENA.left, ARENA.bottom - ARENA.top);
  ctx.fillStyle = 'rgba(16,8,40,0.92)';
  roundRect(ctx, 80, 240, 1120, 432, 14);
  ctx.fill();
  ctx.strokeStyle = '#6d5bd0';
  ctx.lineWidth = 2;
  ctx.stroke();

  outlinedText(ctx, victory ? 'PASAR SAVED!' : 'GAME OVER', 640, 176, 72, victory ? '#7bf56b' : '#ff2e63');
  text(ctx, victory
    ? 'The Neon Night King falls — the market glows on.'
    : `The wave took you on wave ${state.wave} — ${state.waveName}`, 640, 222, 19, '#ffffff');

  const medal = medalForRun(state.score, state.wave, victory);
  text(ctx, 'FINAL SCORE', 360, 272, 19, '#ffe66d');
  outlinedText(ctx, formatScore(state.score), 360, 312, 58, '#ffffff');
  text(ctx, `HI-SCORE ${formatScore(Math.max(meta.best, state.score))}`, 360, 352, 15, '#9d8cff');
  ctx.fillStyle = medal.tier === 'NEON' ? '#4dd8ff' : medal.tier === 'GOLD' ? '#ffd23f' : medal.tier === 'SILVER' ? '#dfe6ff' : '#e08a4c';
  ctx.beginPath(); ctx.arc(360, 412, 34, 0, Math.PI * 2); ctx.fill();
  text(ctx, '★', 360, 413, 36, '#14102a');
  text(ctx, `${medal.tier} MEDAL`, 360, 464, 20, '#ffffff');
  text(ctx, medal.name, 360, 488, 14, '#cdbfff', 'center', FONT2);

  const acc = state.shotsFired ? Math.round((state.shotsHit / state.shotsFired) * 100) : 0;
  const mins = Math.floor(state.time / 60);
  const secs = Math.floor(state.time % 60);
  const stats = [
    ['WAVE REACHED', String(state.wave)],
    ['KILLS', formatScore(state.kills)],
    ['BEST COMBO', `${state.bestCombo} (x${comboMultiplier(state.bestCombo)})`],
    ['GRAZE', formatScore(state.graze)],
    ['BOSSES DOWN', String(state.bossDefeated)],
    ['ACCURACY', `${acc}%`],
    ['TIME', `${mins}:${String(secs).padStart(2, '0')}`],
    ['ACHIEVEMENTS', `${state.achievements.length}/${ACHIEVEMENT_IDS.length}`],
  ];
  stats.forEach(([label, value], i) => {
    const x = 560 + (i % 2) * 300;
    const y = 258 + Math.floor(i / 2) * 62;
    ctx.fillStyle = 'rgba(16,8,40,0.9)';
    roundRect(ctx, x, y, 280, 52, 9);
    ctx.fill();
    text(ctx, label, x + 16, y + 16, 12, '#9d8cff', 'left', FONT2);
    text(ctx, value, x + 16, y + 36, 22, '#ffffff', 'left');
  });

  if (state.achievements.length) {
    const names = state.achievements.map((id) => ACHIEVEMENTS[id].name).join(' · ');
    text(ctx, `★ ${names}`, 640, 522, 13, '#ffd23f', 'center', FONT2);
  }
  drawHistory(ctx, meta, 580, 534, 560);
  drawLadder(ctx, state, meta, 330, 534, 0.58);
  text(ctx, 'ENTER / CLICK — PLAY AGAIN · ESC — TITLE', 640, 676, 17, '#4dd8ff');
}

function drawPaused(ctx, state, meta, help) {
  drawPlay(ctx, state, meta);
  ctx.fillStyle = 'rgba(8,3,24,0.78)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  outlinedText(ctx, help ? 'HOW TO PLAY' : 'PAUSED', 640, 210, 52, '#ffffff');
  const lines = help ? [
    'WASD / ARROWS — move · MOUSE — aim · HOLD CLICK — fire',
    'SHIFT / K / RIGHT-CLICK — dash (i-frames; dash through bullets to GRAZE)',
    'E / L — bomb (clears bullets, blasts foes) · Q / WHEEL — swap 3 weapons',
    'Kills within 3s raise the combo to x8 · a hit resets it to zero',
    'Clear each wave, pick 1 of 3 upgrades · bosses every 5 waves, 3 phases each',
    'Crowned ELITES always drop a prize · P pause · M mute · R restart',
  ] : [
    'WASD move · MOUSE aim · CLICK fire · SHIFT dash · E bomb · Q weapon',
    'P / ENTER — resume · R — restart · H — help · M — mute',
  ];
  lines.forEach((line, i) => text(ctx, line, 640, 280 + i * 34, 17, '#cdbfff', 'center', FONT2));
  text(ctx, help ? 'H / ESC — BACK' : 'Score ' + formatScore(state.score) + ' · Wave ' + state.wave, 640, 520, 16, '#ffe66d');
}

function drawPlay(ctx, state, meta) {
  ctx.save();
  if (state.shake > 0) {
    const s = state.shake;
    ctx.translate((Math.sin(state.time * 90) * s) / 2, (Math.cos(state.time * 83) * s) / 2);
  }
  drawArena(ctx, state);
  drawPickups(ctx, state);
  for (const e of state.enemies) drawEnemy(ctx, state, e);
  if (state.boss) drawBoss(ctx, state, state.boss);
  drawBullets(ctx, state);
  drawPlayer(ctx, state);
  drawFx(ctx, state);
  ctx.restore();
  drawHUD(ctx, state, meta);
  drawBossBar(ctx, state);
  drawBanner(ctx, state);
  if (state.lives === 1 && state.phase === 'fight') {
    ctx.save();
    ctx.globalAlpha = 0.12 + Math.sin(state.time * 5) * 0.05;
    ctx.strokeStyle = '#ff2e63';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, FIELD.width - 14, FIELD.height - 14);
    ctx.restore();
  }
}

/** Create the canvas renderer: draw(state, screen, meta) paints one frame. */
export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  return {
    draw(state, screen, meta) {
      if (screen === SCREEN_TITLE) drawTitle(ctx, state, meta);
      else if (screen === SCREEN_SHOP) drawShop(ctx, state, meta);
      else if (screen === SCREEN_OVER) drawEnd(ctx, state, meta, false);
      else if (screen === SCREEN_VICTORY) drawEnd(ctx, state, meta, true);
      else if (screen === SCREEN_PAUSED) drawPaused(ctx, state, meta, false);
      else if (screen === SCREEN_HELP) drawPaused(ctx, state, meta, true);
      else drawPlay(ctx, state, meta);
    },
  };
}
