// STARFALL world: generation, physics, scanning, docking, pickups, win/lose.
// Pure logic — no DOM, no canvas — so Node can run it headless for validation.
// The browser renders this state; main.js owns the screens and the loop.

import { WORLD, SHIP, FUEL, HULL, SCAN, DOCK, SCORE, PLANETS, STATION, RELIC_COUNT, ORE_CHUNK_COUNT, ASTEROID_COUNT, DERELICT, NEBULAE } from './config.js';
import { mulberry32, range } from './random.js';

export const EVENT_NONE = 0;
export const EVENT_SURVEYED = 1 << 0;
export const EVENT_PICKUP = 1 << 1;
export const EVENT_DOCKED = 1 << 2;
export const EVENT_DAMAGED = 1 << 3;
export const EVENT_SALVAGE = 1 << 4;
export const EVENT_LOG = 1 << 5;
export const EVENT_WIN = 1 << 6;
export const EVENT_OVER = 1 << 7;

const TAU = Math.PI * 2;

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Build a fresh world from a seed. Asteroid belt, ore chunks and relics are seeded; planets are fixed. */
export function createWorld(seed) {
  const rng = mulberry32(seed);
  const planets = PLANETS.map((p) => ({
    ...p,
    surveyed: false,
    scoopReadyAt: 0,
    craters: Array.from({ length: 7 }, () => ({
      a: rng() * TAU,
      d: range(rng, 0.15, 0.75) * p.r,
      r: range(rng, 0.08, 0.2) * p.r,
    })),
  }));
  const asteroids = [];
  for (let i = 0; i < ASTEROID_COUNT; i += 1) {
    // A belt around the middle of the map, plus scattered rocks elsewhere.
    let x;
    let y;
    if (i < 40) {
      const a = rng() * TAU;
      const rr = range(rng, 560, 860);
      x = 2400 + Math.cos(a) * rr;
      y = 1500 + Math.sin(a) * rr * 0.85;
    } else {
      x = range(rng, 200, WORLD.width - 200);
      y = range(rng, 200, WORLD.height - 200);
    }
    // Keep rocks clear of the station, planets and spawn.
    if (planets.some((p) => dist(x, y, p.x, p.y) < p.r + 90)) continue;
    if (dist(x, y, STATION.x, STATION.y) < 220) continue;
    asteroids.push({
      x, y,
      vx: range(rng, -14, 14),
      vy: range(rng, -14, 14),
      r: range(rng, 12, 30),
      rot: rng() * TAU,
      spin: range(rng, -0.4, 0.4),
      verts: Array.from({ length: 8 }, () => range(rng, 0.7, 1.15)),
    });
  }
  const relics = [];
  const relicSpots = [
    [2050, 950], [2900, 1500], [1500, 2050], [3550, 700], [2600, 2750],
  ];
  for (let i = 0; i < RELIC_COUNT; i += 1) {
    const [x, y] = relicSpots[i];
    relics.push({ x: x + range(rng, -60, 60), y: y + range(rng, -60, 60), taken: false, phase: rng() * TAU });
  }
  const ore = [];
  for (let i = 0; i < ORE_CHUNK_COUNT; i += 1) {
    const p = planets[Math.floor(rng() * planets.length)];
    const a = rng() * TAU;
    const d = p.r + range(rng, 60, 260);
    ore.push({ x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d, taken: false, phase: rng() * TAU });
  }
  const stars = Array.from({ length: 260 }, () => ({
    x: rng() * WORLD.width,
    y: rng() * WORLD.height,
    r: range(rng, 0.6, 2.0),
    tw: rng() * TAU,
  }));
  return {
    seed,
    time: 0,
    status: 'play', // play | won | lost
    loseReason: '',
    ship: {
      x: STATION.x + 130, y: STATION.y + 60, vx: 0, vy: 0,
      angle: -Math.PI / 2, hull: HULL.max, fuel: FUEL.max,
      thrusting: false, boosting: false, invulnUntil: 0, docked: false,
    },
    planets,
    asteroids,
    relics,
    ore,
    stars,
    derelict: { ...DERELICT, salvaged: false },
    nebulaeSeen: new Set(),
    scan: null, // { planet, progress }
    autopilot: null, // { x, y } target set by clicking, or null
    targetPlanet: null,
    score: 0,
    credits: 0,
    oreCarried: 0,
    dataCount: 0,
    relicsFound: 0,
    surveyedCount: 0,
    log: [],
    particles: [],
    flashes: [], // transient visual pulses {x, y, r, color, until}
    adriftSince: null,
  };
}

export function log(state, text) {
  state.log.push({ t: state.time, text });
  if (state.log.length > 60) state.log.shift();
  return EVENT_LOG;
}

function burst(state, x, y, color, n, speed) {
  for (let i = 0; i < n; i += 1) {
    const a = Math.random() * TAU; // visual only; never affects the simulation outcome
    state.particles.push({
      x, y,
      vx: Math.cos(a) * speed * (0.4 + Math.random() * 0.8),
      vy: Math.sin(a) * speed * (0.4 + Math.random() * 0.8),
      life: 0.6 + Math.random() * 0.5, age: 0, color, r: 2 + Math.random() * 2.5,
    });
  }
}

/** Docked at the station: refuel, repair, sell ore. Returns events. */
function dock(state) {
  const ship = state.ship;
  let events = EVENT_DOCKED;
  const sold = state.oreCarried;
  if (sold > 0) {
    state.credits += sold * SCORE.oreSellPrice;
    state.score += sold * SCORE.oreUnit;
    events |= log(state, `Sold ${sold} ore at Meridian Gate (+${sold * SCORE.oreSellPrice} cr).`);
    state.oreCarried = 0;
  }
  if (ship.fuel < FUEL.max || ship.hull < HULL.max) {
    ship.fuel = FUEL.max;
    ship.hull = HULL.max;
    events |= log(state, 'Docked at Meridian Gate: tanks full, hull repaired.');
  } else {
    events |= log(state, 'Docked at Meridian Gate.');
  }
  ship.docked = true;
  ship.vx = 0;
  ship.vy = 0;
  if (state.surveyedCount === PLANETS.length) {
    state.status = 'won';
    events |= EVENT_WIN | log(state, 'All seven worlds surveyed. Expedition complete — the Kestrel flies home a legend.');
  }
  return events;
}

/**
 * Advance the world one fixed step.
 * input: { ax, ay } thrust direction (-1..1 each), boost, brake, interact (E held),
 *        autoScan (shots mode: scan automatically when in range).
 * Returns an event bitmask.
 */
export function step(state, input, dt) {
  if (state.status !== 'play') return EVENT_NONE;
  const ship = state.ship;
  let events = EVENT_NONE;
  state.time += dt;

  // --- autopilot: steer toward a clicked target, then hand back control ---
  let ax = input.ax || 0;
  let ay = input.ay || 0;
  if (state.autopilot && !input.manual) {
    const dx = state.autopilot.x - ship.x;
    const dy = state.autopilot.y - ship.y;
    const d = Math.hypot(dx, dy);
    const speed = Math.hypot(ship.vx, ship.vy);
    const arrive = state.autopilot.arrive ?? 40;
    if (d < arrive && speed < 60) {
      state.autopilot = null;
      state.targetPlanet = null;
    } else {
      // Desired velocity toward the target, capped; thrust only along the
      // velocity error, and coast when already on course — saves fuel.
      const want = Math.min(SHIP.maxSpeed, Math.max(50, d * 0.9));
      const wvx = (dx / d) * want;
      const wvy = (dy / d) * want;
      const evx = wvx - ship.vx;
      const evy = wvy - ship.vy;
      const em = Math.hypot(evx, evy);
      if (em < 20) { ax = 0; ay = 0; }
      else { ax = evx / em; ay = evy / em; }
    }
  }

  const thrusting = (ax !== 0 || ay !== 0) && ship.fuel > 0;
  const boosting = thrusting && input.boost && ship.fuel > 0;
  ship.thrusting = thrusting;
  ship.boosting = boosting;

  if (ship.docked && thrusting) {
    ship.docked = false;
    ship.dockCooldownUntil = state.time + 2;
    events |= log(state, 'Undocked from Meridian Gate.');
  }
  if (!ship.docked) {
    if (thrusting) {
      const a = SHIP.accel * (boosting ? SHIP.boostMult : 1);
      ship.vx += ax * a * dt;
      ship.vy += ay * a * dt;
      ship.fuel = Math.max(0, ship.fuel - (boosting ? FUEL.boostBurn : FUEL.thrustBurn) * dt);
      if (Math.hypot(ship.vx, ship.vy) > SHIP.maxSpeed * (boosting ? SHIP.boostMult : 1)) {
        const s = SHIP.maxSpeed * (boosting ? SHIP.boostMult : 1) / Math.hypot(ship.vx, ship.vy);
        ship.vx *= s;
        ship.vy *= s;
      }
      // Engine trail (visual only).
      if (state.particles.length < 240) {
        const back = ship.angle + Math.PI;
        state.particles.push({
          x: ship.x + Math.cos(back) * 16, y: ship.y + Math.sin(back) * 16,
          vx: -ship.vx * 0.15 + (Math.random() - 0.5) * 30,
          vy: -ship.vy * 0.15 + (Math.random() - 0.5) * 30,
          life: 0.45, age: 0, color: boosting ? '#7fd4ff' : '#ffb347', r: 2.5,
        });
      }
    }
    if (input.brake) {
      const sp = Math.hypot(ship.vx, ship.vy);
      if (sp > 0) {
        const dec = Math.min(sp, SHIP.brake * dt);
        ship.vx -= (ship.vx / sp) * dec;
        ship.vy -= (ship.vy / sp) * dec;
      }
    }
    // Gentle drag so the ship settles.
    ship.vx *= 1 - SHIP.drag * dt;
    ship.vy *= 1 - SHIP.drag * dt;
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    // World bounds: soft bounce.
    if (ship.x < 20) { ship.x = 20; ship.vx = Math.abs(ship.vx) * 0.5; }
    if (ship.x > WORLD.width - 20) { ship.x = WORLD.width - 20; ship.vx = -Math.abs(ship.vx) * 0.5; }
    if (ship.y < 20) { ship.y = 20; ship.vy = Math.abs(ship.vy) * 0.5; }
    if (ship.y > WORLD.height - 20) { ship.y = WORLD.height - 20; ship.vy = -Math.abs(ship.vy) * 0.5; }
    // Face the velocity when moving.
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > 20) {
      const target = Math.atan2(ship.vy, ship.vx);
      let diff = target - ship.angle;
      while (diff > Math.PI) diff -= TAU;
      while (diff < -Math.PI) diff += TAU;
      ship.angle += Math.max(-SHIP.turnRate * dt, Math.min(SHIP.turnRate * dt, diff));
    }
  }

  // --- fuel: out of fuel while away from help means adrift ---
  if (ship.fuel <= 0 && !ship.docked) {
    if (state.adriftSince === null) {
      state.adriftSince = state.time;
      events |= log(state, 'WARNING: fuel exhausted — the Kestrel is adrift.');
    }
    if (state.time - state.adriftSince > 8) {
      state.status = 'lost';
      state.loseReason = 'Out of fuel, adrift in the dark between the stars.';
      return events | EVENT_OVER | log(state, 'Mission lost: the Kestrel drifted beyond rescue.');
    }
  } else if (ship.fuel > 0) {
    state.adriftSince = null;
  }

  // --- station docking (with a short re-dock cooldown so undocking while
  // E is still held does not flicker dock/undock) ---
  const dStation = dist(ship.x, ship.y, STATION.x, STATION.y);
  if (!ship.docked && dStation < DOCK.range && input.interact && state.time >= (ship.dockCooldownUntil ?? 0)) {
    events |= dock(state);
    if (state.status !== 'play') return events;
  }

  // --- planets: scan, scoop, collide ---
  let nearestPlanet = null;
  let nearestPlanetD = Infinity;
  for (const p of state.planets) {
    const d = dist(ship.x, ship.y, p.x, p.y);
    if (d < nearestPlanetD) { nearestPlanetD = d; nearestPlanet = p; }
    if (d < p.r + SHIP.radius) {
      // Soft push out of the planet; no damage, planets are not hazards.
      const push = (p.r + SHIP.radius - d);
      const nx = (ship.x - p.x) / (d || 1);
      const ny = (ship.y - p.y) / (d || 1);
      ship.x += nx * push;
      ship.y += ny * push;
      ship.vx *= 0.6;
      ship.vy *= 0.6;
    }
    // Fuel scoop on entering orbit of a fuel world.
    if (p.resource === 'fuel' && !p.surveyed && d < p.r + SCAN.rangeExtra && state.time >= p.scoopReadyAt) {
      p.scoopReadyAt = state.time + FUEL.scoopCooldown;
      ship.fuel = Math.min(FUEL.max, ship.fuel + FUEL.planetScoop);
      state.adriftSince = null;
      events |= log(state, `${p.name}: hydrogen scooped from the upper atmosphere (+${FUEL.planetScoop} fuel).`);
    }
    // Survey scan.
    if (!p.surveyed && d < p.r + SCAN.rangeExtra && (input.interact || input.autoScan)) {
      if (!state.scan || state.scan.planet !== p) state.scan = { planet: p, progress: 0 };
      state.scan.progress += dt / SCAN.seconds;
      if (state.scan.progress >= 1) {
        p.surveyed = true;
        state.surveyedCount += 1;
        state.dataCount += 1;
        state.score += SCAN.score;
        state.scan = null;
        burst(state, p.x, p.y, '#7fd4ff', 26, 120);
        events |= EVENT_SURVEYED | log(state, `${p.name} surveyed (${state.surveyedCount}/7). ${p.blurb}`);
        if (p.resource === 'ore') {
          state.oreCarried += 6;
          events |= log(state, `Survey drones brought back 6 ore from ${p.name}.`);
        }
      }
    }
  }
  if (state.scan && (!nearestPlanet || nearestPlanet !== state.scan.planet || nearestPlanetD >= nearestPlanet.r + SCAN.rangeExtra || (!input.interact && !input.autoScan))) {
    state.scan = null;
  }

  // --- derelict salvage ---
  if (!state.derelict.salvaged && dist(ship.x, ship.y, state.derelict.x, state.derelict.y) < 150 && input.interact) {
    state.derelict.salvaged = true;
    state.oreCarried += 30;
    state.score += SCORE.salvage;
    burst(state, state.derelict.x, state.derelict.y, '#ffd76a', 24, 110);
    events |= EVENT_SALVAGE | log(state, 'Salvaged the SS Vagabond: 30 ore recovered from its cargo hold.');
  }

  // --- relics ---
  for (const r of state.relics) {
    if (!r.taken && dist(ship.x, ship.y, r.x, r.y) < 46) {
      r.taken = true;
      state.relicsFound += 1;
      state.score += SCORE.relic;
      burst(state, r.x, r.y, '#c9a7ff', 30, 130);
      events |= EVENT_PICKUP | log(state, `Relic shard recovered (${state.relicsFound}/5). It hums with old starlight.`);
    }
  }

  // --- ore chunks ---
  for (const o of state.ore) {
    if (!o.taken && dist(ship.x, ship.y, o.x, o.y) < 34) {
      o.taken = true;
      state.oreCarried += 1;
      state.score += SCORE.oreUnit;
      burst(state, o.x, o.y, '#ffb347', 10, 70);
      events |= EVENT_PICKUP;
    }
  }

  // --- nebulae: log first entry ---
  for (const n of NEBULAE) {
    const inside = Math.pow((ship.x - n.x) / n.rx, 2) + Math.pow((ship.y - n.y) / n.ry, 2) < 1;
    if (inside && !state.nebulaeSeen.has(n.name)) {
      state.nebulaeSeen.add(n.name);
      events |= log(state, `Drifting through the ${n.name} nebula. Sensors hazy, view spectacular.`);
    }
  }

  // --- asteroids drift and collide ---
  for (const a of state.asteroids) {
    a.x += a.vx * dt;
    a.y += a.vy * dt;
    a.rot += a.spin * dt;
    if (a.x < 0) a.x += WORLD.width;
    if (a.x > WORLD.width) a.x -= WORLD.width;
    if (a.y < 0) a.y += WORLD.height;
    if (a.y > WORLD.height) a.y -= WORLD.height;
    const d = dist(ship.x, ship.y, a.x, a.y);
    if (!ship.docked && d < a.r + SHIP.radius - 2 && state.time >= ship.invulnUntil) {
      ship.hull -= HULL.asteroidHit;
      ship.invulnUntil = state.time + HULL.hitCooldown;
      // Knockback away from the rock.
      const nx = (ship.x - a.x) / (d || 1);
      const ny = (ship.y - a.y) / (d || 1);
      ship.vx += nx * 190;
      ship.vy += ny * 190;
      burst(state, ship.x, ship.y, '#ff6a5e', 22, 150);
      state.flashes.push({ x: ship.x, y: ship.y, r: 60, color: 'rgba(255, 90, 70, 0.5)', until: state.time + 0.35 });
      events |= EVENT_DAMAGED | log(state, `Hull strike! Asteroid impact — hull ${Math.max(0, Math.round(ship.hull))}%.`);
      if (ship.hull <= 0) {
        ship.hull = 0;
        state.status = 'lost';
        state.loseReason = 'The Kestrel broke apart in the asteroid belt.';
        burst(state, ship.x, ship.y, '#ff8a5e', 60, 260);
        burst(state, ship.x, ship.y, '#ffd76a', 40, 180);
        return events | EVENT_OVER | log(state, 'Mission lost: hull integrity zero.');
      }
    }
  }

  // --- particles age ---
  for (let i = state.particles.length - 1; i >= 0; i -= 1) {
    const p = state.particles[i];
    p.age += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.age >= p.life) state.particles.splice(i, 1);
  }
  state.flashes = state.flashes.filter((f) => state.time < f.until);

  return events;
}

/** Reset a world to a fresh run with the same seed. */
export function resetWorld(state) {
  const fresh = createWorld(state.seed);
  Object.keys(fresh).forEach((k) => { state[k] = fresh[k]; });
}

/** One-line objective text for the HUD. */
export function objectiveText(state) {
  if (state.status === 'won') return 'Expedition complete!';
  if (state.status === 'lost') return 'Mission lost.';
  if (state.surveyedCount < PLANETS.length) {
    return `Survey the seven worlds: ${state.surveyedCount}/7 — then return to Meridian Gate.`;
  }
  return 'All worlds surveyed — dock at Meridian Gate to complete the expedition.';
}

/** The nearest unsurveyed planet, for the off-screen compass arrow. */
export function nextTarget(state) {
  let best = null;
  let bestD = Infinity;
  for (const p of state.planets) {
    if (p.surveyed) continue;
    const d = dist(state.ship.x, state.ship.y, p.x, p.y);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best ?? null;
}
