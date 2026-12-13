// input.js — mouse and keyboard for 《星尘绘图师》. It hit-tests only what
// the renderer registered this frame (state.ui), and every action goes
// through state.js, so a click, a key press and the screenshot driver all
// play by the same rules.

import { neighbours, systemById } from './world.js';
import {
  canTravel,
  travelTo,
  scanPlanet,
  surveyPlanet,
  resolveChoice,
  stationRepair,
  stationRefuel,
  currentSystem,
  createGame,
} from './state.js';
import { sfx, unlockAudio, toggleMute } from './audio.js';

export function initInput(canvas, state, hooks) {
  const toView = (evt) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((evt.clientX - rect.left) / rect.width) * canvas.width,
      y: ((evt.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  canvas.addEventListener('mousemove', (evt) => {
    const p = toView(evt);
    state.ui.hover = hitButton(state, p) ?? hitSystem(state, p) ?? hitPlanet(state, p);
    state.ui.pointer = p;
    canvas.style.cursor = state.ui.hover ? 'pointer' : 'default';
  });

  canvas.addEventListener('click', (evt) => {
    unlockAudio();
    const p = toView(evt);
    const btn = hitButton(state, p);
    if (btn && !btn.disabled) {
      runAction(canvas, state, btn.action, btn.data, hooks);
      return;
    }
    if (state.pendingEvent) return; // the modal swallows stray clicks
    const sys = hitSystem(state, p);
    if (sys && state.screen === 'map') {
      selectSystem(state, sys.id);
      return;
    }
    const planet = hitPlanet(state, p);
    if (planet && state.screen === 'orbit') {
      state.selectedPlanetId = planet.id;
      sfx.click();
    }
  });

  canvas.addEventListener('dblclick', (evt) => {
    unlockAudio();
    if (state.pendingEvent || state.screen !== 'map') return;
    const p = toView(evt);
    const sys = hitSystem(state, p);
    if (!sys) return;
    if (sys.id === state.ship.systemId) {
      state.screen = 'orbit';
      state.selectedPlanetId = currentSystem(state).planets[0]?.id ?? null;
      sfx.click();
    } else if (canTravel(state, sys.id).ok) {
      const result = travelTo(state, sys.id);
      if (result.ok) sfx.travel();
    }
  });

  window.addEventListener('keydown', (evt) => {
    unlockAudio();
    const key = evt.key;
    if (key === 'm' || key === 'M') {
      state.muted = toggleMute();
      return;
    }
    if (state.pendingEvent) {
      const n = Number(key);
      if (n >= 1 && n <= 3) {
        doChoice(state, n - 1);
        evt.preventDefault();
      }
      return;
    }
    if (state.screen === 'title') {
      if (key === 'Enter' || key === ' ') {
        startGame(state);
        evt.preventDefault();
      }
      if (key === 'h' || key === 'H') openHelp(state);
      return;
    }
    if (state.screen === 'help') {
      if (key === 'Escape' || key === 'Enter') closeHelp(state);
      return;
    }
    if (state.screen === 'end') {
      if (key === 'Enter') restart(state, hooks);
      return;
    }
    if (key === 'h' || key === 'H') {
      openHelp(state);
      return;
    }
    if (key === 'Escape') {
      if (state.screen === 'orbit') state.screen = 'map';
      return;
    }
    if (state.screen === 'map') {
      handleMapKeys(state, key, evt);
    } else if (state.screen === 'orbit') {
      handleOrbitKeys(state, key, evt);
    }
  });
}

function hitButton(state, p) {
  const buttons = state.ui.buttons ?? [];
  for (let i = buttons.length - 1; i >= 0; i--) {
    const b = buttons[i];
    if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) {
      return { kind: 'button', action: b.action, data: b.data };
    }
  }
  return null;
}

function hitSystem(state, p) {
  for (const s of state.ui.systems ?? []) {
    if (Math.hypot(p.x - s.x, p.y - s.y) <= s.r) return { kind: 'system', id: s.id };
  }
  return null;
}

function hitPlanet(state, p) {
  for (const s of state.ui.planets ?? []) {
    if (Math.hypot(p.x - s.x, p.y - s.y) <= s.r) return { kind: 'planet', id: s.id };
  }
  return null;
}

function selectSystem(state, id) {
  state.selectedSystemId = id;
  sfx.click();
}

function startGame(state) {
  state.screen = 'map';
  sfx.travel();
}

function restart(state, hooks) {
  const fresh = createGame(state.seed);
  hooks.replace(fresh);
  fresh.screen = 'map';
  sfx.travel();
}

function openHelp(state) {
  state.helpFrom = state.screen;
  state.screen = 'help';
  sfx.click();
}

function closeHelp(state) {
  state.screen = state.helpFrom ?? 'title';
  sfx.click();
}

function doChoice(state, index) {
  const result = resolveChoice(state, index);
  if (result.ok) sfx.discover();
}

function handleMapKeys(state, key, evt) {
  const reach = neighbours(state.galaxy, state.ship.systemId);
  const dirKeys = { ArrowUp: 0, w: 0, W: 0, ArrowRight: 1, d: 1, D: 1, ArrowDown: 2, s: 2, S: 2, ArrowLeft: 3, a: 3, A: 3 };
  if (key in dirKeys) {
    // Cycle the reachable systems in the pressed direction's rough bearing.
    const from = currentSystem(state);
    const sorted = reach
      .map((id) => systemById(state.galaxy, id))
      .sort((a, b) => Math.atan2(a.y - from.y, a.x - from.x) - Math.atan2(b.y - from.y, b.x - from.x));
    if (sorted.length === 0) return;
    const idx = sorted.findIndex((s) => s.id === state.selectedSystemId);
    const next = sorted[(idx + 1 + sorted.length) % sorted.length];
    state.selectedSystemId = next.id;
    sfx.click();
    evt.preventDefault();
    return;
  }
  if (key === 'Enter') {
    const target = state.selectedSystemId;
    if (target === state.ship.systemId) {
      state.screen = 'orbit';
      sfx.click();
    } else {
      const result = travelTo(state, target);
      if (result.ok) sfx.travel();
      else sfx.error();
    }
    evt.preventDefault();
  }
}

function handleOrbitKeys(state, key, evt) {
  const sys = currentSystem(state);
  const planets = sys.planets;
  if (key === '1' || key === '2') {
    const id = state.selectedPlanetId ?? planets[0]?.id;
    if (id) {
      if (key === '1') {
        if (scanPlanet(state, id).ok) sfx.scan();
      } else if (!state.surveyed.has(id)) {
        const result = surveyPlanet(state, id);
        if (result.ok) sfx[result.kind === 'shard' ? 'shard' : result.kind === 'scoop' ? 'scoop' : 'discover']();
        else sfx.error();
      }
    }
    evt.preventDefault();
    return;
  }
  const idx = planets.findIndex((p) => p.id === state.selectedPlanetId);
  if (key === 'ArrowDown' || key === 'ArrowRight' || key === 's' || key === 'd') {
    state.selectedPlanetId = planets[(idx + 1 + planets.length) % planets.length].id;
    sfx.click();
    evt.preventDefault();
  } else if (key === 'ArrowUp' || key === 'ArrowLeft' || key === 'w' || key === 'a') {
    state.selectedPlanetId = planets[(idx - 1 + planets.length) % planets.length].id;
    sfx.click();
    evt.preventDefault();
  } else if (key === 'Enter') {
    const id = state.selectedPlanetId ?? planets[0]?.id;
    if (id && !state.surveyed.has(id)) {
      const result = surveyPlanet(state, id);
      if (result.ok) sfx[result.kind === 'shard' ? 'shard' : result.kind === 'scoop' ? 'scoop' : 'discover']();
    }
    evt.preventDefault();
  }
}

export function runAction(canvas, state, action, data, hooks) {
  switch (action) {
    case 'start':
      startGame(state);
      break;
    case 'restart':
      restart(state, hooks);
      break;
    case 'help':
      openHelp(state);
      break;
    case 'close-help':
      closeHelp(state);
      break;
    case 'travel': {
      const result = travelTo(state, data);
      if (result.ok) sfx.travel();
      else sfx.error();
      break;
    }
    case 'enter-orbit':
      state.screen = 'orbit';
      state.selectedPlanetId = currentSystem(state).planets[0]?.id ?? null;
      sfx.click();
      break;
    case 'to-map':
      state.screen = 'map';
      sfx.click();
      break;
    case 'scan': {
      const result = scanPlanet(state, data);
      if (result.ok) sfx.scan();
      break;
    }
    case 'survey': {
      const result = surveyPlanet(state, data);
      if (result.ok) sfx[result.kind === 'shard' ? 'shard' : result.kind === 'scoop' ? 'scoop' : 'discover']();
      else sfx.error();
      break;
    }
    case 'choice':
      doChoice(state, data);
      break;
    case 'repair': {
      const result = stationRepair(state);
      if (result.ok) sfx.repair();
      else sfx.error();
      break;
    }
    case 'refuel': {
      const result = stationRefuel(state);
      if (result.ok) sfx.scoop();
      else sfx.error();
      break;
    }
    default:
      break;
  }
}
