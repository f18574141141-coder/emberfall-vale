// Emberfall Vale — the player. One clear job: read the input each step and
// move, swing, gather, eat, cook and build; the world handles the rest.
import { FIRE, FOOD, GATHER, PLAYER } from './config.js';
import { angleDifference } from './random.js';
import { addFloat, addMessage, burst, collide, killWolf, nearestFire } from './world.js';
import { BUILD_ORDER, canAfford, placeBuilding } from './craft.js';

/** Aim angle: toward the mouse in the world, else the way the player faces. */
function aimAngle(state, input) {
  const p = state.player;
  if (input.mouse.moved) return Math.atan2(input.mouse.wy - p.y, input.mouse.wx - p.x);
  return p.face;
}

/** The nearest wolf inside the swing's reach and arc, or null. */
function swingWolf(state, angle) {
  const p = state.player;
  let best = null;
  let bestDist = Infinity;
  for (const wolf of state.wolves) {
    const d = Math.hypot(wolf.x - p.x, wolf.y - p.y);
    if (d > PLAYER.swingRange || d >= bestDist) continue;
    if (Math.abs(angleDifference(angle, Math.atan2(wolf.y - p.y, wolf.x - p.x))) > PLAYER.swingArc) continue;
    best = wolf;
    bestDist = d;
  }
  return best;
}

/** The nearest living tree, rock or bush inside the swing's reach, or null. */
function swingResource(state) {
  const p = state.player;
  let best = null;
  let bestDist = Infinity;
  const consider = (x, y, thing) => {
    const d = Math.hypot(x - p.x, y - p.y);
    if (d < PLAYER.swingRange && d < bestDist) { best = thing; bestDist = d; }
  };
  for (const t of state.trees) if (t.hp > 0) consider(t.x, t.y, { kind: 'tree', ref: t });
  for (const r of state.rocks) if (r.hp > 0) consider(r.x, r.y, { kind: 'rock', ref: r });
  for (const b of state.bushes) if (b.berries > 0) consider(b.x, b.y, { kind: 'bush', ref: b });
  return best;
}

/** One axe swing: hits a wolf, or chops, cracks or picks the nearest resource. */
export function trySwing(state, input, sfx) {
  const p = state.player;
  if (p.swingCooldown > 0) return;
  p.swingCooldown = PLAYER.swingCooldown;
  p.swing = 0.28;
  const angle = aimAngle(state, input);
  p.face = angle;
  if (sfx) sfx.swing();

  const wolf = swingWolf(state, angle);
  if (wolf) {
    wolf.hp -= PLAYER.swingDamage;
    burst(state, wolf.x, wolf.y, '#ff8a7a', 8, 130);
    addFloat(state, wolf.x, wolf.y - 22, `-${PLAYER.swingDamage}`, '#ff8a7a');
    if (sfx) sfx.hurt();
    if (wolf.hp <= 0) {
      const index = state.wolves.indexOf(wolf);
      if (index !== -1) killWolf(state, index, sfx);
    }
    return;
  }

  const target = swingResource(state);
  if (!target) return;
  if (target.kind === 'tree') {
    const t = target.ref;
    t.hp -= 1;
    state.stats.chops += 1;
    burst(state, t.x, t.y - 10, '#c98f4e', 7, 110);
    if (sfx) sfx.chop();
    if (t.hp <= 0) {
      state.inv.wood += GATHER.treeWood;
      state.stats.gathered += GATHER.treeWood;
      addFloat(state, t.x, t.y - 40, `+${GATHER.treeWood} Wood`, '#e8c07a');
      addMessage(state, `Pine felled — +${GATHER.treeWood} wood.`);
      if (sfx) sfx.pickup();
    }
    return;
  }
  if (target.kind === 'rock') {
    const r = target.ref;
    r.hp -= 1;
    state.stats.chops += 1;
    burst(state, r.x, r.y - 8, '#b9bec7', 7, 110);
    if (sfx) sfx.stone();
    if (r.hp <= 0) {
      state.inv.stone += GATHER.rockStone;
      state.stats.gathered += GATHER.rockStone;
      addFloat(state, r.x, r.y - 34, `+${GATHER.rockStone} Stone`, '#cfd6df');
      addMessage(state, `Boulder cracked — +${GATHER.rockStone} stone.`);
      if (sfx) sfx.pickup();
    }
    return;
  }
  // A bush gives up its berries in one pick.
  const b = target.ref;
  const got = b.berries;
  b.berries = 0;
  b.regrow = GATHER.bushRegrowSeconds;
  state.inv.berry += got;
  state.stats.gathered += got;
  addFloat(state, b.x, b.y - 26, `+${got} Berries`, '#ff7d9c');
  addMessage(state, `Picked ${got} berries — press Q to eat.`);
  if (sfx) sfx.pickup();
}

/** E: gather berries nearby, or cook raw meat at a lit campfire. */
export function tryInteract(state, sfx) {
  const p = state.player;
  // Berries first: the nearest full bush within reach.
  let best = null;
  let bestDist = Infinity;
  for (const b of state.bushes) {
    if (b.berries <= 0) continue;
    const d = Math.hypot(b.x - p.x, b.y - p.y);
    if (d < 70 && d < bestDist) { best = b; bestDist = d; }
  }
  if (best) {
    const got = best.berries;
    best.berries = 0;
    best.regrow = GATHER.bushRegrowSeconds;
    state.inv.berry += got;
    state.stats.gathered += got;
    addFloat(state, best.x, best.y - 26, `+${got} Berries`, '#ff7d9c');
    if (sfx) sfx.pickup();
    return;
  }
  // Then the fire: cook one raw meat into a filling meal.
  const fire = nearestFire(state, p.x, p.y);
  if (fire !== null && fire.distance < FIRE.cookRadius && state.inv.rawMeat > 0) {
    state.inv.rawMeat -= 1;
    state.inv.cookedMeat += 1;
    addFloat(state, fire.building.x, fire.building.y - 40, '+1 Cooked Meat', '#ffb3a0');
    addMessage(state, 'Meat cooked — press Q to eat it when hungry.');
    if (sfx) sfx.cook();
    return;
  }
  if (fire !== null && fire.distance < FIRE.cookRadius) {
    addMessage(state, 'No raw meat to cook — wolves drop meat when you drive them off.');
  }
}

/** Q: eat the best food on hand (cooked meat first, then berries). */
export function tryEat(state, sfx) {
  const p = state.player;
  if (p.hunger >= PLAYER.maxHunger && state.inv.cookedMeat === 0 && state.inv.berry === 0) {
    addMessage(state, 'Already full — and nothing to eat anyway.');
    return;
  }
  if (state.inv.cookedMeat > 0) {
    state.inv.cookedMeat -= 1;
    p.hunger = Math.min(PLAYER.maxHunger, p.hunger + FOOD.cookedHunger);
    p.health = Math.min(PLAYER.maxHealth, p.health + FOOD.cookedHeal);
    addFloat(state, p.x, p.y - 28, `+${FOOD.cookedHunger} food`, '#ffb3a0');
    if (sfx) sfx.eat();
    return;
  }
  if (state.inv.berry > 0) {
    state.inv.berry -= 1;
    p.hunger = Math.min(PLAYER.maxHunger, p.hunger + FOOD.berryHunger);
    addFloat(state, p.x, p.y - 28, `+${FOOD.berryHunger} food`, '#ff7d9c');
    if (sfx) sfx.eat();
    return;
  }
  addMessage(state, 'Nothing to eat — pick berries from the bushes.');
}

/**
 * One player step: movement, the axe, eating, cooking, and build mode.
 * `sfx` may be null (scripted scenes run silent).
 */
export function updatePlayer(state, input, dt, sfx) {
  const p = state.player;
  p.swingCooldown = Math.max(0, p.swingCooldown - dt);
  p.swing = Math.max(0, p.swing - dt);

  // --- build-mode hotkeys: 1/2/3 pick a blueprint, B or Esc puts it away ---
  if (input.justPressed.has('Digit1')) state.selectedBuild = 'fire';
  if (input.justPressed.has('Digit2')) state.selectedBuild = 'shelter';
  if (input.justPressed.has('Digit3')) state.selectedBuild = 'spikes';
  if (input.justPressed.has('KeyB')) {
    state.selectedBuild = state.selectedBuild === null ? 'fire' : null;
  }
  if (input.justPressed.has('Escape') && state.selectedBuild !== null) {
    state.selectedBuild = null;
    input.consume('Escape');
  }

  // --- movement: WASD or arrows, facing the way we walk ---
  let mx = 0;
  let my = 0;
  if (input.keys.has('KeyW') || input.keys.has('ArrowUp')) my -= 1;
  if (input.keys.has('KeyS') || input.keys.has('ArrowDown')) my += 1;
  if (input.keys.has('KeyA') || input.keys.has('ArrowLeft')) mx -= 1;
  if (input.keys.has('KeyD') || input.keys.has('ArrowRight')) mx += 1;
  if (mx !== 0 || my !== 0) {
    const len = Math.hypot(mx, my);
    p.x += (mx / len) * PLAYER.speed * dt;
    p.y += (my / len) * PLAYER.speed * dt;
    p.face = Math.atan2(my, mx);
  }
  collide(state, p, PLAYER.radius);

  // --- mouse: click swings the axe, or places the chosen building ---
  if (input.mouse.clicked) {
    if (state.selectedBuild !== null) {
      const kind = state.selectedBuild;
      if (placeBuilding(state, kind, input.mouse.wx, input.mouse.wy, sfx)) {
        state.selectedBuild = null;
      }
    } else {
      trySwing(state, input, sfx);
    }
  }
  if (input.justPressed.has('Space')) {
    trySwing(state, input, sfx);
    input.consume('Space');
  }
  if (input.justPressed.has('KeyE')) {
    tryInteract(state, sfx);
    input.consume('KeyE');
  }
  if (input.justPressed.has('KeyQ')) {
    tryEat(state, sfx);
    input.consume('KeyQ');
  }
  if (input.justPressed.has('KeyM')) {
    if (sfx) {
      state.muted = sfx.toggleMute();
      addMessage(state, state.muted ? 'Sound off (M to turn back on).' : 'Sound on.');
    }
    input.consume('KeyM');
  }

  // --- hint when the player can afford a first campfire ---
  if (state.selectedBuild === null && !state.fireHintShown && canAfford(state, 'fire') && state.time > 2) {
    addMessage(state, 'You can build a campfire — press 1, then click a spot.');
    state.fireHintShown = true;
  }
}
