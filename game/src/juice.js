// NEON PASAR juice: the feedback layer that makes hits feel like hits —
// particle bursts, expanding shock rings, dash ghosts, floating score text,
// screen shake and hit-stop. Everything here is pure state mutation on
// capped arrays, so the deterministic engine stays deterministic and the
// frame rate stays honest.

export const MAX_PARTICLES = 520;
export const MAX_RINGS = 24;
export const MAX_FLOATERS = 44;

/** A burst of sparks at (x, y) in the victim's colour. */
export function burstParticles(state, x, y, color, count, speed = 230, rand) {
  for (let i = 0; i < count; i++) {
    const a = rand() * Math.PI * 2;
    const s = speed * (0.3 + rand() * 0.95);
    state.particles.push({
      x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
      life: 0.35 + rand() * 0.5, maxLife: 0.85, color, size: 2 + rand() * 3.8,
    });
  }
  if (state.particles.length > MAX_PARTICLES) {
    state.particles.splice(0, state.particles.length - MAX_PARTICLES);
  }
}

/** An expanding shock ring: bombs, boss phases, grazes and big kills. */
export function shockRing(state, x, y, color, maxRadius = 120, width = 4) {
  state.rings.push({ x, y, r: 8, maxRadius, color, width, life: 0.38, maxLife: 0.38 });
  if (state.rings.length > MAX_RINGS) state.rings.shift();
}

/** Floating score text that rises and fades above the action. */
export function addFloater(state, x, y, text, color, size = 20) {
  state.floaters.push({ x, y, text, color, size, life: 0.95, maxLife: 0.95 });
  if (state.floaters.length > MAX_FLOATERS) state.floaters.shift();
}

/** A fading ghost of the player left behind by a dash. */
export function dashGhost(state, x, y, angle) {
  state.ghosts.push({ x, y, angle, life: 0.28, maxLife: 0.28 });
  if (state.ghosts.length > 18) state.ghosts.shift();
}

/** Kick the screen; shake decays in the engine step. */
export function addShake(state, amount) {
  state.shake = Math.min(18, Math.max(state.shake, amount));
}

/** Freeze the action for a breath on the biggest kills. */
export function hitStop(state, seconds) {
  state.hitStop = Math.max(state.hitStop, seconds);
}

/** Advance every juice array by dt (called even during hit-stop). */
export function updateJuice(state, dt) {
  for (const pt of state.particles) {
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vx *= 0.94;
    pt.vy *= 0.94;
    pt.life -= dt;
  }
  state.particles = state.particles.filter((pt) => pt.life > 0);
  for (const ring of state.rings) {
    ring.life -= dt;
    const t = 1 - Math.max(0, ring.life) / ring.maxLife;
    ring.r = 8 + (ring.maxRadius - 8) * t;
  }
  state.rings = state.rings.filter((ring) => ring.life > 0);
  for (const f of state.floaters) {
    f.y -= 48 * dt;
    f.life -= dt;
  }
  state.floaters = state.floaters.filter((f) => f.life > 0);
  for (const g of state.ghosts) g.life -= dt;
  state.ghosts = state.ghosts.filter((g) => g.life > 0);
}
