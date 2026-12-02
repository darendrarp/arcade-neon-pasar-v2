// NEON PASAR bosses: 4 night-market giants guarding waves 5, 10, 15 and 20.
// Every boss fights in 3 phases — the bar splits into thirds, crossing one
// triggers a banner, a bullet burst and a nastier pattern. Phase 1 teaches,
// phase 2 pressures, phase 3 panics. Bosses summon minions throughout, so a
// boss wave is a crowd fight, never a lonely duel.

export const BOSS_TYPES = {
  barongsai: { name: 'BARONGSAI BRUTE', hp: 240, speed: 64, radius: 56, score: 5000, color: '#ffb703', pattern: 'charge' },
  dragon:    { name: 'LANTERN DRAGON',  hp: 370, speed: 57, radius: 62, score: 8000, color: '#ff4d6d', pattern: 'spiral' },
  warlord:   { name: 'DRUM WARLORD',    hp: 560, speed: 72, radius: 60, score: 12000, color: '#c792ff', pattern: 'bursts' },
  nightking: { name: 'NEON NIGHT KING', hp: 860, speed: 80, radius: 68, score: 25000, color: '#4dd8ff', pattern: 'king' },
};

export const BOSS_IDS = Object.keys(BOSS_TYPES);

/** Build the boss for a boss wave; bosses are enemies with a pattern brain. */
export function spawnBoss(state, bossId, hpScale = 1) {
  const def = BOSS_TYPES[bossId];
  const hp = Math.round(def.hp * hpScale);
  return {
    id: state.nextId++, type: bossId, boss: true, name: def.name, pattern: def.pattern,
    x: 640, y: 215, vx: 0, vy: 0, hp, maxHp: hp, radius: def.radius,
    speed: def.speed, score: def.score, color: def.color, behavior: 'boss',
    shield: 0, flash: 0, age: 0, phase: 0, bossPhase: 1,
    fireCd: 1.2, summonCd: 3.2, dashState: 0, dashTimer: 0, dashX: 0, dashY: 0,
    spiralAngle: 0, dead: false, elite: false, entered: false,
  };
}

/** Which third of the health bar the boss is in: 1 (teach), 2, 3 (panic). */
export function bossPhaseFor(boss) {
  const frac = boss.hp / boss.maxHp;
  if (frac > 0.66) return 1;
  if (frac > 0.33) return 2;
  return 3;
}

function bossSeek(boss, player, speed) {
  const dx = player.x - boss.x;
  const dy = player.y - boss.y;
  const d = Math.hypot(dx, dy) || 1;
  return [(dx / d) * speed, (dy / d) * speed];
}

/**
 * Advance one boss. Phase changes are reported through onPhaseChange so the
 * engine can banner, burst and score them. Patterns:
 * charge (Barongsai), spiral (Dragon), bursts (Warlord), king (Night King).
 */
export function updateBoss(state, boss, dt, fireEnemyBullet, summonMinion, onPhaseChange) {
  const player = state.player;
  boss.age += dt;
  if (boss.flash > 0) boss.flash -= dt;
  const slow = state.effects.slowmo > 0 ? 0.6 : 1;
  const phase = bossPhaseFor(boss);
  if (phase !== boss.bossPhase) {
    boss.bossPhase = phase;
    boss.fireCd = Math.min(boss.fireCd, 0.35);
    onPhaseChange(state, boss, phase);
  }
  const speedMul = (phase === 3 ? 1.35 : phase === 2 ? 1.15 : 1) * slow;
  const sp = boss.speed * speedMul;
  const dx = player.x - boss.x;
  const dy = player.y - boss.y;
  const dist = Math.hypot(dx, dy) || 1;
  let vx = 0;
  let vy = 0;

  boss.summonCd -= dt;
  if (boss.summonCd <= 0 && state.enemies.length < 28) {
    boss.summonCd = phase === 3 ? 2.6 : 3.4;
    summonMinion(state, boss);
    summonMinion(state, boss);
    if (phase >= 2) summonMinion(state, boss);
  }

  if (boss.pattern === 'charge') {
    boss.dashTimer -= dt;
    if (boss.dashState === 0) {
      [vx, vy] = bossSeek(boss, player, sp);
      boss.fireCd -= dt;
      if (boss.fireCd <= 0) {
        const a = Math.atan2(dy, dx);
        const n = phase === 1 ? 1 : 3;
        for (let i = 0; i < n; i++) fireEnemyBullet(state, boss, a + (i - (n - 1) / 2) * 0.18, 300);
        boss.fireCd = phase === 3 ? 1.5 : 2.1;
      }
      if (dist < 420 && boss.dashTimer <= 0) {
        boss.dashState = 1;
        boss.dashTimer = 0.55;
        boss.dashX = player.x;
        boss.dashY = player.y;
      }
    } else if (boss.dashState === 1) {
      vx = (dx / dist) * 14; vy = (dy / dist) * 14;
      if (boss.dashTimer <= 0) {
        boss.dashState = 2;
        boss.dashTimer = 0.42;
        const ddx = boss.dashX - boss.x;
        const ddy = boss.dashY - boss.y;
        const dd = Math.hypot(ddx, ddy) || 1;
        boss.vx = (ddx / dd) * 620;
        boss.vy = (ddy / dd) * 620;
      }
    } else {
      vx = boss.vx; vy = boss.vy;
      if (boss.dashTimer <= 0) {
        boss.dashState = 0;
        boss.dashTimer = phase === 3 ? 1.6 : 2.4;
        if (phase >= 2) {
          for (let i = 0; i < 8; i++) fireEnemyBullet(state, boss, (i / 8) * Math.PI * 2, 240);
        }
      }
    }
  } else if (boss.pattern === 'spiral') {
    const orbit = Math.sin(boss.age * 0.55) * 70;
    [vx, vy] = bossSeek(boss, player, sp * 0.7);
    vx += (-dy / dist) * orbit;
    vy += (dx / dist) * orbit;
    boss.fireCd -= dt;
    if (boss.fireCd <= 0) {
      boss.spiralAngle += 0.42;
      const arms = phase === 1 ? 2 : phase === 2 ? 3 : 4;
      for (let i = 0; i < arms; i++) {
        fireEnemyBullet(state, boss, boss.spiralAngle + (i / arms) * Math.PI * 2, 245);
      }
      boss.fireCd = phase === 3 ? 0.34 : 0.46;
    }
  } else if (boss.pattern === 'bursts') {
    [vx, vy] = bossSeek(boss, player, sp * (dist > 300 ? 1 : 0.45));
    boss.fireCd -= dt;
    if (boss.fireCd <= 0) {
      const a = Math.atan2(dy, dx);
      const n = phase === 1 ? 5 : phase === 2 ? 7 : 9;
      for (let i = 0; i < n; i++) {
        fireEnemyBullet(state, boss, a + (i - (n - 1) / 2) * 0.13, 295);
      }
      if (phase === 3) {
        for (let i = 0; i < 10; i++) fireEnemyBullet(state, boss, (i / 10) * Math.PI * 2 + boss.age, 215);
      }
      boss.fireCd = phase === 3 ? 1.35 : 1.8;
    }
  } else {
    // king: everything at once, politely escalated by phase.
    [vx, vy] = bossSeek(boss, player, sp * 0.85);
    boss.fireCd -= dt;
    boss.dashTimer -= dt;
    if (boss.fireCd <= 0) {
      boss.spiralAngle += 0.5;
      const arms = phase === 1 ? 3 : 4;
      for (let i = 0; i < arms; i++) {
        fireEnemyBullet(state, boss, boss.spiralAngle + (i / arms) * Math.PI * 2, 255);
      }
      const a = Math.atan2(dy, dx);
      fireEnemyBullet(state, boss, a, 340);
      if (phase >= 2) {
        fireEnemyBullet(state, boss, a - 0.15, 340);
        fireEnemyBullet(state, boss, a + 0.15, 340);
      }
      boss.fireCd = phase === 3 ? 0.55 : 0.8;
    }
    if (phase === 3 && boss.dashTimer <= 0 && dist < 460) {
      boss.dashTimer = 3.2;
      boss.vx = (dx / dist) * 540;
      boss.vy = (dy / dist) * 540;
      vx = boss.vx; vy = boss.vy;
    }
  }

  boss.vx = vx;
  boss.vy = vy;
  boss.x += vx * dt;
  boss.y += vy * dt;
}
