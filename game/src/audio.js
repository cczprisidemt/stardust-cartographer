// audio.js — tiny WebAudio synth for 《星尘绘图师》. No audio files: every
// sound is an oscillator blip shaped by an envelope. The context is created
// lazily on the first user gesture, as browsers require, and M toggles mute.

let ctx = null;
let muted = false;

export function isMuted() {
  return muted;
}

export function toggleMute() {
  muted = !muted;
  return muted;
}

/** Call from any click or key handler so the context may start. */
export function unlockAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) ctx = new AC();
  } catch {
    ctx = null;
  }
}

function blip(freq, delay, duration, type = 'sine', gainPeak = 0.08) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(gainPeak, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.05);
}

export const sfx = {
  click() {
    blip(660, 0, 0.07, 'triangle', 0.05);
  },
  travel() {
    blip(220, 0, 0.35, 'sawtooth', 0.03);
    blip(440, 0.08, 0.3, 'sine', 0.05);
    blip(880, 0.18, 0.25, 'sine', 0.04);
  },
  scan() {
    blip(1200, 0, 0.09, 'sine', 0.05);
    blip(1500, 0.09, 0.09, 'sine', 0.05);
    blip(1800, 0.18, 0.12, 'sine', 0.05);
  },
  discover() {
    blip(523, 0, 0.14, 'triangle', 0.06);
    blip(659, 0.1, 0.14, 'triangle', 0.06);
    blip(784, 0.2, 0.22, 'triangle', 0.07);
  },
  shard() {
    blip(392, 0, 0.16, 'triangle', 0.07);
    blip(523, 0.12, 0.16, 'triangle', 0.07);
    blip(659, 0.24, 0.16, 'triangle', 0.07);
    blip(1046, 0.36, 0.4, 'triangle', 0.08);
  },
  error() {
    blip(160, 0, 0.18, 'square', 0.05);
  },
  scoop() {
    blip(300, 0, 0.2, 'sine', 0.05);
    blip(380, 0.1, 0.25, 'sine', 0.05);
    blip(520, 0.22, 0.3, 'sine', 0.045);
  },
  repair() {
    blip(880, 0, 0.06, 'square', 0.03);
    blip(880, 0.14, 0.06, 'square', 0.03);
    blip(1174, 0.28, 0.16, 'triangle', 0.05);
  },
  win() {
    [523, 659, 784, 1046, 784, 1046].forEach((f, i) => blip(f, i * 0.13, 0.3, 'triangle', 0.07));
  },
};
