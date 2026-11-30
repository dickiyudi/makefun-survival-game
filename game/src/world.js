// The simulation: one world, advanced in fixed 1/60 s steps. No drawing and no sound
// here — step() returns a bitmask of events and main.js turns them into sound and
// announcements. Everything random comes from the world's seeded generator, so the
// same seed and the same inputs always play the same game.

import {
  COUNTS, DAY_END, DAY_SECONDS, DUSK_END, LIGHT, NIGHT_END, NODE, PLAYER,
  RABBIT, RECIPES, SCORE, STATS, WOLF, WORLD,
} from './config.js';
import { createRandom, intBetween, range } from './random.js';

export const EVENT_PICKUP = 1;
export const EVENT_CHOP = 2;
export const EVENT_CRAFT = 4;
export const EVENT_HIT = 8;
export const EVENT_HURT = 16;
export const EVENT_EAT = 32;
export const EVENT_DRINK = 64;
export const EVENT_COOK = 128;
export const EVENT_WOLF_DIE = 256;
export const EVENT_HOWL = 512;
export const EVENT_DAY = 1024;
export const EVENT_NIGHT = 2048;
export const EVENT_OVER = 4096;
export const EVENT_FIRE = 8192;
export const EVENT_SLEEP = 16384;
export const EVENT_SPLASH = 32768;
export const EVENT_GATHER = 65536;

const GATHER_RANGE = 78;
const ATTACK_RANGE = 74;
const ATTACK_ARC = 1.9; // radians either side of the aim direction
const POND_MARGIN = 34;

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function angleTo(ax, ay, bx, by) {
  return Math.atan2(by - ay, bx - ax);
}

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function isNight(state) {
  return state.phase >= DUSK_END && state.phase < NIGHT_END;
}

export function phaseName(state) {
  if (state.phase < DAY_END) return 'Day';
  if (state.phase < DUSK_END) return 'Dusk';
  if (state.phase < NIGHT_END) return 'Night';
  return 'Dawn';
}

/** The checklist the HUD shows: the first goals of a new survivor, then the long game. */
export function objectives(state) {
  return [
    { text: 'Gather 5 wood', done: state.gathered.wood >= 5 },
    { text: 'Craft a campfire (C)', done: state.crafted.campfire > 0 },
    { text: 'Survive the first night', done: state.day >= 2 },
    { text: 'Build a shelter (C)', done: state.crafted.shelter > 0 },
    { text: 'Survive 3 days', done: state.day >= 3 },
  ];
}

export function canAfford(state, recipeKey) {
  const recipe = RECIPES[recipeKey];
  if (!recipe) return false;
  return Object.entries(recipe.cost).every(([item, n]) => state.inv[item] >= n);
}

function placeNode(rng, kind, pond, taken) {
  for (let tries = 0; tries < 40; tries += 1) {
    const x = 90 + rng() * (WORLD.width - 180);
    const y = 90 + rng() * (WORLD.height - 180);
    if (distance(x, y, WORLD.width / 2, WORLD.height / 2) < 150) continue;
    const pondDx = (x - pond.x) / (pond.rx + 70);
    const pondDy = (y - pond.y) / (pond.ry + 70);
    if (pondDx * pondDx + pondDy * pondDy < 1) continue;
    let clear = true;
    for (let i = 0; i < taken.length; i += 1) {
      if (distance(x, y, taken[i].x, taken[i].y) < 56) { clear = false; break; }
    }
    if (!clear) continue;
    taken.push({ x, y });
    const spec = NODE[kind];
    return { kind, x, y, hp: spec.hits, maxHp: spec.hits, active: true, respawn: 0, sway: rng() * Math.PI * 2 };
  }
  return null;
}

export function createWorld(seed) {
  const rng = createRandom(seed);
  const world = {
    seed,
    rng,
    time: 0,
    day: 1,
    phase: 0.06, // a fresh morning, just after dawn
    raining: false,
    rainAmount: 0,
    rainStart: 0.3 + rng() * 0.4,
    rainLength: 0.08 + rng() * 0.12,
    player: {
      x: WORLD.width / 2, y: WORLD.height / 2, angle: -Math.PI / 2,
      hp: STATS.healthMax, hunger: STATS.hungerMax, thirst: STATS.thirstMax,
      swing: 0, hurt: 0, gather: 0, gatherTarget: null,
      hasAxe: false, hasTorch: false, torchLit: false,
      moving: false, stepPhase: 0,
    },
    inv: { wood: 0, stone: 0, berry: 0, fiber: 0, meat: 0, cooked: 0 },
    gathered: { wood: 0, stone: 0, berry: 0, fiber: 0, meat: 0 },
    crafted: { campfire: 0, torch: 0, axe: 0, shelter: 0 },
    nodes: [],
    pond: { x: 380 + rng() * 260, y: 300 + rng() * 220, rx: 150, ry: 95 },
    campfires: [],
    shelters: [],
    wolves: [],
    rabbits: [],
    particles: [],
    floats: [],
    toasts: [],
    decor: [],
    score: 0,
    wolfKills: 0,
    rabbitKills: 0,
    crafts: 0,
    gameOver: false,
    overReason: '',
    nightSpawned: false,
    nightHowled: false,
    strayDone: false,
    wasNight: false,
    slept: false,
  };
  const taken = [];
  const kinds = [['tree', COUNTS.trees], ['rock', COUNTS.rocks], ['bush', COUNTS.bushes], ['tuft', COUNTS.tufts]];
  for (const [kind, count] of kinds) {
    for (let i = 0; i < count; i += 1) {
      const node = placeNode(rng, kind, world.pond, taken);
      if (node) world.nodes.push(node);
    }
  }
  for (let i = 0; i < COUNTS.decor; i += 1) {
    world.decor.push({
      x: 30 + rng() * (WORLD.width - 60),
      y: 30 + rng() * (WORLD.height - 60),
      kind: rng() < 0.55 ? 'speck' : rng() < 0.75 ? 'flower' : 'pebble',
      s: 0.5 + rng() * 1.1,
    });
  }
  for (let i = 0; i < COUNTS.rabbits; i += 1) {
    world.rabbits.push({
      x: 200 + rng() * (WORLD.width - 400), y: 200 + rng() * (WORLD.height - 400),
      hp: RABBIT.hp, angle: rng() * Math.PI * 2, wander: 0, flee: 0,
    });
  }
  toast(world, 'Gather wood, stone and berries — press E near a tree, rock or bush.', 7);
  toast(world, 'Build a campfire before dark: press C, then 1.', 9);
  return world;
}

/** A fresh world from the same seed (restart after game over). */
export function resetWorld(world) {
  const fresh = createWorld(world.seed);
  for (const key of Object.keys(fresh)) world[key] = fresh[key];
}

function inPond(state, x, y, margin) {
  const dx = (x - state.pond.x) / (state.pond.rx + margin);
  const dy = (y - state.pond.y) / (state.pond.ry + margin);
  return dx * dx + dy * dy < 1;
}

function blocked(state, x, y) {
  if (x < 24 || x > WORLD.width - 24 || y < 24 || y > WORLD.height - 24) return true;
  if (inPond(state, x, y, 6)) return true;
  for (const node of state.nodes) {
    if (!node.active) continue;
    if (node.kind === 'tree' || node.kind === 'rock') {
      if (distance(x, y, node.x, node.y) < 30) return true;
    }
  }
  for (const fire of state.campfires) if (distance(x, y, fire.x, fire.y) < 26) return true;
  for (const shelter of state.shelters) if (distance(x, y, shelter.x, shelter.y) < 40) return true;
  return false;
}

function addFloat(state, x, y, text, color) {
  state.floats.push({ x, y, text, life: 1.4, maxLife: 1.4, color });
  if (state.floats.length > 24) state.floats.shift();
}

function burst(state, x, y, color, count, speed) {
  for (let i = 0; i < count; i += 1) {
    const a = state.rng() * Math.PI * 2;
    const v = speed * (0.4 + state.rng() * 0.8);
    state.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30,
      life: 0.5 + state.rng() * 0.5, maxLife: 1, color, size: 2 + state.rng() * 3, kind: 'chip',
    });
  }
  if (state.particles.length > 320) state.particles.splice(0, state.particles.length - 320);
}

function updateScore(state) {
  state.score = (state.day - 1) * SCORE.perDay + state.crafts * SCORE.perCraft
    + state.wolfKills * SCORE.perWolf + state.rabbitKills * SCORE.perRabbit;
}

function nearestNode(state, x, y, rangePx) {
  let best = null;
  let bestD = rangePx;
  for (const node of state.nodes) {
    if (!node.active) continue;
    const d = distance(x, y, node.x, node.y);
    if (d < bestD) { bestD = d; best = node; }
  }
  return best;
}

function nearestFire(state, x, y, rangePx) {
  let best = null;
  let bestD = rangePx;
  for (const fire of state.campfires) {
    const d = distance(x, y, fire.x, fire.y);
    if (d < bestD) { bestD = d; best = fire; }
  }
  return best;
}

function nearestShelter(state, x, y, rangePx) {
  let best = null;
  let bestD = rangePx;
  for (const shelter of state.shelters) {
    const d = distance(x, y, shelter.x, shelter.y);
    if (d < bestD) { bestD = d; best = shelter; }
  }
  return best;
}

function spawnWolves(state) {
  const count = Math.min(WOLF.spawnPerNight + (state.day - 1) * WOLF.spawnExtraPerDay, WOLF.maxAlive);
  for (let i = 0; i < count; i += 1) {
    const a = state.rng() * Math.PI * 2;
    const d = 560 + state.rng() * 260;
    const x = Math.min(WORLD.width - 60, Math.max(60, state.player.x + Math.cos(a) * d));
    const y = Math.min(WORLD.height - 60, Math.max(60, state.player.y + Math.sin(a) * d));
    state.wolves.push({ x, y, hp: WOLF.hp, angle: a, bite: 0, state: 'chase', hunt: true, circleDir: state.rng() < 0.5 ? 1 : -1 });
  }
}

function craft(state, key) {
  const recipe = RECIPES[key];
  if (!recipe || !canAfford(state, key)) return 0;
  for (const [item, n] of Object.entries(recipe.cost)) state.inv[item] -= n;
  const p = state.player;
  if (key === 'axe') {
    p.hasAxe = true;
    state.crafted.axe += 1;
    addFloat(state, p.x, p.y - 30, 'Stone Axe crafted!', '#ffd23e');
  } else if (key === 'torch') {
    p.hasTorch = true;
    p.torchLit = true;
    state.crafted.torch += 1;
    addFloat(state, p.x, p.y - 30, 'Torch lit!', '#ffd23e');
  } else if (key === 'campfire') {
    // Find a clear spot around the player: try eight directions at arm's length.
    let spot = null;
    for (let i = 0; i < 8; i += 1) {
      const a = p.angle + (i / 8) * Math.PI * 2;
      const x = p.x + Math.cos(a) * 56;
      const y = p.y + Math.sin(a) * 56;
      if (!inPond(state, x, y, 40) && !blocked(state, x, y)) { spot = { x, y }; break; }
    }
    if (!spot) {
      for (const [item, n] of Object.entries(recipe.cost)) state.inv[item] += n;
      toast(state, 'No room for a campfire here — step aside and try again.', 3);
      return 0;
    }
    const { x, y } = spot;
    state.campfires.push({ x, y, lit: true, flicker: state.rng() * 10 });
    state.crafted.campfire += 1;
    addFloat(state, x, y - 26, 'Campfire built!', '#ffd23e');
    burst(state, x, y, '#ff9a2e', 14, 90);
  } else if (key === 'shelter') {
    let spot = null;
    for (let i = 0; i < 8; i += 1) {
      const a = p.angle + (i / 8) * Math.PI * 2;
      const x = p.x + Math.cos(a) * 70;
      const y = p.y + Math.sin(a) * 70;
      if (!inPond(state, x, y, 60) && !blocked(state, x, y)) { spot = { x, y, angle: a }; break; }
    }
    if (!spot) {
      for (const [item, n] of Object.entries(recipe.cost)) state.inv[item] += n;
      toast(state, 'No room for a shelter here — step aside and try again.', 3);
      return 0;
    }
    const { x, y, angle } = spot;
    state.shelters.push({ x, y, angle });
    state.crafted.shelter += 1;
    addFloat(state, x, y - 40, 'Shelter built!', '#ffd23e');
  }
  state.crafts += 1;
  updateScore(state);
  return EVENT_CRAFT;
}

function die(state, reason) {
  if (state.gameOver) return EVENT_OVER;
  state.gameOver = true;
  state.overReason = reason;
  return EVENT_OVER;
}

/**
 * Advance the world one fixed step. `input` carries the player's intent for this step:
 * moveX/moveY (-1..1), aimX/aimY (world point), attack, gather (held), eat ('berry' |
 * 'meat' | null), drink, cook, craft (recipe key | null), rest. Returns an event bitmask.
 */
export function stepWorld(state, dt, input) {
  if (state.gameOver) return 0;
  let events = 0;
  const p = state.player;
  const rng = state.rng;
  state.time += dt;

  // --- day cycle ------------------------------------------------------------
  const prevPhase = state.phase;
  state.phase += dt / DAY_SECONDS;
  if (state.phase >= 1) {
    state.phase -= 1;
    state.day += 1;
    state.nightSpawned = false;
    state.nightHowled = false;
    state.strayDone = false;
    state.rainStart = 0.25 + rng() * 0.45;
    state.rainLength = 0.08 + rng() * 0.14;
    state.slept = false;
    events |= EVENT_DAY;
  }
  state.raining = state.phase >= state.rainStart && state.phase < state.rainStart + state.rainLength;
  state.rainAmount = state.raining ? 1 : 0;
  const night = isNight(state);
  if (night && !state.nightSpawned) {
    state.nightSpawned = true;
    spawnWolves(state);
    events |= EVENT_NIGHT;
  }
  // A lone stray wolf prowls the hollow each afternoon: the day is not safe either.
  if (!state.strayDone && state.phase >= 0.3 && state.phase < DUSK_END && state.wolves.length < 2) {
    state.strayDone = true;
    const a = rng() * Math.PI * 2;
    const d = 480 + rng() * 200;
    const x = Math.min(WORLD.width - 60, Math.max(60, p.x + Math.cos(a) * d));
    const y = Math.min(WORLD.height - 60, Math.max(60, p.y + Math.sin(a) * d));
    state.wolves.push({ x, y, hp: WOLF.hp, angle: a, bite: 0, state: 'chase', hunt: false, wander: 0, circleDir: rng() < 0.5 ? 1 : -1 });
    toast(state, 'A stray wolf prowls the hollow — keep your axe ready.', 5);
  }
  if (night && !state.nightHowled && state.wolves.length > 0) {
    state.nightHowled = true;
    events |= EVENT_HOWL;
  }
  if (state.wasNight && !night && prevPhase < NIGHT_END) {
    // Lived through a night: the HUD checklist notices.
  }
  state.wasNight = night;

  // --- movement -------------------------------------------------------------
  const mx = input.moveX || 0;
  const my = input.moveY || 0;
  const len = Math.hypot(mx, my);
  p.moving = len > 0.05;
  if (p.moving) {
    // Try the wanted direction first, then slide around the obstacle at 45° steps:
    // a survivor pressed against a trunk sidesteps instead of getting stuck on it.
    const dirLen = Math.max(1, len);
    const base = Math.atan2(my / dirLen, mx / dirLen);
    const offsets = [0, Math.PI / 4, -Math.PI / 4, Math.PI / 2, -Math.PI / 2, (3 * Math.PI) / 4, -(3 * Math.PI) / 4, Math.PI];
    let moved = false;
    for (const off of offsets) {
      const a = base + off;
      const nx = p.x + Math.cos(a) * PLAYER.speed * dt;
      const ny = p.y + Math.sin(a) * PLAYER.speed * dt;
      if (!blocked(state, nx, ny)) {
        p.x = nx;
        p.y = ny;
        p.angle = a;
        moved = true;
        break;
      }
    }
    if (!moved) {
      // Wedged inside a blocking radius (a tree respawned around the player, or a
      // wolf's knockback shoved them into a trunk): step away from the nearest
      // blocker, even though the step is still inside its radius, to escape.
      let bx = 0;
      let by = 0;
      let bd = Infinity;
      const consider = (x, y) => {
        const d = distance(p.x, p.y, x, y);
        if (d < bd) { bd = d; bx = x; by = y; }
      };
      for (const node of state.nodes) {
        if (node.active && (node.kind === 'tree' || node.kind === 'rock')) consider(node.x, node.y);
      }
      for (const fire of state.campfires) consider(fire.x, fire.y);
      for (const shelter of state.shelters) consider(shelter.x, shelter.y);
      if (bd < 60) {
        const a = Math.atan2(p.y - by, p.x - bx);
        p.x += Math.cos(a) * PLAYER.speed * dt;
        p.y += Math.sin(a) * PLAYER.speed * dt;
        p.x = Math.min(WORLD.width - 24, Math.max(24, p.x));
        p.y = Math.min(WORLD.height - 24, Math.max(24, p.y));
        p.angle = a;
      }
    }
    p.stepPhase += dt * 11;
  }
  if (input.aimX !== undefined && input.aimY !== undefined) {
    const dx = input.aimX - p.x;
    const dy = input.aimY - p.y;
    if (Math.hypot(dx, dy) > 24) p.angle = Math.atan2(dy, dx);
  }
  p.swing = Math.max(0, p.swing - dt);
  p.hurt = Math.max(0, p.hurt - dt);
  if (input.torchToggle && p.hasTorch) {
    p.torchLit = !p.torchLit;
    addFloat(state, p.x, p.y - 30, p.torchLit ? 'Torch lit' : 'Torch out', '#ffd23e');
  }

  // --- gathering ------------------------------------------------------------
  const node = nearestNode(state, p.x, p.y, GATHER_RANGE);
  const pondNear = inPond(state, p.x, p.y, POND_MARGIN);
  const shelterNear = nearestShelter(state, p.x, p.y, 110);
  if (input.gather && node && p.gatherTarget === node) {
    p.gather += dt;
    if (p.gather >= PLAYER.gatherSeconds) {
      p.gather = 0;
      node.hp -= 1;
      const spec = NODE[node.kind];
      state.inv[spec.yield] += spec.amount;
      state.gathered[spec.yield] += spec.amount;
      addFloat(state, node.x, node.y - 24, `+${spec.amount} ${spec.yield}`, '#e8f0c8');
      burst(state, node.x, node.y, spec.yield === 'wood' ? '#8a6a3a' : spec.yield === 'stone' ? '#9a9da0' : spec.yield === 'berry' ? '#c94f6d' : '#b8c46a', 8, 60);
      events |= node.kind === 'tree' || node.kind === 'rock' ? EVENT_CHOP : EVENT_PICKUP;
      if (node.hp <= 0) {
        node.active = false;
        node.respawn = spec.respawn;
      }
      updateScore(state);
    }
  } else {
    p.gather = 0;
    p.gatherTarget = input.gather ? node : null;
  }

  // --- drinking from the pond ----------------------------------------------
  if (input.drink && pondNear && p.thirst < STATS.thirstMax - 1) {
    p.thirst = Math.min(STATS.thirstMax, p.thirst + STATS.drinkThirst);
    addFloat(state, p.x, p.y - 30, 'Drank water', '#7ec8e8');
    events |= EVENT_DRINK | EVENT_SPLASH;
  }

  // --- eating ---------------------------------------------------------------
  if (input.eat === 'berry' && state.inv.berry > 0 && p.hunger < STATS.hungerMax) {
    state.inv.berry -= 1;
    p.hunger = Math.min(STATS.hungerMax, p.hunger + STATS.berryHunger);
    p.hp = Math.min(STATS.healthMax, p.hp + STATS.berryHealth);
    addFloat(state, p.x, p.y - 30, 'Ate berries', '#e8a0b4');
    events |= EVENT_EAT;
  } else if (input.eat === 'meat' && state.inv.cooked > 0 && p.hunger < STATS.hungerMax) {
    state.inv.cooked -= 1;
    p.hunger = Math.min(STATS.hungerMax, p.hunger + STATS.meatHunger);
    p.hp = Math.min(STATS.healthMax, p.hp + STATS.meatHealth);
    addFloat(state, p.x, p.y - 30, 'Ate cooked meat', '#f0c060');
    events |= EVENT_EAT;
  }

  // --- cooking --------------------------------------------------------------
  if (input.cook) {
    const fire = nearestFire(state, p.x, p.y, 120);
    if (fire && state.inv.meat > 0) {
      state.inv.meat -= 1;
      state.inv.cooked += 1;
      addFloat(state, fire.x, fire.y - 30, 'Cooked meat!', '#ffd23e');
      events |= EVENT_COOK;
    } else if (fire) {
      toast(state, 'No raw meat to cook — hunt a rabbit or a wolf.', 3);
    } else {
      toast(state, 'Cooking needs a campfire nearby.', 3);
    }
  }

  // --- crafting -------------------------------------------------------------
  if (input.craft) {
    const before = state.crafts;
    events |= craft(state, input.craft);
    if (state.crafts > before) events |= EVENT_FIRE;
  }

  // --- resting / sleeping in a shelter --------------------------------------
  if (input.rest && shelterNear && night) {
    state.phase = 0.965;
    p.hp = Math.min(STATS.healthMax, p.hp + 25);
    p.hunger = Math.max(0, p.hunger - 10);
    p.thirst = Math.max(0, p.thirst - 12);
    state.slept = true;
    addFloat(state, p.x, p.y - 30, 'Slept till dawn', '#c8d8ff');
    events |= EVENT_SLEEP;
  } else if (input.rest && shelterNear && !night) {
    toast(state, 'Sleep is for the night — rest here after dark.', 3);
  }

  // --- attack ---------------------------------------------------------------
  if (input.attack && p.swing <= 0) {
    p.swing = PLAYER.swingSeconds;
    events |= EVENT_HIT;
    const damage = p.hasAxe ? PLAYER.axeDamage : PLAYER.handDamage;
    let hitSomething = false;
    for (const wolf of state.wolves) {
      const d = distance(p.x, p.y, wolf.x, wolf.y);
      if (d < ATTACK_RANGE + WOLF.radius && Math.abs(angleDiff(angleTo(p.x, p.y, wolf.x, wolf.y), p.angle)) < ATTACK_ARC) {
        wolf.hp -= damage;
        wolf.x += Math.cos(p.angle) * 14;
        wolf.y += Math.sin(p.angle) * 14;
        burst(state, wolf.x, wolf.y, '#c94f4f', 8, 80);
        hitSomething = true;
      }
    }
    for (const rabbit of state.rabbits) {
      const d = distance(p.x, p.y, rabbit.x, rabbit.y);
      if (d < ATTACK_RANGE + RABBIT.radius && Math.abs(angleDiff(angleTo(p.x, p.y, rabbit.x, rabbit.y), p.angle)) < ATTACK_ARC) {
        rabbit.hp -= damage;
        burst(state, rabbit.x, rabbit.y, '#d8cbb2', 8, 70);
        hitSomething = true;
      }
    }
    if (!hitSomething && node) {
      // A swing at a tree or rock chips it even without gathering.
      node.hp -= 1;
      const spec = NODE[node.kind];
      state.inv[spec.yield] += spec.amount;
      state.gathered[spec.yield] += spec.amount;
      addFloat(state, node.x, node.y - 24, `+${spec.amount} ${spec.yield}`, '#e8f0c8');
      burst(state, node.x, node.y, '#8a6a3a', 8, 60);
      events |= EVENT_CHOP;
      if (node.hp <= 0) { node.active = false; node.respawn = spec.respawn; }
      updateScore(state);
    }
    for (let i = state.wolves.length - 1; i >= 0; i -= 1) {
      if (state.wolves[i].hp <= 0) {
        const w = state.wolves[i];
        state.wolves.splice(i, 1);
        state.inv.meat += WOLF.meat;
        state.gathered.meat += WOLF.meat;
        state.wolfKills += 1;
        addFloat(state, w.x, w.y - 20, `+${WOLF.meat} raw meat`, '#f0a060');
        events |= EVENT_WOLF_DIE;
        updateScore(state);
      }
    }
    for (let i = state.rabbits.length - 1; i >= 0; i -= 1) {
      if (state.rabbits[i].hp <= 0) {
        const r = state.rabbits[i];
        state.rabbits.splice(i, 1);
        state.inv.meat += RABBIT.meat;
        state.gathered.meat += RABBIT.meat;
        state.rabbitKills += 1;
        addFloat(state, r.x, r.y - 16, `+${RABBIT.meat} raw meat`, '#f0a060');
        updateScore(state);
      }
    }
  }

  // --- wolves ---------------------------------------------------------------
  for (const wolf of state.wolves) {
    wolf.bite = Math.max(0, wolf.bite - dt);
    const dPlayer = distance(wolf.x, wolf.y, p.x, p.y);
    // A stray wolf only hunts up close; night wolves hunt from anywhere.
    const interested = wolf.hunt || dPlayer < 320;
    if (!interested) {
      // Prowl: wander slowly, sniffing around.
      wolf.wander = (wolf.wander ?? 0) - dt;
      if (wolf.wander <= 0) {
        wolf.wander = 1.5 + rng() * 2.5;
        wolf.angle = rng() * Math.PI * 2;
      }
      wolf.x += Math.cos(wolf.angle) * 55 * dt;
      wolf.y += Math.sin(wolf.angle) * 55 * dt;
      wolf.x = Math.min(WORLD.width - 30, Math.max(30, wolf.x));
      wolf.y = Math.min(WORLD.height - 30, Math.max(30, wolf.y));
      continue;
    }
    // A wolf circles its prey, then lunges: patience runs out on its own timer.
    wolf.wait = (wolf.wait ?? 1 + rng() * 2) - dt;
    if (wolf.wait <= 0 && (wolf.lunge ?? 0) <= 0) {
      wolf.lunge = 2.2 + rng() * 0.8;
    }
    if ((wolf.lunge ?? 0) > 0) wolf.lunge -= dt;
    if (wolf.lunge <= 0 && wolf.wait <= 0) wolf.wait = 2.5 + rng() * 3.5;
    const lunging = (wolf.lunge ?? 0) > 0;
    // Firelight keeps wolves out: campfires and a lit torch push them back.
    let scared = false;
    for (const fire of state.campfires) {
      if (distance(wolf.x, wolf.y, fire.x, fire.y) < LIGHT.campfire * 0.72) { scared = true; break; }
    }
    if (!scared && p.hasTorch && p.torchLit && dPlayer < LIGHT.torch * 0.85) scared = true;
    let tx;
    let ty;
    let speed = WOLF.speed;
    if (scared) {
      const away = angleTo(p.x, p.y, wolf.x, wolf.y);
      tx = wolf.x + Math.cos(away) * 40;
      ty = wolf.y + Math.sin(away) * 40;
      speed = WOLF.speed * 0.9;
    } else if (lunging || dPlayer <= 60) {
      // The lunge: straight at the prey, no circling.
      tx = p.x;
      ty = p.y;
      speed = WOLF.speed * (lunging ? 1.15 : 1);
    } else if (dPlayer < WOLF.circleRadius) {
      // Circle the prey, looking for an opening.
      const a = angleTo(p.x, p.y, wolf.x, wolf.y) + wolf.circleDir * dt * 0.9;
      tx = p.x + Math.cos(a) * WOLF.circleRadius;
      ty = p.y + Math.sin(a) * WOLF.circleRadius;
    } else {
      tx = p.x;
      ty = p.y;
    }
    const a = angleTo(wolf.x, wolf.y, tx, ty);
    wolf.angle = a;
    wolf.x += Math.cos(a) * speed * dt;
    wolf.y += Math.sin(a) * speed * dt;
    wolf.x = Math.min(WORLD.width - 30, Math.max(30, wolf.x));
    wolf.y = Math.min(WORLD.height - 30, Math.max(30, wolf.y));
    if (dPlayer < 36 && wolf.bite <= 0 && p.hurt <= 0) {
      wolf.bite = WOLF.biteCooldown;
      p.hp -= WOLF.damage;
      p.hurt = PLAYER.hurtCooldown;
      const ka = angleTo(wolf.x, wolf.y, p.x, p.y);
      p.x += Math.cos(ka) * 18;
      p.y += Math.sin(ka) * 18;
      burst(state, p.x, p.y, '#c94f4f', 10, 90);
      addFloat(state, p.x, p.y - 30, `-${WOLF.damage} HP`, '#ff6a5e');
      events |= EVENT_HURT;
      if (p.hp <= 0) {
        p.hp = 0;
        events |= die(state, 'Torn apart by wolves on night ' + state.day + '.');
      }
    }
  }

  // --- rabbits --------------------------------------------------------------
  for (const rabbit of state.rabbits) {
    rabbit.wander -= dt;
    rabbit.flee = Math.max(0, rabbit.flee - dt);
    const dPlayer = distance(rabbit.x, rabbit.y, p.x, p.y);
    let moveA = rabbit.angle;
    let speed = 40;
    if (dPlayer < RABBIT.fleeRadius) {
      moveA = angleTo(p.x, p.y, rabbit.x, rabbit.y);
      speed = RABBIT.speed;
      rabbit.flee = 0.6;
    } else if (rabbit.wander <= 0) {
      rabbit.wander = 1 + rng() * 3;
      rabbit.angle = rng() * Math.PI * 2;
      moveA = rabbit.angle;
    }
    rabbit.angle = moveA;
    rabbit.x += Math.cos(moveA) * speed * dt;
    rabbit.y += Math.sin(moveA) * speed * dt;
    rabbit.x = Math.min(WORLD.width - 30, Math.max(30, rabbit.x));
    rabbit.y = Math.min(WORLD.height - 30, Math.max(30, rabbit.y));
  }

  // --- hunger, thirst, health ----------------------------------------------
  const nightDrain = night ? 1.35 : 1;
  p.hunger = Math.max(0, p.hunger - STATS.hungerDrain * nightDrain * dt);
  p.thirst = Math.max(0, p.thirst - STATS.thirstDrain * (state.raining ? 0.5 : 1) * dt);
  const nearFire = nearestFire(state, p.x, p.y, 130) !== null;
  const warm = nearFire || shelterNear !== null;
  if (p.hunger <= 0 || p.thirst <= 0) {
    p.hp -= STATS.starveDamage * dt;
    if (p.hp <= 0) {
      p.hp = 0;
      events |= die(state, p.hunger <= 0 ? 'Starved on day ' + state.day + '.' : 'Died of thirst on day ' + state.day + '.');
    }
  } else if (p.hunger > 50 && p.thirst > 50) {
    let regen = STATS.regenPerSecond;
    if (warm) regen += 2;
    if (night && shelterNear) regen += STATS.shelterRegen;
    p.hp = Math.min(STATS.healthMax, p.hp + regen * dt);
  }

  // --- node respawn ---------------------------------------------------------
  for (const node of state.nodes) {
    if (!node.active) {
      node.respawn -= dt;
      // Never respawn a tree on top of the player: wait until they step away.
      if (node.respawn <= 0 && distance(p.x, p.y, node.x, node.y) > 60) {
        node.active = true;
        node.hp = node.maxHp;
      } else if (node.respawn <= 0) {
        node.respawn = 2;
      }
    }
  }

  // --- dawn clears the wolves ----------------------------------------------
  if (!night && state.wolves.length > 0 && state.phase < 0.1) {
    state.wolves.length = 0;
  }

  // --- particles, floats, toasts -------------------------------------------
  for (let i = state.particles.length - 1; i >= 0; i -= 1) {
    const pt = state.particles[i];
    pt.life -= dt;
    if (pt.life <= 0) { state.particles.splice(i, 1); continue; }
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += 60 * dt;
  }
  if (state.raining) {
    for (let i = 0; i < 3; i += 1) {
      state.particles.push({
        x: p.x + (rng() - 0.5) * 1400, y: p.y - 420 + rng() * 60,
        vx: -40, vy: 620, life: 0.7, maxLife: 0.7,
        color: '#9fc4d8', size: 1.5, kind: 'rain',
      });
    }
  }
  for (const fire of state.campfires) {
    if (rng() < 0.35) {
      state.particles.push({
        x: fire.x + (rng() - 0.5) * 20, y: fire.y - 6,
        vx: (rng() - 0.5) * 20, vy: -50 - rng() * 40,
        life: 0.5 + rng() * 0.5, maxLife: 1, color: rng() < 0.5 ? '#ff9a2e' : '#ffd23e',
        size: 2 + rng() * 2, kind: 'ember',
      });
    }
  }
  for (let i = state.floats.length - 1; i >= 0; i -= 1) {
    const f = state.floats[i];
    f.life -= dt;
    f.y -= 26 * dt;
    if (f.life <= 0) state.floats.splice(i, 1);
  }
  for (let i = state.toasts.length - 1; i >= 0; i -= 1) {
    state.toasts[i].life -= dt;
    if (state.toasts[i].life <= 0) state.toasts.splice(i, 1);
  }

  return events;
}

/** Queue a hint toast (at most three on screen). */
export function toast(state, text, seconds) {
  state.toasts.push({ text, life: seconds || 5 });
  if (state.toasts.length > 3) state.toasts.shift();
}

/** The one-line contextual prompt the HUD shows near the player ("E — Gather wood"). */
export function promptFor(state) {
  const p = state.player;
  const node = nearestNode(state, p.x, p.y, GATHER_RANGE);
  if (node) {
    const names = { tree: 'Chop tree', rock: 'Mine stone', bush: 'Pick berries', tuft: 'Gather fiber' };
    return `E — ${names[node.kind] || 'Gather'}`;
  }
  if (inPond(state, p.x, p.y, POND_MARGIN)) return 'E — Drink water';
  const shelter = nearestShelter(state, p.x, p.y, 110);
  if (shelter) return isNight(state) ? 'E — Sleep till dawn' : 'E — Rest (sleep at night)';
  const fire = nearestFire(state, p.x, p.y, 120);
  if (fire && state.inv.meat > 0) return 'V — Cook raw meat';
  if (fire) return 'Warm by the fire';
  return null;
}
