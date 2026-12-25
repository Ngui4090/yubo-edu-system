/**
 * 《墨刃切字道场》多层物理拟音与国风五声音阶 Web Audio 引擎
 * 支持刀刃破空、五声连击、倒数鼓点、金币叮当、雷霆清屏、护盾格挡、商城购买与后台静音保护
 */
(function () {
  const PENTATONIC = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98];

  class DojoAudio {
    constructor() {
      this.ctx = null;
      this.muted = localStorage.getItem('hsd_muted') === '1';
      this.masterGain = null;
      this.noiseBuffer = null;
      this.lastPlay = {};
      document.addEventListener('visibilitychange', () => {
        if (!this.ctx) return;
        if (document.hidden) this.ctx.suspend().catch(() => {});
        else if (!this.muted) this.ctx.resume().catch(() => {});
      });
    }

    unlock() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : 0.72;
        this.masterGain.connect(this.ctx.destination);
        const sr = this.ctx.sampleRate;
        const len = Math.floor(sr * 1.2);
        const buf = this.ctx.createBuffer(1, len, sr);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        this.noiseBuffer = buf;
      }
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    }

    setMuted(val) {
      this.muted = !!val;
      localStorage.setItem('hsd_muted', this.muted ? '1' : '0');
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.72, this.ctx.currentTime, 0.02);
      }
    }

    _canPlay(key, minGapMs = 35) {
      if (this.muted) return false;
      this.unlock();
      if (!this.ctx) return false;
      const now = performance.now();
      if (this.lastPlay[key] && now - this.lastPlay[key] < minGapMs) return false;
      this.lastPlay[key] = now;
      return true;
    }

    playWhoosh(speed = 1) {
      if (!this._canPlay('whoosh', 95)) return;
      const t = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      const base = 650 + Math.min(speed, 2.2) * 320 + (Math.random() - 0.5) * 120;
      filter.frequency.setValueAtTime(base * 1.5, t);
      filter.frequency.exponentialRampToValueAtTime(base * 0.45, t + 0.14);
      filter.Q.value = 2.4;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.24, t + 0.028);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
      src.connect(filter); filter.connect(gain); gain.connect(this.masterGain);
      src.start(t); src.stop(t + 0.16);
    }

    playSliceCorrect(combo = 1) {
      if (!this._canPlay('slice_ok', 28)) return;
      const t = this.ctx.currentTime;
      const nSrc = this.ctx.createBufferSource();
      nSrc.buffer = this.noiseBuffer;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass'; hp.frequency.setValueAtTime(1800, t);
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.32, t);
      nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      nSrc.connect(hp); hp.connect(nGain); nGain.connect(this.masterGain);
      nSrc.start(t); nSrc.stop(t + 0.1);

      const idx = Math.min(Math.max(0, combo - 1), PENTATONIC.length - 1);
      const freq = PENTATONIC[idx] * (0.99 + Math.random() * 0.02);
      this._pluck(freq, t, 0.34, 0.36);
      if (combo >= 3) this._pluck(freq * 1.5, t + 0.035, 0.22, 0.28);
    }

    playMultiSlash(count = 2) {
      if (!this._canPlay('multi', 60)) return;
      const t = this.ctx.currentTime;
      const notes = count >= 3 ? [523.25, 659.25, 783.99, 1046.5] : [659.25, 880.0, 1046.5];
      notes.forEach((f, i) => this._pluck(f, t + i * 0.042, 0.3, 0.45));
    }

    playSliceWrong() {
      if (!this._canPlay('slice_bad', 55)) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(240, t);
      osc.frequency.exponentialRampToValueAtTime(105, t + 0.22);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.45, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(gain); gain.connect(this.masterGain);
      osc.start(t); osc.stop(t + 0.25);
    }

    playBomb() {
      if (!this._canPlay('bomb', 120)) return;
      const t = this.ctx.currentTime;
      const sub = this.ctx.createOscillator();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(135, t);
      sub.frequency.exponentialRampToValueAtTime(28, t + 0.48);
      const sGain = this.ctx.createGain();
      sGain.gain.setValueAtTime(0.7, t);
      sGain.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
      sub.connect(sGain); sGain.connect(this.masterGain);
      sub.start(t); sub.stop(t + 0.52);

      const nSrc = this.ctx.createBufferSource();
      nSrc.buffer = this.noiseBuffer;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(950, t);
      lp.frequency.exponentialRampToValueAtTime(120, t + 0.52);
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.55, t);
      nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.54);
      nSrc.connect(lp); lp.connect(nGain); nGain.connect(this.masterGain);
      nSrc.start(t); nSrc.stop(t + 0.55);
    }

    playFever() {
      if (!this._canPlay('fever', 150)) return;
      const t = this.ctx.currentTime;
      [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98].forEach((f, i) => this._pluck(f, t + i * 0.055, 0.34, 0.55));
    }

    playFrost() {
      if (!this._canPlay('frost', 150)) return;
      const t = this.ctx.currentTime;
      [1318.51, 1567.98, 2093.0, 1760.0].forEach((f, i) => {
        const osc = this.ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, t + i * 0.06);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, t + i * 0.06);
        g.gain.linearRampToValueAtTime(0.24, t + i * 0.06 + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.06 + 0.45);
        osc.connect(g); g.connect(this.masterGain);
        osc.start(t + i * 0.06); osc.stop(t + i * 0.06 + 0.48);
      });
    }

    playThunder() {
      if (!this._canPlay('thunder', 150)) return;
      const t = this.ctx.currentTime;
      const nSrc = this.ctx.createBufferSource();
      nSrc.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2200, t);
      bp.frequency.exponentialRampToValueAtTime(220, t + 0.42);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.55, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
      nSrc.connect(bp); bp.connect(g); g.connect(this.masterGain);
      nSrc.start(t); nSrc.stop(t + 0.48);
      this._pluck(1046.5, t, 0.35, 0.45);
      this._pluck(1567.98, t + 0.05, 0.3, 0.42);
    }

    playShieldBlock() {
      if (!this._canPlay('shield', 80)) return;
      const t = this.ctx.currentTime;
      this._pluck(880, t, 0.35, 0.32);
      this._pluck(1318.51, t + 0.04, 0.28, 0.36);
    }

    playCoin() {
      if (!this._canPlay('coin', 50)) return;
      const t = this.ctx.currentTime;
      [1318.51, 1760.0].forEach((f, i) => {
        const osc = this.ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, t + i * 0.055);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.24, t + i * 0.055);
        g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.055 + 0.22);
        osc.connect(g); g.connect(this.masterGain);
        osc.start(t + i * 0.055); osc.stop(t + i * 0.055 + 0.24);
      });
    }

    playCountdown(isGo = false) {
      if (!this._canPlay('cd', 120)) return;
      const t = this.ctx.currentTime;
      if (isGo) {
        [659.25, 880, 1046.5].forEach((f, i) => this._pluck(f, t + i * 0.04, 0.34, 0.35));
      } else {
        const osc = this.ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(195, t);
        osc.frequency.exponentialRampToValueAtTime(82, t + 0.16);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.45, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
        osc.connect(g); g.connect(this.masterGain);
        osc.start(t); osc.stop(t + 0.2);
        this._pluck(659.25, t, 0.22, 0.16);
      }
    }

    playToss() {
      if (!this._canPlay('toss', 140)) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(210 + Math.random() * 45, t);
      osc.frequency.exponentialRampToValueAtTime(420 + Math.random() * 60, t + 0.11);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.09, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      osc.connect(g); g.connect(this.masterGain);
      osc.start(t); osc.stop(t + 0.13);
    }

    playClick() {
      if (!this._canPlay('ui_click', 40)) return;
      this._pluck(783.99, this.ctx.currentTime, 0.22, 0.14);
    }

    playBuy() {
      if (!this._canPlay('buy', 80)) return;
      const t = this.ctx.currentTime;
      [659.25, 783.99, 1046.5, 1318.51].forEach((f, i) => this._pluck(f, t + i * 0.055, 0.28, 0.35));
    }

    playScrollSwitch() {
      if (!this._canPlay('scroll', 120)) return;
      const t = this.ctx.currentTime;
      this._pluck(659.25, t, 0.24, 0.24);
      this._pluck(880.0, t + 0.07, 0.26, 0.28);
    }

    playTick(urgent = false) {
      if (!this._canPlay('tick', 250)) return;
      this._pluck(urgent ? 1046.5 : 880.0, this.ctx.currentTime, 0.18, 0.1);
    }

    playFinish(highScore = false) {
      if (!this._canPlay('finish', 200)) return;
      const t = this.ctx.currentTime;
      const seq = highScore
        ? [523.25, 659.25, 783.99, 1046.5, 1318.51]
        : [523.25, 587.33, 659.25, 783.99];
      seq.forEach((f, i) => this._pluck(f, t + i * 0.095, 0.3, 0.55));
    }

    _pluck(freq, startTime, vol, dur) {
      const osc = this.ctx.createOscillator();
      const oscHarm = this.ctx.createOscillator();
      osc.type = 'triangle';
      oscHarm.type = 'sine';
      osc.frequency.setValueAtTime(freq, startTime);
      oscHarm.frequency.setValueAtTime(freq * 2, startTime);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, startTime);
      g.gain.linearRampToValueAtTime(vol, startTime + 0.008);
      g.gain.exponentialRampToValueAtTime(0.001, startTime + dur);

      const gh = this.ctx.createGain();
      gh.gain.setValueAtTime(0.001, startTime);
      gh.gain.linearRampToValueAtTime(vol * 0.32, startTime + 0.006);
      gh.gain.exponentialRampToValueAtTime(0.001, startTime + dur * 0.55);

      osc.connect(g); oscHarm.connect(gh);
      g.connect(this.masterGain); gh.connect(this.masterGain);
      osc.start(startTime); oscHarm.start(startTime);
      osc.stop(startTime + dur + 0.02); oscHarm.stop(startTime + dur * 0.6 + 0.02);
    }
  }

  window.dojoAudio = new DojoAudio();
})();
