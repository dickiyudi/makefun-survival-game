// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// logical view follows the player through a 2400x1500 world; night is a dark overlay
// with warm light pooled around fires and the torch. The HUD shares the world's
// palette: bark, leaf, firelight and parchment.

import {
  DAY_END, DUSK_END, FONT, LIGHT, NIGHT_END, PALETTE, PLAYER, RECIPES,
  STATS, VIEW, WOLF, WORLD,
} from './config.js';
import { isNight, objectives, phaseName, promptFor } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 640, line: 32 };

function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v));
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0, w: 0, h: 0, ratio: 1 };
  const fonts = new Map();
  let shake = 0;
  let time = 0;
  let lastCam = { x: 0, y: 0 };

  function font(size, bold) {
    const key = `${bold ? '700 ' : ''}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${bold ? '700 ' : ''}${size}px ${FONT}`);
    return fonts.get(key);
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    view.ratio = ratio;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / VIEW.width, height / VIEW.height);
    view.w = VIEW.width * view.scale;
    view.h = VIEW.height * view.scale;
    view.x = (width - view.w) / 2;
    view.y = (height - view.h) / 2;
  }

  function text(value, x, y, size, color, align = 'left', bold = false) {
    context.font = font(size, bold);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function roundRect(x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }

  function camera(state) {
    const p = state.player;
    return {
      x: clamp(p.x - VIEW.width / 2, 0, WORLD.width - VIEW.width),
      y: clamp(p.y - VIEW.height / 2, 0, WORLD.height - VIEW.height),
    };
  }

  // ---- world ---------------------------------------------------------------

  function drawGround(state, cam) {
    // Two grass tones in big soft patches, then the seeded speckles for texture.
    context.fillStyle = PALETTE.grassA;
    context.fillRect(0, 0, VIEW.width, VIEW.height);
    context.fillStyle = PALETTE.grassB;
    for (let i = 0; i < 46; i += 1) {
      const px = ((i * 397) % WORLD.width) - cam.x;
      const py = ((i * 211) % WORLD.height) - cam.y;
      context.beginPath();
      context.ellipse(px, py, 130 + (i % 5) * 26, 84 + (i % 3) * 22, (i % 7) * 0.4, 0, Math.PI * 2);
      context.fill();
    }
    // Dry grass ring near the pond shore.
    context.fillStyle = PALETTE.grassDry;
    context.beginPath();
    context.ellipse(state.pond.x - cam.x, state.pond.y - cam.y, state.pond.rx + 26, state.pond.ry + 18, 0, 0, Math.PI * 2);
    context.fill();
    // The pond itself, with a moving shimmer.
    context.fillStyle = PALETTE.water;
    context.beginPath();
    context.ellipse(state.pond.x - cam.x, state.pond.y - cam.y, state.pond.rx, state.pond.ry, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.waterDeep;
    context.beginPath();
    context.ellipse(state.pond.x - cam.x, state.pond.y - cam.y, state.pond.rx * 0.62, state.pond.ry * 0.55, 0, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = 'rgba(220,240,255,0.35)';
    context.lineWidth = 2;
    for (let i = 0; i < 3; i += 1) {
      const yy = state.pond.y - cam.y - 30 + i * 28 + Math.sin(time * 1.3 + i * 2) * 4;
      context.beginPath();
      context.ellipse(state.pond.x - cam.x, yy, 46 + i * 18, 7, 0, 0, Math.PI * 2);
      context.stroke();
    }
    // Seeded speckles: flowers, pebbles, grass blades.
    for (const d of state.decor) {
      const dx = d.x - cam.x;
      const dy = d.y - cam.y;
      if (dx < -20 || dx > VIEW.width + 20 || dy < -20 || dy > VIEW.height + 20) continue;
      if (d.kind === 'flower') {
        context.fillStyle = '#e8a0c8';
        context.beginPath();
        context.arc(dx, dy, 3 * d.s, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = '#f2ead8';
        context.beginPath();
        context.arc(dx, dy, 1.4 * d.s, 0, Math.PI * 2);
        context.fill();
      } else if (d.kind === 'pebble') {
        context.fillStyle = '#7d8a6a';
        context.beginPath();
        context.arc(dx, dy, 3 * d.s, 0, Math.PI * 2);
        context.fill();
      } else {
        context.strokeStyle = 'rgba(30,70,25,0.7)';
        context.lineWidth = 1.6;
        context.beginPath();
        context.moveTo(dx, dy);
        context.lineTo(dx + 2 * d.s, dy - 7 * d.s);
        context.moveTo(dx + 4, dy);
        context.lineTo(dx + 6 * d.s, dy - 6 * d.s);
        context.stroke();
      }
    }
  }

  function drawNode(node, cam) {
    const x = node.x - cam.x;
    const y = node.y - cam.y;
    if (x < -80 || x > VIEW.width + 80 || y < -80 || y > VIEW.height + 80) return;
    const sway = Math.sin(time * 0.9 + node.sway) * 2;
    if (node.kind === 'tree') {
      context.fillStyle = PALETTE.treeTrunk;
      context.fillRect(x - 5, y - 6, 10, 26);
      context.fillStyle = PALETTE.treeLeaf;
      context.beginPath();
      context.arc(x + sway, y - 26, 30, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.treeLeaf2;
      context.beginPath();
      context.arc(x + sway - 12, y - 36, 20, 0, Math.PI * 2);
      context.arc(x + sway + 12, y - 36, 20, 0, Math.PI * 2);
      context.fill();
      if (node.hp < node.maxHp) {
        context.fillStyle = 'rgba(0,0,0,0.45)';
        context.fillRect(x - 16, y - 62, 32, 5);
        context.fillStyle = '#ffd23e';
        context.fillRect(x - 16, y - 62, 32 * (node.hp / node.maxHp), 5);
      }
    } else if (node.kind === 'rock') {
      context.fillStyle = PALETTE.rockDark;
      context.beginPath();
      context.moveTo(x - 22, y + 10);
      context.lineTo(x - 14, y - 16);
      context.lineTo(x + 6, y - 22);
      context.lineTo(x + 22, y - 4);
      context.lineTo(x + 16, y + 12);
      context.closePath();
      context.fill();
      context.fillStyle = PALETTE.rock;
      context.beginPath();
      context.moveTo(x - 14, y - 14);
      context.lineTo(x + 6, y - 20);
      context.lineTo(x + 18, y - 4);
      context.lineTo(x - 2, y + 2);
      context.closePath();
      context.fill();
    } else if (node.kind === 'bush') {
      context.fillStyle = PALETTE.treeLeaf2;
      context.beginPath();
      context.arc(x - 10, y - 4, 14, 0, Math.PI * 2);
      context.arc(x + 10, y - 4, 14, 0, Math.PI * 2);
      context.arc(x, y - 12, 15, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.berry;
      for (let i = 0; i < 5; i += 1) {
        const bx = x - 14 + i * 7 + Math.sin(i * 3.1) * 3;
        const by = y - 14 + (i % 2) * 9;
        context.beginPath();
        context.arc(bx, by, 3.4, 0, Math.PI * 2);
        context.fill();
      }
    } else {
      // Fiber tuft: tall pale grass.
      context.strokeStyle = PALETTE.fiber;
      context.lineWidth = 2;
      for (let i = -2; i <= 2; i += 1) {
        context.beginPath();
        context.moveTo(x + i * 5, y + 8);
        context.quadraticCurveTo(x + i * 6 + sway, y - 8, x + i * 8 + sway * 1.4, y - 18 - Math.abs(i));
        context.stroke();
      }
    }
  }

  function drawCampfire(fire, cam) {
    const x = fire.x - cam.x;
    const y = fire.y - cam.y;
    const flick = 1 + Math.sin(time * 9 + fire.flicker) * 0.12 + Math.sin(time * 23 + fire.flicker * 2) * 0.06;
    context.fillStyle = PALETTE.rockDark;
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * Math.PI * 2;
      context.beginPath();
      context.arc(x + Math.cos(a) * 20, y + Math.sin(a) * 13, 5, 0, Math.PI * 2);
      context.fill();
    }
    context.strokeStyle = PALETTE.treeTrunk;
    context.lineWidth = 5;
    context.beginPath();
    context.moveTo(x - 14, y + 4);
    context.lineTo(x + 14, y - 2);
    context.moveTo(x - 14, y - 2);
    context.lineTo(x + 14, y + 4);
    context.stroke();
    // Flame: three layered teardrops that breathe with the flicker.
    const flame = (h, w, color) => {
      context.fillStyle = color;
      context.beginPath();
      context.moveTo(x, y - h * flick);
      context.quadraticCurveTo(x + w, y - h * 0.4, x + w * 0.55, y + 2);
      context.quadraticCurveTo(x, y + 7, x - w * 0.55, y + 2);
      context.quadraticCurveTo(x - w, y - h * 0.4, x, y - h * flick);
      context.fill();
    };
    flame(30, 13, PALETTE.fire);
    flame(21, 9, PALETTE.fireCore);
    flame(12, 5, '#fff3c8');
  }

  function drawShelter(shelter, cam) {
    const x = shelter.x - cam.x;
    const y = shelter.y - cam.y;
    context.fillStyle = '#6b4a2a';
    context.beginPath();
    context.moveTo(x - 42, y + 18);
    context.lineTo(x - 30, y - 30);
    context.lineTo(x + 30, y - 30);
    context.lineTo(x + 42, y + 18);
    context.closePath();
    context.fill();
    context.fillStyle = '#4a6b31';
    context.beginPath();
    context.moveTo(x - 46, y - 12);
    context.lineTo(x, y - 44);
    context.lineTo(x + 46, y - 12);
    context.lineTo(x + 34, y - 12);
    context.lineTo(x, y - 34);
    context.lineTo(x - 34, y - 12);
    context.closePath();
    context.fill();
    context.fillStyle = '#2c1f12';
    context.beginPath();
    context.arc(x, y + 6, 11, 0, Math.PI * 2);
    context.fill();
  }

  function drawRabbit(rabbit, cam) {
    const x = rabbit.x - cam.x;
    const y = rabbit.y - cam.y;
    const hop = rabbit.flee > 0 ? Math.abs(Math.sin(time * 14)) * 5 : 0;
    context.fillStyle = PALETTE.rabbit;
    context.beginPath();
    context.ellipse(x, y - hop, 13, 9, 0, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.ellipse(x + Math.cos(rabbit.angle) * 10, y - 6 - hop, 6, 6, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.rabbit;
    context.beginPath();
    context.ellipse(x + Math.cos(rabbit.angle) * 13, y - 16 - hop, 2.4, 7, rabbit.angle, 0, Math.PI * 2);
    context.ellipse(x + Math.cos(rabbit.angle) * 8 - 4, y - 16 - hop, 2.4, 7, rabbit.angle, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#2c1f12';
    context.beginPath();
    context.arc(x + Math.cos(rabbit.angle) * 14, y - 7 - hop, 1.6, 0, Math.PI * 2);
    context.fill();
  }

  function drawWolf(wolf, cam, night) {
    const x = wolf.x - cam.x;
    const y = wolf.y - cam.y;
    const run = Math.sin(time * 12) * 3;
    const a = wolf.angle;
    const px = Math.cos(a);
    const py = Math.sin(a);
    // Tail.
    context.strokeStyle = PALETTE.wolfDark;
    context.lineWidth = 5;
    context.beginPath();
    context.moveTo(x - px * 14, y - py * 14);
    context.lineTo(x - px * 26, y - py * 26 + run);
    context.stroke();
    // Body and head. At night the coat reads lighter so the wolf stays visible.
    context.fillStyle = night ? '#a3a8b5' : PALETTE.wolf;
    context.beginPath();
    context.ellipse(x, y, 19, 12, a, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.arc(x + px * 18, y + py * 18, 10, 0, Math.PI * 2);
    context.fill();
    // Ears and snout.
    context.fillStyle = PALETTE.wolfDark;
    context.beginPath();
    context.moveTo(x + px * 14 - py * 7, y + py * 14 + px * 7);
    context.lineTo(x + px * 20 - py * 10, y + py * 20 + px * 10);
    context.lineTo(x + px * 22 - py * 3, y + py * 22 + px * 3);
    context.closePath();
    context.fill();
    context.beginPath();
    context.moveTo(x + px * 14 + py * 7, y + py * 14 - px * 7);
    context.lineTo(x + px * 20 + py * 10, y + py * 20 - px * 10);
    context.lineTo(x + px * 22 + py * 3, y + py * 22 - px * 3);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.wolfDark;
    context.beginPath();
    context.ellipse(x + px * 26, y + py * 26, 6, 4, a, 0, Math.PI * 2);
    context.fill();
    // Eyes glow red at night.
    context.fillStyle = night ? '#ff5a4e' : '#ffd23e';
    context.beginPath();
    context.arc(x + px * 20 - py * 4, y + py * 20 + px * 4, night ? 3.6 : 2, 0, Math.PI * 2);
    context.arc(x + px * 20 + py * 4, y + py * 20 - px * 4, night ? 3.6 : 2, 0, Math.PI * 2);
    context.fill();
    // Health bar when hurt.
    if (wolf.hp < WOLF.hp) {
      context.fillStyle = 'rgba(0,0,0,0.5)';
      context.fillRect(x - 16, y - 26, 32, 4);
      context.fillStyle = '#ff5a4e';
      context.fillRect(x - 16, y - 26, 32 * Math.max(0, wolf.hp / WOLF.hp), 4);
    }
  }

  function drawPlayer(state, cam) {
    const p = state.player;
    const x = p.x - cam.x;
    const y = p.y - cam.y;
    const bob = p.moving ? Math.sin(p.stepPhase) * 2 : 0;
    const blink = p.hurt > 0 && Math.floor(p.hurt * 12) % 2 === 0;
    if (!blink) {
      // Shadow.
      context.fillStyle = 'rgba(0,0,0,0.3)';
      context.beginPath();
      context.ellipse(x, y + 15, 16, 6, 0, 0, Math.PI * 2);
      context.fill();
      // Body: a hooded survivor in an ochre cloak, rimmed dark so it reads anywhere.
      context.fillStyle = '#6b4423';
      context.beginPath();
      context.arc(x, y + bob * 0.4, 18, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.player;
      context.beginPath();
      context.arc(x, y + bob * 0.4, 15.5, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.playerHood;
      context.beginPath();
      context.arc(x, y - 4 + bob * 0.4, 11, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#f2d8a8';
      context.beginPath();
      context.arc(x + Math.cos(p.angle) * 4, y - 4 + Math.sin(p.angle) * 4 + bob * 0.4, 6, 0, Math.PI * 2);
      context.fill();
      // The axe or torch in hand, swung with the attack.
      const swing = p.swing > 0 ? Math.sin((1 - p.swing / PLAYER.swingSeconds) * Math.PI) * 1.4 : 0;
      const armA = p.angle + swing - 0.5;
      const hx = x + Math.cos(armA) * 18;
      const hy = y + Math.sin(armA) * 18 + bob * 0.4;
      if (p.hasTorch && p.torchLit) {
        context.strokeStyle = '#5a3d24';
        context.lineWidth = 3;
        context.beginPath();
        context.moveTo(x + Math.cos(armA) * 8, y + Math.sin(armA) * 8);
        context.lineTo(hx, hy);
        context.stroke();
        context.fillStyle = PALETTE.fire;
        context.beginPath();
        context.arc(hx, hy - 4, 5 + Math.sin(time * 11) * 1.2, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = PALETTE.fireCore;
        context.beginPath();
        context.arc(hx, hy - 4, 2.6, 0, Math.PI * 2);
        context.fill();
      } else if (p.hasAxe) {
        context.strokeStyle = '#5a3d24';
        context.lineWidth = 3;
        context.beginPath();
        context.moveTo(x + Math.cos(armA) * 8, y + Math.sin(armA) * 8);
        context.lineTo(hx, hy);
        context.stroke();
        context.fillStyle = '#b8bcc0';
        context.beginPath();
        context.arc(hx, hy, 6, 0, Math.PI * 2);
        context.fill();
      }
    }
    // Gather progress ring.
    if (p.gather > 0 && p.gatherTarget) {
      context.strokeStyle = '#ffd23e';
      context.lineWidth = 4;
      context.beginPath();
      context.arc(x, y - 26, 12, -Math.PI / 2, -Math.PI / 2 + (p.gather / PLAYER.gatherSeconds) * Math.PI * 2);
      context.stroke();
    }
  }

  function drawParticles(state, cam) {
    for (const pt of state.particles) {
      const x = pt.x - cam.x;
      const y = pt.y - cam.y;
      if (x < -10 || x > VIEW.width + 10 || y < -10 || y > VIEW.height + 10) continue;
      const alpha = Math.max(0, pt.life / pt.maxLife);
      context.globalAlpha = pt.kind === 'rain' ? 0.45 : alpha;
      if (pt.kind === 'rain') {
        context.strokeStyle = pt.color;
        context.lineWidth = pt.size;
        context.beginPath();
        context.moveTo(x, y);
        context.lineTo(x + 3, y + 14);
        context.stroke();
      } else {
        context.fillStyle = pt.color;
        context.beginPath();
        context.arc(x, y, pt.size, 0, Math.PI * 2);
        context.fill();
      }
    }
    context.globalAlpha = 1;
  }

  function drawFloats(state, cam) {
    context.font = font(15, true);
    context.textAlign = 'center';
    for (const f of state.floats) {
      const alpha = Math.max(0, f.life / f.maxLife);
      context.globalAlpha = alpha;
      context.fillStyle = '#1c2416';
      context.fillText(f.text, f.x - cam.x + 1, f.y - cam.y + 1);
      context.fillStyle = f.color;
      context.fillText(f.text, f.x - cam.x, f.y - cam.y);
    }
    context.globalAlpha = 1;
  }

  // ---- light and weather ---------------------------------------------------

  function nightAlpha(state) {
    if (state.phase < DAY_END) return 0;
    if (state.phase < DUSK_END) return 0.42 * ((state.phase - DAY_END) / (DUSK_END - DAY_END));
    if (state.phase < NIGHT_END) return 0.55;
    return 0.55 * (1 - (state.phase - NIGHT_END) / (1 - NIGHT_END));
  }

  function drawNight(state, cam) {
    const alpha = nightAlpha(state);
    const rainDark = state.raining ? 0.08 : 0;
    if (alpha + rainDark <= 0.01) return;
    context.fillStyle = `rgba(8, 14, 38, ${Math.min(0.85, alpha + rainDark)})`;
    context.fillRect(0, 0, VIEW.width, VIEW.height);
    // Warm pools of light: campfires, the torch, the player.
    context.globalCompositeOperation = 'lighter';
    const glow = (x, y, radius, strength) => {
      const g = context.createRadialGradient(x, y, 6, x, y, radius);
      g.addColorStop(0, `rgba(255, 170, 60, ${strength})`);
      g.addColorStop(0.55, `rgba(255, 140, 40, ${strength * 0.45})`);
      g.addColorStop(1, 'rgba(255, 120, 30, 0)');
      context.fillStyle = g;
      context.beginPath();
      context.arc(x, y, radius, 0, Math.PI * 2);
      context.fill();
    };
    for (const fire of state.campfires) {
      const flick = 1 + Math.sin(time * 8 + fire.flicker) * 0.07;
      glow(fire.x - cam.x, fire.y - cam.y, LIGHT.campfire * flick, 0.55);
    }
    const p = state.player;
    if (p.hasTorch && p.torchLit) glow(p.x - cam.x, p.y - cam.y, LIGHT.torch, 0.4);
    glow(p.x - cam.x, p.y - cam.y, LIGHT.player, 0.16);
    context.globalCompositeOperation = 'source-over';
  }

  // ---- HUD -----------------------------------------------------------------

  function drawBar(x, y, w, label, value, max, color, icon) {
    context.fillStyle = 'rgba(12, 20, 16, 0.72)';
    roundRect(x, y, w, 26, 7);
    context.fill();
    context.fillStyle = color;
    roundRect(x + 30, y + 5, (w - 38) * clamp(value / max, 0, 1), 16, 5);
    context.fill();
    context.fillStyle = '#f2ead8';
    context.font = font(14, true);
    context.textAlign = 'left';
    context.textBaseline = 'middle';
    context.fillText(icon, x + 8, y + 14);
    context.fillStyle = '#fff8e8';
    context.textAlign = 'right';
    context.fillText(`${Math.ceil(value)}`, x + w - 8, y + 14);
    context.textBaseline = 'alphabetic';
    context.fillStyle = PALETTE.muted;
    context.font = font(11, true);
    context.textAlign = 'left';
    context.fillText(label, x, y - 5);
  }

  function drawHud(state) {
    const p = state.player;
    // Stat bars, top left.
    drawBar(20, 34, 220, 'HEALTH', p.hp, STATS.healthMax, '#e5534b', '♥');
    drawBar(20, 74, 220, 'HUNGER', p.hunger, STATS.hungerMax, '#e8912e', '◐');
    drawBar(20, 114, 220, 'THIRST', p.thirst, STATS.thirstMax, '#3f9fd8', '≋');
    // Day + time dial, top centre.
    const cx = VIEW.width / 2;
    context.fillStyle = 'rgba(12, 20, 16, 0.72)';
    roundRect(cx - 150, 12, 300, 44, 10);
    context.fill();
    const dialX = cx - 122;
    const dialY = 34;
    context.strokeStyle = '#4a5a38';
    context.lineWidth = 3;
    context.beginPath();
    context.arc(dialX, dialY, 14, 0, Math.PI * 2);
    context.stroke();
    const sunA = -Math.PI / 2 + state.phase * Math.PI * 2;
    const sx = dialX + Math.cos(sunA) * 14;
    const sy = dialY + Math.sin(sunA) * 14;
    context.fillStyle = isNight(state) ? '#c8d8ff' : '#ffd23e';
    context.beginPath();
    context.arc(sx, sy, 6, 0, Math.PI * 2);
    context.fill();
    text(`Day ${state.day} — ${phaseName(state)}${state.raining ? '  •  Rain' : ''}`, cx - 96, 30, 19, PALETTE.text, 'left', true);
    text(`Score ${state.score}   •   Wolves slain ${state.wolfKills}`, cx - 96, 48, 13, PALETTE.muted, 'left');
    // Objectives, top right.
    const list = objectives(state);
    const ow = 250;
    const ox = VIEW.width - ow - 20;
    context.fillStyle = 'rgba(12, 20, 16, 0.72)';
    roundRect(ox, 12, ow, 30 + list.length * 22, 10);
    context.fill();
    text('SURVIVE THE HOLLOW', ox + 12, 32, 13, '#ffd23e', 'left', true);
    list.forEach((item, i) => {
      const y = 54 + i * 22;
      context.fillStyle = item.done ? '#7ec850' : PALETTE.muted;
      context.font = font(14, true);
      context.textAlign = 'left';
      context.fillText(item.done ? '✓' : '○', ox + 12, y);
      context.fillStyle = item.done ? '#9aa88a' : PALETTE.text;
      context.font = font(14, false);
      context.fillText(item.text, ox + 32, y);
    });
    // Inventory + hotbar, bottom.
    drawInventory(state);
    // Toasts, centre bottom, above the prompt.
    state.toasts.forEach((t, i) => {
      const alpha = Math.min(1, t.life);
      context.globalAlpha = alpha;
      context.font = font(16, false);
      const measured = context.measureText(t.text).width;
      const bx = VIEW.width / 2 - measured / 2 - 14;
      const by = VIEW.height - 196 - i * 30;
      context.fillStyle = 'rgba(12, 20, 16, 0.78)';
      roundRect(bx, by - 20, measured + 28, 26, 8);
      context.fill();
      text(t.text, VIEW.width / 2, by - 2, 16, PALETTE.text, 'center');
      context.globalAlpha = 1;
    });
    // Context prompt above the hotbar.
    const prompt = promptFor(state);
    if (prompt) {
      context.font = font(17, true);
      const pw = context.measureText(prompt).width;
      context.fillStyle = 'rgba(255, 210, 62, 0.92)';
      roundRect(VIEW.width / 2 - pw / 2 - 12, VIEW.height - 152, pw + 24, 28, 9);
      context.fill();
      text(prompt, VIEW.width / 2, VIEW.height - 132, 17, '#1c2416', 'center', true);
    }
    // Low-stat warnings (not on the game-over screen).
    if (!state.gameOver && (p.hp < 30 || p.hunger < 20 || p.thirst < 20)) {
      const warn = p.hp < 30 ? 'You are badly hurt — eat and rest by a fire!' : p.hunger < 20 ? 'You are starving — eat berries (3) or cooked meat (4)!' : 'You are parched — drink at the pond (E)!';
      context.globalAlpha = 0.75 + Math.sin(time * 5) * 0.25;
      text(warn, VIEW.width / 2, 84, 17, '#ff8a7e', 'center', true);
      context.globalAlpha = 1;
    }
  }

  function drawInventory(state) {
    const items = [
      { key: 'wood', label: 'Wood', color: '#8a6a3a', n: state.inv.wood },
      { key: 'stone', label: 'Stone', color: '#9a9da0', n: state.inv.stone },
      { key: 'berry', label: 'Berry', color: '#c94f6d', n: state.inv.berry },
      { key: 'fiber', label: 'Fiber', color: '#b8c46a', n: state.inv.fiber },
      { key: 'meat', label: 'Meat', color: '#e88a6a', n: state.inv.meat },
      { key: 'cooked', label: 'Cooked', color: '#b5763a', n: state.inv.cooked },
    ];
    const chipW = 104;
    const totalW = items.length * chipW + 10;
    const x0 = (VIEW.width - totalW) / 2;
    const y0 = VIEW.height - 52;
    context.fillStyle = 'rgba(12, 20, 16, 0.72)';
    roundRect(x0, y0, totalW, 40, 9);
    context.fill();
    items.forEach((item, i) => {
      const x = x0 + 8 + i * chipW;
      context.fillStyle = item.color;
      context.beginPath();
      context.arc(x + 10, y0 + 20, 7, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.text;
      context.font = font(14, false);
      context.textAlign = 'left';
      context.fillText(item.label, x + 22, y0 + 25);
      context.fillStyle = '#ffd23e';
      context.font = font(15, true);
      context.textAlign = 'right';
      context.fillText(String(item.n), x + chipW - 10, y0 + 25);
    });
    // Hotbar: 1 axe, 2 torch, 3 berry, 4 cooked meat.
    const slots = [
      { key: '1', label: state.player.hasAxe ? 'Stone Axe' : 'Axe — craft it', on: state.player.hasAxe },
      { key: '2', label: state.player.hasTorch ? (state.player.torchLit ? 'Torch — lit' : 'Torch — out') : 'Torch — craft it', on: state.player.hasTorch && state.player.torchLit },
      { key: '3', label: `Berry ×${state.inv.berry}`, on: state.inv.berry > 0 },
      { key: '4', label: `Cooked ×${state.inv.cooked}`, on: state.inv.cooked > 0 },
    ];
    const sw = 128;
    const sx0 = (VIEW.width - slots.length * sw - 18) / 2;
    const sy0 = VIEW.height - 100;
    slots.forEach((slot, i) => {
      const x = sx0 + i * (sw + 6);
      context.fillStyle = slot.on ? 'rgba(255, 210, 62, 0.22)' : 'rgba(12, 20, 16, 0.72)';
      roundRect(x, sy0, sw, 30, 8);
      context.fill();
      context.strokeStyle = slot.on ? '#ffd23e' : '#4a5a38';
      context.lineWidth = 1.5;
      roundRect(x, sy0, sw, 30, 8);
      context.stroke();
      context.fillStyle = '#ffd23e';
      context.font = font(13, true);
      context.textAlign = 'left';
      context.fillText(slot.key, x + 8, sy0 + 20);
      context.fillStyle = slot.on ? PALETTE.text : PALETTE.muted;
      context.font = font(13, false);
      context.fillText(slot.label, x + 24, sy0 + 20);
    });
  }

  function drawCraftMenu(state) {
    const keys = ['campfire', 'torch', 'axe', 'shelter'];
    const w = 420;
    const h = 84 + keys.length * 56;
    const x = (VIEW.width - w) / 2;
    const y = (VIEW.height - h) / 2 - 40;
    context.fillStyle = 'rgba(10, 14, 10, 0.82)';
    context.fillRect(0, 0, VIEW.width, VIEW.height);
    context.fillStyle = PALETTE.panel;
    roundRect(x, y, w, h, 12);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    roundRect(x, y, w, h, 12);
    context.stroke();
    text('CRAFT — what will you make?', VIEW.width / 2, y + 40, 24, PALETTE.text, 'center', true);
    keys.forEach((key, i) => {
      const recipe = RECIPES[key];
      const ry = y + 66 + i * 56;
      const afford = Object.entries(recipe.cost).every(([item, n]) => state.inv[item] >= n);
      context.fillStyle = afford ? 'rgba(255, 210, 62, 0.14)' : 'rgba(255, 255, 255, 0.04)';
      roundRect(x + 16, ry, w - 32, 46, 8);
      context.fill();
      text(recipe.key, x + 34, ry + 30, 20, '#ffd23e', 'left', true);
      text(recipe.name, x + 62, ry + 24, 18, afford ? PALETTE.text : PALETTE.muted, 'left', true);
      text(recipe.desc, x + 62, ry + 42, 13, PALETTE.muted, 'left');
      const cost = Object.entries(recipe.cost).map(([item, n]) => `${n} ${item}`).join(' + ');
      const have = Object.entries(recipe.cost).map(([item, n]) => `${state.inv[item]}/${n}`).join('  ');
      text(cost, x + w - 30, ry + 24, 14, afford ? '#7ec850' : '#ff8a7e', 'right', true);
      text(`have ${have}`, x + w - 30, ry + 42, 12, PALETTE.muted, 'right');
    });
    text('Press 1-4 to craft  •  C or Esc to close', VIEW.width / 2, y + h - 16, 15, PALETTE.muted, 'center');
  }

  function drawPanel(title, lines, prompt, accent) {
    const height = 150 + lines.length * 34 + 64;
    const w = PANEL.width;
    const x = (VIEW.width - w) / 2;
    const y = (VIEW.height - height) / 2;
    context.fillStyle = 'rgba(10, 14, 10, 0.72)';
    context.fillRect(0, 0, VIEW.width, VIEW.height);
    context.fillStyle = PALETTE.panel;
    roundRect(x, y, w, height, 14);
    context.fill();
    context.strokeStyle = accent || PALETTE.panelEdge;
    context.lineWidth = 2;
    roundRect(x, y, w, height, 14);
    context.stroke();
    text(title, VIEW.width / 2, y + 72, 46, PALETTE.text, 'center', true);
    lines.forEach((line, i) => {
      const gold = line.startsWith('!');
      const shown = gold ? line.slice(1) : line;
      text(shown, VIEW.width / 2, y + 116 + i * 34, 19, gold ? '#ffd23e' : PALETTE.muted, 'center');
    });
    text(prompt, VIEW.width / 2, y + height - 34, 20, '#ffd23e', 'center', true);
  }

  function drawTitle(state, best) {
    drawPanel(
      'WILDHOLLOW',
      [
        'A hollow in the pines. No road out. Survive.',
        'Gather wood, stone, berries and fiber — press E.',
        'Craft a campfire and a shelter before the wolves wake.',
        'Hunt rabbits, cook their meat, drink from the pond.',
        `!Best run: ${best} points — ${best > 0 ? 'the hollow remembers.' : 'no one has survived yet.'}`,
      ],
      'Press Space or click to begin',
    );
    text('WASD move  •  Mouse aim  •  Space / Click attack  •  E gather & drink  •  C craft  •  V cook  •  P pause  •  M mute', VIEW.width / 2, VIEW.height - 36, 15, 'rgba(242, 234, 216, 0.75)', 'center');
  }

  function drawOver(state, best) {
    drawPanel(
      'THE HOLLOW KEEPS YOU',
      [
        state.overReason || 'You did not survive.',
        `You survived ${state.day - 1} night${state.day - 1 === 1 ? '' : 's'} and scored ${state.score} points.`,
        `Wolves slain: ${state.wolfKills}  •  Things crafted: ${state.crafts}`,
        `!Best run: ${Math.max(best, state.score)} points.`,
      ],
      'Press Space or click to try again',
      '#8a3a30',
    );
  }

  /** Paint one frame. `ui` carries the craft menu state. */
  function draw(state, screen, best, ui, dt) {
    time += dt || 0;
    if (state.player.hurt > 0) shake = 8;
    shake *= 0.88;
    const cam = camera(state);
    lastCam = cam;
    const shX = (Math.random() - 0.5) * shake;
    const shY = (Math.random() - 0.5) * shake;

    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x + shX * view.scale, view.y + shY * view.scale);
    context.save();
    context.beginPath();
    context.rect(0, 0, VIEW.width, VIEW.height);
    context.clip();

    drawGround(state, cam);
    for (const node of state.nodes) if (node.active) drawNode(node, cam);
    for (const shelter of state.shelters) drawShelter(shelter, cam);
    for (const fire of state.campfires) drawCampfire(fire, cam);
    // Creatures sorted by y so nearer ones draw over farther ones.
    const creatures = [
      ...state.rabbits.map((r) => ({ y: r.y, draw: () => drawRabbit(r, cam) })),
      ...state.wolves.map((w) => ({ y: w.y, draw: () => drawWolf(w, cam, isNight(state)) })),
      { y: state.player.y, draw: () => drawPlayer(state, cam) },
    ].sort((a, b) => a.y - b.y);
    for (const c of creatures) c.draw();
    drawParticles(state, cam);
    drawNight(state, cam);
    drawFloats(state, cam);

    // Hurt vignette.
    if (state.player.hp < 35 || state.player.hurt > 0) {
      const a = state.player.hurt > 0 ? 0.35 : 0.22 + Math.sin(time * 4) * 0.08;
      const g = context.createRadialGradient(VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.32, VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.75);
      g.addColorStop(0, 'rgba(180, 20, 10, 0)');
      g.addColorStop(1, `rgba(180, 20, 10, ${a})`);
      context.fillStyle = g;
      context.fillRect(0, 0, VIEW.width, VIEW.height);
    }
    context.restore();

    // HUD and panels draw in view space, above the world.
    if (screen === SCREEN_TITLE) {
      drawHud(state);
      drawTitle(state, best);
      return;
    }
    drawHud(state);
    if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', ['The hollow waits. The wolves wait too.', 'Your fire keeps burning.'], 'Press P to keep surviving', PALETTE.panelEdge);
    } else if (screen === SCREEN_OVER) {
      drawOver(state, best);
    } else if (ui && ui.craftOpen) {
      drawCraftMenu(state);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return {
    draw,
    /** Map a mouse position in CSS pixels to a world point (for aiming). */
    toWorld(sx, sy) {
      return {
        x: ((sx * view.ratio - view.x) / view.scale) + lastCam.x,
        y: ((sy * view.ratio - view.y) / view.scale) + lastCam.y,
      };
    },
  };
}
