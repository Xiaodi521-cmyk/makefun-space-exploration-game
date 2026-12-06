// STARFALL rendering: space, worlds, ship, HUD, log, minimap and screens.
// Draws the world state onto a 1280x720 canvas. No game logic lives here.

import { WORLD, STATION, NEBULAE, PLANETS } from './config.js';
import { objectiveText, nextTarget } from './world.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSE = 'pause';
export const SCREEN_WIN = 'win';
export const SCREEN_LOSE = 'lose';

const TAU = Math.PI * 2;

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function bar(ctx, x, y, w, h, frac, color, label, text) {
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  roundRect(ctx, x, y, w, h, 4);
  ctx.fill();
  ctx.fillStyle = color;
  roundRect(ctx, x + 1, y + 1, Math.max(0, (w - 2) * clamp(frac, 0, 1)), h - 2, 3);
  ctx.fill();
  ctx.fillStyle = '#dfe9f5';
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 6, y + h / 2);
  ctx.textAlign = 'right';
  ctx.fillText(text, x + w - 6, y + h / 2);
}

function drawPlanet(ctx, p, time) {
  // Atmosphere glow.
  const glow = ctx.createRadialGradient(p.x, p.y, p.r * 0.7, p.x, p.y, p.r * 1.45);
  glow.addColorStop(0, p.color + '44');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(p.x, p.y, p.r * 1.45, 0, TAU);
  ctx.fill();
  // Body.
  const g = ctx.createRadialGradient(p.x - p.r * 0.35, p.y - p.r * 0.4, p.r * 0.1, p.x, p.y, p.r);
  g.addColorStop(0, p.color);
  g.addColorStop(1, p.dark);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(p.x, p.y, p.r, 0, TAU);
  ctx.fill();
  // Craters / surface marks.
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  for (const c of p.craters) {
    ctx.beginPath();
    ctx.arc(p.x + Math.cos(c.a) * c.d, p.y + Math.sin(c.a) * c.d, c.r, 0, TAU);
    ctx.fill();
  }
  // Ring.
  if (p.ring) {
    ctx.strokeStyle = p.color + '88';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, p.r * 1.55, p.r * 0.42, -0.35, 0, TAU);
    ctx.stroke();
  }
  // Surveyed marker.
  if (p.surveyed) {
    ctx.strokeStyle = '#7dffb0';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r + 16, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // Label.
  ctx.fillStyle = '#eaf2fb';
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText(p.name, p.x, p.y - p.r - 24);
  ctx.fillStyle = p.surveyed ? '#7dffb0' : '#9fb4cc';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText(p.surveyed ? '✓ SURVEYED' : p.kind.toUpperCase(), p.x, p.y - p.r - 8);
}

function drawStation(ctx, time) {
  const { x, y, r } = STATION;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(time * 0.15);
  ctx.fillStyle = '#c8d4e2';
  ctx.fillRect(-r, -7, r * 2, 14);
  ctx.fillStyle = '#5d7ea6';
  ctx.fillRect(-r * 0.55, -16, r * 1.1, 32);
  ctx.restore();
  ctx.fillStyle = '#e8eef6';
  ctx.beginPath();
  ctx.arc(x, y, 20, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#2b6cb0';
  ctx.beginPath();
  ctx.arc(x, y, 12, 0, TAU);
  ctx.fill();
  const pulse = 0.5 + 0.5 * Math.sin(time * 2.4);
  ctx.strokeStyle = `rgba(127, 212, 255, ${0.35 + 0.4 * pulse})`;
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 8]);
  ctx.beginPath();
  ctx.arc(x, y, r + 26, 0, TAU);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#eaf2fb';
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText(STATION.name, x, y - r - 34);
  ctx.fillStyle = '#9fb4cc';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('DOCK: press E nearby — refuel · repair · sell ore', x, y - r - 18);
}

function drawShip(ctx, state) {
  const s = state.ship;
  ctx.save();
  ctx.translate(s.x, s.y);
  if (state.time < s.invulnUntil && Math.floor(state.time * 12) % 2 === 0) ctx.globalAlpha = 0.35;
  // Engine flame.
  if (s.thrusting && !s.docked) {
    const len = s.boosting ? 30 : 20;
    const flame = ctx.createLinearGradient(-14, 0, -14 - len, 0);
    flame.addColorStop(0, '#ffd76a');
    flame.addColorStop(1, 'rgba(255, 120, 60, 0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(-12, -6);
    ctx.lineTo(-14 - len, 0);
    ctx.lineTo(-12, 6);
    ctx.closePath();
    ctx.fill();
  }
  ctx.rotate(s.angle);
  // Hull.
  ctx.fillStyle = '#e8eef6';
  ctx.beginPath();
  ctx.moveTo(20, 0);
  ctx.lineTo(-12, -11);
  ctx.lineTo(-6, 0);
  ctx.lineTo(-12, 11);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#2b6cb0';
  ctx.beginPath();
  ctx.arc(6, 0, 4.5, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = '#9fb4cc';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(20, 0);
  ctx.lineTo(-12, -11);
  ctx.lineTo(-6, 0);
  ctx.lineTo(-12, 11);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
  // Docked badge.
  if (s.docked) {
    ctx.fillStyle = '#7dffb0';
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('DOCKED', s.x, s.y - 30);
  }
}

/** Camera: follow the ship, clamped to the world. */
export function cameraFor(state) {
  const s = state.ship;
  return {
    x: clamp(s.x - VIEW_W / 2, 0, WORLD.width - VIEW_W),
    y: clamp(s.y - VIEW_H / 2, 0, WORLD.height - VIEW_H),
  };
}

function drawMinimap(ctx, state, cam) {
  const mw = 210;
  const mh = 160;
  const x = VIEW_W - mw - 14;
  const y = 14;
  const sx = mw / WORLD.width;
  const sy = mh / WORLD.height;
  ctx.fillStyle = 'rgba(6, 12, 24, 0.72)';
  roundRect(ctx, x, y, mw, mh, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(159, 180, 204, 0.5)';
  ctx.lineWidth = 1;
  ctx.stroke();
  // Viewport rectangle.
  ctx.strokeStyle = 'rgba(223, 233, 245, 0.65)';
  ctx.strokeRect(x + cam.x * sx, y + cam.y * sy, VIEW_W * sx, VIEW_H * sy);
  for (const p of state.planets) {
    ctx.fillStyle = p.surveyed ? '#7dffb0' : p.color;
    ctx.beginPath();
    ctx.arc(x + p.x * sx, y + p.y * sy, p.surveyed ? 4 : 5, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = '#7fd4ff';
  ctx.fillRect(x + STATION.x * sx - 3, y + STATION.y * sy - 3, 6, 6);
  for (const r of state.relics) {
    if (r.taken) continue;
    ctx.fillStyle = '#c9a7ff';
    ctx.beginPath();
    ctx.arc(x + r.x * sx, y + r.y * sy, 2.5, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(x + state.ship.x * sx, y + state.ship.y * sy, 3.5, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#9fb4cc';
  ctx.font = '11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('KESTREL SYSTEM', x + 6, y + mh - 8);
}

function drawLog(ctx, state) {
  const x = 14;
  const w = 430;
  const entries = state.log.slice(-5);
  const h = 30 + entries.length * 17;
  const y = VIEW_H - h - 14;
  ctx.fillStyle = 'rgba(6, 12, 24, 0.66)';
  roundRect(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.fillStyle = '#7fd4ff';
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('EXPEDITION LOG', x + 10, y + 8);
  ctx.font = '12px system-ui, sans-serif';
  entries.forEach((e, i) => {
    ctx.fillStyle = i === entries.length - 1 ? '#eaf2fb' : '#aebfd4';
    const mins = Math.floor(e.t / 60);
    const secs = Math.floor(e.t % 60).toString().padStart(2, '0');
    ctx.fillText(`${mins}:${secs}  ${e.text}`, x + 10, y + 26 + i * 17, w - 20);
  });
}

function drawObjective(ctx, state) {
  const text = objectiveText(state);
  ctx.font = '600 14px system-ui, sans-serif';
  const w = ctx.measureText(text).width + 28;
  const x = (VIEW_W - w) / 2;
  ctx.fillStyle = 'rgba(6, 12, 24, 0.66)';
  roundRect(ctx, x, 14, w, 30, 15);
  ctx.fill();
  ctx.fillStyle = state.status === 'won' ? '#7dffb0' : '#ffd76a';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, VIEW_W / 2, 30);
}

function drawHud(ctx, state, muted) {
  const s = state.ship;
  bar(ctx, 14, 14, 230, 20, s.fuel / 100, s.fuel < 25 ? '#ff6a5e' : '#ffb347', 'FUEL', `${Math.round(s.fuel)}%`);
  bar(ctx, 14, 40, 230, 20, s.hull / 100, s.hull < 30 ? '#ff6a5e' : '#7dffb0', 'HULL', `${Math.round(s.hull)}%`);
  ctx.fillStyle = '#eaf2fb';
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(`◆ ORE ${state.oreCarried}    ◈ DATA ${state.dataCount}/7    ✦ RELICS ${state.relicsFound}/5`, 14, 70);
  ctx.fillText(`SCORE ${state.score}    CREDITS ${state.credits} cr`, 14, 90);
  if (s.fuel <= 0 && state.status === 'play') {
    ctx.fillStyle = '#ff6a5e';
    ctx.font = '700 14px system-ui, sans-serif';
    ctx.fillText(`⚠ ADRIFT — ${Math.max(0, 8 - (state.time - (state.adriftSince ?? state.time))).toFixed(0)}s to rescue`, 14, 112);
  }
  ctx.fillStyle = '#9fb4cc';
  ctx.font = '12px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('WASD / arrows thrust · Shift boost · Space brake · E scan / dock · click to fly · P pause · M sound ' + (muted ? '(muted)' : ''), VIEW_W - 14, VIEW_H - 16);
  // Compass arrow toward the next unsurveyed world.
  if (state.status === 'play') {
    const target = state.targetPlanet ?? nextTarget(state);
    if (target) {
      const cam = cameraFor(state);
      const sx = target.x - cam.x;
      const sy = target.y - cam.y;
      if (sx < 0 || sx > VIEW_W || sy < 0 || sy > VIEW_H) {
        const cx = clamp(sx, 90, VIEW_W - 90);
        const cy = clamp(sy, 90, VIEW_H - 90);
        const a = Math.atan2(sy - cy, sx - cx);
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(a);
        ctx.fillStyle = '#ffd76a';
        ctx.beginPath();
        ctx.moveTo(16, 0);
        ctx.lineTo(-10, -9);
        ctx.lineTo(-10, 9);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        ctx.fillStyle = '#ffd76a';
        ctx.font = '700 11px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(target.name, cx, cy + 24);
      }
    }
  }
}

function drawScanRing(ctx, state, cam) {
  const scan = state.scan;
  if (!scan) return;
  const p = scan.planet;
  const sx = p.x - cam.x;
  const sy = p.y - cam.y;
  ctx.strokeStyle = 'rgba(127, 212, 255, 0.35)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(sx, sy, p.r + 24, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = '#7fd4ff';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(sx, sy, p.r + 24, -Math.PI / 2, -Math.PI / 2 + scan.progress * TAU);
  ctx.stroke();
  ctx.fillStyle = '#eaf2fb';
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`SCANNING ${p.name}… ${Math.round(scan.progress * 100)}%`, sx, sy - p.r - 44);
}

function drawTargetMarker(ctx, state, cam) {
  if (!state.autopilot) return;
  const sx = state.autopilot.x - cam.x;
  const sy = state.autopilot.y - cam.y;
  if (sx < 0 || sx > VIEW_W || sy < 0 || sy > VIEW_H) return;
  ctx.strokeStyle = '#7fd4ff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(sx, sy, 14 + 3 * Math.sin(state.time * 4), 0, TAU);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(sx - 20, sy);
  ctx.lineTo(sx - 8, sy);
  ctx.moveTo(sx + 8, sy);
  ctx.lineTo(sx + 20, sy);
  ctx.moveTo(sx, sy - 20);
  ctx.lineTo(sx, sy - 8);
  ctx.moveTo(sx, sy + 8);
  ctx.lineTo(sx, sy + 20);
  ctx.stroke();
}

/** The playfield: everything in world space, then the HUD on top. */
export function drawGame(ctx, state, muted) {
  const cam = cameraFor(state);
  // Deep space.
  const bg = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  bg.addColorStop(0, '#04060f');
  bg.addColorStop(1, '#0a1226');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Parallax starfield.
  for (const st of state.stars) {
    const px = st.x - cam.x * 0.55;
    const py = st.y - cam.y * 0.55;
    const sx = ((px % WORLD.width) + WORLD.width) % WORLD.width - cam.x * 0.45;
    const sy = ((py % WORLD.height) + WORLD.height) % WORLD.height - cam.y * 0.45;
    if (sx < -4 || sx > VIEW_W + 4 || sy < -4 || sy > VIEW_H + 4) continue;
    ctx.globalAlpha = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(state.time * 1.5 + st.tw));
    ctx.fillStyle = '#dfe9f5';
    ctx.beginPath();
    ctx.arc(sx, sy, st.r, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  // Nebulae.
  for (const n of NEBULAE) {
    const g = ctx.createRadialGradient(n.x, n.y, 10, n.x, n.y, Math.max(n.rx, n.ry));
    g.addColorStop(0, n.color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(n.x, n.y, n.rx, n.ry, 0.3, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(223, 233, 245, 0.55)';
    ctx.font = 'italic 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(n.name, n.x, n.y - n.ry * 0.4);
  }
  // Derelict.
  const d = state.derelict;
  ctx.save();
  ctx.translate(d.x, d.y);
  ctx.rotate(0.5);
  ctx.fillStyle = d.salvaged ? '#5d6b7a' : '#8a97a8';
  ctx.fillRect(-34, -8, 68, 16);
  ctx.fillStyle = '#3a4552';
  ctx.fillRect(10, -14, 18, 28);
  ctx.restore();
  ctx.fillStyle = '#eaf2fb';
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(d.name + (d.salvaged ? ' (salvaged)' : ' — press E to salvage'), d.x, d.y - 30);
  // Planets.
  for (const p of state.planets) drawPlanet(ctx, p, state.time);
  // Station.
  drawStation(ctx, state.time);
  // Ore chunks.
  for (const o of state.ore) {
    if (o.taken) continue;
    const bob = Math.sin(state.time * 2 + o.phase) * 3;
    ctx.fillStyle = '#ffb347';
    ctx.save();
    ctx.translate(o.x, o.y + bob);
    ctx.rotate(state.time * 0.8 + o.phase);
    ctx.fillRect(-5, -5, 10, 10);
    ctx.restore();
  }
  // Relics.
  for (const r of state.relics) {
    if (r.taken) continue;
    const pulse = 0.6 + 0.4 * Math.sin(state.time * 3 + r.phase);
    ctx.fillStyle = `rgba(201, 167, 255, ${pulse})`;
    ctx.save();
    ctx.translate(r.x, r.y);
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-7, -7, 14, 14);
    ctx.restore();
    ctx.strokeStyle = `rgba(201, 167, 255, ${0.5 * pulse})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(r.x, r.y, 18 + 4 * pulse, 0, TAU);
    ctx.stroke();
  }
  // Asteroids.
  for (const a of state.asteroids) {
    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.rotate(a.rot);
    ctx.fillStyle = '#6b7280';
    ctx.beginPath();
    for (let i = 0; i < a.verts.length; i += 1) {
      const ang = (i / a.verts.length) * TAU;
      const rr = a.r * a.verts[i];
      if (i === 0) ctx.moveTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
      else ctx.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#3f4750';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }
  // Flashes and particles.
  for (const f of state.flashes) {
    ctx.fillStyle = f.color;
    ctx.beginPath();
    ctx.arc(f.x, f.y, f.r, 0, TAU);
    ctx.fill();
  }
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Ship (drawn last in world space).
  drawShip(ctx, state);
  ctx.restore();
  // Screen-space overlays.
  drawScanRing(ctx, state, cam);
  drawTargetMarker(ctx, state, cam);
  drawHud(ctx, state, muted);
  drawObjective(ctx, state);
  drawMinimap(ctx, state, cam);
  drawLog(ctx, state);
}

function overlay(ctx, title, lines, accent, button) {
  ctx.fillStyle = 'rgba(3, 6, 14, 0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = 'rgba(10, 18, 38, 0.92)';
  roundRect(ctx, VIEW_W / 2 - 330, VIEW_H / 2 - 210, 660, 420, 16);
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = accent;
  ctx.font = '800 34px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText(title, VIEW_W / 2, VIEW_H / 2 - 190);
  ctx.fillStyle = '#dfe9f5';
  ctx.font = '15px system-ui, sans-serif';
  lines.forEach((line, i) => {
    ctx.fillText(line, VIEW_W / 2, VIEW_H / 2 - 138 + i * 26);
  });
  if (button) {
    ctx.fillStyle = accent;
    roundRect(ctx, VIEW_W / 2 - 130, VIEW_H / 2 + 138, 260, 48, 10);
    ctx.fill();
    ctx.fillStyle = '#06101f';
    ctx.font = '800 17px system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(button, VIEW_W / 2, VIEW_H / 2 + 162);
  }
}

export function drawTitle(ctx, state) {
  drawGame(ctx, state, false);
  overlay(ctx, '★ STARFALL ★', [
    'The Kestrel Expedition — a voyage across the seven worlds',
    '',
    'Survey all 7 planets, gather relics and ore, and dock home',
    'at Meridian Gate. Mind your fuel: hydrogen worlds and the',
    'station are the only places to fill up. Asteroids hurt.',
    '',
    'WASD / arrows — thrust    Shift — boost    Space — brake',
    'E — scan / dock / salvage    Click — fly there    P — pause',
    'M — sound on/off    R — restart',
  ], '#7fd4ff', '▶  LAUNCH EXPEDITION');
}

export function drawPause(ctx, state, muted) {
  drawGame(ctx, state, muted);
  overlay(ctx, 'PAUSED', [
    'The Kestrel holds position among the stars.',
    '',
    'Press P or click Resume to keep flying.',
    `Score ${state.score} · Planets ${state.surveyedCount}/7 · Relics ${state.relicsFound}/5`,
  ], '#ffd76a', '▶  RESUME');
}

export function drawWin(ctx, state) {
  drawGame(ctx, state, false);
  overlay(ctx, 'EXPEDITION COMPLETE', [
    'All seven worlds surveyed. The Kestrel docks at Meridian Gate',
    'with full holds and a full log — a legend of the far dark.',
    '',
    `Final score ${state.score}   ·   Credits ${state.credits} cr`,
    `Planets ${state.surveyedCount}/7   ·   Relics ${state.relicsFound}/5   ·   Data ${state.dataCount}`,
    '',
    'Press R to fly the expedition again.',
  ], '#7dffb0', '↻  FLY AGAIN  (R)');
}

export function drawLose(ctx, state) {
  drawGame(ctx, state, false);
  overlay(ctx, 'MISSION LOST', [
    state.loseReason || 'The expedition ended among the stars.',
    '',
    `Score ${state.score}   ·   Planets surveyed ${state.surveyedCount}/7`,
    '',
    'The Kestrel can be rebuilt. Press R to try again.',
  ], '#ff6a5e', '↻  TRY AGAIN  (R)');
}

export { PLANETS };
