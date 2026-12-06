// STARFALL main: screens, fixed-step loop, mouse autopilot, sounds.
// Opens game/index.html in a desktop browser, offline, no network requests.

import { STEP, WORLD, STATION, DOCK, SHOT_SEED } from './config.js';
import { createWorld, step, resetWorld, EVENT_SURVEYED, EVENT_PICKUP, EVENT_DOCKED, EVENT_DAMAGED, EVENT_SALVAGE, EVENT_WIN, EVENT_OVER } from './world.js';
import { drawGame, drawTitle, drawPause, drawWin, drawLose, cameraFor, VIEW_W, VIEW_H, SCREEN_TITLE, SCREEN_PLAY, SCREEN_PAUSE, SCREEN_WIN, SCREEN_LOSE } from './render.js';
import { createInput } from './input.js';
import { sfx, unlockAudio, toggleMute, isMuted } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') ?? WORLD.seedDefault) || WORLD.seedDefault;
const shotName = params.get('shot');

const input = createInput();
let state = createWorld(seed);
let screen = SCREEN_TITLE;
let muted = false;
let accumulator = 0;
let last = performance.now();

// Letterbox the 1280x720 canvas into the window, preserving aspect.
function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW_W, window.innerHeight / VIEW_H);
  canvas.style.width = `${Math.floor(VIEW_W * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW_H * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

function setStatus(text) {
  if (statusEl) statusEl.textContent = text;
}

function startGame() {
  resetWorld(state);
  screen = SCREEN_PLAY;
  unlockAudio();
  sfx.click();
  setStatus('Expedition underway. Survey the seven worlds, then dock at Meridian Gate.');
}

function togglePause() {
  if (screen === SCREEN_PLAY) {
    screen = SCREEN_PAUSE;
    setStatus('Paused.');
  } else if (screen === SCREEN_PAUSE) {
    screen = SCREEN_PLAY;
    setStatus('Expedition underway.');
  }
}

function restart() {
  resetWorld(state);
  screen = SCREEN_PLAY;
  unlockAudio();
  setStatus('Expedition restarted.');
}

// --- mouse: click to fly; click a planet to target its orbit ---
function canvasPoint(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - rect.left) / rect.width) * VIEW_W,
    y: ((e.clientY - rect.top) / rect.height) * VIEW_H,
  };
}
canvas.addEventListener('pointerdown', (e) => {
  unlockAudio();
  const p = canvasPoint(e);
  if (screen === SCREEN_TITLE) { startGame(); return; }
  if (screen === SCREEN_WIN || screen === SCREEN_LOSE) { restart(); return; }
  if (screen === SCREEN_PAUSE) { togglePause(); return; }
  // In play: find a clicked planet first, else fly to the clicked point.
  const cam = cameraFor(state);
  const wx = p.x + cam.x;
  const wy = p.y + cam.y;
  let planet = null;
  for (const pl of state.planets) {
    if (Math.hypot(wx - pl.x, wy - pl.y) < pl.r + 40) { planet = pl; break; }
  }
  if (planet) {
    const dx = planet.x - state.ship.x;
    const dy = planet.y - state.ship.y;
    const d = Math.hypot(dx, dy) || 1;
    const r = planet.r + 120;
    state.autopilot = { x: planet.x - (dx / d) * r, y: planet.y - (dy / d) * r, arrive: 60 };
    state.targetPlanet = planet;
    sfx.click();
    setStatus(`Autopilot set: ${planet.name}. Hold E nearby to scan it.`);
  } else if (Math.hypot(wx - STATION.x, wy - STATION.y) < 120) {
    state.autopilot = { x: STATION.x, y: STATION.y, arrive: 40 };
    state.targetPlanet = null;
    sfx.click();
    setStatus('Autopilot set: Meridian Gate. Press E nearby to dock.');
  } else {
    state.autopilot = { x: wx, y: wy, arrive: 40 };
    state.targetPlanet = null;
    sfx.click();
  }
});

// --- screenshot mode: stage a deterministic scene and hold the frame ---
if (shotName) {
  const staged = stageShot(shotName, seed);
  state = staged.state;
  screen = staged.screen;
  const draw = {
    [SCREEN_TITLE]: () => drawTitle(ctx, state),
    [SCREEN_PLAY]: () => drawGame(ctx, state, muted),
    [SCREEN_WIN]: () => drawWin(ctx, state),
    [SCREEN_LOSE]: () => drawLose(ctx, state),
  }[screen] ?? (() => drawGame(ctx, state, muted));
  draw();
  document.title = `Starfall — shot: ${shotName}`;
  setStatus(`Screenshot scene: ${shotName}.`);
} else {
  requestAnimationFrame(frame);
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;

  // Edge-triggered keys.
  if (input.wasPressed('KeyP') || input.wasPressed('Escape')) togglePause();
  if (input.wasPressed('KeyM')) { muted = toggleMute(); }
  if (input.wasPressed('KeyR') && screen !== SCREEN_TITLE) restart();
  if (input.wasPressed('Enter') && screen === SCREEN_TITLE) startGame();
  input.consume();

  if (screen === SCREEN_PLAY) {
    accumulator += dt;
    while (accumulator >= STEP) {
      accumulator -= STEP;
      const t = input.thrust();
      const manual = t.ax !== 0 || t.ay !== 0;
      if (manual) { state.autopilot = null; state.targetPlanet = null; }
      const events = step(state, {
        ax: t.ax, ay: t.ay,
        boost: input.held('boost'),
        brake: input.held('brake'),
        interact: input.held('interact'),
        autoScan: false,
        manual,
      }, STEP);
      if (events & EVENT_SURVEYED) sfx.surveyed();
      if (events & EVENT_PICKUP) sfx.pickup();
      if (events & EVENT_DOCKED) sfx.docked();
      if (events & EVENT_DAMAGED) sfx.damage();
      if (events & EVENT_SALVAGE) sfx.salvage();
      if (events & EVENT_WIN) { screen = SCREEN_WIN; sfx.win(); setStatus('Expedition complete! All seven worlds surveyed.'); }
      else if (events & EVENT_OVER) { screen = SCREEN_LOSE; sfx.lose(); setStatus(`Mission lost: ${state.loseReason}`); }
    }
  }

  if (screen === SCREEN_TITLE) drawTitle(ctx, state);
  else if (screen === SCREEN_PAUSE) drawPause(ctx, state, muted);
  else if (screen === SCREEN_WIN) drawWin(ctx, state);
  else if (screen === SCREEN_LOSE) drawLose(ctx, state);
  else drawGame(ctx, state, muted);
}
