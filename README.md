# STARFALL — The Kestrel Expedition

An original space exploration game built for the make.fun bounty
**“Make the best space exploration game”**
(`best-space-exploration-game-20261204-1200`, $175, 50 paid places).

Pilot the survey ship **Kestrel** across a seven-world star system. Survey every
planet, gather relics and ore, mind your fuel, dodge the asteroid belt — then
dock home at **Meridian Gate** to complete the expedition.

## How to run

Requires **Node.js 22.18+** (only to serve the files and run `main.ts`; the game
itself is plain static files, no build step, no network).

```sh
node serve.ts            # serves game/ on http://localhost:8080
```

Open http://localhost:8080 in a desktop browser (Chrome recommended).
The game is fully offline: no CDN, no fonts, no network requests — every
asset is drawn on canvas and every sound is synthesized with WebAudio.

To run the entrypoint the way the grader does:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # writes out/game, out/screenshots, out/dossier.json
```

## Controls

| Input | Action |
| --- | --- |
| W / A / S / D or arrow keys | Thrust |
| Shift | Boost (burns fuel faster) |
| Space | Brake |
| E (hold) | Scan a nearby planet / dock at the station / salvage the derelict |
| Click a planet / the station | Autopilot there (click-to-fly) |
| Click anywhere else | Autopilot to that point |
| P or Esc | Pause / resume |
| M | Sound on/off |
| R | Restart the expedition |
| Enter (title screen) | Launch |

Mouse clicks also work on the title / pause / win / lose screens.

## The game

- **Seven worlds to survey** — Aurelia (desert), Brine (ocean), Cinder
  (volcanic), Verdant (jungle), Glaciem (ice), Ferrum (metallic), Umbra
  (rogue). Hold **E** inside a planet's scan ring for 2.5 s to survey it.
- **Resources** — fuel (hydrogen worlds scoop +50; the station refills free),
  hull (asteroid hits −12), ore (chunks, survey drones, the derelict
  **SS Vagabond**), data (one per surveyed world), **5 relic shards**,
  credits (ore auto-sold at the station, 10 cr each), score.
- **Win** — survey all 7 worlds, then dock at Meridian Gate.
  **Lose** — hull reaches 0 in the asteroid belt, or the tanks run dry and
  the Kestrel drifts for 8 s with no rescue.
- **Exploration log** — every discovery, strike, docking and scoop is written
  to the on-screen expedition log with a mission timestamp.
- **Minimap, compass arrow** to the next unsurveyed world, off-screen target
  marker, scan progress ring, nebulae, drifting asteroids, engine trail and
  pickup particles, synthesized sound effects (mutable).

The world is seeded (`?seed=N`, default 7), so the same seed always builds
the same system. Screenshot scenes are deterministic replays of the real
rules: `?shot=start|play|survey|end&seed=1` (see `shots.json`).

## Files

```
main.ts                  entrypoint the grader runs (Node 22, stdlib only)
vendor/makefun-game.ts   the kit's vendored library, copied unchanged
serve.ts                 tiny static server for local play (kit file)
game/
  index.html             the page (canvas + status line)
  src/config.js          tuning + the seven worlds
  src/random.js          seeded RNG (mulberry32)
  src/world.js           generation, physics, scan/dock/pickup, win/lose
  src/render.js          canvas drawing, HUD, log, minimap, screens
  src/input.js           keyboard state
  src/audio.js           WebAudio synth effects
  src/shots.js           deterministic screenshot scenes (?shot=...)
  src/main.js            screens, fixed-step loop, mouse autopilot
screenshots/            4 real renders (1280×720 JPEG, each ≤ 256 KiB)
shots.json               the 4 screenshot scenes and their URLs
transcripts/             AI session record for this build
LICENSE                  MIT
```

## Validation (2026-12-07, Node v24.22.1, headless Chromium)

- **Headless logic tests** (`world.js` in Node, no DOM): full win path —
  autopilot surveys 7/7 and docks home in 90 s sim time, status `won`;
  two identical seeded runs produce identical results; out-of-fuel adrift
  → mission lost; asteroid hit −12 hull; scan completes only while E is held
  in range; relic pickup; docking refuels, repairs and sells ore. All pass.
- **Browser play-test** (Playwright headless Chromium, 1280×720): title →
  click to launch → WASD thrust (ship moves, engine trail, fuel burns) →
  P pause → resume → click-to-fly autopilot → R restart. Zero console
  errors, zero failed requests, zero page errors.
- **Screenshots**: 4 real renders via `?shot=` scenes, each ≤ 256 KiB
  (49,959 / 44,314 / 52,650 / 50,449 bytes), visually checked: title,
  mid-flight with log, mid-scan with progress ring, expedition-complete.
- **`main.ts`**: runs exit 0 twice; the two outputs are byte-identical
  (deterministic); `dossier.json` built (`makefun/dossier/v1`, 4 images,
  54,263 chars of source text, cap 163,840).
- **Offline**: no external URLs anywhere under `game/`; no libraries.

## What remains for submission (not done here)

This folder is a **local build only** — nothing was submitted, no repo was
created or pushed, no account was touched, no money spent.

1. Create a public GitHub repo (owner: the make.fun account's GitHub login
   `Xiaodi521-cmyk`, or add `.makefun/owner.json` with the account wallet),
   commit this tree, push.
2. Bundle the AI transcripts with the kit CLI from the session that built it:
   `node cli/makefun.mjs bundle --repo <repo> …` (the kit is in
   `/tmp/makefun-kit/` on the build machine; re-download with
   `curl -sSL "https://make.fun/c/best-space-exploration-game-20261204-1200/kit" | tar xz`).
   The `transcripts/` folder here is a hand-written build record, not a
   harness session export — the real bundle must come from the harness logs.
3. Run the kit's `check`, then `submit` before the deadline
   **2026-12-07 12:00 UTC (20:00 CST)**. Last submission before the deadline
   is the final entry.
