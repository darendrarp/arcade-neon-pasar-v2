// NEON PASAR achievements: 12 market honours that reward the risky lines —
// grazing bullets, dashing through fire, hoarding bombs for the big clear.
// Unlocks toast in-game, persist across runs, and list on the end screen.

export const ACHIEVEMENTS = {
  firstBlood:  { name: 'FIRST LANTERN',   blurb: 'Score your first kill' },
  combo20:     { name: 'COMBO x4',        blurb: 'Reach a 22-kill combo' },
  combo50:     { name: 'COMBO x6',        blurb: 'Reach a 50-kill combo' },
  comboMax:    { name: 'MAX GLOW x8',     blurb: 'Reach a 95-kill combo for x8' },
  graze50:     { name: 'BULLET DANCER',   blurb: 'Graze 50 bullets in one run' },
  dashKill:    { name: 'DASH STRIKE',     blurb: 'Kill a foe while dashing' },
  bombMaster:  { name: 'PETASAN MASTER',  blurb: 'One bomb clears 8+ foes' },
  collector:   { name: 'PRIZE HOARDER',   blurb: 'Collect 25 prizes in one run' },
  noHitWave:   { name: 'UNTOUCHED',       blurb: 'Clear a wave without a hit' },
  bossSlayer:  { name: 'BOSS SLAYER',     blurb: 'Defeat any boss' },
  wave10:      { name: 'HALF THE NIGHT',  blurb: 'Reach wave 10' },
  pasarSaved:  { name: 'PASAR SAVED',     blurb: 'Clear wave 20 and win' },
};

export const ACHIEVEMENT_IDS = Object.keys(ACHIEVEMENTS);

/** Unlock an achievement once per run; returns true when newly earned. */
export function unlockAchievement(state, id, events) {
  if (!ACHIEVEMENTS[id] || state.achievements.includes(id)) return false;
  state.achievements.push(id);
  state.toast = { text: `★ ${ACHIEVEMENTS[id].name}`, sub: ACHIEVEMENTS[id].blurb, t: 2.6 };
  events.push(`achievement:${id}`);
  return true;
}
