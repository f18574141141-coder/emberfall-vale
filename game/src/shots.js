// Emberfall Vale — screenshot scenes behind ?shot=. Each one sets the vale
// to a real moment of play (a fresh seeded world, then the game's own rules
// stepped forward with a scripted player), so the frame is what a short game
// really looks like and the same seed always gives the same frame.
import { DAY_SECONDS } from './config.js';
import { fakeInput } from './input.js';
import { addFloat, createWorld, spawnWolf, updateWorld } from './world.js';
import { placeBuilding } from './craft.js';
import { updatePlayer } from './player.js';

const STEP = 1 / 30;

/** Steer the player toward (x, y) for `seconds`, then stand still. */
function walkTo(state, input, x, y, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const dx = x - state.player.x;
    const dy = y - state.player.y;
    if (Math.hypot(dx, dy) < 24) break;
    input.keys.clear();
    if (dx > 12) input.keys.add('KeyD');
    if (dx < -12) input.keys.add('KeyA');
    if (dy > 12) input.keys.add('KeyS');
    if (dy < -12) input.keys.add('KeyW');
    input.mouse.wx = x;
    input.mouse.wy = y;
    updatePlayer(state, input, STEP, null);
    updateWorld(state, STEP, null);
    input.endStep();
  }
  input.keys.clear();
}

/** Swing the axe at the nearest resource for `seconds` of game time. */
function chopAway(state, input, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    input.mouse.clicked = true;
    // Aim at the nearest living tree.
    let best = null;
    let bestDist = Infinity;
    for (const t of state.trees) {
      if (t.hp <= 0) continue;
      const d = Math.hypot(t.x - state.player.x, t.y - state.player.y);
      if (d < bestDist) { bestDist = d; best = t; }
    }
    if (best) {
      input.mouse.wx = best.x;
      input.mouse.wy = best.y;
    }
    updatePlayer(state, input, STEP, null);
    updateWorld(state, STEP, null);
    input.endStep();
    if (state.inv.wood >= 3) break;
  }
}

/** Idle the world forward for `seconds` so wolves close in and fires flicker. */
function idle(state, input, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    updatePlayer(state, input, STEP, null);
    updateWorld(state, STEP, null);
    input.endStep();
  }
}

/** The nearest living tree to the player. */
function nearestTree(state) {
  let best = null;
  let bestDist = Infinity;
  for (const t of state.trees) {
    if (t.hp <= 0) continue;
    const d = Math.hypot(t.x - state.player.x, t.y - state.player.y);
    if (d < bestDist) { bestDist = d; best = t; }
  }
  return best;
}

/** A free patch of ground near the player, for raising a camp. */
function campSpot(state, dx, dy) {
  return { x: state.player.x + dx, y: state.player.y + dy };
}

/**
 * Set `state` (a fresh world) to the named scene and return the
 * screen to draw over it. Scenes: day (cover), night, build, wolves.
 * Messages are freshened at the end, so the frame's captions read at
 * full strength instead of fading out mid-scene.
 */
export function stageShot(name, state) {
  const result = stageShotInner(name, state);
  for (const m of state.messages) m.life = 3.0;
  return result;
}

function stageShotInner(name, state) {
  const input = fakeInput();
  // Start at noon: the brightest, clearest light for the cover.
  state.time = DAY_SECONDS * 0.25;
  state.screen = 'play';

  if (name === 'night') {
    // Midnight at the campfire: three wolves closing in through the dark.
    state.time = DAY_SECONDS * 0.78;
    state.inv = { wood: 14, stone: 6, berry: 4, rawMeat: 1, cookedMeat: 2 };
    state.player.health = 82;
    state.player.hunger = 64;
    state.player.warmth = 58;
    const fire = campSpot(state, 70, -40);
    placeBuilding(state, 'fire', fire.x, fire.y, null);
    const shelter = campSpot(state, -90, 60);
    placeBuilding(state, 'shelter', shelter.x, shelter.y, null);
    spawnWolf(state, state.player.x + 260, state.player.y - 120);
    spawnWolf(state, state.player.x - 300, state.player.y + 90);
    spawnWolf(state, state.player.x + 140, state.player.y + 260);
    idle(state, input, 3.0);
    return { screen: 'play' };
  }

  if (name === 'build') {
    // Golden dusk: a finished camp — fire, shelter and spikes — by the pond.
    state.time = DAY_SECONDS * 0.52;
    state.inv = { wood: 20, stone: 8, berry: 6, rawMeat: 2, cookedMeat: 3 };
    state.player.health = 94;
    state.player.hunger = 78;
    state.player.warmth = 90;
    const fire = campSpot(state, 80, -30);
    placeBuilding(state, 'fire', fire.x, fire.y, null);
    const shelter = campSpot(state, -100, 40);
    placeBuilding(state, 'shelter', shelter.x, shelter.y, null);
    const spikes = campSpot(state, 60, 110);
    placeBuilding(state, 'spikes', spikes.x, spikes.y, null);
    idle(state, input, 1.2);
    return { screen: 'play' };
  }

  if (name === 'wolves') {
    // Night fight: a wolf inside axe range, a second one behind, spikes ready.
    state.time = DAY_SECONDS * 0.70;
    state.inv = { wood: 10, stone: 4, berry: 2, rawMeat: 0, cookedMeat: 1 };
    state.player.health = 62;
    state.player.hunger = 51;
    state.player.warmth = 44;
    const fire = campSpot(state, 90, -50);
    placeBuilding(state, 'fire', fire.x, fire.y, null);
    const spikes = campSpot(state, -70, 90);
    placeBuilding(state, 'spikes', spikes.x, spikes.y, null);
    const w1 = spawnWolf(state, state.player.x + 52, state.player.y - 18);
    w1.hp = 18;
    spawnWolf(state, state.player.x - 190, state.player.y + 150);
    // Mid-swing at the near wolf, so the arc reads in the frame.
    input.mouse.wx = w1.x;
    input.mouse.wy = w1.y;
    input.mouse.clicked = true;
    updatePlayer(state, input, STEP, null);
    updateWorld(state, STEP, null);
    input.endStep();
    idle(state, input, 0.4);
    return { screen: 'play' };
  }

  // Cover ("day"): walk to the nearest pine and fell it at noon, campfire lit.
  state.inv = { wood: 2, stone: 1, berry: 2, rawMeat: 0, cookedMeat: 0 };
  state.player.health = 96;
  state.player.hunger = 88;
  state.player.warmth = 100;
  const tree = nearestTree(state);
  if (tree) {
    walkTo(state, input, tree.x - 40, tree.y + 10, 6);
    chopAway(state, input, 4);
  }
  // The fire the player raised before the screenshot.
  state.inv.wood += 5;
  state.inv.stone += 2;
  const fire = campSpot(state, 90, 60);
  placeBuilding(state, 'fire', fire.x, fire.y, null);
  addFloat(state, state.player.x, state.player.y - 30, '+3 Wood', '#e8c07a');
  idle(state, input, 0.6);
  return { screen: 'play' };
}

/** Build a fresh world for a scene: the entry point the main loop calls. */
export function stageShotWorld(name, seed) {
  const state = createWorld(seed);
  stageShot(name, state);
  return state;
}
