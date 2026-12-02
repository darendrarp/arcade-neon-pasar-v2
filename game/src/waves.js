// NEON PASAR wave design: a 20-wave campaign of named market moments with a
// 3-phase boss every 5 waves, an endless mode that keeps scaling, a 10-rung
// ladder with score targets and medals, and a daily seed challenge — the
// same market for everyone, all day. Boss waves bring real trickles of
// minions, so the boss fights in a crowd.

export const MODES = {
  campaign: { name: 'CAMPAIGN', blurb: '20 named waves. A 3-phase boss every 5. Clear wave 20 to save the pasar.', waves: 20 },
  endless:  { name: 'ENDLESS',  blurb: 'Waves never stop and keep getting meaner. How long can you glow?', waves: Infinity },
  ladder:   { name: 'LADDER',   blurb: '10 rungs, each tougher, each with a score target and a medal.', waves: 20 },
  daily:    { name: 'DAILY SEED', blurb: 'Today\u2019s market: one fixed seed, 20 waves, chase the daily crown.', waves: 20 },
};

export const MODE_IDS = Object.keys(MODES);

// Each campaign wave: a named market moment, its spawn groups, and the
// trickle interval. Enemy types unlock gradually so patterns escalate
// readably; turrets and carriers arrive mid-campaign as set pieces.
export const WAVE_TABLE = [
  { name: 'Opening Lanterns',    groups: [['chaser', 8]], interval: 0.8 },
  { name: 'Kite Hour',           groups: [['chaser', 7], ['darter', 6]], interval: 0.75 },
  { name: 'Melon Stall Rush',    groups: [['chaser', 7], ['splitter', 5]], interval: 0.7 },
  { name: 'First Drums',         groups: [['darter', 7], ['brute', 1], ['chaser', 7]], interval: 0.7 },
  { name: 'BOSS: Barongsai',     groups: [['chaser', 8], ['darter', 6], ['splitter', 3]], interval: 0.62, boss: 'barongsai' },
  { name: 'Rickshaw Alley',      groups: [['dasher', 7], ['chaser', 9]], interval: 0.62 },
  { name: 'Petasan Corner',      groups: [['sniper', 4], ['bomber', 6], ['chaser', 8]], interval: 0.62 },
  { name: 'Lantern Ring',        groups: [['orbiter', 7], ['darter', 9]], interval: 0.58 },
  { name: 'Umbrella Row',        groups: [['guard', 4], ['weaver', 6], ['chaser', 9]], interval: 0.58 },
  { name: 'BOSS: Lantern Dragon', groups: [['darter', 10], ['orbiter', 5], ['chaser', 5]], interval: 0.6, boss: 'dragon' },
  { name: 'Tea House Trouble',   groups: [['healer', 2], ['brute', 3], ['chaser', 10]], interval: 0.55 },
  { name: 'Ribbon Storm',        groups: [['weaver', 8], ['dasher', 7], ['splitter', 5]], interval: 0.55 },
  { name: 'Turret Corner',       groups: [['turret', 2], ['sniper', 4], ['chaser', 9]], interval: 0.55 },
  { name: 'Carrier Skies',       groups: [['carrier', 2], ['darter', 9], ['bomber', 5]], interval: 0.52 },
  { name: 'BOSS: Drum Warlord',  groups: [['splitter', 7], ['dasher', 6], ['chaser', 6], ['weaver', 3]], interval: 0.58, boss: 'warlord' },
  { name: 'Neon Crossfire',      groups: [['sniper', 6], ['weaver', 8], ['dasher', 8]], interval: 0.48 },
  { name: 'Melon Avalanche',     groups: [['splitter', 10], ['mini', 9], ['bomber', 7]], interval: 0.48 },
  { name: 'Healer Court',        groups: [['healer', 3], ['guard', 5], ['turret', 2], ['orbiter', 6]], interval: 0.46 },
  { name: 'Last Lanterns',       groups: [['chaser', 11], ['darter', 9], ['dasher', 7], ['weaver', 7], ['carrier', 1]], interval: 0.44 },
  { name: 'BOSS: Neon Night King', groups: [['chaser', 9], ['weaver', 6], ['sniper', 4], ['dasher', 5]], interval: 0.55, boss: 'nightking' },
];

export const CAMPAIGN_WAVES = WAVE_TABLE.length;

/** The boss id guarding a wave, or null. Bosses sit on every 5th wave. */
export function bossForWave(wave) {
  if (wave % 5 !== 0) return null;
  const cycle = ['barongsai', 'dragon', 'warlord', 'nightking'];
  return cycle[((wave / 5 - 1) % cycle.length + cycle.length) % cycle.length];
}

/** Enemy toughness growth: +12% hp per wave; ladder rungs add their own. */
export function hpScaleForWave(wave, mode) {
  const ladderBonus = mode === 'ladder' ? 0.15 * Math.floor((wave - 1) / 2) : 0;
  return 1 + (wave - 1) * 0.12 + ladderBonus;
}

/** Today's daily seed: UTC date packed as YYYYMMDD, same market all day. */
export function dailySeed(date = new Date()) {
  return date.getUTCFullYear() * 10000 + (date.getUTCMonth() + 1) * 100 + date.getUTCDate();
}

/**
 * Build the spawn queue for a wave: a flat list of enemy type ids, shuffled
 * by the seeded rand so groups interleave. Endless waves past 20 reuse the
 * late tables with extra bodies.
 */
export function buildWave(wave, rand) {
  const table = WAVE_TABLE[Math.min(wave, CAMPAIGN_WAVES) - 1];
  const queue = [];
  for (const [type, count] of table.groups) {
    const extra = wave > CAMPAIGN_WAVES ? Math.floor((wave - CAMPAIGN_WAVES) / 2) : 0;
    for (let i = 0; i < count + extra; i++) queue.push(type);
  }
  for (let i = queue.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [queue[i], queue[j]] = [queue[j], queue[i]];
  }
  return { name: table.name, queue, interval: table.interval, boss: bossForWave(wave) };
}

// Ladder: 10 rungs of 2 waves each. Clearing a rung's second wave at or
// above its score target earns the rung medal; the ladder screen tracks it.
export const LADDER_RUNGS = [
  { rung: 1,  waves: '1-2',   target: 4000,   medal: 'Paper Lantern' },
  { rung: 2,  waves: '3-4',   target: 14000,  medal: 'Bamboo Kite' },
  { rung: 3,  waves: '5-6',   target: 32000,  medal: 'Barongsai Bell' },
  { rung: 4,  waves: '7-8',   target: 58000,  medal: 'Petasan Spark' },
  { rung: 5,  waves: '9-10',  target: 92000,  medal: 'Dragon Scale' },
  { rung: 6,  waves: '11-12', target: 136000, medal: 'Tea Master Cup' },
  { rung: 7,  waves: '13-14', target: 190000, medal: 'Drum Major' },
  { rung: 8,  waves: '15-16', target: 254000, medal: 'Warlord Crest' },
  { rung: 9,  waves: '17-18', target: 330000, medal: 'Neon Crown' },
  { rung: 10, waves: '19-20', target: 420000, medal: 'Night King Star' },
];

/** Which ladder rung a wave belongs to (1-10). */
export function ladderRungForWave(wave) {
  return Math.min(10, Math.max(1, Math.ceil(wave / 2)));
}

/** Final medal for a finished run, from score and waves cleared. */
export function medalForRun(score, waveReached, won) {
  if (won && score >= 420000) return { tier: 'NEON', name: 'Night King Star' };
  if (score >= 200000) return { tier: 'GOLD', name: 'Golden Lantern' };
  if (score >= 90000) return { tier: 'SILVER', name: 'Silver Kite' };
  if (score >= 30000) return { tier: 'BRONZE', name: 'Bronze Drum' };
  if (waveReached >= 5) return { tier: 'BRONZE', name: 'First Boss Bell' };
  return { tier: 'NONE', name: 'Paper Lantern' };
}
