// STARFALL screenshot scenes behind ?shot=start|play|survey|end&seed=N.
// Each scene plays the real rules forward from a fresh world with a scripted
// autopilot, so the frame is what a short game really looks like and the same
// seed always gives the same frame. No input is faked beyond what the game's
// own autopilot (click-to-fly) and auto-scan do.

import { STEP, STATION, DOCK, PLANETS } from './config.js';
import { createWorld, step, EVENT_OVER, EVENT_WIN } from './world.js';
import { SCREEN_TITLE, SCREEN_PLAY, SCREEN_WIN } from './render.js';

const SAMPLE = STEP;

/** A point just outside a planet's orbit, on the side facing the ship. */
function orbitPoint(state, planet) {
  const dx = planet.x - state.ship.x;
  const dy = planet.y - state.ship.y;
  const d = Math.hypot(dx, dy) || 1;
  const r = planet.r + 120;
  return { x: planet.x - (dx / d) * r, y: planet.y - (dy / d) * r, arrive: 60 };
}

function nearStation(state) {
  return Math.hypot(state.ship.x - STATION.x, state.ship.y - STATION.y) < DOCK.range + 40;
}

/**
 * Drive the world until `done(state)` is true or `limitSec` passes.
 * The pilot steers with the game's own autopilot and auto-scan.
 */
function drive(state, goal, limitSec, opts = {}) {
  const interactNearStation = opts.interact !== false;
  const maxSteps = Math.floor(limitSec / SAMPLE);
  for (let i = 0; i < maxSteps; i += 1) {
    const target = goal(state);
    if (target === 'stop') break;
    if (target) state.autopilot = target;
    const events = step(state, {
      ax: 0, ay: 0, boost: false, brake: false,
      interact: interactNearStation && nearStation(state), autoScan: true, manual: false,
    }, SAMPLE);
    if ((events & EVENT_OVER) || (events & EVENT_WIN)) break;
    if (goal.done && goal.done(state)) break;
  }
}

function byId(state, id) {
  return state.planets.find((p) => p.id === id);
}

/**
 * Stage the named scene on a fresh world and return the screen to draw.
 * Unknown names stage the title scene.
 */
export function stageShot(name, seed) {
  const state = createWorld(seed);
  if (name === 'play') {
    // Fly to Aurelia, survey it, then drift on toward Brine.
    const aurelia = byId(state, 'aurelia');
    drive(state, (s) => {
      if (aurelia.surveyed) return { x: 2620, y: 900, arrive: 80 };
      return orbitPoint(s, aurelia);
    }, 70);
    return { state, screen: SCREEN_PLAY };
  }
  if (name === 'survey') {
    // Fly to Brine and freeze mid-scan, progress ring visible.
    const brine = byId(state, 'brine');
    const goal = (s) => orbitPoint(s, brine);
    goal.done = (s) => s.scan && s.scan.progress > 0.55;
    drive(state, goal, 70);
    return { state, screen: SCREEN_PLAY };
  }
  if (name === 'end') {
    // Survey every world in order, then dock home at Meridian Gate.
    const order = ['aurelia', 'brine', 'cinder', 'verdant', 'glaciem', 'ferrum', 'umbra'];
    let index = 0;
    const goal = (s) => {
      if (index >= order.length) return { x: STATION.x, y: STATION.y, arrive: 30 };
      const p = byId(state, order[index]);
      if (p.surveyed) { index += 1; return goal(s); }
      return orbitPoint(s, p);
    };
    drive(state, goal, 600);
    return { state, screen: state.status === 'won' ? SCREEN_WIN : SCREEN_PLAY };
  }
  // start: the title screen over a living system — a few seconds of drift.
  // No docking here: the title log should stay clean.
  drive(state, () => null, 5, { interact: false });
  return { state, screen: SCREEN_TITLE };
}

export { PLANETS };
