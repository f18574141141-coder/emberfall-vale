// Emberfall Vale — the world and its simulation. One clear job: grow the
// vale from a seed, run its clock, and move everything that is not the
// player (wolves, fire, regrowth, weather, particles).
import { DAY_SECONDS, FIRE, GATHER, NIGHTS_TO_WIN, PLAYER, SHELTER, WOLF, WORLD, wolvesForNight } from './config.js';
import { clamp, mulberry32, pick } from './random.js';

/** Grow a fresh vale from `seed`: pond, pines, boulders, berry bushes, flowers. */
export function createWorld(seed) {
  const rng = mulberry32(seed);
  const state = {
    seed,
    time: 0, // seconds since the game began
    day: 1,
    screen: 'title',
    cause: '',
    player: {
      x: WORLD.width / 2, y: WORLD.height / 2 + 120,
      face: -Math.PI / 2, swing: 0, swingCooldown: 0, hurtFlash: 0,
      health: PLAYER.maxHealth, hunger: PLAYER.maxHunger, warmth: PLAYER.maxWarmth,
    },
    inv: { wood: 0, stone: 0, berry: 0, rawMeat: 0, cookedMeat: 0 },
    stats: { gathered: 0, wolvesDown: 0, built: 0, chops: 0 },
    trees: [],
    rocks: [],
    bushes: [],
    buildings: [],
    wolves: [],
    particles: [],
    floats: [],
    messages: [],
    clouds: [],
    fireflies: [],
    decor: [],
    selectedBuild: null,
    fireHintShown: false,
    muted: false,
    shake: 0,
  };

  // The pond: one still pool the player must walk around.
  state.pond = {
    x: WORLD.width * 0.30 + rng() * 120,
    y: WORLD.height * 0.30 + rng() * 100,
    rx: 190 + rng() * 60,
    ry: 120 + rng() * 40,
  };

  // Grass tufts, pebbles and wildflowers, scattered for texture.
  for (let i = 0; i < 260; i += 1) {
    state.decor.push({
      x: rng() * WORLD.width, y: rng() * WORLD.height,
      kind: pick(rng, ['tuft', 'tuft', 'flower', 'pebble', 'tuft']),
      shade: rng(),
    });
  }

  const farFromPond = (x, y, margin) => {
    const dx = (x - state.pond.x) / (state.pond.rx + margin);
    const dy = (y - state.pond.y) / (state.pond.ry + margin);
    return dx * dx + dy * dy > 1;
  };
  const farFromSpawn = (x, y) => {
    const dx = x - state.player.x;
    const dy = y - state.player.y;
    return dx * dx + dy * dy > 130 * 130;
  };

  for (let i = 0; i < 64; i += 1) {
    const x = 60 + rng() * (WORLD.width - 120);
    const y = 60 + rng() * (WORLD.height - 120);
    if (!farFromPond(x, y, 50) || !farFromSpawn(x, y)) continue;
    state.trees.push({ x, y, hp: GATHER.treeHits, size: 0.85 + rng() * 0.4, sway: rng() * Math.PI * 2 });
  }
  for (let i = 0; i < 30; i += 1) {
    const x = 60 + rng() * (WORLD.width - 120);
    const y = 60 + rng() * (WORLD.height - 120);
    if (!farFromPond(x, y, 40) || !farFromSpawn(x, y)) continue;
    state.rocks.push({ x, y, hp: GATHER.rockHits, size: 0.8 + rng() * 0.5 });
  }
  for (let i = 0; i < 24; i += 1) {
    const x = 60 + rng() * (WORLD.width - 120);
    const y = 60 + rng() * (WORLD.height - 120);
    if (!farFromPond(x, y, 40) || !farFromSpawn(x, y)) continue;
    state.bushes.push({ x, y, berries: GATHER.bushBerries, regrow: 0 });
  }

  for (let i = 0; i < 7; i += 1) {
    state.clouds.push({ x: rng() * WORLD.width, y: rng() * WORLD.height * 0.7, s: 0.7 + rng() * 0.9, vx: 4 + rng() * 6 });
  }
  for (let i = 0; i < 40; i += 1) {
    state.fireflies.push({ x: rng() * WORLD.width, y: rng() * WORLD.height, phase: rng() * Math.PI * 2, speed: 0.5 + rng() });
  }
  return state;
}

/** Fraction of the day that has passed, 0 at dawn, 0.25 at noon, 0.75 at midnight. */
export function dayPhase(state) {
  return (state.time % DAY_SECONDS) / DAY_SECONDS;
}

/** 0 at deepest night, 1 at noon; drives light, cold and wolf courage. */
export function daylight(state) {
  const phase = dayPhase(state);
  return clamp(0.5 + 0.5 * Math.cos((phase - 0.25) * Math.PI * 2), 0, 1);
}

/** True while the sun is down enough for wolves to hunt. */
export function isNight(state) {
  return daylight(state) < 0.35;
}

/** "Day 2 — Night" style clock line for the HUD. */
export function clockText(state) {
  return `Day ${state.day} — ${isNight(state) ? 'Night' : 'Day'}`;
}

/** Add a floating "+3 Wood" label above the world at (x, y). */
export function addFloat(state, x, y, text, color) {
  state.floats.push({ x, y, text, color: color || '#fff', life: 1.4 });
  if (state.floats.length > 24) state.floats.shift();
}

/** Add a short-lived message line under the clock. */
export function addMessage(state, text) {
  state.messages.push({ text, life: 3.2 });
  if (state.messages.length > 3) state.messages.shift();
}

/** Scatter a burst of chips or sparks at (x, y). */
export function burst(state, x, y, color, count, speed) {
  for (let i = 0; i < count; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const v = (speed || 90) * (0.4 + Math.random() * 0.8);
    state.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30,
      life: 0.5 + Math.random() * 0.4, maxLife: 0.9, color, size: 2 + Math.random() * 3,
    });
  }
  if (state.particles.length > 300) state.particles.splice(0, state.particles.length - 300);
}

/** True when (x, y) is in the pond (with a small margin). */
export function inPond(state, x, y, margin) {
  const dx = (x - state.pond.x) / (state.pond.rx + (margin || 0));
  const dy = (y - state.pond.y) / (state.pond.ry + (margin || 0));
  return dx * dx + dy * dy < 1;
}

/** True when (x, y) is too close to a tree, rock, bush or building to build on. */
export function blockedForBuilding(state, x, y) {
  if (inPond(state, x, y, 10)) return true;
  if (x < 50 || y < 50 || x > WORLD.width - 50 || y > WORLD.height - 50) return true;
  for (const t of state.trees) {
    if (t.hp > 0 && Math.hypot(t.x - x, t.y - y) < 52) return true;
  }
  for (const r of state.rocks) {
    if (r.hp > 0 && Math.hypot(r.x - x, r.y - y) < 46) return true;
  }
  for (const b of state.buildings) {
    if (Math.hypot(b.x - x, b.y - y) < 64) return true;
  }
  return false;
}

/** Push a circle (x, y, radius) out of trees, rocks, buildings and the pond. */
export function collide(state, body, radius) {
  const pushOut = (cx, cy, minDist) => {
    const dx = body.x - cx;
    const dy = body.y - cy;
    const d = Math.hypot(dx, dy);
    if (d > 0.001 && d < minDist) {
      body.x = cx + (dx / d) * minDist;
      body.y = cy + (dy / d) * minDist;
    }
  };
  for (const t of state.trees) if (t.hp > 0) pushOut(t.x, t.y, 16 * t.size + radius - 4);
  for (const r of state.rocks) if (r.hp > 0) pushOut(r.x, r.y, 18 * r.size + radius - 4);
  for (const b of state.buildings) pushOut(b.x, b.y, 26 + radius - 6);
  if (inPond(state, body.x, body.y, 0)) {
    const dx = (body.x - state.pond.x) / state.pond.rx;
    const dy = (body.y - state.pond.y) / state.pond.ry;
    const len = Math.hypot(dx, dy) || 1;
    body.x = state.pond.x + (dx / len) * (state.pond.rx + radius * 0.5);
    body.y = state.pond.y + (dy / len) * (state.pond.ry + radius * 0.5);
  }
  body.x = clamp(body.x, 20, WORLD.width - 20);
  body.y = clamp(body.y, 20, WORLD.height - 20);
}

/** Spawn one wolf at (x, y); returns the wolf. */
export function spawnWolf(state, x, y) {
  const wolf = {
    x, y, hp: WOLF.maxHealth, face: 0,
    state: 'hunt', attackCooldown: 0, growled: false, bob: Math.random() * Math.PI * 2,
  };
  state.wolves.push(wolf);
  return wolf;
}

/** The nearest lit campfire to (x, y), or null. */
export function nearestFire(state, x, y) {
  let best = null;
  let bestDist = Infinity;
  for (const b of state.buildings) {
    if (b.kind !== 'fire') continue;
    const d = Math.hypot(b.x - x, b.y - y);
    if (d < bestDist) { bestDist = d; best = b; }
  }
  return best === null ? null : { building: best, distance: bestDist };
}

/** The nearest shelter to (x, y), or null. */
export function nearestShelter(state, x, y) {
  let best = null;
  let bestDist = Infinity;
  for (const b of state.buildings) {
    if (b.kind !== 'shelter') continue;
    const d = Math.hypot(b.x - x, b.y - y);
    if (d < bestDist) { bestDist = d; best = b; }
  }
  return best === null ? null : { building: best, distance: bestDist };
}

/**
 * One simulation step for everything that is not the player: the clock,
 * hunger and warmth, wolf spawning and hunting, regrowth, weather, particles.
 * `sfx` may be null (scripted scenes run silent).
 */
export function updateWorld(state, dt, sfx) {
  const player = state.player;
  const light = daylight(state);
  const night = isNight(state);

  // --- the clock: a new day at dawn, victory after the third night ---
  const oldPhase = dayPhase(state);
  state.time += dt;
  const newPhase = dayPhase(state);
  if (newPhase < oldPhase) {
    state.day += 1;
    if (state.day > NIGHTS_TO_WIN) {
      // Survived the third night: dawn of day four is the win.
      state.screen = 'win';
      if (sfx) sfx.win();
      return;
    }
  }

  // --- hunger and warmth ---
  player.hunger = Math.max(0, player.hunger - (100 / PLAYER.hungerDrainSeconds) * dt);
  const fire = nearestFire(state, player.x, player.y);
  const shelter = nearestShelter(state, player.x, player.y);
  const nearFire = fire !== null && fire.distance < FIRE.warmRadius;
  const nearShelter = shelter !== null && shelter.distance < SHELTER.warmRadius;
  if (night && !nearFire && !nearShelter) {
    player.warmth = Math.max(0, player.warmth - (100 / PLAYER.warmthDrainSeconds) * dt);
  } else {
    player.warmth = Math.min(PLAYER.maxWarmth, player.warmth + 6 * dt);
  }
  if (sfx) sfx.setFireDistance(fire === null ? Infinity : fire.distance);

  // --- health: starving or freezing hurts; fed and warm heals, faster by a shelter ---
  if (player.hunger <= 0) player.health -= 2.5 * dt;
  if (player.warmth <= 0) player.health -= 2.5 * dt;
  if (player.hunger > 50 && player.warmth > 50) {
    player.health = Math.min(PLAYER.maxHealth, player.health + (nearShelter ? 2.2 : 1.0) * dt);
  }
  if (player.health <= 0) {
    player.health = 0;
    state.screen = 'over';
    state.cause = player.hunger <= 0 ? 'starved' : player.warmth <= 0 ? 'froze' : 'mauled';
    if (sfx) sfx.lose();
    return;
  }
  player.hurtFlash = Math.max(0, player.hurtFlash - dt * 2.5);
  state.shake = Math.max(0, state.shake - dt * 3);

  // --- wolves: the night sends them, dawn sends them home ---
  const want = night ? wolvesForNight(state.day) : 0;
  if (night && state.wolves.length < want) {
    const angle = Math.random() * Math.PI * 2;
    const dist = 520 + Math.random() * 180;
    const x = clamp(player.x + Math.cos(angle) * dist, 40, WORLD.width - 40);
    const y = clamp(player.y + Math.sin(angle) * dist, 40, WORLD.height - 40);
    spawnWolf(state, x, y);
    if (sfx && !state.wolves.some((w) => w.growled)) sfx.growl();
  }
  for (let i = state.wolves.length - 1; i >= 0; i -= 1) {
    const wolf = state.wolves[i];
    wolf.bob += dt * 6;
    const dx = player.x - wolf.x;
    const dy = player.y - wolf.y;
    const dist = Math.hypot(dx, dy);
    wolf.face = Math.atan2(dy, dx);
    if (!night) {
      // Dawn: flee from the player, despawn once far away.
      wolf.x -= (dx / (dist || 1)) * WOLF.speed * 1.4 * dt;
      wolf.y -= (dy / (dist || 1)) * WOLF.speed * 1.4 * dt;
      if (dist > 850) state.wolves.splice(i, 1);
      continue;
    }
    if (dist > WOLF.attackRange) {
      wolf.x += (dx / dist) * WOLF.speed * dt;
      wolf.y += (dy / dist) * WOLF.speed * dt;
    } else {
      wolf.attackCooldown -= dt;
      if (wolf.attackCooldown <= 0) {
        wolf.attackCooldown = WOLF.attackCooldown;
        player.health = Math.max(0, player.health - WOLF.damage);
        player.hurtFlash = 1;
        state.shake = 0.6;
        addFloat(state, player.x, player.y - 26, `-${WOLF.damage}`, '#ff6b5e');
        burst(state, player.x, player.y, '#ff6b5e', 8, 120);
        if (sfx) sfx.hurt();
        if (player.health <= 0) {
          state.screen = 'over';
          state.cause = 'mauled';
          if (sfx) sfx.lose();
          return;
        }
      }
    }
    // Spikes bite wolves that blunder onto them.
    for (const b of state.buildings) {
      if (b.kind !== 'spikes') continue;
      if (Math.hypot(b.x - wolf.x, b.y - wolf.y) < 34) {
        b.hitCooldown = (b.hitCooldown || 0) - dt;
        if (b.hitCooldown <= 0) {
          b.hitCooldown = 0.6;
          wolf.hp -= 10;
          burst(state, wolf.x, wolf.y, '#ffb454', 6, 100);
          if (wolf.hp <= 0) killWolf(state, i, sfx);
        }
      }
    }
    if (inPond(state, wolf.x, wolf.y, 0)) {
      const dx2 = (wolf.x - state.pond.x) / state.pond.rx;
      const dy2 = (wolf.y - state.pond.y) / state.pond.ry;
      const len = Math.hypot(dx2, dy2) || 1;
      wolf.x = state.pond.x + (dx2 / len) * (state.pond.rx + 8);
      wolf.y = state.pond.y + (dy2 / len) * (state.pond.ry + 8);
    }
  }

  // --- berry bushes regrow ---
  for (const bush of state.bushes) {
    if (bush.berries < GATHER.bushBerries) {
      bush.regrow -= dt;
      if (bush.regrow <= 0) bush.berries = GATHER.bushBerries;
    }
  }

  // --- campfire smoke, drifting clouds, fireflies ---
  for (const b of state.buildings) {
    if (b.kind === 'fire' && Math.random() < dt * 6) {
      state.particles.push({
        x: b.x + (Math.random() - 0.5) * 10, y: b.y - 8,
        vx: (Math.random() - 0.5) * 8, vy: -28 - Math.random() * 14,
        life: 1.2 + Math.random(), maxLife: 2.2, color: 'rgba(180,180,180,0.5)', size: 3 + Math.random() * 3,
      });
    }
  }
  for (const cloud of state.clouds) {
    cloud.x += cloud.vx * dt;
    if (cloud.x > WORLD.width + 200) cloud.x = -200;
  }
  for (const fly of state.fireflies) {
    fly.phase += dt * fly.speed;
    fly.x += Math.sin(fly.phase * 0.7) * 12 * dt;
    fly.y += Math.cos(fly.phase * 0.9) * 10 * dt;
  }

  // --- particles, floating labels, messages ---
  for (let i = state.particles.length - 1; i >= 0; i -= 1) {
    const p = state.particles[i];
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 40 * dt;
    if (p.life <= 0) state.particles.splice(i, 1);
  }
  for (let i = state.floats.length - 1; i >= 0; i -= 1) {
    const f = state.floats[i];
    f.life -= dt;
    f.y -= 26 * dt;
    if (f.life <= 0) state.floats.splice(i, 1);
  }
  for (let i = state.messages.length - 1; i >= 0; i -= 1) {
    const m = state.messages[i];
    m.life -= dt;
    if (m.life <= 0) state.messages.splice(i, 1);
  }
}

/** A wolf falls: meat for the player, a label, a sound. */
export function killWolf(state, index, sfx) {
  const wolf = state.wolves[index];
  state.wolves.splice(index, 1);
  state.inv.rawMeat += WOLF.meatDrop;
  state.stats.wolvesDown += 1;
  addFloat(state, wolf.x, wolf.y - 20, `+${WOLF.meatDrop} Raw Meat`, '#ffb3a0');
  addMessage(state, `Wolf down — +${WOLF.meatDrop} raw meat. Cook it at a campfire (E).`);
  burst(state, wolf.x, wolf.y, '#9aa3b2', 12, 130);
  if (sfx) sfx.wolfDie();
}
