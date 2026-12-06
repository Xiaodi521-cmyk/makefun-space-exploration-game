// STARFALL sound: tiny WebAudio synth, no audio files, no network.
// Everything is an oscillator blip; created lazily on the first user gesture.

let ctx = null;
let master = null;
let muted = false;

function ensure() {
  if (ctx) return true;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.16;
    master.connect(ctx.destination);
    return true;
  } catch {
    return false;
  }
}

export function unlockAudio() {
  if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {});
}

export function isMuted() {
  return muted;
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.16;
  return muted;
}

function tone(freq, dur, type = 'sine', slideTo = null, delay = 0) {
  if (muted || !ensure()) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  gain.gain.setValueAtTime(0.9, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(gain);
  gain.connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

export const sfx = {
  click() { tone(660, 0.07, 'triangle'); },
  pickup() { tone(880, 0.12, 'sine', 1320); },
  surveyed() { tone(523, 0.14, 'sine'); tone(659, 0.14, 'sine', null, 0.1); tone(784, 0.22, 'sine', null, 0.2); },
  docked() { tone(392, 0.16, 'triangle'); tone(523, 0.24, 'triangle', null, 0.12); },
  salvage() { tone(440, 0.1, 'square'); tone(587, 0.16, 'square', null, 0.09); },
  damage() { tone(140, 0.25, 'sawtooth', 60); },
  win() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.3, 'triangle', null, i * 0.13)); },
  lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.32, 'sawtooth', null, i * 0.16)); },
};
