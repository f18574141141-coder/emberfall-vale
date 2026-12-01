// Emberfall Vale — the game loop. One clear job: own the canvas, the clock
// and the screens, and hand each step to the player and the world.
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createWorld, updateWorld } from './world.js';
import { updatePlayer } from './player.js';
import { draw, viewCamera } from './render.js';
import { stageShotWorld } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || '7') || 7;
const shot = params.get('shot');

const input = createInput(canvas);
const sfx = createAudio();
window.addEventListener('pointerdown', () => sfx.unlock(), { once: true });
window.addEventListener('keydown', () => sfx.unlock(), { once: true });

let state;
let viewW = 1280;
let viewH = 720;

/** Size the canvas to the window (device pixels capped at 2x). */
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  viewW = window.innerWidth;
  viewH = window.innerHeight;
  canvas.width = Math.round(viewW * dpr);
  canvas.height = Math.round(viewH * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

/** The live values the play-test driver reads. */
function publishDebug() {
  window.__emberfall = {
    screen: state.screen,
    health: Math.round(state.player.health),
    hunger: Math.round(state.player.hunger),
    warmth: Math.round(state.player.warmth),
    day: state.day,
    wolves: state.wolves.length,
    wood: state.inv.wood,
    stone: state.inv.stone,
    berry: state.inv.berry,
    rawMeat: state.inv.rawMeat,
    cookedMeat: state.inv.cookedMeat,
    buildings: state.buildings.length,
    playerX: Math.round(state.player.x),
    playerY: Math.round(state.player.y),
  };
}

/** One spoken line for screen readers, kept short. */
function announce() {
  if (!statusEl) return;
  const p = state.player;
  statusEl.textContent = state.screen === 'play'
    ? `Day ${state.day}. Health ${Math.round(p.health)}, hunger ${Math.round(p.hunger)}, warmth ${Math.round(p.warmth)}. ${state.wolves.length} wolves near.`
    : state.screen;
}

/** Start a fresh vale (a new random seed for a new game). */
function newGame() {
  const freshSeed = (Math.random() * 1000000000) | 0;
  state = createWorld(freshSeed);
  state.screen = 'title';
  // Debug handle for the play-test driver: the live state object itself.
  window.__emberfallState = state;
}

// ---- Screenshot scenes: stage, paint once, and stop. No loop runs, so the
// frame the screenshot takes is exactly the frame the scene staged. ----
if (shot) {
  state = stageShotWorld(shot, seed);
  state.screen = 'play';
  draw(state, ctx, viewW, viewH, input);
  publishDebug();
  announce();
  window.__shotReady = true;
} else {
  // ---- Live game ----
  newGame();
  let last = performance.now();
  let frames = 0;

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    frames += 1;

    // Mouse position in the world, for aiming and the build ghost.
    const cam = viewCamera(state, viewW, viewH);
    input.mouse.wx = cam.x + input.mouse.x;
    input.mouse.wy = cam.y + input.mouse.y;

    if (state.screen === 'title') {
      if (input.justPressed.has('Enter') || input.mouse.clicked) {
        sfx.unlock();
        state.screen = 'play';
      }
    } else if (state.screen === 'play') {
      if (input.justPressed.has('Escape')) {
        state.screen = 'pause';
        input.consume('Escape');
      } else {
        updatePlayer(state, input, dt, sfx);
        if (state.screen === 'play') updateWorld(state, dt, sfx);
      }
    } else if (state.screen === 'pause') {
      if (input.justPressed.has('Escape')) {
        state.screen = 'play';
        input.consume('Escape');
      }
    } else if (state.screen === 'over' || state.screen === 'win') {
      if (input.justPressed.has('KeyR')) {
        newGame();
        state.screen = 'play';
      }
    }

    draw(state, ctx, viewW, viewH, input);
    input.endStep();
    if (frames % 30 === 0) {
      publishDebug();
      announce();
    }
    requestAnimationFrame(frame);
  }
  publishDebug();
  requestAnimationFrame(frame);
}
