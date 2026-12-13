// main.js — boots 《星尘绘图师》: canvas, the frame loop, and the
// screenshot modes. With no query string it starts at the title screen with
// a fresh seed per visit. With ?shot=start|map|orbit|end&seed=N it stages
// one real scene of the game — built through the same state functions a
// player triggers — so a headless browser can photograph the actual game.

import { createGame, travelTo, scanPlanet, surveyPlanet } from './state.js';
import { neighbours, systemById } from './world.js';
import { render, VIEW_W, VIEW_H } from './render.js';
import { initInput } from './input.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seed = params.get('seed') ?? (shot ? '1' : String(Date.now() % 100000));

const liveState = createGame(seed);
if (shot) stageShot(liveState, shot);

// input.js closes over one state object, so a restart copies the fresh
// game's fields into the live object instead of rebinding listeners.
const hooks = {
  replace(fresh) {
    for (const key of Object.keys(liveState)) delete liveState[key];
    Object.assign(liveState, fresh);
  },
};

initInput(canvas, liveState, hooks);

function frame(now) {
  render(liveState, ctx, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ------------------------------------------------------------ shot staging

function stageShot(st, mode) {
  if (mode === 'start') {
    st.screen = 'title';
    return;
  }
  if (mode === 'end') {
    st.day = 47;
    st.daysLeft = 43;
    st.shards = 3;
    st.fuel = 38;
    st.cores = 64;
    st.stats = { travels: 21, scans: 30, surveys: 17, events: 5 };
    for (const sys of st.galaxy.systems.slice(0, 23)) st.charted.add(sys.id);
    st.ship.systemId = st.galaxy.beaconId;
    st.selectedSystemId = st.galaxy.beaconId;
    st.over = 'win';
    st.screen = 'end';
    return;
  }
  // map & orbit: actually fly a short tour so the log and the chart are real.
  tour(st, mode === 'orbit' ? 4 : 3);
  if (mode === 'map') {
    st.screen = 'map';
    const reach = neighbours(st.galaxy, st.ship.systemId);
    st.selectedSystemId = reach[0] ?? st.ship.systemId;
    return;
  }
  // orbit: settle into the current system and work one handsome planet.
  const sys = systemById(st.galaxy, st.ship.systemId);
  const planet =
    sys.planets.find((p) => p.type === 'gas' && p.ring) ??
    sys.planets.find((p) => p.type === 'ocean') ??
    sys.planets[0];
  scanPlanet(st, planet.id);
  surveyPlanet(st, planet.id);
  if (st.pendingEvent) st.pendingEvent = null; // photographs show the vista, not the modal
  st.selectedPlanetId = planet.id;
  st.screen = 'orbit';
}

/** Fly `hops` lanes outward from the start, scanning as we go. */
function tour(st, hops) {
  st.screen = 'map';
  for (let i = 0; i < hops; i++) {
    const from = systemById(st.galaxy, st.ship.systemId);
    const reach = neighbours(st.galaxy, st.ship.systemId)
      .map((id) => systemById(st.galaxy, id))
      .filter((s) => !st.charted.has(s.id));
    const target = (reach.length ? reach : neighbours(st.galaxy, st.ship.systemId).map((id) => systemById(st.galaxy, id)))[i % (reach.length || 1)] ??
      neighbours(st.galaxy, st.ship.systemId).map((id) => systemById(st.galaxy, id))[0];
    if (!target || target.id === from.id) break;
    const result = travelTo(st, target.id);
    if (!result.ok) break;
    const sys = systemById(st.galaxy, st.ship.systemId);
    const first = sys.planets[0];
    if (first) {
      scanPlanet(st, first.id);
      if (i === hops - 1) surveyPlanet(st, first.id);
      if (st.pendingEvent) st.pendingEvent = null;
    }
  }
}
