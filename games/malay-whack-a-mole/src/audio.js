// Playful Web Audio synthesizer (no speech/TTS)

let ctx = null;
let muted = false;
let noiseBuffer = null;

function ensureCtx() {
  if (muted) return null;
  if (!ctx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    ctx = new AudioCtx();
  }
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  return ctx;
}

function getNoiseBuffer(c) {
  if (noiseBuffer && noiseBuffer.sampleRate === c.sampleRate) return noiseBuffer;
  const len = Math.floor(c.sampleRate * 0.25);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  noiseBuffer = buf;
  return buf;
}

export function setMuted(val) {
  muted = Boolean(val);
}

export function isMuted() {
  return muted;
}

export function unlockAudio() {
  ensureCtx();
}

function tone(freqStart, freqEnd, duration, type = 'triangle', gainPeak = 0.16, delay = 0, attack = 0.008) {
  const c = ensureCtx();
  if (!c) return;
  const now = c.currentTime + delay;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, now);
  if (freqEnd !== freqStart) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
  }
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainPeak, now + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(c.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

function noiseBurst(duration, filterType, freqStart, freqEnd, gainPeak, q = 1.6, delay = 0) {
  const c = ensureCtx();
  if (!c) return;
  const now = c.currentTime + delay;
  const src = c.createBufferSource();
  src.buffer = getNoiseBuffer(c);

  const filter = c.createBiquadFilter();
  filter.type = filterType;
  filter.Q.setValueAtTime(q, now);
  filter.frequency.setValueAtTime(freqStart, now);
  if (freqEnd !== freqStart) {
    filter.frequency.exponentialRampToValueAtTime(Math.max(80, freqEnd), now + duration);
  }

  const gain = c.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainPeak, now + 0.003);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(c.destination);
  src.start(now);
  src.stop(now + duration + 0.015);
}

// Punchy wooden arcade mallet impact ("THWACK!")
function playMalletImpact(strength = 1) {
  const j = 0.94 + Math.random() * 0.12;
  // Crisp slap transient
  noiseBurst(0.055, 'bandpass', 1850 * j, 760 * j, 0.28 * strength, 1.4, 0);
  // Deep satisfying wooden thump
  tone(250 * j, 62 * j, 0.105, 'sine', 0.34 * strength, 0, 0.003);
  // Hollow cartoon mallet knock
  tone(420 * j, 185 * j, 0.06, 'triangle', 0.22 * strength, 0, 0.003);
}

export function playButton() {
  tone(520, 680, 0.08, 'sine', 0.13, 0, 0.006);
}

export function playPop() {
  const jitter = 0.92 + Math.random() * 0.16;
  tone(260 * jitter, 460 * jitter, 0.09, 'sine', 0.06, 0, 0.008);
}

export function playLetterCorrect(combo = 1) {
  const boost = Math.min(combo - 1, 10) * 30;
  playMalletImpact(1.05);
  // Crisp bright ding + harmonic sparkle
  tone(560 + boost, 760 + boost, 0.13, 'triangle', 0.19, 0.018, 0.004);
  tone(1120 + boost * 1.4, 1520 + boost * 1.4, 0.15, 'sine', 0.11, 0.03, 0.004);
  if (combo >= 3) {
    tone(1480 + boost * 1.2, 1760 + boost * 1.2, 0.14, 'sine', 0.09, 0.075, 0.004);
  }
}

export function playWordComplete(combo = 1) {
  const boost = Math.min(combo - 1, 8) * 26;
  playMalletImpact(1.25);
  // Celebratory arcade major fanfare + bell sparkle
  tone(523 + boost, 523 + boost, 0.11, 'triangle', 0.19, 0.02, 0.004);
  tone(659 + boost, 659 + boost, 0.12, 'triangle', 0.19, 0.075, 0.004);
  tone(784 + boost, 784 + boost, 0.15, 'triangle', 0.2, 0.13, 0.004);
  tone(1046 + boost, 1080 + boost, 0.3, 'sine', 0.22, 0.19, 0.005);
  tone(1568 + boost, 1620 + boost, 0.24, 'sine', 0.12, 0.22, 0.006);
}

export function playBonkWrong() {
  const j = 0.96 + Math.random() * 0.08;
  // Heavy dull bonk + cartoon descending wobble
  noiseBurst(0.075, 'lowpass', 950 * j, 320 * j, 0.22, 1.2, 0);
  tone(190 * j, 70 * j, 0.14, 'sawtooth', 0.12, 0, 0.004);
  tone(320 * j, 240 * j, 0.18, 'triangle', 0.17, 0.04, 0.006);
  tone(220 * j, 130 * j, 0.3, 'triangle', 0.18, 0.17, 0.008);
}

export function playStartFanfare() {
  tone(523, 523, 0.12, 'triangle', 0.15, 0);
  tone(659, 659, 0.12, 'triangle', 0.15, 0.09);
  tone(784, 784, 0.18, 'triangle', 0.16, 0.18);
  tone(1046, 1046, 0.28, 'sine', 0.17, 0.27);
}

export function playGameOver() {
  tone(659, 659, 0.16, 'triangle', 0.14, 0);
  tone(587, 587, 0.16, 'triangle', 0.14, 0.14);
  tone(523, 523, 0.36, 'sine', 0.16, 0.28);
}
