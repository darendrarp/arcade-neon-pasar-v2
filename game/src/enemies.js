// NEON PASAR enemy roster: 14 market-night creature types, each with one
// readable behaviour the player learns in ten seconds — chasers hunt, darters
// weave, snipers keep range with a laser tell, bombers blink before they
// burst, turrets anchor a corner with radial fire, carriers drip minions.
// Elites (crowned, tougher, guaranteed prize) appear from wave 8. Bosses live
// in bosses.js; this module moves the rank and file.

export const ENEMY_TYPES = {
  chaser:   { name: 'Lantern Chaser',  hp: 2,  speed: 102, radius: 18, score: 100, color: '#ffd23f', behavior: 'seek' },
  darter:   { name: 'Kite Darter',     hp: 1,  speed: 158, radius: 15, score: 150, color: '#4dd8ff', behavior: 'zigzag' },
  brute:    { name: 'Drum Brute',      hp: 15, speed: 54,  radius: 32, score: 400, color: '#ff7b54', behavior: 'seek' },
  sniper:   { name: 'Petasan Sniper',  hp: 3,  speed: 82,  radius: 17, score: 300, color: '#ff4d6d', behavior: 'sniper' },
  splitter: { name: 'Melon Splitter',  hp: 4,  speed: 88,  radius: 23, score: 200, color: '#7bf56b', behavior: 'seek', splitsInto: 'mini' },
  mini:     { name: 'Melon Mini',      hp: 1,  speed: 172, radius: 12, score: 50,  color: '#b6ff9e', behavior: 'seek' },
  dasher:   { name: 'Rickshaw Dasher', hp: 3,  speed: 92,  radius: 18, score: 250, color: '#c792ff', behavior: 'dasher' },
  orbiter:  { name: 'Lantern Orbiter', hp: 3,  speed: 124, radius: 17, score: 250, color: '#ffe66d', behavior: 'orbiter' },
  guard:    { name: 'Umbrella Guard',  hp: 6,  speed: 67,  radius: 22, score: 350, color: '#6be3ff', behavior: 'seek', shield: 4 },
  healer:   { name: 'Tea Healer',      hp: 2,  speed: 87,  radius: 17, score: 350, color: '#8affd1', behavior: 'healer' },
  bomber:   { name: 'Petasan Bomber',  hp: 2,  speed: 130, radius: 17, score: 200, color: '#ff5964', behavior: 'bomber' },
  weaver:   { name: 'Ribbon Weaver',   hp: 4,  speed: 98,  radius: 18, score: 300, color: '#ff9de2', behavior: 'weaver' },
  turret:   { name: 'Lantern Turret',  hp: 8,  speed: 0,   radius: 20, score: 450, color: '#ffb703', behavior: 'turret' },
  carrier:  { name: 'Kite Carrier',    hp: 12, speed: 46,  radius: 27, score: 600, color: '#a0e7ff', behavior: 'carrier' },
};

export const ENEMY_TYPE_IDS = Object.keys(ENEMY_TYPES);

/** Build one live enemy of `typeId` at (x, y); hpScale grows with the wave. */
export function spawnEnemy(state, typeId, x, y, hpScale = 1, elite = false) {
  const def = ENEMY_TYPES[typeId];
  const hp = Math.max(1, Math.round(def.hp * hpScale * (elite ? 3 : 1)));
  return {
    id: state.nextId++, type: typeId, x, y, vx: 0, vy: 0,
    hp, maxHp: hp, radius: def.radius * (elite ? 1.25 : 1), speed: def.speed * (elite ? 0.92 : 1),
    score: def.score * (elite ? 3 : 1), color: def.color, behavior: def.behavior,
    shield: def.shield ?? 0, flash: 0, age: 0, phase: (state.nextId * 1.618) % 6.283,
    fireCd: 1 + (state.nextId % 7) * 0.3, dashState: 0, dashTimer: 0, dashX: 0, dashY: 0,
    healCd: 1.5, spawnCd: 2.2, dead: false, elite, boss: false,
  };
}

/** Elite roll: from wave 8, roughly one spawn in eight wears the crown. */
export function rollElite(state, wave, randFn) {
  if (wave < 8) return false;
  return randFn() < 0.12;
}

function seekVelocity(enemy, player, speed) {
  const dx = player.x - enemy.x;
  const dy = player.y - enemy.y;
  const d = Math.hypot(dx, dy) || 1;
  return [(dx / d) * speed, (dy / d) * speed];
}

/**
 * Move one enemy for dt seconds and let it act (fire, heal, dash, spawn,
 * explode-arm). Returns 'explode' when a bomber detonates this step, else
 * null. Enemy bullets go through fireEnemyBullet; carriers ask the engine
 * to birth a minion via spawnMinion.
 */
export function updateEnemy(state, enemy, dt, fireEnemyBullet, spawnMinion) {
  const player = state.player;
  enemy.age += dt;
  if (enemy.flash > 0) enemy.flash -= dt;
  const dx = player.x - enemy.x;
  const dy = player.y - enemy.y;
  const dist = Math.hypot(dx, dy) || 1;
  const slow = state.effects.slowmo > 0 ? 0.55 : 1;
  const sp = enemy.speed * slow;
  let vx = 0;
  let vy = 0;

  switch (enemy.behavior) {
    case 'zigzag': {
      const [sx, sy] = seekVelocity(enemy, player, sp);
      const wob = Math.sin(enemy.age * 6 + enemy.phase) * 95;
      vx = sx + (-dy / dist) * wob;
      vy = sy + (dx / dist) * wob;
      break;
    }
    case 'sniper': {
      const want = dist > 350 ? sp : dist < 265 ? -sp * 0.8 : 0;
      vx = (dx / dist) * want + (-dy / dist) * 32 * Math.sin(enemy.age * 1.7 + enemy.phase);
      vy = (dy / dist) * want + (dx / dist) * 32 * Math.cos(enemy.age * 1.7 + enemy.phase);
      enemy.fireCd -= dt;
      if (enemy.fireCd <= 0 && dist < 580) {
        fireEnemyBullet(state, enemy, Math.atan2(dy, dx), 315);
        enemy.fireCd = 2.3;
      }
      break;
    }
    case 'dasher': {
      enemy.dashTimer -= dt;
      if (enemy.dashState === 0) {
        const [sx, sy] = seekVelocity(enemy, player, sp);
        vx = sx; vy = sy;
        if (dist < 340 && enemy.dashTimer <= 0) {
          enemy.dashState = 1;
          enemy.dashTimer = 0.45;
          enemy.dashX = player.x;
          enemy.dashY = player.y;
        }
      } else if (enemy.dashState === 1) {
        vx = (dx / dist) * 18; vy = (dy / dist) * 18;
        if (enemy.dashTimer <= 0) {
          enemy.dashState = 2;
          enemy.dashTimer = 0.38;
          const ddx = enemy.dashX - enemy.x;
          const ddy = enemy.dashY - enemy.y;
          const dd = Math.hypot(ddx, ddy) || 1;
          enemy.vx = (ddx / dd) * 580;
          enemy.vy = (ddy / dd) * 580;
        }
      } else {
        vx = enemy.vx; vy = enemy.vy;
        if (enemy.dashTimer <= 0) {
          enemy.dashState = 0;
          enemy.dashTimer = 1.6;
        }
      }
      break;
    }
    case 'orbiter': {
      const want = 215;
      const radial = dist > want + 24 ? sp : dist < want - 24 ? -sp * 0.7 : 0;
      const dir = Math.sin(enemy.phase) > 0 ? 1 : -1;
      vx = (dx / dist) * radial + (-dy / dist) * sp * 0.85 * dir;
      vy = (dy / dist) * radial + (dx / dist) * sp * 0.85 * dir;
      enemy.fireCd -= dt;
      if (enemy.fireCd <= 0 && dist < 480) {
        fireEnemyBullet(state, enemy, Math.atan2(dy, dx), 260);
        enemy.fireCd = 3.1;
      }
      break;
    }
    case 'healer': {
      let target = null;
      let td = Infinity;
      for (const other of state.enemies) {
        if (other === enemy || other.dead || other.hp >= other.maxHp) continue;
        const d = Math.hypot(other.x - enemy.x, other.y - enemy.y);
        if (d < td) { td = d; target = other; }
      }
      if (target && td > 70) {
        vx = ((target.x - enemy.x) / td) * sp;
        vy = ((target.y - enemy.y) / td) * sp;
      } else {
        const [sx, sy] = seekVelocity(enemy, player, sp * 0.55);
        vx = sx; vy = sy;
      }
      enemy.healCd -= dt;
      if (enemy.healCd <= 0) {
        enemy.healCd = 1.6;
        for (const other of state.enemies) {
          if (other === enemy || other.dead) continue;
          if (Math.hypot(other.x - enemy.x, other.y - enemy.y) < 120) {
            other.hp = Math.min(other.maxHp, other.hp + 1);
          }
        }
        if (state.boss && Math.hypot(state.boss.x - enemy.x, state.boss.y - enemy.y) < 150) {
          state.boss.hp = Math.min(state.boss.maxHp, state.boss.hp + 2);
        }
      }
      break;
    }
    case 'bomber': {
      const [sx, sy] = seekVelocity(enemy, player, sp);
      vx = sx; vy = sy;
      if (dist < 120) {
        enemy.dashTimer += dt;
        if (enemy.dashTimer > 0.55) return 'explode';
      } else if (enemy.dashTimer > 0) {
        enemy.dashTimer = Math.max(0, enemy.dashTimer - dt * 2);
      }
      break;
    }
    case 'weaver': {
      const [sx, sy] = seekVelocity(enemy, player, sp);
      const wob = Math.sin(enemy.age * 3.4 + enemy.phase) * 150;
      vx = sx + (-dy / dist) * wob;
      vy = sy + (dx / dist) * wob;
      enemy.fireCd -= dt;
      if (enemy.fireCd <= 0 && dist < 520) {
        const a = Math.atan2(dy, dx);
        fireEnemyBullet(state, enemy, a - 0.16, 280);
        fireEnemyBullet(state, enemy, a + 0.16, 280);
        enemy.fireCd = 3.4;
      }
      break;
    }
    case 'turret': {
      vx = 0; vy = 0;
      enemy.fireCd -= dt;
      if (enemy.fireCd <= 0) {
        const base = enemy.age * 0.7 + enemy.phase;
        for (let i = 0; i < 6; i++) fireEnemyBullet(state, enemy, base + (i / 6) * Math.PI * 2, 225);
        enemy.fireCd = 2.6;
      }
      break;
    }
    case 'carrier': {
      const want = dist > 300 ? sp : dist < 240 ? -sp * 0.6 : 0;
      vx = (dx / dist) * want + (-dy / dist) * 26 * Math.sin(enemy.age * 1.2 + enemy.phase);
      vy = (dy / dist) * want + (dx / dist) * 26 * Math.cos(enemy.age * 1.2 + enemy.phase);
      enemy.spawnCd -= dt;
      if (enemy.spawnCd <= 0 && state.enemies.length < 30) {
        enemy.spawnCd = 2.8;
        spawnMinion(state, enemy);
      }
      break;
    }
    default: {
      const [sx, sy] = seekVelocity(enemy, player, sp);
      vx = sx; vy = sy;
    }
  }

  enemy.vx = vx;
  enemy.vy = vy;
  enemy.x += vx * dt;
  enemy.y += vy * dt;
  return null;
}
