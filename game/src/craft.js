// Emberfall Vale — building and crafting. One clear job: the three things
// the player can raise from gathered wood and stone, and what each one does.
import { FIRE, RECIPES, SHELTER } from './config.js';
import { addFloat, addMessage, blockedForBuilding } from './world.js';

/** The three buildable things, in hotbar order. */
export const BUILD_ORDER = ['fire', 'shelter', 'spikes'];

/** True when the inventory holds the recipe's cost. */
export function canAfford(state, kind) {
  const recipe = RECIPES[kind];
  return state.inv.wood >= recipe.wood && state.inv.stone >= recipe.stone;
}

/** Spend the recipe's cost from the inventory. */
function payCost(state, kind) {
  const recipe = RECIPES[kind];
  state.inv.wood -= recipe.wood;
  state.inv.stone -= recipe.stone;
}

/**
 * Raise `kind` at (x, y): returns true on success. Fails (with a message)
 * when the player cannot afford it or the spot is blocked.
 */
export function placeBuilding(state, kind, x, y, sfx) {
  const recipe = RECIPES[kind];
  if (!canAfford(state, kind)) {
    addMessage(state, `Need ${recipe.wood} wood and ${recipe.stone} stone for a ${recipe.name}.`);
    return false;
  }
  if (blockedForBuilding(state, x, y)) {
    addMessage(state, 'No room to build here — too close to something, or in the water.');
    return false;
  }
  payCost(state, kind);
  state.buildings.push({ kind, x, y, hitCooldown: 0 });
  state.stats.built += 1;
  addFloat(state, x, y - 34, recipe.name, '#ffe08a');
  if (kind === 'fire') addMessage(state, 'Campfire lit — its light and warmth keep the night at bay.');
  if (kind === 'shelter') addMessage(state, 'Shelter raised — rest beside it to warm up and heal.');
  if (kind === 'spikes') addMessage(state, 'Spike trap set — wolves that blunder onto it will regret it.');
  if (sfx) sfx.build();
  return true;
}

/** What standing near each building does, in one line for the HUD hints. */
export function buildingHint(state) {
  const p = state.player;
  for (const b of state.buildings) {
    if (b.kind === 'fire' && Math.hypot(b.x - p.x, b.y - p.y) < FIRE.cookRadius) {
      if (state.inv.rawMeat > 0) return 'E — Cook raw meat at the fire';
      return 'Campfire — warm light, safe from the cold';
    }
    if (b.kind === 'shelter' && Math.hypot(b.x - p.x, b.y - p.y) < SHELTER.healRadius) {
      return 'Shelter — resting here warms and heals you';
    }
  }
  return null;
}
