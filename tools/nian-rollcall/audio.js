// Web Audio API festive sound synthesizer (no external files required)
(function () {
  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.muted = localStorage.getItem('nian_rollcall_muted') === '1';
      this.noiseBuffer = null;
    }

    ensure() {
      if (this.muted) return null;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      if (!this.noiseBuffer && this.ctx) {
        const length = this.ctx.sampleRate * 0.6;
        const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < length; i++) {
          data[i] = Math.random() * 2 - 1;
        }
        this.noiseBuffer = buffer;
      }
      return this.ctx;
    }

    toggleMute() {
      this.muted = !this.muted;
      localStorage.setItem('nian_rollcall_muted', this.muted ? '1' : '0');
      if (!this.muted) this.click();
      return this.muted;
    }

    click() {
      const ctx = this.ensure();
      if (!ctx) return;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(640, t);
      osc.frequency.exponentialRampToValueAtTime(320, t + 0.055);
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.065);
    }

    drumBeat(pitch = 120, volume = 0.22, duration = 0.16) {
      const ctx = this.ensure();
      if (!ctx) return;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(pitch * 1.4, t);
      osc.frequency.exponentialRampToValueAtTime(pitch * 0.45, t + duration);
      gain.gain.setValueAtTime(volume, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + duration + 0.04);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + duration + 0.05);
    }

    startChase() {
      const ctx = this.ensure();
      if (!ctx) return;
      const t = ctx.currentTime;
      // Festive gong + double drum cue
      this.drumBeat(135, 0.28, 0.22);
      setTimeout(() => this.drumBeat(155, 0.22, 0.18), 110);

      [261.63, 392.0, 523.25].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = idx === 0 ? 'sawtooth' : 'triangle';
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1400, t);
        osc.frequency.setValueAtTime(freq, t);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.992, t + 0.48);
        gain.gain.setValueAtTime(0.065, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
        osc.connect(filter).connect(gain).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.52);
      });
    }

    footstep(fast = false) {
      const ctx = this.ensure();
      if (!ctx || !this.noiseBuffer) return;
      const t = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(fast ? 920 : 640, t);
      filter.Q.setValueAtTime(2.6, t);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(fast ? 0.055 : 0.032, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
      src.connect(filter).connect(gain).connect(ctx.destination);
      src.start(t);
      src.stop(t + 0.05);
    }

    dashRoar() {
      const ctx = this.ensure();
      if (!ctx) return;
      const t = ctx.currentTime;
      // Whoosh sweep
      if (this.noiseBuffer) {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(320, t);
        filter.frequency.exponentialRampToValueAtTime(2100, t + 0.18);
        filter.frequency.exponentialRampToValueAtTime(520, t + 0.36);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.02, t);
        gain.gain.linearRampToValueAtTime(0.18, t + 0.12);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
        src.connect(filter).connect(gain).connect(ctx.destination);
        src.start(t);
        src.stop(t + 0.4);
      }
      // Playful cartoon Nian roar growl
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(680, t);
      osc.frequency.setValueAtTime(165, t);
      osc.frequency.linearRampToValueAtTime(220, t + 0.1);
      osc.frequency.exponentialRampToValueAtTime(98, t + 0.32);
      gain.gain.setValueAtTime(0.09, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      osc.connect(lp).connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.36);
    }

    catchFanfare() {
      const ctx = this.ensure();
      if (!ctx) return;
      const t = ctx.currentTime;
      // Impact thud
      this.drumBeat(110, 0.34, 0.28);

      // Pentatonic Chinese festive chime arpeggio (C D E G A C)
      const notes = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
      notes.forEach((freq, i) => {
        const start = t + i * 0.065;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.14, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.46);
        osc.connect(gain).connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.48);
      });

      // Tiny firecracker pops
      if (this.noiseBuffer) {
        [0.08, 0.19, 0.28, 0.41].forEach((offset) => {
          const st = t + offset;
          const src = ctx.createBufferSource();
          src.buffer = this.noiseBuffer;
          const hp = ctx.createBiquadFilter();
          hp.type = 'highpass';
          hp.frequency.setValueAtTime(1600, st);
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.075, st);
          g.gain.exponentialRampToValueAtTime(0.001, st + 0.055);
          src.connect(hp).connect(g).connect(ctx.destination);
          src.start(st);
          src.stop(st + 0.06);
        });
      }
    }
  }

  window.SoundEngine = new SoundEngine();
})();
