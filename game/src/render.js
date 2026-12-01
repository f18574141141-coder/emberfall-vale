// Emberfall Vale — rendering. One clear job: paint the vale, its creatures,
// its night, and its HUD onto one canvas, in the same art throughout.
import { FIRE, PLAYER, RECIPES, WOLF, WORLD } from './config.js';
import { clamp } from './random.js';
import { blockedForBuilding, clockText, dayPhase, daylight, isNight } from './world.js';
import { BUILD_ORDER, buildingHint } from './craft.js';

let lightCanvas = null;

/** Rounded rectangle path helper. */
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Text with a soft dark outline, readable over any ground. */
function label(ctx, text, x, y, size, color, align) {
  ctx.font = `bold ${size}px system-ui, sans-serif`;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillText(text, x + 1, y + 1);
  ctx.fillStyle = color || '#fff';
  ctx.fillText(text, x, y);
}

/** Camera: follow the player, clamped to the vale's edges. */
export function viewCamera(state, w, h) {
  const p = state.player;
  const shakeX = state.shake > 0 ? (Math.random() - 0.5) * state.shake * 10 : 0;
  const shakeY = state.shake > 0 ? (Math.random() - 0.5) * state.shake * 10 : 0;
  return {
    x: clamp(p.x - w / 2, 0, Math.max(0, WORLD.width - w)) + shakeX,
    y: clamp(p.y - h / 2, 0, Math.max(0, WORLD.height - h)) + shakeY,
  };
}

function drawGround(ctx, state, cam, w, h) {
  ctx.fillStyle = '#79a854';
  ctx.fillRect(0, 0, w, h);
  // Mown patches of darker grass, for texture.
  ctx.fillStyle = 'rgba(90,140,70,0.35)';
  for (let i = 0; i < 40; i += 1) {
    const px = ((i * 397) % WORLD.width) - cam.x;
    const py = ((i * 251) % WORLD.height) - cam.y;
    if (px < -120 || py < -120 || px > w + 120 || py > h + 120) continue;
    ctx.beginPath();
    ctx.ellipse(px, py, 60 + (i % 5) * 14, 34 + (i % 3) * 10, (i % 7) * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Tufts, flowers and pebbles.
  for (const d of state.decor) {
    const x = d.x - cam.x;
    const y = d.y - cam.y;
    if (x < -20 || y < -20 || x > w + 20 || y > h + 20) continue;
    if (d.kind === 'tuft') {
      ctx.strokeStyle = d.shade > 0.5 ? '#5d8f43' : '#86b364';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - 4, y);
      ctx.lineTo(x - 5, y - 8);
      ctx.moveTo(x, y);
      ctx.lineTo(x, y - 10);
      ctx.moveTo(x + 4, y);
      ctx.lineTo(x + 5, y - 8);
      ctx.stroke();
    } else if (d.kind === 'flower') {
      ctx.fillStyle = d.shade > 0.5 ? '#ff8fb0' : '#ffd166';
      ctx.beginPath();
      ctx.arc(x, y - 4, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#4e7a37';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y - 4);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#9aa08e';
      ctx.beginPath();
      ctx.ellipse(x, y, 4, 3, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // The pond: still water with a slow sparkle.
  const pond = state.pond;
  const px = pond.x - cam.x;
  const py = pond.y - cam.y;
  ctx.fillStyle = '#3f7fae';
  ctx.beginPath();
  ctx.ellipse(px, py, pond.rx, pond.ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#5ea3cc';
  ctx.beginPath();
  ctx.ellipse(px, py - 6, pond.rx * 0.82, pond.ry * 0.78, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 2;
  const sparkle = (state.time * 0.7) % 1;
  ctx.beginPath();
  ctx.ellipse(px, py, pond.rx * sparkle * 0.7, pond.ry * sparkle * 0.7, 0, 0, Math.PI * 2);
  ctx.stroke();
}

function drawTree(ctx, t, cam, time) {
  const x = t.x - cam.x;
  const y = t.y - cam.y;
  const sway = Math.sin(time * 0.8 + t.sway) * 0.03;
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath();
  ctx.ellipse(x + 4, y + 4, 26 * t.size, 10 * t.size, 0, 0, Math.PI * 2);
  ctx.fill();
  if (t.hp <= 0) {
    // A felled pine leaves a stump.
    ctx.fillStyle = '#8a6a42';
    ctx.beginPath();
    ctx.ellipse(x, y, 12 * t.size, 8 * t.size, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c9a06a';
    ctx.beginPath();
    ctx.ellipse(x, y - 2, 9 * t.size, 6 * t.size, 0, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(sway);
  ctx.fillStyle = '#6b4a2b';
  ctx.fillRect(-4 * t.size, -26 * t.size, 8 * t.size, 28 * t.size);
  ctx.fillStyle = '#2f6b33';
  ctx.beginPath();
  ctx.arc(0, -34 * t.size, 22 * t.size, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3c7f3e';
  ctx.beginPath();
  ctx.arc(-10 * t.size, -26 * t.size, 16 * t.size, 0, Math.PI * 2);
  ctx.arc(11 * t.size, -28 * t.size, 15 * t.size, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#4c9448';
  ctx.beginPath();
  ctx.arc(-3 * t.size, -44 * t.size, 12 * t.size, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  if (t.hp < 3) {
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('✕'.repeat(3 - t.hp), x, y - 58 * t.size);
  }
}

function drawRock(ctx, r, cam) {
  const x = r.x - cam.x;
  const y = r.y - cam.y;
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath();
  ctx.ellipse(x + 3, y + 3, 20 * r.size, 8 * r.size, 0, 0, Math.PI * 2);
  ctx.fill();
  if (r.hp <= 0) {
    ctx.fillStyle = '#8d929c';
    ctx.beginPath();
    ctx.ellipse(x, y, 14 * r.size, 6 * r.size, 0, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  ctx.fillStyle = '#7d838d';
  ctx.beginPath();
  ctx.ellipse(x, y - 6 * r.size, 18 * r.size, 14 * r.size, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#9aa0aa';
  ctx.beginPath();
  ctx.ellipse(x - 4 * r.size, y - 10 * r.size, 10 * r.size, 8 * r.size, 0, 0, Math.PI * 2);
  ctx.fill();
  if (r.hp < 3) {
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('✕'.repeat(3 - r.hp), x, y - 26 * r.size);
  }
}

function drawBush(ctx, b, cam) {
  const x = b.x - cam.x;
  const y = b.y - cam.y;
  ctx.fillStyle = 'rgba(0,0,0,0.15)';
  ctx.beginPath();
  ctx.ellipse(x + 3, y + 3, 18, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2e6b34';
  ctx.beginPath();
  ctx.arc(x - 8, y - 6, 11, 0, Math.PI * 2);
  ctx.arc(x + 8, y - 6, 11, 0, Math.PI * 2);
  ctx.arc(x, y - 12, 12, 0, Math.PI * 2);
  ctx.fill();
  if (b.berries > 0) {
    ctx.fillStyle = '#ff5d7e';
    for (let i = 0; i < b.berries; i += 1) {
      ctx.beginPath();
      ctx.arc(x - 10 + i * 9, y - 8 - (i % 2) * 6, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawBuilding(ctx, b, cam, time) {
  const x = b.x - cam.x;
  const y = b.y - cam.y;
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath();
  ctx.ellipse(x + 3, y + 4, 26, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  if (b.kind === 'fire') {
    // Stone ring.
    ctx.fillStyle = '#8d929c';
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * 20, y + Math.sin(a) * 12, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Crossed logs.
    ctx.strokeStyle = '#6b4a2b';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x - 10, y - 2);
    ctx.lineTo(x + 10, y + 2);
    ctx.moveTo(x + 10, y - 2);
    ctx.lineTo(x - 10, y + 2);
    ctx.stroke();
    // Flame: three flickering tongues.
    const flick = Math.sin(time * 13 + b.x) * 2 + Math.sin(time * 29) * 1.2;
    const flame = (height, color, width) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x - width, y - 2);
      ctx.quadraticCurveTo(x - width * 0.4, y - height * 0.6, x, y - height - flick);
      ctx.quadraticCurveTo(x + width * 0.4, y - height * 0.6, x + width, y - 2);
      ctx.closePath();
      ctx.fill();
    };
    flame(30, '#e85d26', 11);
    flame(22, '#f5a524', 8);
    flame(13, '#ffe08a', 5);
  } else if (b.kind === 'shelter') {
    ctx.fillStyle = '#8a6a42';
    ctx.fillRect(x - 26, y - 18, 5, 20);
    ctx.fillRect(x + 21, y - 18, 5, 20);
    ctx.fillStyle = '#c9a86a';
    ctx.beginPath();
    ctx.moveTo(x - 30, y);
    ctx.lineTo(x, y - 34);
    ctx.lineTo(x + 30, y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#a8874f';
    ctx.beginPath();
    ctx.moveTo(x - 14, y);
    ctx.lineTo(x, y - 26);
    ctx.lineTo(x + 14, y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#3a2c18';
    ctx.beginPath();
    ctx.moveTo(x - 8, y);
    ctx.lineTo(x, y - 16);
    ctx.lineTo(x + 8, y);
    ctx.closePath();
    ctx.fill();
  } else {
    // Spike trap: three sharpened stakes.
    ctx.fillStyle = '#a8874f';
    for (let i = -1; i <= 1; i += 1) {
      ctx.beginPath();
      ctx.moveTo(x + i * 14 - 6, y + 4);
      ctx.lineTo(x + i * 14, y - 22 - (i === 0 ? 4 : 0));
      ctx.lineTo(x + i * 14 + 6, y + 4);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function drawPlayer(ctx, state, cam) {
  const p = state.player;
  const x = p.x - cam.x;
  const y = p.y - cam.y;
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(x + 2, y + 10, 14, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cloak.
  ctx.fillStyle = '#2e7f7a';
  ctx.beginPath();
  ctx.arc(x, y, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#256b66';
  ctx.beginPath();
  ctx.arc(x, y + 4, 12, 0, Math.PI);
  ctx.fill();
  // Hood and face, turned the way the player faces.
  const fx = Math.cos(p.face) * 4;
  const fy = Math.sin(p.face) * 4;
  ctx.fillStyle = '#2e7f7a';
  ctx.beginPath();
  ctx.arc(x + fx, y - 4 + fy, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e8b98a';
  ctx.beginPath();
  ctx.arc(x + fx * 1.6, y - 3 + fy * 1.6, 5.5, 0, Math.PI * 2);
  ctx.fill();
  // The axe: at rest on the shoulder, sweeping while the swing lasts.
  const swingAngle = p.swing > 0 ? p.face - 1.1 + (0.28 - p.swing) / 0.28 * 2.2 : p.face + 0.9;
  const hx = x + Math.cos(swingAngle) * 20;
  const hy = y + Math.sin(swingAngle) * 20;
  ctx.strokeStyle = '#6b4a2b';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(hx, hy);
  ctx.stroke();
  ctx.fillStyle = '#c8ccd4';
  ctx.beginPath();
  ctx.arc(hx, hy, 5, 0, Math.PI * 2);
  ctx.fill();
  if (p.swing > 0) {
    ctx.strokeStyle = `rgba(255,255,255,${0.5 * (p.swing / 0.28)})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, 30, p.face - 1.1, p.face + 1.1);
    ctx.stroke();
  }
}

function drawWolf(ctx, wolf, cam) {
  const x = wolf.x - cam.x;
  const y = wolf.y - cam.y + Math.sin(wolf.bob) * 1.5;
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.ellipse(x + 2, y + 8, 16, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  const fx = Math.cos(wolf.face);
  const fy = Math.sin(wolf.face);
  // Tail.
  ctx.strokeStyle = '#6d7480';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x - fx * 14, y - fy * 14);
  ctx.lineTo(x - fx * 22, y - fy * 22 - 4);
  ctx.stroke();
  // Body and head.
  ctx.fillStyle = '#7d8590';
  ctx.beginPath();
  ctx.ellipse(x, y, 16, 10, wolf.face, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x + fx * 14, y + fy * 14 - 3, 8, 0, Math.PI * 2);
  ctx.fill();
  // Ears.
  ctx.fillStyle = '#6d7480';
  ctx.beginPath();
  ctx.moveTo(x + fx * 12 - fy * 4, y + fy * 12 - fx * 4 - 6);
  ctx.lineTo(x + fx * 16 - fy * 2, y + fy * 16 - fx * 2 - 12);
  ctx.lineTo(x + fx * 18, y + fy * 18 - 6);
  ctx.closePath();
  ctx.fill();
  // Eyes: red glints after dark.
  ctx.fillStyle = '#ff4d3d';
  ctx.beginPath();
  ctx.arc(x + fx * 18 - fy * 3, y + fy * 18 + fx * 3 - 4, 1.8, 0, Math.PI * 2);
  ctx.arc(x + fx * 18 + fy * 3, y + fy * 18 - fx * 3 - 4, 1.8, 0, Math.PI * 2);
  ctx.fill();
  // Health ticks over a hurt wolf.
  if (wolf.hp < WOLF.maxHealth) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(x - 14, y - 24, 28, 4);
    ctx.fillStyle = '#e5484d';
    ctx.fillRect(x - 14, y - 24, 28 * (wolf.hp / WOLF.maxHealth), 4);
  }
}

/** Night darkness with warm holes cut around the player and the fires. */
function drawNight(ctx, state, cam, w, h, light) {
  const darkness = (1 - light) * 0.74;
  if (darkness <= 0.01) return;
  if (!lightCanvas || lightCanvas.width !== w || lightCanvas.height !== h) {
    lightCanvas = document.createElement('canvas');
    lightCanvas.width = w;
    lightCanvas.height = h;
  }
  const lctx = lightCanvas.getContext('2d');
  lctx.clearRect(0, 0, w, h);
  lctx.globalCompositeOperation = 'source-over';
  lctx.fillStyle = `rgba(7,11,34,${darkness})`;
  lctx.fillRect(0, 0, w, h);
  lctx.globalCompositeOperation = 'destination-out';
  const hole = (x, y, radius, strength) => {
    const g = lctx.createRadialGradient(x, y, 0, x, y, radius);
    g.addColorStop(0, `rgba(0,0,0,${strength})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    lctx.fillStyle = g;
    lctx.beginPath();
    lctx.arc(x, y, radius, 0, Math.PI * 2);
    lctx.fill();
  };
  const p = state.player;
  hole(p.x - cam.x, p.y - cam.y, 130, 0.5);
  for (const b of state.buildings) {
    if (b.kind === 'fire') hole(b.x - cam.x, b.y - cam.y, FIRE.lightRadius, 0.95);
    if (b.kind === 'shelter') hole(b.x - cam.x, b.y - cam.y, 110, 0.45);
  }
  ctx.drawImage(lightCanvas, 0, 0);
  // Dusk warms the whole vale orange for a breath before night.
  const phase = dayPhase(state);
  if (phase > 0.44 && phase < 0.58) {
    ctx.fillStyle = `rgba(255,140,60,${0.10 * Math.sin((phase - 0.44) / 0.14 * Math.PI)})`;
    ctx.fillRect(0, 0, w, h);
  }
}

function drawHud(ctx, state, w, h, input) {
  const p = state.player;
  const bar = (x, y, labelText, value, max, color) => {
    label(ctx, labelText, x, y, 12, '#fff');
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    roundRect(ctx, x + 52, y - 8, 150, 14, 7);
    ctx.fill();
    ctx.fillStyle = color;
    roundRect(ctx, x + 54, y - 6, 146 * clamp(value / max, 0, 1), 10, 5);
    ctx.fill();
    label(ctx, `${Math.ceil(value)}`, x + 210, y, 12, '#fff');
  };
  // Vital bars, top left.
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  roundRect(ctx, 12, 12, 252, 92, 10);
  ctx.fill();
  bar(24, 34, 'HEALTH', p.health, PLAYER.maxHealth, '#e5484d');
  bar(24, 58, 'HUNGER', p.hunger, PLAYER.maxHunger, '#f5a524');
  bar(24, 82, 'WARMTH', p.warmth, PLAYER.maxWarmth, '#4da3ff');

  // Clock and objective, top centre.
  const phase = dayPhase(state);
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  roundRect(ctx, w / 2 - 130, 12, 260, 56, 10);
  ctx.fill();
  label(ctx, clockText(state), w / 2, 30, 14, '#fff', 'center');
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  roundRect(ctx, w / 2 - 100, 44, 200, 6, 3);
  ctx.fill();
  const dotX = w / 2 - 100 + phase * 200;
  ctx.fillStyle = isNight(state) ? '#dfe6ff' : '#ffd166';
  ctx.beginPath();
  ctx.arc(dotX, 47, 6, 0, Math.PI * 2);
  ctx.fill();
  label(ctx, `Survive 3 nights — ${state.day <= 3 ? `night ${state.day} of 3` : 'last dawn'}`, w / 2, 62, 11, '#ffe08a', 'center');

  // Inventory, top right.
  const items = [
    { key: 'wood', name: 'Wood', count: state.inv.wood, draw: (x, y) => { ctx.fillStyle = '#8a6a42'; ctx.fillRect(x + 6, y + 8, 26, 9); ctx.fillStyle = '#a8874f'; ctx.fillRect(x + 6, y + 19, 26, 9); } },
    { key: 'stone', name: 'Stone', count: state.inv.stone, draw: (x, y) => { ctx.fillStyle = '#9aa0aa'; ctx.beginPath(); ctx.arc(x + 19, y + 19, 11, 0, Math.PI * 2); ctx.fill(); } },
    { key: 'berry', name: 'Berries', count: state.inv.berry, draw: (x, y) => { ctx.fillStyle = '#ff5d7e'; [[13, 16], [24, 20], [17, 26]].forEach(([dx, dy]) => { ctx.beginPath(); ctx.arc(x + dx, y + dy, 4.5, 0, Math.PI * 2); ctx.fill(); }); } },
    { key: 'rawMeat', name: 'Raw meat', count: state.inv.rawMeat, draw: (x, y) => { ctx.fillStyle = '#e88a8a'; ctx.beginPath(); ctx.ellipse(x + 19, y + 19, 12, 8, 0.3, 0, Math.PI * 2); ctx.fill(); } },
    { key: 'cookedMeat', name: 'Cooked', count: state.inv.cookedMeat, draw: (x, y) => { ctx.fillStyle = '#a86a3c'; ctx.beginPath(); ctx.ellipse(x + 19, y + 19, 12, 8, 0.3, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#e8c07a'; ctx.beginPath(); ctx.arc(x + 28, y + 12, 3, 0, Math.PI * 2); ctx.fill(); } },
  ];
  const invX = w - 12 - items.length * 46;
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  roundRect(ctx, invX - 6, 12, items.length * 46 + 12, 62, 10);
  ctx.fill();
  items.forEach((item, i) => {
    const x = invX + i * 46;
    item.draw(x, 16);
    label(ctx, `${item.count}`, x + 19, 56, 12, '#fff', 'center');
  });
  label(ctx, 'INVENTORY', invX + (items.length * 46) / 2, 8, 10, '#cfd6df', 'center');

  // Messages under the clock.
  state.messages.forEach((m, i) => {
    ctx.globalAlpha = clamp(m.life, 0, 1);
    label(ctx, m.text, w / 2, 92 + i * 20, 13, '#fff', 'center');
    ctx.globalAlpha = 1;
  });

  // Build bar, bottom centre.
  const bw = BUILD_ORDER.length * 118 + 12;
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  roundRect(ctx, w / 2 - bw / 2, h - 52, bw, 40, 10);
  ctx.fill();
  BUILD_ORDER.forEach((kind, i) => {
    const recipe = RECIPES[kind];
    const x = w / 2 - bw / 2 + 6 + i * 118;
    const afford = state.inv.wood >= recipe.wood && state.inv.stone >= recipe.stone;
    if (state.selectedBuild === kind) {
      ctx.strokeStyle = '#ffe08a';
      ctx.lineWidth = 2;
      roundRect(ctx, x, h - 48, 112, 32, 8);
      ctx.stroke();
    }
    label(ctx, `${i + 1} ${recipe.name}`, x + 56, h - 40, 12, afford ? '#fff' : '#9aa0aa', 'center');
    label(ctx, `${recipe.wood} wood · ${recipe.stone} stone`, x + 56, h - 26, 10, afford ? '#cfd6df' : '#777d88', 'center');
  });

  // Hint line, bottom left.
  const hint = buildingHint(state) || 'WASD move · Click / Space swing · E gather & cook · Q eat · 1/2/3 build · M mute';
  label(ctx, hint, 16, h - 18, 12, '#fff');
  if (state.muted) label(ctx, 'Muted', w - 16, h - 18, 12, '#cfd6df', 'right');
}

/** The build ghost: where the chosen building would land, green or red. */
function drawGhost(ctx, state, cam, input) {
  if (state.selectedBuild === null) return;
  const kind = state.selectedBuild;
  const recipe = RECIPES[kind];
  const x = input.mouse.wx - cam.x;
  const y = input.mouse.wy - cam.y;
  const afford = state.inv.wood >= recipe.wood && state.inv.stone >= recipe.stone;
  const ok = afford && !blockedForBuilding(state, input.mouse.wx, input.mouse.wy);
  ctx.globalAlpha = 0.55;
  ctx.strokeStyle = ok ? '#7ee787' : '#ff6b5e';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, recipe.radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;
  label(ctx, ok ? `${recipe.name} — click to build` : afford ? 'Blocked here' : `Need ${recipe.wood} wood · ${recipe.stone} stone`, x, y - recipe.radius - 12, 12, ok ? '#7ee787' : '#ff6b5e', 'center');
}

/** A centred panel for title, pause, game-over and victory screens. */
function panel(ctx, w, h, lines) {
  ctx.fillStyle = 'rgba(6,10,24,0.62)';
  ctx.fillRect(0, 0, w, h);
  const cx = w / 2;
  let y = h / 2 - (lines.length - 1) * 26;
  for (const line of lines) {
    label(ctx, line.text, cx, y, line.size, line.color, 'center');
    y += line.size + 22;
  }
}

/** Paint one frame. `input` supplies the mouse for the build ghost. */
export function draw(state, ctx, w, h, input) {
  const time = state.time;
  const light = daylight(state);
  const cam = viewCamera(state, w, h);
  drawGround(ctx, state, cam, w, h);

  // Clouds drift over the vale.
  for (const cloud of state.clouds) {
    const x = cloud.x - cam.x;
    const y = cloud.y - cam.y;
    if (x < -260 || y < -120 || x > w + 260 || y > h + 120) continue;
    ctx.fillStyle = `rgba(255,255,255,${0.35 - (1 - light) * 0.2})`;
    ctx.beginPath();
    ctx.ellipse(x, y, 90 * cloud.s, 26 * cloud.s, 0, 0, Math.PI * 2);
    ctx.ellipse(x + 50 * cloud.s, y + 6, 60 * cloud.s, 20 * cloud.s, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Everything standing on the ground, drawn back to front.
  const drawables = [];
  for (const t of state.trees) drawables.push({ y: t.y, fn: () => drawTree(ctx, t, cam, time) });
  for (const r of state.rocks) drawables.push({ y: r.y, fn: () => drawRock(ctx, r, cam) });
  for (const b of state.bushes) drawables.push({ y: b.y, fn: () => drawBush(ctx, b, cam) });
  for (const b of state.buildings) drawables.push({ y: b.y, fn: () => drawBuilding(ctx, b, cam, time) });
  for (const wolf of state.wolves) drawables.push({ y: wolf.y, fn: () => drawWolf(ctx, wolf, cam) });
  drawables.push({ y: state.player.y, fn: () => drawPlayer(ctx, state, cam) });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.fn();

  // Particles and floating labels.
  for (const p of state.particles) {
    ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x - cam.x, p.y - cam.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of state.floats) {
    ctx.globalAlpha = clamp(f.life, 0, 1);
    label(ctx, f.text, f.x - cam.x, f.y - cam.y, 13, f.color, 'center');
  }
  ctx.globalAlpha = 1;

  // Fireflies after dark.
  if (isNight(state)) {
    for (const fly of state.fireflies) {
      const x = fly.x - cam.x;
      const y = fly.y - cam.y;
      if (x < 0 || y < 0 || x > w || y > h) continue;
      const glow = 0.4 + 0.6 * Math.abs(Math.sin(fly.phase * 2));
      ctx.fillStyle = `rgba(220,255,150,${glow})`;
      ctx.beginPath();
      ctx.arc(x, y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawNight(ctx, state, cam, w, h, light);
  drawGhost(ctx, state, cam, input);
  if (state.screen === 'play' || state.screen === 'pause') drawHud(ctx, state, w, h, input);

  // Hurt flash and low-health pulse.
  if (state.player.hurtFlash > 0) {
    ctx.fillStyle = `rgba(229,72,77,${state.player.hurtFlash * 0.22})`;
    ctx.fillRect(0, 0, w, h);
  }
  if (state.screen === 'play' && state.player.health < 25) {
    ctx.strokeStyle = `rgba(229,72,77,${0.25 + 0.15 * Math.sin(time * 6)})`;
    ctx.lineWidth = 10;
    ctx.strokeRect(0, 0, w, h);
  }

  // Screens.
  if (state.screen === 'title') {
    panel(ctx, w, h, [
      { text: 'EMBERFALL VALE', size: 44, color: '#ffe08a' },
      { text: 'A small survival game — gather, build, and outlast three nights.', size: 16, color: '#fff' },
      { text: 'WASD move · Mouse aims, click swings the axe · E gathers & cooks · Q eats', size: 14, color: '#cfd6df' },
      { text: '1 Campfire · 2 Shelter · 3 Spike Trap — build before dark. Wolves hunt at night.', size: 14, color: '#cfd6df' },
      { text: 'Press Enter or click to begin', size: 16, color: '#7ee787' },
    ]);
  } else if (state.screen === 'pause') {
    panel(ctx, w, h, [
      { text: 'Paused', size: 36, color: '#fff' },
      { text: 'Press Esc to keep surviving.', size: 15, color: '#cfd6df' },
    ]);
  } else if (state.screen === 'over') {
    const causeText = state.cause === 'starved' ? 'Hunger caught up with you.'
      : state.cause === 'froze' ? 'The cold night took you.'
      : 'The wolves got you.';
    panel(ctx, w, h, [
      { text: 'THE VALE CLAIMS ANOTHER', size: 34, color: '#ff6b5e' },
      { text: causeText, size: 16, color: '#fff' },
      { text: `You lasted ${state.day} day${state.day === 1 ? '' : 's'} · gathered ${state.stats.gathered} · drove off ${state.stats.wolvesDown} wolves`, size: 14, color: '#cfd6df' },
      { text: 'Press R to try again', size: 15, color: '#7ee787' },
    ]);
  } else if (state.screen === 'win') {
    panel(ctx, w, h, [
      { text: 'YOU SURVIVED THE VALE', size: 36, color: '#ffe08a' },
      { text: 'Three nights behind you — the fourth dawn is yours.', size: 16, color: '#fff' },
      { text: `Gathered ${state.stats.gathered} · drove off ${state.stats.wolvesDown} wolves · raised ${state.stats.built} buildings`, size: 14, color: '#cfd6df' },
      { text: 'Press R to play again', size: 15, color: '#7ee787' },
    ]);
  }
}
