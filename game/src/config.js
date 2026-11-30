// WILDHOLLOW tuning: every number and colour in one place. The playfield is a fixed
// 1280x720 logical view into a larger world; the renderer scales it to the window, so no
// rule below depends on the screen size. A full day lasts DAY_SECONDS: dawn, day, dusk,
// then a night when the wolves come out.

export const VIEW = { width: 1280, height: 720 };
export const WORLD = { width: 2400, height: 1500 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** One full day: 0.00 dawn, 0.00-0.55 day, 0.55-0.65 dusk, 0.65-0.95 night, 0.95-1.00 dawn. */
export const DAY_SECONDS = 150;
export const DAY_END = 0.55;
export const DUSK_END = 0.65;
export const NIGHT_END = 0.95;

export const PLAYER = {
  radius: 16,
  speed: 250,
  swingSeconds: 0.42,
  axeDamage: 16,
  handDamage: 7,
  hurtCooldown: 0.9,
  gatherSeconds: 0.4,
};

export const STATS = {
  healthMax: 100,
  hungerMax: 100,
  thirstMax: 100,
  hungerDrain: 0.42, // per second while awake (x1.35 at night)
  thirstDrain: 0.55, // per second (halved while it rains)
  starveDamage: 4, // health per second while hunger or thirst is empty
  regenPerSecond: 3, // while fed, watered and warm
  shelterRegen: 6, // extra while resting by a shelter at night
  berryHunger: 18,
  berryHealth: 2,
  meatHunger: 45,
  meatHealth: 12,
  drinkThirst: 45,
};

/** What each node gives, and how many hits it takes to empty it. */
export const NODE = {
  tree: { hits: 3, yield: 'wood', amount: 1, respawn: 90 },
  rock: { hits: 4, yield: 'stone', amount: 1, respawn: 120 },
  bush: { hits: 2, yield: 'berry', amount: 1, respawn: 75 },
  tuft: { hits: 1, yield: 'fiber', amount: 1, respawn: 45 },
};

export const COUNTS = { trees: 64, rocks: 30, bushes: 26, tufts: 44, rabbits: 7, decor: 260 };

export const WOLF = {
  radius: 15,
  hp: 34,
  speed: 168,
  damage: 11,
  biteCooldown: 1.1,
  meat: 2,
  spawnPerNight: 3,
  spawnExtraPerDay: 1,
  maxAlive: 7,
  /** Wolves will not step inside a lit radius: campfire light and torch light. */
  fearRadius: 150,
  /** A wolf that cannot reach the player circles at this distance instead of piling in. */
  circleRadius: 190,
};

export const RABBIT = { radius: 10, hp: 10, speed: 190, fleeRadius: 170, meat: 1 };

/** Crafting recipes: what each build costs and what it gives. */
export const RECIPES = {
  campfire: { name: 'Campfire', cost: { wood: 5, stone: 3 }, key: '1', desc: 'Light + warmth. Cook meat beside it.' },
  torch: { name: 'Torch', cost: { wood: 2, fiber: 1 }, key: '2', desc: 'Carried light. Wolves keep their distance.' },
  axe: { name: 'Stone Axe', cost: { wood: 3, stone: 2 }, key: '3', desc: 'Chop faster, hit harder.' },
  shelter: { name: 'Shelter', cost: { wood: 8, fiber: 6 }, key: '4', desc: 'Rest inside at night: heal and sleep till dawn.' },
};

export const LIGHT = { campfire: 240, torch: 170, player: 60 };

export const SCORE = { perDay: 100, perCraft: 25, perWolf: 15, perRabbit: 5 };

export const PALETTE = {
  backdrop: '#0c1410',
  grassA: '#4a7a3a',
  grassB: '#3e6b31',
  grassDry: '#7d8f4a',
  dirt: '#6b543a',
  water: '#2e6f8e',
  waterDeep: '#245a75',
  treeTrunk: '#5a3d24',
  treeLeaf: '#2c5a26',
  treeLeaf2: '#3a7030',
  rock: '#8a8d90',
  rockDark: '#6e7174',
  berry: '#c94f6d',
  fiber: '#b8c46a',
  player: '#e8b34b',
  playerHood: '#7a4a2b',
  wolf: '#6f7076',
  wolfDark: '#4c4d52',
  rabbit: '#d8cbb2',
  fire: '#ff9a2e',
  fireCore: '#ffd23e',
  panel: '#1c2416',
  panelEdge: '#4a5a38',
  text: '#f2ead8',
  muted: '#b8b39a',
  danger: '#ff5a4e',
  night: '#0a1226',
};

export const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'wildhollow.best';
