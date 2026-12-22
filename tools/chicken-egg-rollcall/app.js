(() => {
  'use strict';

  const STORAGE_KEY = 'chicken_egg_rollcall_v2';

  const DEFAULT_ROSTER = [
    '林小满', '陈星河', '周予安', '沈知意',
    '许嘉禾', '陆思远', '苏晚晴', '顾清欢',
    '温景行', '江沐白', '程一一', '宋明轩',
    '叶知夏', '方序言', '夏小葵', '贺云舒'
  ];

  const NEST_LAYOUTS = {
    6: [
      { x: 24, y: 40, s: 1.06, r: -8, z: 10 },
      { x: 42, y: 34, s: 1.02, r: 4, z: 9 },
      { x: 60, y: 34, s: 1.02, r: -5, z: 9 },
      { x: 77, y: 42, s: 1.06, r: 9, z: 10 },
      { x: 38, y: 66, s: 1.12, r: 6, z: 14 },
      { x: 62, y: 66, s: 1.12, r: -7, z: 14 }
    ],
    9: [
      { x: 22, y: 34, s: 0.92, r: -10, z: 8 },
      { x: 37, y: 28, s: 0.9, r: 4, z: 7 },
      { x: 52, y: 26, s: 0.9, r: -3, z: 7 },
      { x: 67, y: 29, s: 0.9, r: 7, z: 7 },
      { x: 80, y: 36, s: 0.92, r: 10, z: 8 },
      { x: 29, y: 62, s: 1.0, r: -6, z: 13 },
      { x: 45, y: 68, s: 1.02, r: 5, z: 14 },
      { x: 61, y: 68, s: 1.02, r: -5, z: 14 },
      { x: 75, y: 60, s: 1.0, r: 8, z: 13 }
    ],
    12: [
      { x: 18, y: 35, s: 0.86, r: -11, z: 7 },
      { x: 31, y: 27, s: 0.84, r: -4, z: 6 },
      { x: 44, y: 24, s: 0.83, r: 4, z: 6 },
      { x: 57, y: 24, s: 0.83, r: -4, z: 6 },
      { x: 70, y: 28, s: 0.84, r: 6, z: 6 },
      { x: 82, y: 36, s: 0.86, r: 11, z: 7 },
      { x: 23, y: 63, s: 0.93, r: -7, z: 12 },
      { x: 36, y: 70, s: 0.95, r: 5, z: 13 },
      { x: 49, y: 73, s: 0.96, r: -3, z: 14 },
      { x: 62, y: 71, s: 0.95, r: 4, z: 13 },
      { x: 75, y: 64, s: 0.93, r: 8, z: 12 },
      { x: 50, y: 48, s: 0.9, r: -2, z: 10 }
    ],
    16: [
      { x: 15, y: 34, s: 0.78, r: -12, z: 6 },
      { x: 27, y: 25, s: 0.76, r: -5, z: 5 },
      { x: 39, y: 21, s: 0.76, r: 3, z: 5 },
      { x: 51, y: 20, s: 0.76, r: -3, z: 5 },
      { x: 63, y: 22, s: 0.76, r: 5, z: 5 },
      { x: 75, y: 27, s: 0.76, r: 8, z: 5 },
      { x: 86, y: 36, s: 0.78, r: 12, z: 6 },
      { x: 20, y: 60, s: 0.84, r: -8, z: 11 },
      { x: 32, y: 69, s: 0.86, r: 4, z: 12 },
      { x: 44, y: 74, s: 0.86, r: -4, z: 13 },
      { x: 56, y: 74, s: 0.86, r: 4, z: 13 },
      { x: 68, y: 69, s: 0.86, r: -5, z: 12 },
      { x: 80, y: 60, s: 0.84, r: 9, z: 11 },
      { x: 34, y: 46, s: 0.8, r: -6, z: 9 },
      { x: 50, y: 47, s: 0.82, r: 2, z: 9 },
      { x: 66, y: 46, s: 0.8, r: 6, z: 9 }
    ]
  };

  class SoundFX {
    constructor() {
      this.ctx = null;
      this.muted = false;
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
      return this.ctx;
    }

    playCozyCluck() {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(470, now + 0.09);
      osc.frequency.exponentialRampToValueAtTime(280, now + 0.18);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.14, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.24);
    }

    playAlert() {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.exponentialRampToValueAtTime(940, now + 0.14);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.18, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.24);
    }

    playScaredBawk() {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      [0, 0.11, 0.23].forEach((offset, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = i === 2 ? 'sawtooth' : 'triangle';
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = i === 2 ? 1200 : 950;
        filter.Q.value = 1.6;
        const base = i === 2 ? 620 : 520 + i * 70;
        const dur = i === 2 ? 0.28 : 0.095;
        osc.frequency.setValueAtTime(base, now + offset);
        osc.frequency.exponentialRampToValueAtTime(base * 1.68, now + offset + dur * 0.45);
        osc.frequency.exponentialRampToValueAtTime(base * 0.72, now + offset + dur);
        gain.gain.setValueAtTime(0.001, now + offset);
        gain.gain.linearRampToValueAtTime(i === 2 ? 0.17 : 0.15, now + offset + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, now + offset + dur);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + dur + 0.02);
      });
      this.playNoiseBurst(0.32, 0.08, 700, 0.12);
    }

    playNoiseBurst(duration, gainVal, freq, delay = 0) {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime + delay;
      const bufferSize = Math.floor(ctx.sampleRate * duration);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = freq;
      filter.Q.value = 0.9;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(gainVal, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      noise.start(now);
    }

    playEggHover() {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.055);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.055, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.09);
    }

    playPickup() {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(700, now + 0.13);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.14, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.19);
    }

    playKnock(delay = 0) {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(540, now);
      osc.frequency.exponentialRampToValueAtTime(190, now + 0.055);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.09);
    }

    playCrack() {
      this.playNoiseBurst(0.16, 0.15, 2200, 0);
      this.playKnock(0);
    }

    playSizzle() {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      const duration = 0.9;
      const bufferSize = Math.floor(ctx.sampleRate * duration);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        const t = i / bufferSize;
        const crackle = Math.random() < 0.014 ? 1.8 : 0.72;
        const env = t < 0.08 ? t / 0.08 : Math.pow(1 - (t - 0.08) / 0.92, 0.75);
        data[i] = (Math.random() * 2 - 1) * crackle * env;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(2400, now);
      hp.frequency.linearRampToValueAtTime(4200, now + duration);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 5200;
      bp.Q.value = 0.65;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.24, now + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      noise.connect(hp);
      hp.connect(bp);
      bp.connect(gain);
      gain.connect(ctx.destination);
      noise.start(now);
    }

    playReveal() {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        const t = now + i * 0.075;
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.14, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.5);
      });
    }
  }

  const sfx = new SoundFX();

  const defaultState = {
    roster: [...DEFAULT_ROSTER],
    picked: [],
    noRepeat: true,
    nestCap: 12,
    muted: false
  };

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return structuredClone(defaultState);
      const parsed = JSON.parse(raw);
      return {
        ...structuredClone(defaultState),
        ...parsed,
        roster: Array.isArray(parsed.roster) && parsed.roster.length ? parsed.roster : [...DEFAULT_ROSTER],
        picked: Array.isArray(parsed.picked) ? parsed.picked : []
      };
    } catch {
      return structuredClone(defaultState);
    }
  }

  function saveState() {
    if (isYuboMode) return; // 育博模式下仅保留本会话内存状态，绝不污染全局存储
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {}
  }

  // 育博统一只读名单联动（优先读取父窗口，其次本地快照）
  const yuboData = (window.YuboRollcallRoster && typeof window.YuboRollcallRoster.loadYuboClasses === 'function')
    ? window.YuboRollcallRoster.loadYuboClasses()
    : null;
  const isYuboMode = !!(yuboData && Array.isArray(yuboData.classes) && yuboData.classes.length > 0);
  const yuboStore = isYuboMode ? window.YuboRollcallRoster.createSessionStore(yuboData) : null;
  let yuboPanel = null;

  let state = loadState();
  if (isYuboMode) {
    // 遵循育博点名名单规则：默认不勾选任何学生，不跨刷新持久化勾选
    state.roster = [];
    state.picked = [];
  }
  sfx.muted = !!state.muted;

  let phase = 'idle'; // idle | zooming | scared | fleeing | picking | cooking | revealed | returning
  let timers = [];
  let nestEggs = [];

  const els = {
    app: document.getElementById('app'),
    camera: document.getElementById('camera'),
    ambientCanvas: document.getElementById('ambient-canvas'),
    fxCanvas: document.getElementById('fx-canvas'),
    nestEggs: document.getElementById('nest-eggs'),
    henWrap: document.getElementById('hen-wrap'),
    henSprite: document.getElementById('hen-sprite'),
    panActor: document.getElementById('pan-actor'),
    panRawEgg: document.getElementById('pan-raw-egg'),
    panFriedEgg: document.getElementById('pan-fried-egg'),
    sizzlePop: document.getElementById('sizzle-pop'),
    carryEgg: document.getElementById('carry-egg'),
    carryEggBody: document.getElementById('carry-egg-body'),
    carryShellLeft: document.getElementById('carry-shell-left'),
    carryShellRight: document.getElementById('carry-shell-right'),
    nameBanner: document.getElementById('name-banner'),
    revealName: document.getElementById('reveal-name'),
    remainingCount: document.getElementById('remaining-count'),
    totalCount: document.getElementById('total-count'),
    stageHint: document.getElementById('stage-hint'),
    btnSound: document.getElementById('btn-sound'),
    btnRoster: document.getElementById('btn-roster'),
    btnApproach: document.getElementById('btn-approach'),
    btnRecall: document.getElementById('btn-recall'),
    btnResetRound: document.getElementById('btn-reset-round'),
    btnContinue: document.getElementById('btn-continue'),
    allDoneBanner: document.getElementById('all-done-banner'),
    btnDoneReset: document.getElementById('btn-done-reset'),
    rosterDrawer: document.getElementById('roster-drawer'),
    drawerScrim: document.getElementById('drawer-scrim'),
    btnCloseDrawer: document.getElementById('btn-close-drawer'),
    rosterInput: document.getElementById('roster-input'),
    fileImport: document.getElementById('file-import'),
    btnSaveRoster: document.getElementById('btn-save-roster'),
    btnResetSample: document.getElementById('btn-reset-sample'),
    btnClearHistory: document.getElementById('btn-clear-history'),
    yuboRosterBox: document.getElementById('yubo-roster-box'),
    yuboRosterMount: document.getElementById('yubo-roster-mount'),
    legacyRosterBox: document.getElementById('legacy-roster-box'),
    btnYuboResetRound: document.getElementById('btn-yubo-reset-round'),
    btnYuboDone: document.getElementById('btn-yubo-done'),
    optNoRepeat: document.getElementById('opt-no-repeat'),
    optNestCap: document.getElementById('opt-nest-cap'),
    historyCount: document.getElementById('history-count'),
    historyList: document.getElementById('history-list')
  };

  function setupCanvas(canvas) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    return { ctx: canvas.getContext('2d'), w, h, dpr };
  }

  const motes = Array.from({ length: 28 }, () => ({
    x: Math.random(),
    y: Math.random(),
    r: 1.5 + Math.random() * 3.2,
    vx: 0.008 + Math.random() * 0.014,
    vy: -0.006 + Math.random() * 0.014,
    alpha: 0.2 + Math.random() * 0.45,
    phase: Math.random() * Math.PI * 2
  }));

  let feathers = [];
  let steamParticles = [];
  let oilSparks = [];
  let confetti = [];
  let lastFrame = performance.now();

  function spawnFeathers(count = 16) {
    const { w, h } = setupCanvas(els.fxCanvas);
    const cx = w * 0.5;
    const cy = h * 0.54;
    const colors = ['#b7783c', '#d8a56a', '#f2dec0', '#8f5222', '#e4bc86'];
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 120 + Math.random() * 360;
      feathers.push({
        x: cx + (Math.random() - 0.5) * w * 0.14,
        y: cy + (Math.random() - 0.5) * h * 0.08,
        vx: Math.cos(ang) * spd + Math.random() * 140,
        vy: Math.sin(ang) * spd - 140,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 7,
        size: 10 + Math.random() * 14,
        life: 0,
        maxLife: 1.3 + Math.random() * 1.1,
        color: colors[i % colors.length]
      });
    }
  }

  function spawnPanSizzle() {
    const { w, h } = setupCanvas(els.fxCanvas);
    const cx = w * 0.49;
    const cy = h * 0.67;

    for (let i = 0; i < 24; i++) {
      steamParticles.push({
        x: cx + (Math.random() - 0.5) * w * 0.11,
        y: cy - h * 0.01,
        vx: (Math.random() - 0.5) * 55,
        vy: -100 - Math.random() * 150,
        r: 14 + Math.random() * 24,
        life: 0,
        maxLife: 0.95 + Math.random() * 0.7
      });
    }

    for (let i = 0; i < 30; i++) {
      const ang = -Math.PI + Math.random() * Math.PI;
      const spd = 150 + Math.random() * 280;
      oilSparks.push({
        x: cx + (Math.random() - 0.5) * w * 0.05,
        y: cy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 45,
        r: 2.5 + Math.random() * 4,
        color: Math.random() < 0.5 ? '#ffe066' : '#ff9f1c',
        life: 0,
        maxLife: 0.42 + Math.random() * 0.3
      });
    }
  }

  function spawnConfetti() {
    const { w, h } = setupCanvas(els.fxCanvas);
    const cx = w * 0.5;
    const cy = h * 0.36;
    const palette = ['#ff7b54', '#ffd56b', '#8ac926', '#4cc9f0', '#f7b267', '#fff8e7'];
    for (let i = 0; i < 56; i++) {
      const ang = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.4;
      const spd = 180 + Math.random() * 380;
      confetti.push({
        x: cx,
        y: cy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 60,
        size: 5 + Math.random() * 7,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 12,
        color: palette[Math.floor(Math.random() * palette.length)],
        shape: Math.random() < 0.5 ? 'rect' : 'circle',
        life: 0,
        maxLife: 1.4 + Math.random() * 0.9
      });
    }
  }

  function renderLoop(now) {
    const dt = Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now;

    const amb = setupCanvas(els.ambientCanvas);
    amb.ctx.clearRect(0, 0, amb.w, amb.h);
    for (const m of motes) {
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      m.phase += dt * 1.6;
      if (m.x > 1.04) m.x = -0.04;
      if (m.y < -0.04) m.y = 1.04;
      if (m.y > 1.04) m.y = -0.04;
      const a = m.alpha * (0.65 + 0.35 * Math.sin(m.phase));
      amb.ctx.fillStyle = `rgba(255, 248, 200, ${a.toFixed(3)})`;
      amb.ctx.beginPath();
      amb.ctx.arc(m.x * amb.w, m.y * amb.h, m.r * amb.dpr, 0, Math.PI * 2);
      amb.ctx.fill();
    }

    const fx = setupCanvas(els.fxCanvas);
    fx.ctx.clearRect(0, 0, fx.w, fx.h);

    if (feathers.length > 0) {
      feathers = feathers.filter(p => p.life < p.maxLife);
      for (const p of feathers) {
        p.life += dt;
        p.vy += 170 * dt;
        p.vx *= 0.985;
        p.x += (p.vx + Math.sin(p.life * 6 + p.rot) * 40) * dt;
        p.y += p.vy * dt;
        p.rot += p.vrot * dt;
        const alpha = Math.max(0, 1 - p.life / p.maxLife);
        fx.ctx.save();
        fx.ctx.globalAlpha = alpha;
        fx.ctx.translate(p.x, p.y);
        fx.ctx.rotate(p.rot);
        fx.ctx.fillStyle = p.color;
        fx.ctx.beginPath();
        fx.ctx.ellipse(0, 0, p.size * 1.15 * fx.dpr, p.size * 0.42 * fx.dpr, 0, 0, Math.PI * 2);
        fx.ctx.fill();
        fx.ctx.restore();
      }
    }

    if (steamParticles.length > 0) {
      steamParticles = steamParticles.filter(p => p.life < p.maxLife);
      for (const p of steamParticles) {
        p.life += dt;
        p.x += (p.vx + Math.sin(p.life * 4) * 16) * dt;
        p.y += p.vy * dt;
        p.r += 22 * dt;
        const alpha = Math.max(0, (1 - p.life / p.maxLife) * 0.42);
        fx.ctx.fillStyle = `rgba(255, 252, 242, ${alpha.toFixed(3)})`;
        fx.ctx.beginPath();
        fx.ctx.arc(p.x, p.y, p.r * fx.dpr, 0, Math.PI * 2);
        fx.ctx.fill();
      }
    }

    if (oilSparks.length > 0) {
      oilSparks = oilSparks.filter(p => p.life < p.maxLife);
      for (const p of oilSparks) {
        p.life += dt;
        p.vy += 520 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const alpha = Math.max(0, 1 - p.life / p.maxLife);
        fx.ctx.globalAlpha = alpha;
        fx.ctx.fillStyle = p.color;
        fx.ctx.beginPath();
        fx.ctx.arc(p.x, p.y, p.r * fx.dpr, 0, Math.PI * 2);
        fx.ctx.fill();
      }
      fx.ctx.globalAlpha = 1;
    }

    if (confetti.length > 0) {
      confetti = confetti.filter(p => p.life < p.maxLife);
      for (const p of confetti) {
        p.life += dt;
        p.vy += 380 * dt;
        p.vx *= 0.988;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vrot * dt;
        const alpha = Math.max(0, 1 - Math.pow(p.life / p.maxLife, 1.5));
        fx.ctx.save();
        fx.ctx.globalAlpha = alpha;
        fx.ctx.translate(p.x, p.y);
        fx.ctx.rotate(p.rot);
        fx.ctx.fillStyle = p.color;
        const sz = p.size * fx.dpr;
        if (p.shape === 'circle') {
          fx.ctx.beginPath();
          fx.ctx.arc(0, 0, sz * 0.45, 0, Math.PI * 2);
          fx.ctx.fill();
        } else {
          fx.ctx.fillRect(-sz * 0.55, -sz * 0.3, sz * 1.1, sz * 0.6);
        }
        fx.ctx.restore();
      }
    }

    requestAnimationFrame(renderLoop);
  }

  function clearTimers() {
    for (const id of timers) clearTimeout(id);
    timers = [];
  }

  function later(fn, ms) {
    const id = setTimeout(fn, ms);
    timers.push(id);
    return id;
  }

  function shuffle(arr) {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function getAvailableNames() {
    if (!state.noRepeat) return [...state.roster];
    const used = new Set(state.picked.map(p => p.name));
    return state.roster.filter(n => !used.has(n));
  }

  function setPhase(next) {
    phase = next;
    els.app.className = `app state-${next}`;
  }

  function setHenPose(pose) {
    els.henSprite.className = `hen-sprite pose-${pose}`;
  }

  function buildNestEggs(animateIn = false) {
    const avail = getAvailableNames();
    const cap = Number(state.nestCap) || 12;
    const pool = shuffle(avail).slice(0, cap);

    if (pool.length === 0) {
      nestEggs = [];
      els.nestEggs.innerHTML = '';
      updateHUD();
      return;
    }

    const layoutKey = pool.length <= 6 ? 6 : pool.length <= 9 ? 9 : pool.length <= 12 ? 12 : 16;
    const slots = NEST_LAYOUTS[layoutKey];

    nestEggs = pool.map((name, idx) => ({
      id: `${idx}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      variant: idx % 2 === 0 ? 'cream' : 'brown',
      opened: false,
      slot: slots[idx] || { x: 50, y: 50, s: 0.85, r: 0, z: 10 }
    }));

    renderNestEggs(animateIn);
    updateHUD();
  }

  function renderNestEggs(animateIn = false) {
    els.nestEggs.innerHTML = '';
    const baseSize = nestEggs.length <= 6 ? 124 : nestEggs.length <= 9 ? 106 : nestEggs.length <= 12 ? 96 : 84;

    nestEggs.forEach((egg, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `nest-egg-btn${egg.opened ? ' is-opened' : ''}${animateIn ? ' is-entering' : ''}`;
      btn.style.left = `${egg.slot.x}%`;
      btn.style.top = `${egg.slot.y}%`;
      btn.style.width = `${Math.round(baseSize * egg.slot.s)}px`;
      btn.style.height = `${Math.round(baseSize * egg.slot.s * 1.06)}px`;
      btn.style.zIndex = String(egg.slot.z);
      if (!egg.opened) {
        btn.style.transform = `translate(-50%, -50%) rotate(${egg.slot.r}deg)`;
      }
      if (animateIn) {
        btn.style.animationDelay = `${idx * 45}ms`;
      }
      btn.setAttribute('aria-label', egg.opened ? '已煎过的空蛋壳' : '鸡蛋，点击捡去煎蛋');

      const sprite = document.createElement('span');
      sprite.className = `egg-sprite ${egg.opened ? 'egg-opened-shell' : `egg-${egg.variant}`}`;
      btn.appendChild(sprite);

      btn.addEventListener('pointerenter', () => {
        if (phase === 'picking' && !egg.opened) {
          sfx.playEggHover();
        }
      });

      btn.addEventListener('click', () => {
        if (phase !== 'picking' || egg.opened) return;
        cookEggInScene(egg, btn);
      });

      els.nestEggs.appendChild(btn);
    });
  }

  function updateHUD() {
    const avail = getAvailableNames();
    els.remainingCount.textContent = String(avail.length);
    els.totalCount.textContent = String(state.roster.length);
    els.btnSound.textContent = sfx.muted ? '🔇' : '🔊';

    if (phase === 'idle' || phase === 'returning') {
      if (isYuboMode && state.roster.length === 0) {
        els.stageHint.textContent = '请先点击右上角「📋 名单设置」勾选本轮学生（默认不勾选）';
        els.btnApproach.classList.remove('hidden');
        els.btnApproach.textContent = '📋 去勾选名单';
        els.btnRecall.classList.add('hidden');
        els.btnResetRound.classList.add('hidden');
        els.btnContinue.classList.add('hidden');
      } else {
        els.btnApproach.textContent = '🔍 靠近看看';
        els.stageHint.textContent = avail.length > 0
          ? '母鸡正在安心孵蛋，点击「靠近看看」吓走它！'
          : '所有同学都已点过名啦，点击「重置本轮」开启新一轮～';
        els.btnApproach.classList.toggle('hidden', avail.length === 0);
        els.btnRecall.classList.add('hidden');
        els.btnResetRound.classList.toggle('hidden', avail.length > 0);
        els.btnContinue.classList.add('hidden');
      }
    } else if (phase === 'zooming') {
      els.stageHint.textContent = '嘘——我们悄悄靠近一点……';
      els.btnApproach.classList.add('hidden');
      els.btnRecall.classList.add('hidden');
      els.btnResetRound.classList.add('hidden');
      els.btnContinue.classList.add('hidden');
    } else if (phase === 'scared' || phase === 'fleeing') {
      els.stageHint.textContent = '哎呀！母鸡被吓跑啦！';
      els.btnApproach.classList.add('hidden');
      els.btnRecall.classList.add('hidden');
      els.btnResetRound.classList.add('hidden');
      els.btnContinue.classList.add('hidden');
    } else if (phase === 'picking') {
      const unopened = nestEggs.filter(e => !e.opened).length;
      els.stageHint.textContent = unopened > 0
        ? '挑一颗鸡蛋捡起来，放进平底锅煎开看看是谁！'
        : '这一窝蛋已经煎完啦，快叫回母鸡继续孵下一窝！';
      els.btnApproach.classList.add('hidden');
      els.btnRecall.classList.remove('hidden');
      els.btnResetRound.classList.toggle('hidden', avail.length > 0);
      els.btnContinue.classList.add('hidden');
    } else if (phase === 'cooking') {
      els.btnApproach.classList.add('hidden');
      els.btnRecall.classList.add('hidden');
      els.btnResetRound.classList.add('hidden');
      els.btnContinue.classList.add('hidden');
    } else if (phase === 'revealed') {
      els.stageHint.textContent = '新鲜出锅啦！点击「继续捡蛋」挑选下一个';
      els.btnApproach.classList.add('hidden');
      els.btnResetRound.classList.add('hidden');
      els.btnContinue.classList.remove('hidden');
      els.btnRecall.classList.remove('hidden');
    }

    els.historyCount.textContent = `${state.picked.length} 人`;
    if (state.picked.length === 0) {
      els.historyList.innerHTML = '<span class="empty-hint">还没有煎任何鸡蛋哦</span>';
    } else {
      els.historyList.innerHTML = state.picked
        .slice()
        .reverse()
        .map(item => `<span class="history-chip">🍳 ${escapeHtml(item.name)}</span>`)
        .join('');
    }
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, ch => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[ch]));
  }

  function resetPanActors() {
    els.panActor.className = 'pan-actor';
    els.panRawEgg.classList.add('hidden');
    els.panFriedEgg.classList.add('hidden');
    els.sizzlePop.classList.add('hidden');
    els.carryEgg.className = 'carry-egg hidden';
    els.carryEggBody.classList.remove('hidden');
    els.carryShellLeft.classList.add('hidden');
    els.carryShellRight.classList.add('hidden');
    els.nameBanner.classList.add('hidden');
  }

  function startApproach() {
    if (phase !== 'idle') return;
    if (isYuboMode && state.roster.length === 0) {
      openDrawer();
      return;
    }
    const avail = getAvailableNames();
    if (avail.length === 0) {
      els.allDoneBanner.classList.remove('hidden');
      return;
    }

    sfx.ensure();
    clearTimers();
    resetPanActors();
    buildNestEggs(false);

    setPhase('zooming');
    updateHUD();

    later(() => {
      setHenPose('alert');
      els.app.classList.add('hen-alert');
      sfx.playAlert();
    }, 680);

    later(() => {
      setPhase('scared');
      els.app.classList.add('state-shaking');
      setHenPose('scared');
      sfx.playScaredBawk();
      spawnFeathers(20);
      updateHUD();
    }, 1180);

    later(() => {
      els.app.classList.remove('state-shaking');
      setPhase('fleeing');
      setHenPose('flee');
      spawnFeathers(12);
      updateHUD();
    }, 1620);

    later(() => {
      setPhase('picking');
      renderNestEggs(true);
      updateHUD();
    }, 2560);
  }

  function recallHen() {
    clearTimers();
    resetPanActors();
    els.allDoneBanner.classList.add('hidden');

    setHenPose('brood');
    setPhase('returning');
    updateHUD();

    later(() => {
      setPhase('idle');
      buildNestEggs(false);
      updateHUD();
      sfx.playCozyCluck();
    }, 860);
  }

  // ===== 鸡舍内原生精灵动画：从窝里捡起蛋 → 锅滑入 → 移到锅上 → 敲锅打蛋 → 滋啦出锅 → 弹出姓名 =====
  function cookEggInScene(egg, btnEl) {
    clearTimers();
    resetPanActors();
    setPhase('cooking');

    // 计算这颗蛋在 #camera 坐标系中的起始位置
    const nestLeft = els.nestEggs.offsetLeft - els.nestEggs.offsetWidth / 2;
    const nestTop = els.nestEggs.offsetTop - els.nestEggs.offsetHeight / 2;
    const camW = els.camera.clientWidth || window.innerWidth;
    const camH = els.camera.clientHeight || window.innerHeight;
    const startX = ((nestLeft + (egg.slot.x / 100) * els.nestEggs.offsetWidth) / camW) * 100;
    const startY = ((nestTop + (egg.slot.y / 100) * els.nestEggs.offsetHeight) / camH) * 100;

    // 窝里先标记该蛋被捡走
    btnEl.style.visibility = 'hidden';

    // 初始化飞行鸡蛋
    els.carryEggBody.className = `egg-sprite egg-${egg.variant}`;
    els.carryEgg.style.transition = 'none';
    els.carryEgg.style.left = `${startX}%`;
    els.carryEgg.style.top = `${startY}%`;
    els.carryEgg.className = 'carry-egg';
    void els.carryEgg.offsetWidth;
    els.carryEgg.style.transition = '';

    els.revealName.textContent = egg.name;

    // 1. 捡蛋抬起 (0ms)
    els.stageHint.textContent = '捡起鸡蛋啦…';
    els.carryEgg.classList.add('is-lifted');
    sfx.playPickup();

    // 2. 平底锅滑入鸡舍前景，鸡蛋飞到锅正上方 (420ms)
    later(() => {
      els.stageHint.textContent = '放到平底锅上方…';
      els.panActor.classList.add('is-in', 'is-hot');
      els.carryEgg.style.left = '49%';
      els.carryEgg.style.top = '48%';
    }, 420);

    // 3. 敲锅沿两下 (1020ms)
    later(() => {
      els.stageHint.textContent = '笃、笃！敲开蛋壳…';
      els.carryEgg.classList.remove('is-lifted');
      els.carryEgg.classList.add('is-knocking');
      sfx.playKnock(0.12);
      sfx.playKnock(0.38);
    }, 1020);

    // 4. 蛋壳裂开向左右弹飞 (1660ms)
    later(() => {
      els.carryEgg.classList.remove('is-knocking');
      els.carryEggBody.classList.add('hidden');
      els.carryShellLeft.classList.remove('hidden');
      els.carryShellRight.classList.remove('hidden');
      sfx.playCrack();
    }, 1660);

    // 5. 蛋液落锅 → 滋啦一下！！ (1880ms)
    later(() => {
      els.stageHint.textContent = '🔥 滋啦啦——！';
      els.panRawEgg.classList.remove('hidden');
      els.panActor.classList.add('is-sizzling');
      els.sizzlePop.classList.remove('hidden');
      sfx.playSizzle();
      spawnPanSizzle();
    }, 1880);

    // 6. 膨松成脆边荷包蛋 (2280ms)
    later(() => {
      els.panRawEgg.classList.add('hidden');
      els.panFriedEgg.classList.remove('hidden');
    }, 2280);

    // 7. 弹出学生姓名横幅 (2480ms)
    later(() => {
      els.panActor.classList.remove('is-sizzling');
      els.carryEgg.classList.add('hidden');
      els.nameBanner.classList.remove('hidden');
      spawnConfetti();
      sfx.playReveal();

      egg.opened = true;
      state.picked.push({
        name: egg.name,
        ts: Date.now()
      });
      saveState();

      setPhase('revealed');
      renderNestEggs(false);

      const leftInNest = nestEggs.some(e => !e.opened);
      const totalLeft = getAvailableNames().length;
      if (totalLeft === 0) {
        els.btnContinue.textContent = '🎉 查看结果';
      } else if (!leftInNest) {
        els.btnContinue.textContent = '🥚 换一窝新蛋';
      } else {
        els.btnContinue.textContent = '🥚 继续捡蛋';
      }
      updateHUD();
    }, 2480);
  }

  function continuePicking() {
    resetPanActors();
    const totalLeft = getAvailableNames().length;
    if (totalLeft === 0) {
      setPhase('picking');
      els.allDoneBanner.classList.remove('hidden');
      updateHUD();
      return;
    }

    const leftInNest = nestEggs.some(e => !e.opened);
    if (!leftInNest) {
      buildNestEggs(true);
    }
    setPhase('picking');
    updateHUD();
  }

  function resetRound() {
    state.picked = [];
    saveState();
    els.allDoneBanner.classList.add('hidden');
    recallHen();
  }

  function parseNames(text) {
    return text
      .split(/[\r\n,，、;；\s]+/)
      .map(s => s.trim())
      .filter(Boolean);
  }

  function syncSettingsUI() {
    if (isYuboMode) {
      els.yuboRosterBox.classList.remove('hidden');
      els.legacyRosterBox.classList.add('hidden');
    } else {
      els.yuboRosterBox.classList.add('hidden');
      els.legacyRosterBox.classList.remove('hidden');
      els.rosterInput.value = state.roster.join('\n');
    }
    els.optNoRepeat.checked = !!state.noRepeat;
    els.optNestCap.value = String(state.nestCap);
    updateHUD();
  }

  function applyYuboSelection() {
    if (!isYuboMode || !yuboStore) return;
    const names = yuboStore.getSelectedNames();
    state.roster = [...names];
    const valid = new Set(state.roster);
    state.picked = state.picked.filter(p => valid.has(p.name));
    buildNestEggs(phase === 'picking');
    updateHUD();
  }

  if (isYuboMode && els.yuboRosterMount) {
    yuboPanel = window.YuboRollcallRoster.renderChecklistPanel(els.yuboRosterMount, {
      store: yuboStore,
      theme: 'cream',
      showClassSelect: true,
      maxHeight: '280px',
      onChange: applyYuboSelection
    });
  }

  if (els.btnYuboResetRound) {
    els.btnYuboResetRound.addEventListener('click', () => {
      state.picked = [];
      buildNestEggs(phase === 'picking');
      updateHUD();
    });
  }

  if (els.btnYuboDone) {
    els.btnYuboDone.addEventListener('click', closeDrawer);
  }

  function openDrawer() {
    syncSettingsUI();
    els.rosterDrawer.classList.remove('hidden');
    els.drawerScrim.classList.remove('hidden');
  }

  function closeDrawer() {
    els.rosterDrawer.classList.add('hidden');
    els.drawerScrim.classList.add('hidden');
  }

  els.btnApproach.addEventListener('click', startApproach);
  els.henWrap.addEventListener('click', () => {
    if (phase === 'idle') startApproach();
  });

  els.btnRecall.addEventListener('click', recallHen);
  els.btnContinue.addEventListener('click', continuePicking);
  els.btnResetRound.addEventListener('click', resetRound);
  els.btnDoneReset.addEventListener('click', resetRound);

  els.btnSound.addEventListener('click', () => {
    sfx.muted = !sfx.muted;
    state.muted = sfx.muted;
    saveState();
    updateHUD();
    if (!sfx.muted) sfx.playCozyCluck();
  });

  els.btnRoster.addEventListener('click', openDrawer);
  els.btnCloseDrawer.addEventListener('click', closeDrawer);
  els.drawerScrim.addEventListener('click', closeDrawer);

  els.btnSaveRoster.addEventListener('click', () => {
    const names = parseNames(els.rosterInput.value);
    if (names.length === 0) {
      alert('请至少输入 1 个学生姓名哦！');
      return;
    }
    state.roster = [...new Set(names)];
    const valid = new Set(state.roster);
    state.picked = state.picked.filter(p => valid.has(p.name));
    saveState();
    buildNestEggs(phase === 'picking');
    updateHUD();
    closeDrawer();
  });

  els.btnResetSample.addEventListener('click', () => {
    state.roster = [...DEFAULT_ROSTER];
    state.picked = [];
    saveState();
    syncSettingsUI();
    buildNestEggs(phase === 'picking');
  });

  els.btnClearHistory.addEventListener('click', () => {
    state.picked = [];
    saveState();
    syncSettingsUI();
    buildNestEggs(phase === 'picking');
  });

  els.fileImport.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '');
      const names = parseNames(content);
      if (names.length > 0) {
        els.rosterInput.value = [...new Set(names)].join('\n');
      }
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  });

  els.optNoRepeat.addEventListener('change', () => {
    state.noRepeat = els.optNoRepeat.checked;
    saveState();
    buildNestEggs(phase === 'picking');
    updateHUD();
  });

  els.optNestCap.addEventListener('change', () => {
    state.nestCap = Number(els.optNestCap.value) || 12;
    saveState();
    buildNestEggs(phase === 'picking');
    updateHUD();
  });

  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT') {
      if (e.key === 'Escape') closeDrawer();
      return;
    }
    if (e.key === 'Escape') {
      closeDrawer();
      return;
    }
    if (e.key === ' ' || e.key === 'Enter') {
      if (phase === 'idle' && els.rosterDrawer.classList.contains('hidden')) {
        e.preventDefault();
        startApproach();
      } else if (phase === 'revealed') {
        e.preventDefault();
        continuePicking();
      }
    }
  });

  syncSettingsUI();
  buildNestEggs(false);
  updateHUD();
  requestAnimationFrame(renderLoop);
})();
