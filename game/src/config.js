// STARFALL: The Kestrel Expedition — configuration.
// Original game built for the make.fun "best space exploration game" bounty.
// All tuning lives here; the world, rendering and input read from it.

export const WORLD = {
  width: 4200,
  height: 3200,
  seedDefault: 7,
};

export const SHIP = {
  radius: 14,
  accel: 340, // px/s^2
  maxSpeed: 280, // px/s
  boostMult: 1.8,
  brake: 420, // damping px/s^2
  drag: 0.12, // gentle space drag per second
  turnRate: 7, // rad/s visual facing follows velocity
};

export const FUEL = {
  max: 100,
  thrustBurn: 2.4, // per second of thrust
  boostBurn: 5.2, // per second of boosted thrust
  planetScoop: 50, // fuel granted on entering a fuel world's orbit
  scoopCooldown: 30, // seconds before the same world scoops again
  emergency: 12, // fuel granted once when the tank first hits zero near help
};

export const HULL = {
  max: 100,
  asteroidHit: 12,
  hitCooldown: 1.0, // seconds of invulnerability after a hit
  repairAtStation: 100,
};

export const SCAN = {
  rangeExtra: 150, // scan range beyond a planet's radius
  seconds: 2.5,
  score: 100,
};

export const DOCK = {
  range: 170, // distance from the station centre that counts as docked
};

export const SCORE = {
  survey: 100,
  relic: 150,
  salvage: 50,
  oreUnit: 5,
  oreSellPrice: 10, // credits per ore unit sold at the station
};

export const STEP = 1 / 60; // fixed simulation step, seconds

// The seven worlds of the Kestrel system. Positions are fixed by design so the
// map is learnable; only the asteroids, ore and relics are seeded.
export const PLANETS = [
  { id: 'aurelia', name: 'AURELIA', kind: 'Desert world', x: 1500, y: 700, r: 92,
    color: '#e0a458', dark: '#8a5a22', ring: false,
    resource: 'ore', blurb: 'Dune seas hide rich veins of ferric ore beneath the sand.' },
  { id: 'brine', name: 'BRINE', kind: 'Ocean world', x: 2620, y: 520, r: 102,
    color: '#3f8fd2', dark: '#1c4d7d', ring: false,
    resource: 'fuel', blurb: 'Hydrogen skimmers can refill the tanks from its storm seas.' },
  { id: 'cinder', name: 'CINDER', kind: 'Volcanic world', x: 3420, y: 1180, r: 82,
    color: '#d2543a', dark: '#6e1f10', ring: false,
    resource: 'ore', blurb: 'Fresh lava flows expose rare metals. Hot, but worth it.' },
  { id: 'verdant', name: 'VERDANT', kind: 'Jungle world', x: 3120, y: 2320, r: 112,
    color: '#4caf6d', dark: '#1f5c33', ring: false,
    resource: 'data', blurb: 'Bio-signatures everywhere. The survey drones will be busy.' },
  { id: 'glaciem', name: 'GLACIEM', kind: 'Ice world', x: 1920, y: 2620, r: 86,
    color: '#bfe3f2', dark: '#5d8aa5', ring: true,
    resource: 'fuel', blurb: 'Water ice, cracked and hauled, refines into clean fuel.' },
  { id: 'ferrum', name: 'FERRUM', kind: 'Metallic world', x: 880, y: 2620, r: 76,
    color: '#9aa5b1', dark: '#4a545e', ring: false,
    resource: 'ore', blurb: 'An exposed planetary core. Ore just lying on the surface.' },
  { id: 'umbra', name: 'UMBRA', kind: 'Rogue world', x: 3820, y: 2120, r: 72,
    color: '#7a6bb8', dark: '#332a5e', ring: true,
    resource: 'data', blurb: 'It drifts in darkness, broadcasting a signal nobody sent.' },
];

export const STATION = { name: 'MERIDIAN GATE', x: 600, y: 1600, r: 46 };

export const RELIC_COUNT = 5;
export const ORE_CHUNK_COUNT = 26;
export const ASTEROID_COUNT = 64;

export const DERELICT = { name: 'SS VAGABOND', x: 1180, y: 1500, r: 30 };

export const NEBULAE = [
  { x: 2100, y: 1300, rx: 520, ry: 380, color: 'rgba(122, 90, 200, 0.10)', name: 'Violet Veil' },
  { x: 3300, y: 1750, rx: 430, ry: 330, color: 'rgba(60, 160, 190, 0.10)', name: 'Teal Expanse' },
  { x: 1150, y: 2100, rx: 380, ry: 300, color: 'rgba(220, 120, 90, 0.09)', name: 'Ember Drift' },
];

// Waypoints the in-game autopilot (click-to-fly) and the screenshot scenes use.
export const SHOT_SEED = 1;
