// Zero-dependency Web Audio API synthesizer for New Year Can Roll
class FestiveAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.chargeOsc = null;
    this.chargeGain = null;
    this.rollNoise = null;
    this.rollFilter = null;
    this.rollGain = null;
  }

  ensure() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setMuted(mute) {
    this.muted = mute;
    if (mute) {
      this.stopCharge();
      this.stopRoll();
    }
  }

  startCharge() {
    const ctx = this.ensure();
    if (!ctx) return;
    this.stopCharge();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(160, ctx.currentTime);
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.06, ctx.currentTime + 0.08);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    this.chargeOsc = osc;
    this.chargeGain = gain;
  }

  updateCharge(power) {
    if (!this.ctx || !this.chargeOsc || !this.chargeGain || this.muted) return;
    const now = this.ctx.currentTime;
    this.chargeOsc.frequency.setTargetAtTime(150 + power * 360, now, 0.04);
    this.chargeGain.gain.setTargetAtTime(0.025 + power * 0.065, now, 0.04);
  }

  stopCharge() {
    if (this.chargeOsc) {
      try {
        const now = this.ctx ? this.ctx.currentTime : 0;
        if (this.chargeGain && this.ctx) {
          this.chargeGain.gain.cancelScheduledValues(now);
          this.chargeGain.gain.setTargetAtTime(0.0001, now, 0.02);
        }
        this.chargeOsc.stop(now + 0.06);
      } catch (_) {}
      this.chargeOsc = null;
      this.chargeGain = null;
    }
  }

  playLaunch(power) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Warm wooden table push thump
    const thump = ctx.createOscillator();
    const thumpGain = ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(155 + power * 60, now);
    thump.frequency.exponentialRampToValueAtTime(48, now + 0.16);
    thumpGain.gain.setValueAtTime(0.28 + power * 0.12, now);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    thump.connect(thumpGain);
    thumpGain.connect(ctx.destination);
    thump.start(now);
    thump.stop(now + 0.22);

    // Metallic can flick ring
    const ping = ctx.createOscillator();
    const pingGain = ctx.createGain();
    ping.type = 'triangle';
    ping.frequency.setValueAtTime(880 + power * 240, now);
    ping.frequency.exponentialRampToValueAtTime(520, now + 0.09);
    pingGain.gain.setValueAtTime(0.08, now);
    pingGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    ping.connect(pingGain);
    pingGain.connect(ctx.destination);
    ping.start(now);
    ping.stop(now + 0.11);

    this.startRoll();
  }

  startRoll() {
    const ctx = this.ensure();
    if (!ctx) return;
    this.stopRoll();
    const bufferSize = ctx.sampleRate * 1.5;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.6;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 320;
    filter.Q.value = 1.6;

    const gain = ctx.createGain();
    gain.gain.value = 0.001;

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start();

    this.rollNoise = noise;
    this.rollFilter = filter;
    this.rollGain = gain;
  }

  updateRoll(speedRatio) {
    if (!this.ctx || !this.rollFilter || !this.rollGain || this.muted) return;
    const now = this.ctx.currentTime;
    const r = Math.max(0, Math.min(1, speedRatio));
    this.rollFilter.frequency.setTargetAtTime(160 + r * 720, now, 0.05);
    this.rollGain.gain.setTargetAtTime(r * 0.065, now, 0.05);
  }

  stopRoll() {
    if (this.rollNoise) {
      try {
        const now = this.ctx ? this.ctx.currentTime : 0;
        if (this.rollGain && this.ctx) {
          this.rollGain.gain.setTargetAtTime(0.0001, now, 0.04);
        }
        this.rollNoise.stop(now + 0.08);
      } catch (_) {}
      this.rollNoise = null;
      this.rollFilter = null;
      this.rollGain = null;
    }
  }

  playTick(isSlowMo = false) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const baseFreq = isSlowMo ? 660 : 520 + (Math.random() * 60 - 30);
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.55, now + 0.045);
    gain.gain.setValueAtTime(isSlowMo ? 0.14 : 0.085, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  playBounce() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.14);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  playWin() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Warm festive gong hit
    const gong = ctx.createOscillator();
    const gongGain = ctx.createGain();
    gong.type = 'sawtooth';
    gong.frequency.setValueAtTime(130.8, now);
    gong.frequency.exponentialRampToValueAtTime(123.5, now + 1.1);
    const gongFilter = ctx.createBiquadFilter();
    gongFilter.type = 'lowpass';
    gongFilter.frequency.setValueAtTime(900, now);
    gongFilter.frequency.exponentialRampToValueAtTime(260, now + 1.0);
    gongGain.gain.setValueAtTime(0.14, now);
    gongGain.gain.exponentialRampToValueAtTime(0.001, now + 1.15);
    gong.connect(gongFilter);
    gongFilter.connect(gongGain);
    gongGain.connect(ctx.destination);
    gong.start(now);
    gong.stop(now + 1.2);

    // Bright Chinese pentatonic celebratory arpeggio (C5 D5 E5 G5 A5 C6)
    const notes = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
    notes.forEach((freq, i) => {
      const t = now + i * 0.065;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.12, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.48);
    });
  }
}

window.FestiveAudio = FestiveAudio;
