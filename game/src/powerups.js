// NEON PASAR power-ups: 14 stall prizes that drop from defeated enemies.
// Timed weapon mods stack with the between-wave upgrades and with all 3 guns;
// instant ones (shield, nova, bomb stock, extra life) pay out on touch.
// Elites and bosses always drop prizes, so hunting the crown pays.

export const POWERUP_TYPES = {
  rapid:    { name: 'RAPID FIRE',   short: 'RPD', color: '#ffd23f', duration: 12, weight: 10, blurb: 'Fire rate x1.8 for 12s' },
  triple:   { name: 'TRIPLE SHOT',  short: 'TRI', color: '#4dd8ff', duration: 14, weight: 9,  blurb: '3-way spread for 14s' },
  penta:    { name: 'PENTA SHOT',   short: 'PEN', color: '#c792ff', duration: 10, weight: 5,  blurb: '5-way fan for 10s' },
  pierce:   { name: 'PIERCE',       short: 'PRC', color: '#ff9de2', duration: 12, weight: 7,  blurb: 'Shots pass through 3 foes' },
  ricochet: { name: 'RICOCHET',     short: 'RIC', color: '#8affd1', duration: 12, weight: 6,  blurb: 'Shots bounce to a 2nd foe' },
  power:    { name: 'POWER SHOT',   short: 'POW', color: '#ff7b54', duration: 12, weight: 7,  blurb: 'Double damage for 12s' },
  magnet:   { name: 'MAGNET',       short: 'MAG', color: '#ffe66d', duration: 15, weight: 6,  blurb: 'Pulls prizes from afar' },
  boots:    { name: 'SPEED BOOTS',  short: 'SPD', color: '#7bf56b', duration: 12, weight: 6,  blurb: 'Move 35% faster' },
  slowmo:   { name: 'SLOW-MO FIELD', short: 'SLO', color: '#6be3ff', duration: 8, weight: 5,  blurb: 'Enemies crawl for 8s' },
  overdrive:{ name: 'OVERDRIVE',    short: 'OVR', color: '#ff2e88', duration: 7,  weight: 4,  blurb: 'Dash recharges instantly' },
  shield:   { name: 'SHIELD',       short: 'SHD', color: '#a0e7ff', duration: 0,  weight: 7,  blurb: 'Blocks the next hit' },
  nova:     { name: 'NOVA BOMB',    short: 'NOV', color: '#ff5964', duration: 0,  weight: 4,  blurb: 'Blasts every foe nearby' },
  bombstock:{ name: 'BOMB +1',      short: 'BMB', color: '#ffb703', duration: 0,  weight: 5,  blurb: 'One more bomb in stock' },
  life:     { name: 'EXTRA LIFE',   short: '1UP', color: '#ff4d6d', duration: 0,  weight: 2,  blurb: 'One more life, max 5' },
};

export const POWERUP_TYPE_IDS = Object.keys(POWERUP_TYPES);

const TOTAL_WEIGHT = POWERUP_TYPE_IDS.reduce((sum, id) => sum + POWERUP_TYPES[id].weight, 0);

/** Pick a power-up type by weight using the game's seeded random source. */
export function rollPowerupType(rand) {
  let roll = rand() * TOTAL_WEIGHT;
  for (const id of POWERUP_TYPE_IDS) {
    roll -= POWERUP_TYPES[id].weight;
    if (roll <= 0) return id;
  }
  return 'rapid';
}

/** Drop a prize at (x, y): it drifts, blinks before it fades, and waits. */
export function dropPowerup(state, x, y, typeId, rand) {
  const id = typeId ?? rollPowerupType(rand);
  const def = POWERUP_TYPES[id];
  state.pickups.push({
    id: state.nextId++, type: id, x, y,
    vx: (rand() - 0.5) * 60, vy: (rand() - 0.5) * 60,
    radius: 16, color: def.color, short: def.short, name: def.name,
    life: 13, age: 0,
  });
  return id;
}
