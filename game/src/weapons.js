// NEON PASAR weapons: 3 switchable guns, each with a job the player can feel.
// The Lantern Blaster is the all-rounder, the Petasan Scatter deletes crowds
// up close, and the Dragon Lance punches a piercing rail through whole lines.
// Q (or the mouse wheel) cycles guns mid-fight; timed power-up mods stack on
// top of whichever gun is in hand, so a build keeps changing shape.

export const WEAPONS = [
  {
    id: 'blaster', name: 'LANTERN BLASTER', short: 'BLASTER', color: '#ffd23f',
    blurb: 'Steady lantern bolts. Best all-rounder.',
    rate: 6.5, damage: 1, bulletSpeed: 830, bulletLife: 1.15, pellets: [0], pierce: 0, kick: 0.4,
  },
  {
    id: 'scatter', name: 'PETASAN SCATTER', short: 'SCATTER', color: '#ff7b54',
    blurb: '5-pellet firecracker fan. Melts crowds up close.',
    rate: 2.7, damage: 1, bulletSpeed: 740, bulletLife: 0.62, pellets: [-0.26, -0.13, 0, 0.13, 0.26], pierce: 0, kick: 1.6,
  },
  {
    id: 'lance', name: 'DRAGON LANCE', short: 'LANCE', color: '#4dd8ff',
    blurb: 'Piercing rail bolt. One shot, whole line.',
    rate: 1.9, damage: 4, bulletSpeed: 1150, bulletLife: 1.0, pellets: [0], pierce: 99, kick: 2.2,
  },
];

export const WEAPON_IDS = WEAPONS.map((w) => w.id);

/** The weapon definition at a cycle index (wraps around the 3 guns). */
export function weaponAt(index) {
  return WEAPONS[((index % WEAPONS.length) + WEAPONS.length) % WEAPONS.length];
}

/**
 * Pellet angles for one trigger pull: the gun's own fan plus the timed
 * TRIPLE / PENTA mods. The Lance keeps its single rail and instead gains
 * side rails from PENTA, so every mod still changes every gun.
 */
export function pelletAngles(weapon, effects) {
  const base = [...weapon.pellets];
  if (weapon.id === 'lance') {
    if (effects.penta > 0) base.push(-0.07, 0.07);
    else if (effects.triple > 0) base.push(-0.045, 0.045);
    return base;
  }
  if (effects.penta > 0) base.push(-0.24, -0.12, 0.12, 0.24);
  else if (effects.triple > 0) base.push(-0.13, 0.13);
  return base;
}

/** Damage per pellet: gun damage, upgrades and the POWER SHOT mod combined. */
export function pelletDamage(weapon, upgrades, effects) {
  const base = weapon.damage + upgrades.damage * (weapon.id === 'lance' ? 1 : 1);
  return base * (effects.power > 0 ? 2 : 1);
}

/** Seconds between trigger pulls for this gun under upgrades and mods. */
export function fireInterval(weapon, upgrades, effects) {
  const rate = weapon.rate * (1 + upgrades.rate * 0.18) * (effects.rapid > 0 ? 1.8 : 1);
  return 1 / rate;
}
