// Emberfall Vale — shared tuning numbers. One clear job: every magic number
// the game balances on lives here, so a tweak never means hunting through files.
export const WORLD = { width: 2600, height: 1800 };

export const DAY_SECONDS = 150; // one full day + night cycle
export const NIGHTS_TO_WIN = 3; // survive this many nights to win

export const PLAYER = {
  radius: 14,
  speed: 175, // px per second on foot
  maxHealth: 100,
  maxHunger: 100,
  maxWarmth: 100,
  swingRange: 78, // how far a swing or chop reaches
  swingArc: 1.25, // radians either side of the aim the swing covers
  swingCooldown: 0.45, // seconds between swings
  swingDamage: 12,
  hungerDrainSeconds: 260, // 100 hunger over this many seconds
  warmthDrainSeconds: 95, // 100 warmth over this many seconds, at night
};

export const WOLF = {
  radius: 13,
  speed: 98,
  maxHealth: 30,
  damage: 8,
  attackRange: 30,
  attackCooldown: 1.1,
  meatDrop: 2, // raw meat on defeat
};

export const GATHER = {
  treeHits: 3, // chops to fell a pine
  treeWood: 3,
  rockHits: 3, // strikes to crack a boulder
  rockStone: 3,
  bushBerries: 3, // berries on a full bush
  bushRegrowSeconds: 45,
};

export const FOOD = {
  berryHunger: 18,
  cookedHunger: 35,
  cookedHeal: 5,
};

export const RECIPES = {
  fire: { name: 'Campfire', wood: 5, stone: 2, radius: 26 },
  shelter: { name: 'Shelter', wood: 8, stone: 0, radius: 34 },
  spikes: { name: 'Spike Trap', wood: 4, stone: 2, radius: 24 },
};

export const FIRE = {
  lightRadius: 240, // px of warm light around a lit campfire
  warmRadius: 210, // px inside which the cold stops biting
  cookRadius: 90, // px inside which E cooks raw meat
};

export const SHELTER = {
  warmRadius: 110,
  healRadius: 110,
};

// How many wolves the night sends, by which night it is (capped at 4).
export function wolvesForNight(night) {
  return Math.min(1 + night, 4);
}
