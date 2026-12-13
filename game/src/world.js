// world.js — grows the sector of 《星尘绘图师》 from a seed: about forty
// star systems joined by lanes, each with its own planets, plus the three
// systems that hide the 远古星图残片 (Ancient Chart Shards), the space
// stations, and the 归航信标 (Homeward Beacon) at the sector's edge.
//
// The layout is fully deterministic: the same seed grows the same sector,
// lane for lane and planet for planet.

import { createRng } from './rng.js';

export const WORLD_W = 1000;
export const WORLD_H = 700;
export const SYSTEM_COUNT = 40;

// Planet archetypes. `bands` are the colours the renderer stripes across the
// disc; `glow` tints the atmosphere rim; yields describe what a survey tends
// to bring back (read by state.js).
export const PLANET_TYPES = {
  ocean:    { label: '海洋星球', bands: ['#1b4f8a', '#2f7fc4', '#7fd4e8'], glow: '#6fd3ff', ring: 0.05, survey: { cores: [3, 7], fuel: [0, 0] } },
  desert:   { label: '荒漠星球', bands: ['#8a5a24', '#c98f3d', '#e8c87f'], glow: '#ffd98a', ring: 0.05, survey: { cores: [2, 5], fuel: [0, 0] } },
  ice:      { label: '冰原星球', bands: ['#5f7f9e', '#a8c8e0', '#eef7ff'], glow: '#cfeaff', ring: 0.10, survey: { cores: [2, 6], fuel: [0, 0] } },
  lava:     { label: '熔岩星球', bands: ['#4a1408', '#8a2a0c', '#ff7a2a'], glow: '#ff9a4d', ring: 0.00, survey: { cores: [4, 8], fuel: [0, 0] } },
  jungle:   { label: '丛林星球', bands: ['#14401f', '#2a7a3d', '#7fd47f'], glow: '#9affa8', ring: 0.05, survey: { cores: [3, 6], fuel: [0, 0] } },
  barren:   { label: '荒芜星球', bands: ['#4d4438', '#7a6f5c', '#a89a82'], glow: '#cbbfa5', ring: 0.05, survey: { cores: [1, 4], fuel: [0, 0] } },
  gas:      { label: '气态巨行星', bands: ['#6a4a8a', '#9a6fc4', '#d9b8ff'], glow: '#d0a8ff', ring: 0.45, survey: { cores: [1, 3], fuel: [10, 18] } },
  shattered:{ label: '破碎星球', bands: ['#3a3f4a', '#5c6472', '#8a94a5'], glow: '#aebdd1', ring: 0.20, survey: { cores: [2, 5], fuel: [0, 0] } },
};
const TYPE_KEYS = Object.keys(PLANET_TYPES);

const STAR_CLASSES = [
  { label: '金辉主序星', color: '#ffd98a', core: '#fff3d6' },
  { label: '橙红矮星', color: '#ff9a5c', core: '#ffe0c2' },
  { label: '苍蓝巨星', color: '#8ac4ff', core: '#e2f0ff' },
  { label: '幽白致密星', color: '#e8ecff', core: '#ffffff' },
  { label: '绯红变星', color: '#ff7a8a', core: '#ffd2d9' },
];

const NAME_A = ['卡', '瑟', '弥', '塔', '洛', '温', '泽', '艾', '诺', '珀', '迦', '雰'];
const NAME_B = ['伦', '汐', '莫', '岚', '缇', '奥', '芮', '索', '恩', '雅', '图', '澈'];
const NAME_C = ['星渊', '星港', '星原', '星礁', '星泽', '星屿', '星垣', '星汀'];

function systemName(rng, used) {
  for (let tries = 0; tries < 60; tries++) {
    const name = rng.pick(NAME_A) + rng.pick(NAME_B) + rng.pick(NAME_C);
    if (!used.has(name)) {
      used.add(name);
      return name;
    }
  }
  return '无名星' + rng.int(100, 999);
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V'];
const EPITHETS = [
  '潮汐锁定的世界', '双月当空的世界', '永昼与永夜各半的世界', '环带低垂的世界',
  '磁场絮乱的世界', '云层如絮的世界', '寂静无风的世界', '微光浮尘的世界',
  '深谷纵横的世界', '盐原无垠的世界', '雾霭终年不散的世界', '极光常驻的世界',
];

function makePlanets(rng, system) {
  const count = rng.int(2, 5);
  const planets = [];
  for (let i = 0; i < count; i++) {
    const type = rng.pick(TYPE_KEYS);
    planets.push({
      id: `${system.id}-p${i}`,
      name: `${system.name} ${ROMAN[i]}`,
      epithet: rng.pick(EPITHETS),
      type,
      radius: rng.range(16, 34) + (type === 'gas' ? 14 : 0),
      orbit: 70 + i * 52 + rng.range(-8, 8),
      angle: rng.range(0, Math.PI * 2),
      speed: rng.range(0.02, 0.07) * (rng.chance(0.2) ? -1 : 1),
      ring: rng.chance(PLANET_TYPES[type].ring),
      seed: rng.int(1, 1e9),
      hasRuins: false,
      fragment: false,
    });
  }
  return planets;
}

/**
 * Grow a whole sector. Returns { systems, lanes, startId, beaconId } where
 * each system is { id, name, x, y, star, planets, station, beacon,
 * fragmentSystem } and lanes is a list of [idA, idB] pairs.
 */
export function generateGalaxy(seed) {
  const rng = createRng('galaxy:' + seed);
  const systems = [];
  const usedNames = new Set();

  // Scatter the systems with a minimum separation so the map stays readable.
  let guard = 0;
  while (systems.length < SYSTEM_COUNT && guard++ < 4000) {
    const x = rng.range(50, WORLD_W - 50);
    const y = rng.range(50, WORLD_H - 50);
    if (systems.every((s) => Math.hypot(s.x - x, s.y - y) > 74)) {
      systems.push({ id: 'sys' + systems.length, x, y });
    }
  }

  // Lanes: a spanning tree first (the sector is always fully connected),
  // then extra links to each system's nearest neighbours for route choice.
  const laneSet = new Set();
  const lanes = [];
  const addLane = (a, b) => {
    if (a === b) return;
    const key = a < b ? a + '|' + b : b + '|' + a;
    if (laneSet.has(key)) return;
    laneSet.add(key);
    lanes.push([a, b]);
  };
  const connected = [systems[0].id];
  const rest = systems.slice(1);
  while (rest.length > 0) {
    let best = null;
    for (const s of rest) {
      for (const c of connected) {
        const from = systems.find((t) => t.id === c);
        const d = Math.hypot(s.x - from.x, s.y - from.y);
        if (!best || d < best.d) best = { s, c, d };
      }
    }
    addLane(best.s.id, best.c);
    connected.push(best.s.id);
    rest.splice(rest.indexOf(best.s), 1);
  }
  for (const s of systems) {
    const near = systems
      .filter((t) => t.id !== s.id)
      .map((t) => ({ t, d: Math.hypot(s.x - t.x, s.y - t.y) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 3);
    for (const { t, d } of near) if (d < 210) addLane(s.id, t.id);
  }

  // Dress the systems: names, stars, planets.
  for (const s of systems) {
    s.name = systemName(rng, usedNames);
    s.star = { ...rng.pick(STAR_CLASSES), size: rng.range(0.8, 1.5) };
    s.planets = makePlanets(rng, s);
    s.station = false;
    s.beacon = false;
    s.fragmentSystem = false;
  }

  // The start: the system nearest the sector's heart, with a station.
  const center = { x: WORLD_W / 2, y: WORLD_H / 2 };
  const start = systems.reduce((a, b) => (dist(a, center) < dist(b, center) ? a : b));
  start.station = true;

  // The beacon: the system farthest from the start, out at the edge.
  const beacon = systems.reduce((a, b) => (dist(a, start) > dist(b, start) ? a : b));
  beacon.beacon = true;

  // Three shard systems, spread far apart and far from the start; each hides
  // its shard in the ruins of one of its planets.
  const far = systems
    .filter((s) => s !== start && s !== beacon)
    .sort((a, b) => dist(b, start) - dist(a, start));
  const shardSystems = [];
  for (const s of far) {
    if (shardSystems.length >= 3) break;
    if (shardSystems.every((t) => dist(s, t) > 260)) shardSystems.push(s);
  }
  for (const s of shardSystems) {
    s.fragmentSystem = true;
    const host = s.planets[rng.int(0, s.planets.length - 1)];
    host.hasRuins = true;
    host.fragment = true;
  }

  // A few more stations so a long voyage can refit.
  const stationPicks = rng.shuffle(systems.filter((s) => s !== start && !s.beacon)).slice(0, 3);
  for (const s of stationPicks) s.station = true;

  return { systems, lanes, startId: start.id, beaconId: beacon.id };
}

export function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Travel cost between two systems: fuel and days, from lane distance. */
export function travelCost(a, b) {
  const d = dist(a, b);
  return { fuel: Math.max(2, Math.ceil(d / 22)), days: Math.max(1, Math.round(d / 90)) };
}

/** The systems one lane away from `id`. */
export function neighbours(galaxy, id) {
  const out = [];
  for (const [a, b] of galaxy.lanes) {
    if (a === id) out.push(b);
    else if (b === id) out.push(a);
  }
  return out;
}

export function systemById(galaxy, id) {
  return galaxy.systems.find((s) => s.id === id);
}
