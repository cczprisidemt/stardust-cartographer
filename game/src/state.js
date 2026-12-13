// state.js — the rules of 《星尘绘图师》: resources, travel, scanning,
// surveying, stations, events, and the win/lose edges. Rendering and input
// live elsewhere; everything here is plain data in, plain data out, so the
// whole game can be driven headlessly (the screenshot modes do exactly
// that, through these same functions).

import { createRng } from './rng.js';
import { generateGalaxy, neighbours, systemById, travelCost, PLANET_TYPES } from './world.js';
import { discoveryLine, CHOICE_EVENTS } from './events.js';

export const MAX_FUEL = 100;
export const MAX_HULL = 100;
export const TOTAL_DAYS = 90;
export const SHARDS_NEEDED = 3;

export function createGame(seed) {
  const galaxy = generateGalaxy(seed);
  const state = {
    screen: 'title', // title | map | orbit | help | end
    seed,
    galaxy,
    rng: createRng('play:' + seed),
    ship: { systemId: galaxy.startId },
    fuel: 70,
    hull: 100,
    cores: 12,
    day: 1,
    daysLeft: TOTAL_DAYS,
    shards: 0,
    charted: new Set([galaxy.startId]),
    scanned: new Set(), // planet ids scanned
    surveyed: new Set(), // planet ids surveyed (each only once)
    scooped: new Set(), // gas giant ids already scooped dry-ish
    log: [],
    selectedSystemId: galaxy.startId,
    selectedPlanetId: null,
    hoverSystemId: null,
    pendingEvent: null, // { event, planetId }
    over: null, // null | 'win' | 'stranded' | 'time'
    muted: false,
    helpFrom: 'title',
    stats: { travels: 0, scans: 0, surveys: 0, events: 0 },
    ui: { buttons: [] }, // rebuilt by the renderer every frame
  };
  addLog(state, '✦', `远征开始：测绘船「拾星号」离开${systemById(galaxy, galaxy.startId).name}，目标是集齐 ${SHARDS_NEEDED} 枚远古星图残片，抵达归航信标。`);
  return state;
}

export function addLog(state, icon, text) {
  state.log.push({ day: state.day, icon, text });
  if (state.log.length > 60) state.log.splice(0, state.log.length - 60);
}

export function currentSystem(state) {
  return systemById(state.galaxy, state.ship.systemId);
}

export function canTravel(state, targetId) {
  if (state.over) return { ok: false, why: '远征已经结束' };
  if (targetId === state.ship.systemId) return { ok: false, why: '已经在这里了' };
  if (!neighbours(state.galaxy, state.ship.systemId).includes(targetId)) {
    return { ok: false, why: '没有直达航线' };
  }
  const cost = travelCost(currentSystem(state), systemById(state.galaxy, targetId));
  if (cost.fuel > state.fuel) return { ok: false, why: `燃料不足（需要 ${cost.fuel}）` };
  return { ok: true, cost };
}

export function travelTo(state, targetId) {
  const check = canTravel(state, targetId);
  if (!check.ok) return check;
  const from = currentSystem(state);
  const to = systemById(state.galaxy, targetId);
  state.fuel -= check.cost.fuel;
  passDays(state, check.cost.days);
  state.ship.systemId = targetId;
  state.selectedSystemId = targetId;
  state.selectedPlanetId = null;
  state.stats.travels += 1;
  const firstVisit = !state.charted.has(targetId);
  state.charted.add(targetId);
  if (firstVisit) state.cores += 2; // 测绘补贴：每幅新星图都值两个数据核心
  addLog(state, '➤', `航行 ${from.name} → ${to.name}：耗燃料 ${check.cost.fuel}，历时 ${check.cost.days} 天。${firstVisit ? '新星系已测绘，测绘补贴 +2。' : ''}`);
  if (to.beacon && state.shards >= SHARDS_NEEDED) {
    state.over = 'win';
    state.screen = 'end';
    addLog(state, '✦', '归航信标在残片的共鸣中亮起——回家的路，找到了。');
  } else if (to.beacon) {
    addLog(state, '✦', `归航信标近在咫尺，但它沉默着：还需要 ${SHARDS_NEEDED - state.shards} 枚残片才能唤醒它。`);
  }
  checkEnd(state);
  return { ok: true, cost: check.cost };
}

function passDays(state, days) {
  state.day += days;
  state.daysLeft -= days;
}

function checkEnd(state) {
  if (state.over) return;
  if (state.fuel <= 0) {
    state.fuel = 0;
    state.over = 'stranded';
    state.screen = 'end';
    addLog(state, '✖', '燃料耗尽，拾星号在深空中缓缓漂流。远征到此为止。');
  } else if (state.daysLeft <= 0) {
    state.daysLeft = 0;
    state.over = 'time';
    state.screen = 'end';
    addLog(state, '✖', '第九十天的钟声敲响，补给窗口关闭。远征到此为止。');
  }
}

export function scanPlanet(state, planetId) {
  const planet = findPlanet(state, planetId);
  if (!planet || state.scanned.has(planetId)) return { ok: false };
  state.scanned.add(planetId);
  state.stats.scans += 1;
  const meta = PLANET_TYPES[planet.type];
  addLog(state, '◎', `扫描${planet.name}：${meta.label}，${planet.epithet}。${planet.hasRuins ? '地表有规则的几何阴影——是遗迹。' : '地表特征已录入星图。'}`);
  return { ok: true };
}

export function surveyPlanet(state, planetId) {
  const planet = findPlanet(state, planetId);
  if (!planet) return { ok: false };
  if (state.surveyed.has(planetId)) return { ok: false, why: '已经勘测过了' };
  if (!state.scanned.has(planetId)) scanPlanet(state, planetId);
  state.surveyed.add(planetId);
  state.stats.surveys += 1;
  passDays(state, 1);
  const rng = state.rng;
  const meta = PLANET_TYPES[planet.type];

  // A gas giant is skimmed, not landed on: its yield is fuel.
  if (planet.type === 'gas') {
    const gain = rng.int(meta.survey.fuel[0], meta.survey.fuel[1]);
    state.fuel = Math.min(MAX_FUEL, state.fuel + gain);
    addLog(state, '◍', `汲取${planet.name}的大气层：燃料 +${gain}。巨行星的条纹在舷窗外缓缓转动。`);
    checkEnd(state);
    return { ok: true, kind: 'scoop' };
  }

  const cores = rng.int(meta.survey.cores[0], meta.survey.cores[1]);
  state.cores += cores;

  // The shard, if this planet hides one, outshines everything else.
  if (planet.fragment) {
    state.shards += 1;
    addLog(state, '✦', `在${planet.name}的遗迹深处，我们找到了第 ${state.shards} 枚远古星图残片！残片上的航线正与信标遥遥相望。数据核心 +${cores}。`);
    checkEnd(state);
    return { ok: true, kind: 'shard' };
  }

  // Sometimes the survey turns into a choice.
  const event = CHOICE_EVENTS.filter((e) => e.where.includes(planet.type) && rng.chance(0.55))[0];
  if (event) {
    state.pendingEvent = { event, planetId };
    state.stats.events += 1;
    addLog(state, '⚠', `勘测${planet.name}时遇到了状况：${event.title}。`);
    checkEnd(state);
    return { ok: true, kind: 'event', event };
  }

  const category = planet.hasRuins
    ? 'ruins'
    : rng.weighted([['signal', 2], ['derelict', 2], ['creature', 2], ['vista', 1.4], ['find', 2.4]]);
  addLog(state, '✎', `勘测${planet.name}（${meta.label}）：${discoveryLine(rng, category)}数据核心 +${cores}。`);
  checkEnd(state);
  return { ok: true, kind: 'discovery' };
}

export function resolveChoice(state, optionIndex) {
  const pending = state.pendingEvent;
  if (!pending) return { ok: false };
  const option = pending.event.options[optionIndex];
  if (!option) return { ok: false };
  state.pendingEvent = null;
  state.stats.choices = (state.stats.choices ?? 0) + 1;
  const fx = option.effects || {};
  if (fx.fuel) state.fuel = clamp(state.fuel + fx.fuel, 0, MAX_FUEL);
  if (fx.hull) state.hull = clamp(state.hull + fx.hull, 0, MAX_HULL);
  if (fx.cores) state.cores = Math.max(0, state.cores + fx.cores);
  if (fx.days) passDays(state, fx.days);
  addLog(state, '➤', `${pending.event.title}——${option.label}。${option.outcome}`);
  checkEnd(state);
  return { ok: true };
}

export function stationRepair(state) {
  const sys = currentSystem(state);
  if (!sys.station) return { ok: false };
  const missing = MAX_HULL - state.hull;
  if (missing <= 0) return { ok: false, why: '船体完好' };
  const cost = Math.ceil(missing / 10);
  if (state.cores < cost) return { ok: false, why: `数据核心不足（需要 ${cost}）` };
  state.cores -= cost;
  state.hull = MAX_HULL;
  addLog(state, '⚒', `在${sys.name}的空间站完成检修：船体恢复至 100，支付数据核心 ${cost}。`);
  return { ok: true };
}

export function stationRefuel(state) {
  const sys = currentSystem(state);
  if (!sys.station) return { ok: false };
  const missing = MAX_FUEL - state.fuel;
  if (missing <= 0) return { ok: false, why: '燃料已满' };
  const buy = Math.min(missing, state.cores * 2); // 1 core buys 2 fuel
  if (buy <= 0) return { ok: false, why: '数据核心不足' };
  const cost = Math.ceil(buy / 2);
  state.cores -= cost;
  state.fuel += buy;
  addLog(state, '⚒', `在${sys.name}的空间站补给燃料 +${buy}，支付数据核心 ${cost}。`);
  return { ok: true };
}

export function findPlanet(state, planetId) {
  for (const sys of state.galaxy.systems) {
    const planet = sys.planets.find((p) => p.id === planetId);
    if (planet) return planet;
  }
  return null;
}

export function planetSystem(state, planetId) {
  return state.galaxy.systems.find((s) => s.planets.some((p) => p.id === planetId));
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}
