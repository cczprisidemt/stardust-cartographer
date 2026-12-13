// render.js — every pixel of 《星尘绘图师》. Canvas only: a seeded
// starfield with nebulae, the lane map, orbit views with banded planets,
// and the title / help / end screens. The renderer also registers the
// frame's clickable areas into state.ui (buttons, systems, planets), which
// input.js hit-tests — drawing and clicking can never drift apart.

import { createRng } from './rng.js';
import { neighbours, systemById, travelCost, PLANET_TYPES, WORLD_W, WORLD_H } from './world.js';
import { currentSystem, MAX_FUEL, MAX_HULL, SHARDS_NEEDED } from './state.js';

export const VIEW_W = 1280;
export const VIEW_H = 800;

const FONT = '"PingFang SC","Hiragino Sans GB","Microsoft YaHei","Noto Sans CJK SC",sans-serif';
const INK = '#dfeaff';
const DIM = '#8fa3c8';
const ACCENT = '#7fd4ff';
const GOLD = '#ffd98a';
const GOOD = '#8affc1';
const BAD = '#ff8a9a';

const MAP = { x: 16, y: 76, w: 864, h: 708 };
const SIDE = { x: 896, y: 76, w: 368, h: 708 };

// ---------------------------------------------------------------- helpers

function panel(ctx, x, y, w, h, alpha = 0.78) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.fillStyle = `rgba(9, 18, 38, ${alpha})`;
  ctx.fill();
  ctx.strokeStyle = 'rgba(127, 212, 255, 0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

function text(ctx, str, x, y, size, color = INK, align = 'left', weight = 400) {
  ctx.save();
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
  ctx.restore();
}

function wrap(ctx, str, maxWidth, size) {
  ctx.save();
  ctx.font = `400 ${size}px ${FONT}`;
  const lines = [];
  let line = '';
  for (const ch of str) {
    if (ch === '\n') {
      lines.push(line);
      line = '';
      continue;
    }
    if (ctx.measureText(line + ch).width > maxWidth && line) {
      lines.push(line);
      line = ch;
    } else {
      line += ch;
    }
  }
  if (line) lines.push(line);
  ctx.restore();
  return lines;
}

function button(ctx, state, x, y, w, h, label, action, data, opts = {}) {
  const hover = state.ui.hover && state.ui.hover.action === action && state.ui.hover.data === data;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fillStyle = opts.disabled
    ? 'rgba(40, 52, 78, 0.6)'
    : hover
      ? 'rgba(64, 140, 200, 0.55)'
      : 'rgba(28, 62, 105, 0.55)';
  ctx.fill();
  ctx.strokeStyle = opts.disabled ? 'rgba(120,140,170,0.3)' : 'rgba(127, 212, 255, 0.65)';
  ctx.stroke();
  ctx.restore();
  text(ctx, label, x + w / 2, y + h / 2 + 1, opts.size ?? 15, opts.disabled ? DIM : INK, 'center', 600);
  state.ui.buttons.push({ x, y, w, h, action, data, disabled: !!opts.disabled });
}

function bar(ctx, x, y, w, h, frac, color) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, h / 2);
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(x, y, Math.max(h, w * Math.max(0, Math.min(1, frac))), h, h / 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

// ------------------------------------------------------------- background

const bgCache = new Map();
function background(ctx, seed) {
  if (!bgCache.has(seed)) {
    const rng = createRng('bg:' + seed);
    const stars = Array.from({ length: 260 }, () => ({
      x: rng.range(0, VIEW_W),
      y: rng.range(0, VIEW_H),
      r: rng.range(0.5, 1.9),
      p: rng.range(0, Math.PI * 2),
    }));
    const nebulae = Array.from({ length: 6 }, () => ({
      x: rng.range(0, VIEW_W),
      y: rng.range(0, VIEW_H),
      r: rng.range(180, 420),
      hue: rng.pick(['58, 92, 190', '112, 52, 160', '20, 110, 130', '150, 60, 90']),
    }));
    bgCache.set(seed, { stars, nebulae });
  }
  const { stars, nebulae } = bgCache.get(seed);
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, '#04060f');
  grad.addColorStop(0.55, '#081128');
  grad.addColorStop(1, '#0a1430');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  for (const n of nebulae) {
    const g = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, n.r);
    g.addColorStop(0, `rgba(${n.hue}, 0.20)`);
    g.addColorStop(1, `rgba(${n.hue}, 0)`);
    ctx.fillStyle = g;
    ctx.fillRect(n.x - n.r, n.y - n.r, n.r * 2, n.r * 2);
  }
  const t = performance.now() / 1000;
  for (const s of stars) {
    const tw = 0.55 + 0.45 * Math.sin(t * 1.7 + s.p);
    ctx.globalAlpha = tw;
    ctx.fillStyle = '#cfe4ff';
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// ------------------------------------------------------------------- HUD

function hud(ctx, state) {
  panel(ctx, 16, 12, VIEW_W - 32, 52);
  text(ctx, '拾星号 · 深空测绘', 36, 38, 17, GOLD, 'left', 700);
  const chip = (x, label, value, frac, color) => {
    text(ctx, label, x, 38, 13, DIM);
    bar(ctx, x + 40, 31, 92, 13, frac, color);
    text(ctx, value, x + 140, 38, 14, INK, 'left', 600);
  };
  chip(210, '燃料', `${state.fuel}`, state.fuel / MAX_FUEL, state.fuel < 20 ? BAD : '#6fd3ff');
  chip(430, '船体', `${state.hull}`, state.hull / MAX_HULL, state.hull < 35 ? BAD : '#8affc1');
  text(ctx, `◆ 数据核心 ${state.cores}`, 648, 38, 15, ACCENT, 'left', 600);
  const pips = '◆'.repeat(state.shards) + '◇'.repeat(Math.max(0, SHARDS_NEEDED - state.shards));
  text(ctx, `残片 ${pips}`, 822, 38, 15, state.shards >= SHARDS_NEEDED ? GOOD : GOLD, 'left', 600);
  text(ctx, `已测绘 ${state.charted.size}/${state.galaxy.systems.length}`, 990, 38, 14, INK);
  text(ctx, `第 ${state.day} 天 · 余 ${state.daysLeft} 天`, 1130, 38, 14, state.daysLeft <= 10 ? BAD : INK, 'left', 600);
}

// -------------------------------------------------------------- star map

function mapPoint(sys) {
  return {
    x: MAP.x + (sys.x / WORLD_W) * MAP.w,
    y: MAP.y + (sys.y / WORLD_H) * MAP.h,
  };
}

function drawMap(ctx, state, now) {
  panel(ctx, MAP.x, MAP.y, MAP.w, MAP.h, 0.55);
  // A faint survey grid, so the map reads as a chart and not a void.
  ctx.save();
  ctx.strokeStyle = 'rgba(110, 150, 220, 0.07)';
  ctx.lineWidth = 1;
  for (let gx = 1; gx < 10; gx++) {
    const x = MAP.x + (gx / 10) * MAP.w;
    ctx.beginPath();
    ctx.moveTo(x, MAP.y + 8);
    ctx.lineTo(x, MAP.y + MAP.h - 8);
    ctx.stroke();
  }
  for (let gy = 1; gy < 7; gy++) {
    const y = MAP.y + (gy / 7) * MAP.h;
    ctx.beginPath();
    ctx.moveTo(MAP.x + 8, y);
    ctx.lineTo(MAP.x + MAP.w - 8, y);
    ctx.stroke();
  }
  ctx.restore();
  const gal = state.galaxy;
  const shipSys = currentSystem(state);
  const reach = new Set(neighbours(gal, shipSys.id));

  // Lanes.
  for (const [a, b] of gal.lanes) {
    const pa = mapPoint(systemById(gal, a));
    const pb = mapPoint(systemById(gal, b));
    const known = state.charted.has(a) || state.charted.has(b);
    const active = a === shipSys.id || b === shipSys.id;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y);
    ctx.lineTo(pb.x, pb.y);
    ctx.strokeStyle = active ? 'rgba(127,212,255,0.55)' : known ? 'rgba(127,160,220,0.30)' : 'rgba(110,130,180,0.13)';
    ctx.lineWidth = active ? 1.6 : 1;
    ctx.stroke();
    ctx.restore();
  }

  // Systems.
  state.ui.systems = [];
  for (const sys of gal.systems) {
    const p = mapPoint(sys);
    const isShip = sys.id === shipSys.id;
    const isSelected = sys.id === state.selectedSystemId;
    const isReach = reach.has(sys.id);
    const charted = state.charted.has(sys.id);
    const r = isShip ? 9 : 6.5;
    ctx.save();
    const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 3.4);
    glow.addColorStop(0, sys.star.color + 'cc');
    glow.addColorStop(1, sys.star.color + '00');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = sys.star.core;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 0.55, 0, Math.PI * 2);
    ctx.fill();
    if (isSelected) {
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r + 6 + Math.sin(now / 300) * 1.5, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (isReach && !isShip) {
      ctx.strokeStyle = 'rgba(138,255,193,0.7)';
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(p.x, p.y, r + 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
    if (sys.station) text(ctx, '⚒', p.x + 11, p.y - 10, 12, ACCENT);
    if (sys.beacon) text(ctx, '✦', p.x + 11, p.y - 10, 14, GOLD);
    if (sys.fragmentSystem && charted) text(ctx, '◆', p.x - 14, p.y - 10, 11, '#d9b8ff');
    if (charted || isReach || isSelected) {
      text(ctx, sys.name, p.x, p.y + r + 13, 12, isSelected ? GOLD : charted ? INK : DIM, 'center');
    }
    state.ui.systems.push({ x: p.x, y: p.y, r: 16, id: sys.id });
  }

  // The ship: a small arrow at its system, breathing ring.
  const sp = mapPoint(shipSys);
  ctx.save();
  ctx.strokeStyle = 'rgba(255,217,138,0.8)';
  ctx.beginPath();
  ctx.arc(sp.x, sp.y, 15 + Math.sin(now / 350) * 2.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.moveTo(sp.x, sp.y - 8);
  ctx.lineTo(sp.x + 6, sp.y + 6);
  ctx.lineTo(sp.x, sp.y + 2.5);
  ctx.lineTo(sp.x - 6, sp.y + 6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// ---------------------------------------------------------- side panels

function drawLog(ctx, state, x, y, w, h) {
  text(ctx, '航行日志', x, y + 10, 15, GOLD, 'left', 700);
  const entries = state.log.slice(-9);
  let cy = y + 36;
  for (const entry of entries) {
    const lines = wrap(ctx, `${entry.icon} 第${entry.day}天 ${entry.text}`, w - 8, 12.5).slice(0, 3);
    for (const line of lines) {
      text(ctx, line, x + 4, cy, 12.5, DIM);
      cy += 17;
    }
    cy += 5;
    if (cy > y + h - 12) break;
  }
}

function drawMapSide(ctx, state) {
  panel(ctx, SIDE.x, SIDE.y, SIDE.w, SIDE.h, 0.72);
  const sys = systemById(state.galaxy, state.selectedSystemId) ?? currentSystem(state);
  const x = SIDE.x + 20;
  let y = SIDE.y + 30;
  text(ctx, sys.name, x, y, 22, INK, 'left', 700);
  y += 30;
  text(ctx, sys.star.label + (sys.station ? ' · 有空间站' : '') + (sys.beacon ? ' · 归航信标' : ''), x, y, 13, DIM);
  y += 24;
  text(ctx, `行星 ${sys.planets.length} 颗 · ${state.charted.has(sys.id) ? '已测绘' : '未测绘'}`, x, y, 13, DIM);
  y += 34;

  const here = sys.id === state.ship.systemId;
  if (here) {
    button(ctx, state, x, y, 150, 40, '进入轨道', 'enter-orbit', sys.id);
    if (sys.station) {
      button(ctx, state, x + 162, y, 150, 40, '空间站', 'enter-orbit', sys.id);
    }
  } else {
    const check = travelPreview(state, sys);
    button(ctx, state, x, y, 312, 40, check.label, 'travel', sys.id, { disabled: !check.ok });
    y += 50;
    text(ctx, check.note, x, y, 12.5, DIM);
  }
  y += 26;
  ctx.save();
  ctx.strokeStyle = 'rgba(127,212,255,0.25)';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + SIDE.w - 40, y);
  ctx.stroke();
  ctx.restore();
  drawLog(ctx, state, x, y + 8, SIDE.w - 40, SIDE.h - (y - SIDE.y) - 24);
}

function travelPreview(state, target) {
  const from = currentSystem(state);
  const linked = neighbours(state.galaxy, from.id).includes(target.id);
  if (!linked) return { ok: false, label: '无直达航线', note: '只能沿发光的航线逐站航行。先选中相邻的星系。' };
  const cost = travelCost(from, target);
  if (cost.fuel > state.fuel) return { ok: false, label: `燃料不足`, note: `这段航程需要 ${cost.fuel} 燃料，当前只有 ${state.fuel}。去气态巨行星汲取，或在空间站补给。` };
  return { ok: true, label: `航行到此（燃料 ${cost.fuel} · ${cost.days} 天）`, note: `航程 ${Math.round(Math.hypot(from.x - target.x, from.y - target.y))} 光程。抵达后将自动测绘该星系。` };
}

// ---------------------------------------------------------------- orbits

const planetPattern = new Map();
function patternFor(planet) {
  if (!planetPattern.has(planet.id)) {
    const rng = createRng('planet:' + planet.seed);
    planetPattern.set(planet.id, {
      offsets: Array.from({ length: 7 }, () => rng.range(-0.7, 0.7)),
      widths: Array.from({ length: 7 }, () => rng.range(0.5, 1.4)),
      spots: Array.from({ length: 6 }, () => ({ a: rng.range(0, Math.PI * 2), d: rng.range(0.2, 0.8), r: rng.range(0.08, 0.2) })),
      crackSeed: rng.range(0, 100),
    });
  }
  return planetPattern.get(planet.id);
}

export function drawPlanet(ctx, planet, cx, cy, r) {
  const meta = PLANET_TYPES[planet.type];
  const pat = patternFor(planet);
  ctx.save();
  // Atmosphere glow.
  const glow = ctx.createRadialGradient(cx, cy, r * 0.8, cx, cy, r * 1.35);
  glow.addColorStop(0, meta.glow + '55');
  glow.addColorStop(1, meta.glow + '00');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 1.35, 0, Math.PI * 2);
  ctx.fill();
  // Disc with bands.
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = meta.bands[1];
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  const bandH = (r * 2) / 7;
  for (let i = 0; i < 7; i++) {
    ctx.fillStyle = meta.bands[i % meta.bands.length];
    ctx.globalAlpha = 0.55;
    const wobble = Math.sin(i * 2.1 + pat.offsets[i] * 3) * r * 0.08;
    ctx.fillRect(cx - r, cy - r + i * bandH + pat.offsets[i] * bandH * 0.3, r * 2, bandH * pat.widths[i]);
    ctx.globalAlpha = 1;
    if (planet.type === 'shattered' && i % 2 === 0) {
      ctx.strokeStyle = 'rgba(10,10,16,0.5)';
      ctx.beginPath();
      ctx.moveTo(cx - r, cy - r + i * bandH + wobble);
      ctx.lineTo(cx + r, cy - r + i * bandH + wobble + r * 0.2);
      ctx.stroke();
    }
  }
  // Spots (continents / storms / craters).
  for (const s of pat.spots) {
    const sx = cx + Math.cos(s.a) * s.d * r;
    const sy = cy + Math.sin(s.a) * s.d * r * 0.8;
    ctx.fillStyle = meta.bands[(pat.spots.indexOf(s) + 2) % meta.bands.length];
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.ellipse(sx, sy, s.r * r * 1.6, s.r * r, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  // Terminator shadow: light falls from the upper left.
  const shade = ctx.createRadialGradient(cx - r * 0.55, cy - r * 0.55, r * 0.3, cx, cy, r * 1.25);
  shade.addColorStop(0, 'rgba(255,255,255,0.20)');
  shade.addColorStop(0.55, 'rgba(0,0,0,0)');
  shade.addColorStop(1, 'rgba(2,4,12,0.62)');
  ctx.fillStyle = shade;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  ctx.restore();
  // Ring, tilted, behind-and-front illusion via two arcs.
  if (planet.ring) {
    ctx.save();
    ctx.strokeStyle = meta.glow + 'aa';
    ctx.lineWidth = Math.max(2, r * 0.10);
    ctx.beginPath();
    ctx.ellipse(cx, cy, r * 1.55, r * 0.42, -0.25, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  ctx.save();
  ctx.strokeStyle = 'rgba(220,240,255,0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawOrbit(ctx, state, now) {
  const sys = currentSystem(state);
  panel(ctx, MAP.x, MAP.y, MAP.w, MAP.h, 0.55);
  const cx = MAP.x + 300;
  const cy = MAP.y + MAP.h / 2;
  // The star.
  ctx.save();
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 130);
  g.addColorStop(0, sys.star.core);
  g.addColorStop(0.25, sys.star.color + 'dd');
  g.addColorStop(1, sys.star.color + '00');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, 130, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  text(ctx, sys.name, cx, MAP.y + 44, 20, INK, 'center', 700);
  text(ctx, sys.star.label, cx, MAP.y + 70, 13, DIM, 'center');

  state.ui.planets = [];
  sys.planets.forEach((planet, i) => {
    const ang = planet.angle + planet.speed * (now / 1000) * 0.35;
    const px = cx + Math.cos(ang) * planet.orbit * 1.55;
    const py = cy + Math.sin(ang) * planet.orbit * 0.92;
    ctx.save();
    ctx.strokeStyle = 'rgba(140,180,240,0.18)';
    ctx.beginPath();
    ctx.ellipse(cx, cy, planet.orbit * 1.55, planet.orbit * 0.92, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    const r = Math.max(13, planet.radius * 0.62);
    drawPlanet(ctx, planet, px, py, r);
    const selected = state.selectedPlanetId === planet.id;
    if (selected) {
      ctx.save();
      ctx.strokeStyle = GOLD;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(px, py, r + 7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    const tag = state.surveyed.has(planet.id) ? ' ✓' : state.scanned.has(planet.id) ? ' ◎' : '';
    text(ctx, planet.name + tag, px, py + r + 14, 12, selected ? GOLD : INK, 'center');
    state.ui.planets.push({ x: px, y: py, r: r + 8, id: planet.id });
  });

  drawOrbitSide(ctx, state, sys);
}

function drawOrbitSide(ctx, state, sys) {
  panel(ctx, SIDE.x, SIDE.y, SIDE.w, SIDE.h, 0.72);
  const x = SIDE.x + 20;
  let y = SIDE.y + 28;
  const planet = sys.planets.find((p) => p.id === state.selectedPlanetId) ?? sys.planets[0];
  if (planet) {
    drawPlanet(ctx, planet, x + 52, y + 46, 46);
    text(ctx, planet.name, x + 116, y + 24, 20, INK, 'left', 700);
    const meta = PLANET_TYPES[planet.type];
    text(ctx, state.scanned.has(planet.id) ? `${meta.label} · ${planet.epithet}` : '未扫描 · 类型未知', x + 116, y + 52, 13, DIM);
    text(ctx, planet.hasRuins && state.scanned.has(planet.id) ? '地表有遗迹迹象' : planet.type === 'gas' ? '可汲取燃料' : ' ', x + 116, y + 76, 12.5, GOLD);
    y += 116;
    const scanned = state.scanned.has(planet.id);
    const surveyed = state.surveyed.has(planet.id);
    button(ctx, state, x, y, 150, 38, scanned ? '已扫描' : '扫描（免费）', 'scan', planet.id, { disabled: scanned });
    button(ctx, state, x + 162, y, 150, 38, surveyed ? '已勘测' : '勘测（1 天）', 'survey', planet.id, { disabled: surveyed });
    y += 52;
  }
  if (sys.station) {
    text(ctx, '空间站服务', x, y + 6, 14, GOLD, 'left', 700);
    y += 20;
    button(ctx, state, x, y, 150, 36, '检修船体', 'repair', sys.id);
    button(ctx, state, x + 162, y, 150, 36, '补给燃料', 'refuel', sys.id);
    y += 50;
  }
  button(ctx, state, x, y, 312, 38, '← 返回星图', 'to-map', null);
  y += 54;
  ctx.save();
  ctx.strokeStyle = 'rgba(127,212,255,0.25)';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + SIDE.w - 40, y);
  ctx.stroke();
  ctx.restore();
  drawLog(ctx, state, x, y + 8, SIDE.w - 40, SIDE.h - (y - SIDE.y) - 24);
}

// --------------------------------------------------------- modal & ends

function drawEvent(ctx, state) {
  const { event } = state.pendingEvent;
  ctx.save();
  ctx.fillStyle = 'rgba(2, 5, 12, 0.66)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const w = 620;
  const h = 330;
  const x = (VIEW_W - w) / 2;
  const y = (VIEW_H - h) / 2 - 30;
  panel(ctx, x, y, w, h, 0.95);
  text(ctx, '⚠ ' + event.title, x + 32, y + 40, 22, GOLD, 'left', 700);
  const lines = wrap(ctx, event.body, w - 64, 15.5);
  lines.forEach((line, i) => text(ctx, line, x + 32, y + 78 + i * 24, 15.5, INK));
  let by = y + 88 + lines.length * 24 + 12;
  event.options.forEach((option, i) => {
    button(ctx, state, x + 32, by, w - 64, 42, `${i + 1}. ${option.label}`, 'choice', i, { size: 15 });
    by += 54;
  });
  ctx.restore();
}

function drawTitle(ctx, state, now) {
  // A hero ringed planet low on the right, drawn by the game's own hand.
  const hero = { id: 'hero', type: 'gas', ring: true, seed: 424242, radius: 120 };
  drawPlanet(ctx, hero, 1010, 585, 128);
  const hero2 = { id: 'hero2', type: 'ocean', ring: false, seed: 777, radius: 40 };
  drawPlanet(ctx, hero2, 205, 590, 44);

  text(ctx, '星 尘 绘 图 师', VIEW_W / 2, 250, 84, INK, 'center', 800);
  ctx.save();
  ctx.shadowColor = 'rgba(127,212,255,0.9)';
  ctx.shadowBlur = 34;
  text(ctx, '星 尘 绘 图 师', VIEW_W / 2, 250, 84, '#eaf6ff', 'center', 800);
  ctx.restore();
  text(ctx, 'S T A R D U S T   C A R T O G R A P H E R', VIEW_W / 2, 312, 19, ACCENT, 'center', 600);
  text(ctx, '驾驶测绘船「拾星号」，在九十天里穿行四十个星系，', VIEW_W / 2, 366, 17, DIM, 'center');
  text(ctx, '集齐三枚远古星图残片，唤醒边缘的归航信标。', VIEW_W / 2, 394, 17, DIM, 'center');

  const bx = VIEW_W / 2 - 130;
  button(ctx, state, bx, 452, 260, 54, '开始远征', 'start', null, { size: 19 });
  button(ctx, state, bx, 520, 260, 44, '操作说明', 'help', null, { size: 15 });
  text(ctx, '鼠标点击星系与按钮 · 方向键/WASD 选择航线 · 回车航行 · M 静音', VIEW_W / 2, 620, 13.5, DIM, 'center');
  text(ctx, '燃料耗尽或九十天用尽，远征即告结束', VIEW_W / 2, 646, 13.5, DIM, 'center');
  const pulse = 0.5 + 0.5 * Math.sin(now / 500);
  ctx.save();
  ctx.globalAlpha = 0.35 + pulse * 0.4;
  text(ctx, '✦', 322, 240, 22, GOLD, 'center');
  text(ctx, '✦', 958, 208, 16, GOLD, 'center');
  ctx.restore();
}

function drawHelp(ctx, state) {
  ctx.save();
  ctx.fillStyle = 'rgba(2, 5, 12, 0.6)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const w = 660;
  const h = 470;
  const x = (VIEW_W - w) / 2;
  const y = (VIEW_H - h) / 2 - 20;
  panel(ctx, x, y, w, h, 0.96);
  text(ctx, '操作说明', x + 36, y + 44, 24, GOLD, 'left', 700);
  const rows = [
    ['目标', '集齐 3 枚远古星图残片（藏在有遗迹的星球上），再航行到地图边缘的归航信标 ✦。'],
    ['航行', '在星图上点击相邻星系，或用方向键/WASD 选中后按回车。航程消耗燃料与天数。'],
    ['勘测', '进入星系轨道后点选行星：先扫描（免费），再勘测（1 天）获取数据核心与发现。'],
    ['补给', '气态巨行星可以汲取燃料；带 ⚒ 的空间站能检修船体、补给燃料。'],
    ['资源', '燃料、船体、数据核心、剩余天数都在顶部。燃料或天数归零，远征结束。'],
    ['事件', '勘测有时会遇到抉择，用鼠标或数字键 1-3 选择，不同的选择代价不同。'],
    ['其他', 'M 静音 · H 帮助 · Esc 返回星图/标题'],
  ];
  let cy = y + 92;
  for (const [head, body] of rows) {
    text(ctx, head, x + 36, cy, 15, ACCENT, 'left', 700);
    const lines = wrap(ctx, body, w - 150, 14.5);
    lines.forEach((line, i) => text(ctx, line, x + 108, cy + i * 21, 14.5, INK));
    cy += Math.max(1, lines.length) * 21 + 13;
  }
  button(ctx, state, x + w / 2 - 90, y + h - 62, 180, 42, '知道了', 'close-help', null);
  ctx.restore();
}

function drawEnd(ctx, state) {
  ctx.save();
  ctx.fillStyle = 'rgba(2, 5, 12, 0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const w = 640;
  const h = 430;
  const x = (VIEW_W - w) / 2;
  const y = (VIEW_H - h) / 2 - 20;
  panel(ctx, x, y, w, h, 0.95);
  const win = state.over === 'win';
  text(ctx, win ? '归 航' : '远征结束', x + w / 2, y + 62, 40, win ? GOOD : BAD, 'center', 800);
  const story = win
    ? '信标的光芒漫过舷窗，拾星号沿着三枚残片指明的航线，驶入回家的航道。这一片星野，从此有了名字。'
    : state.over === 'stranded'
      ? '燃料在深空中耗尽。拾星号成为一颗缓慢的人造星，它的故事会被后来的测绘者写进日志。'
      : '九十天的窗口关闭了。未完成的星图被封存进档案，等待下一艘船来续写。';
  wrap(ctx, story, w - 120, 15.5).forEach((line, i) => text(ctx, line, x + w / 2, y + 116 + i * 24, 15.5, INK, 'center'));
  const stats = [
    ['存活天数', `${state.day} 天`],
    ['测绘星系', `${state.charted.size} / ${state.galaxy.systems.length}`],
    ['集齐残片', `${state.shards} / ${SHARDS_NEEDED}`],
    ['勘测行星', `${state.stats.surveys} 颗`],
    ['航行次数', `${state.stats.travels} 次`],
    ['数据核心', `${state.cores}`],
  ];
  let sy = y + 210;
  stats.forEach(([k, v], i) => {
    const colX = x + 90 + (i % 2) * 250;
    const rowY = sy + Math.floor(i / 2) * 38;
    text(ctx, k, colX, rowY, 14, DIM);
    text(ctx, v, colX + 96, rowY, 15, INK, 'left', 600);
  });
  button(ctx, state, x + w / 2 - 100, y + h - 66, 200, 44, '再次远征', 'restart', null, { size: 16 });
  ctx.restore();
}

// ------------------------------------------------------------------ root

export function render(state, ctx, now) {
  state.ui.buttons = [];
  state.ui.systems = [];
  state.ui.planets = [];
  background(ctx, state.seed);
  // Help is an overlay: draw whatever screen it was opened from, underneath.
  const screen = state.screen === 'help' ? (state.helpFrom ?? 'title') : state.screen;
  if (screen === 'title') {
    drawTitle(ctx, state, now);
  } else if (screen === 'map' || screen === 'orbit') {
    hud(ctx, state);
    if (screen === 'map') {
      drawMap(ctx, state, now);
      drawMapSide(ctx, state);
    } else {
      drawOrbit(ctx, state, now);
    }
  } else if (screen === 'end') {
    hud(ctx, state);
    drawMap(ctx, state, now);
    drawMapSide(ctx, state);
    drawEnd(ctx, state);
  }
  if (state.pendingEvent && screen !== 'end' && state.screen !== 'help') drawEvent(ctx, state);
  if (state.screen === 'help') drawHelp(ctx, state);
}
