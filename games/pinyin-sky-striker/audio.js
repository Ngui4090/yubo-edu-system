/* ================================================================
 * 星际拼音战机 · Layered Arcade Web Audio Synthesizer (Zero External Files)
 * ================================================================ */
window.AudioSys = (() => {
  const MUTE_KEY = 'yubo_pinyin_sky_mute_v1';
  let ctx = null;
  let master = null;
  let muted = localStorage.getItem(MUTE_KEY) === '1';
  let noiseBuf = null;
  let lastShoot = 0;
  let lastHit = 0;
  let xpCombo = 0;
  let lastXpTime = 0;

  function unlock() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.65;
      master.connect(ctx.destination);
      // Pre-bake 0.5s white noise buffer for explosions & mechanical crunches
      const len = Math.floor(ctx.sampleRate * 0.5);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const ch = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function setMuted(m) {
    muted = !!m;
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
    if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : 0.65, ctx.currentTime, 0.03);
  }
  function isMuted() { return muted; }

  function playClick(pitch = 1) {
    if (muted) return;
    unlock(); if (!ctx) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(640 * pitch, t);
    o.frequency.exponentialRampToValueAtTime(960 * pitch, t + 0.045);
    g.gain.setValueAtTime(0.14, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + 0.06);
  }

  function playShoot(tier = 1) {
    if (muted) return;
    unlock(); if (!ctx) return;
    const now = performance.now();
    if (now - lastShoot < 58) return;
    lastShoot = now;
    const t = ctx.currentTime;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = tier >= 4 ? 'sawtooth' : 'triangle';
    const base = 760 + tier * 65 + (Math.random() - 0.5) * 60;
    o.frequency.setValueAtTime(base, t);
    o.frequency.exponentialRampToValueAtTime(190, t + 0.065);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(2400 + tier * 350, t);
    g.gain.setValueAtTime(0.085, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
    o.connect(f); f.connect(g); g.connect(master);
    o.start(t); o.stop(t + 0.075);
  }

  function playLaser() {
    if (muted) return;
    unlock(); if (!ctx) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(1180, t);
    o.frequency.exponentialRampToValueAtTime(340, t + 0.12);
    g.gain.setValueAtTime(0.09, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + 0.14);
  }

  function playHit(isCrit = false) {
    if (muted) return;
    unlock(); if (!ctx) return;
    const now = performance.now();
    if (now - lastHit < 36) return;
    lastHit = now;
    const t = ctx.currentTime;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'square';
    o.frequency.setValueAtTime(isCrit ? 1480 : 920 + Math.random() * 180, t);
    o.frequency.exponentialRampToValueAtTime(isCrit ? 480 : 280, t + 0.04);
    g.gain.setValueAtTime(isCrit ? 0.11 : 0.06, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + 0.05);
  }

  function playShieldPing() {
    if (muted) return;
    unlock(); if (!ctx) return;
    const now = performance.now();
    if (now - lastHit < 65) return;
    lastHit = now;
    const t = ctx.currentTime;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(1650, t);
    o.frequency.exponentialRampToValueAtTime(2100, t + 0.05);
    g.gain.setValueAtTime(0.075, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + 0.065);
  }

  function playExplode(size = 1) {
    if (muted) return;
    unlock(); if (!ctx || !noiseBuf) return;
    const t = ctx.currentTime;
    const dur = Math.min(0.48, 0.14 + size * 0.09);

    // Sub-bass punch
    const sub = ctx.createOscillator(), sg = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(150 + size * 20, t);
    sub.frequency.exponentialRampToValueAtTime(36, t + dur);
    sg.gain.setValueAtTime(Math.min(0.32, 0.16 + size * 0.06), t);
    sg.gain.exponentialRampToValueAtTime(0.001, t + dur);
    sub.connect(sg); sg.connect(master);
    sub.start(t); sub.stop(t + dur + 0.02);

    // Filtered noise crunch
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(950 / Math.sqrt(size), t);
    filt.frequency.exponentialRampToValueAtTime(160, t + dur);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(Math.min(0.24, 0.11 + size * 0.04), t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filt); filt.connect(ng); ng.connect(master);
    src.start(t); src.stop(t + dur);
  }

  function playXpPickup() {
    if (muted) return;
    unlock(); if (!ctx) return;
    const now = performance.now();
    if (now - lastXpTime > 380) xpCombo = 0;
    else xpCombo = Math.min(10, xpCombo + 1);
    lastXpTime = now;
    const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5, 1567.98, 1760, 2093];
    const freq = scale[xpCombo % scale.length];
    const t = ctx.currentTime;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(freq * 1.25, t + 0.055);
    g.gain.setValueAtTime(0.09, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + 0.08);
  }

  function playShieldBreak() {
    if (muted) return;
    unlock(); if (!ctx) return;
    const t = ctx.currentTime;
    // Crystal shatter arpeggio + deep bass drop
    [1318.5, 1567.98, 2093, 2637].forEach((freq, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'triangle';
      const st = t + i * 0.032;
      o.frequency.setValueAtTime(freq, st);
      g.gain.setValueAtTime(0.14, st);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.16);
      o.connect(g); g.connect(master);
      o.start(st); o.stop(st + 0.17);
    });
    playExplode(1.6);
  }

  function playWrongPinyin() {
    if (muted) return;
    unlock(); if (!ctx) return;
    const t = ctx.currentTime;
    [0, 0.11].forEach((off, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(i === 0 ? 220 : 165, t + off);
      g.gain.setValueAtTime(0.18, t + off);
      g.gain.exponentialRampToValueAtTime(0.001, t + off + 0.12);
      o.connect(g); g.connect(master);
      o.start(t + off); o.stop(t + off + 0.13);
    });
  }

  function playLevelUp() {
    if (muted) return;
    unlock(); if (!ctx) return;
    const t = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'triangle';
      const st = t + i * 0.055;
      o.frequency.setValueAtTime(freq, st);
      g.gain.setValueAtTime(0.16, st);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.22);
      o.connect(g); g.connect(master);
      o.start(st); o.stop(st + 0.24);
    });
  }

  function playEvolution() {
    if (muted) return;
    unlock(); if (!ctx) return;
    const t = ctx.currentTime;
    const notes = [392, 523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((freq, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = i >= 4 ? 'sawtooth' : 'triangle';
      const st = t + i * 0.06;
      o.frequency.setValueAtTime(freq, st);
      g.gain.setValueAtTime(0.15, st);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.38);
      o.connect(g); g.connect(master);
      o.start(st); o.stop(st + 0.4);
    });
    playExplode(1.5);
  }

  function playBossWarn() {
    if (muted) return;
    unlock(); if (!ctx) return;
    const t = ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sawtooth';
      const st = t + i * 0.26;
      o.frequency.setValueAtTime(320, st);
      o.frequency.linearRampToValueAtTime(520, st + 0.16);
      g.gain.setValueAtTime(0.14, st);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.22);
      o.connect(g); g.connect(master);
      o.start(st); o.stop(st + 0.23);
    }
  }

  function playPlayerHurt() {
    if (muted) return;
    unlock(); if (!ctx) return;
    playExplode(1.3);
    const t = ctx.currentTime;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(280, t);
    o.frequency.exponentialRampToValueAtTime(75, t + 0.22);
    g.gain.setValueAtTime(0.2, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + 0.25);
  }

  function playVictory() {
    if (muted) return;
    unlock(); if (!ctx) return;
    const t = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5].forEach((freq, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'triangle';
      const st = t + i * 0.095;
      o.frequency.setValueAtTime(freq, st);
      g.gain.setValueAtTime(0.18, st);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.35);
      o.connect(g); g.connect(master);
      o.start(st); o.stop(st + 0.36);
    });
  }

  function speakWord(word) {
    try {
      if (!('speechSynthesis' in window)) return;
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(word);
      u.lang = 'zh-CN';
      u.rate = 0.85;
      window.speechSynthesis.speak(u);
    } catch {}
  }

  return {
    unlock, setMuted, isMuted,
    playClick, playShoot, playLaser, playHit, playShieldPing,
    playExplode, playXpPickup, playShieldBreak, playWrongPinyin,
    playLevelUp, playEvolution, playBossWarn, playPlayerHurt,
    playVictory, speakWord
  };
})();
