/* =====================================================================
 * 池塘钓一钓 · 趣味课堂点名小游戏 (v2 全面升级)
 * - 18 种完全不同的即梦（Dreamina）手绘水彩萌鱼，洗牌轮询均匀分布
 * - 物理弯曲竹子鱼竿（后拉蓄力 → 甩竿鞭打 → 咬钩弯折颤抖 → 飞跃出水面抛物线收竿）
 * - 鱼线 100% 精准连接鱼竿弯曲尖端，绝不脱节
 * - 水波焦散光斑、方向阴影、尾流气泡、平滑转向、飞溅水花与金色射线揭晓
 * ===================================================================== */

(() => {
  'use strict';

  const STORAGE_KEY = 'fish_rollcall_state_v2';

  const FISH_SPECIES = [
    // 第一批 9 种（已切图）
    { id: 0, title: '好运胖金鱼', color: '#ff8a34' },
    { id: 1, title: '元气小丑鱼', color: '#ff7034' },
    { id: 2, title: '圆滚滚河豚', color: '#39b6be' },
    { id: 3, title: '樱花小锦鲤', color: '#f0869e' },
    { id: 4, title: '阳光蝴蝶鱼', color: '#eab824' },
    { id: 5, title: '星光小灯笼', color: '#4c9ce8' },
    { id: 6, title: '梦幻紫斗鱼', color: '#9c7ce8' },
    { id: 7, title: '清新薄荷鱼', color: '#58b994' },
    { id: 8, title: '招福花斑鲤', color: '#d8553d' },
    // 第二批 9 种（共 18 种！）
    { id: 9, title: '翡翠神仙鱼', color: '#2ea889' },
    { id: 10, title: '珊瑚小海马', color: '#f07c92' },
    { id: 11, title: '奶斑小魔鬼鱼', color: '#7fa8be' },
    { id: 12, title: '彩虹霓虹鱼', color: '#ff6f61' },
    { id: 13, title: '柠檬小箱豚', color: '#e6c229' },
    { id: 14, title: '莓果小蓝鲸', color: '#4a8fe7' },
    { id: 15, title: '琥珀金龙鲤', color: '#e89624' },
    { id: 16, title: '珍珠白兰寿', color: '#d9a45b' },
    { id: 17, title: '夜空星斑鱼', color: '#5b6ec9' }
  ];

  const CLASS_PROMPTS = [
    '晃着尾巴跃出水面打招呼啦～',
    '请大声分享你的闪亮想法！',
    '轮到你来大显身手啦～',
    '小耳朵竖起来，准备答题咯！',
    '好运咬钩，请闪亮登场！',
    '大家一起给 ta 鼓掌欢迎吧！'
  ];

  const DEFAULT_ROSTER = [
    '林小鱼', '陈朵朵', '周子轩', '吴悠悠', '徐天宇', '黄诗涵',
    '张嘉琪', '王一鸣', '李若曦', '赵思远', '孙梓晴', '郑浩然',
    '刘明月', '杨沐辰', '何语彤', '马景行', '朱晨曦', '胡安然',
    '郭星河', '高乐言', '罗清晏', '梁知夏', '宋予安', '谢锦书'
  ];

  // ---------- Web Audio API Sound Engine ----------
  class PondAudio {
    constructor() {
      this.ctx = null;
      this.muted = false;
    }
    ensure() {
      if (this.muted) return null;
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) this.ctx = new AC();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }
    playWindup() {
      const ctx = this.ensure();
      if (!ctx) return;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(190, t);
      osc.frequency.exponentialRampToValueAtTime(340, t + 0.14);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.06, t + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.18);
    }
    playCast() {
      const ctx = this.ensure();
      if (!ctx) return;
      const t = ctx.currentTime;
      // Air whoosh via filtered noise + soft pitch sweep
      const bufferSize = Math.floor(ctx.sampleRate * 0.28);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) data[i] = (Math.random() * 2 - 1) * Math.sin((i / bufferSize) * Math.PI);
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(420, t);
      filter.frequency.exponentialRampToValueAtTime(1500, t + 0.11);
      filter.frequency.exponentialRampToValueAtTime(360, t + 0.26);
      filter.Q.value = 1.6;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.27);
      noise.connect(filter).connect(gain).connect(ctx.destination);
      noise.start(t);
    }
    playPlop() {
      const ctx = this.ensure();
      if (!ctx) return;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(360, t);
      osc.frequency.exponentialRampToValueAtTime(110, t + 0.09);
      osc.frequency.exponentialRampToValueAtTime(280, t + 0.17);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.22, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.24);
    }
    playNibble() {
      const ctx = this.ensure();
      if (!ctx) return;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(540, t);
      osc.frequency.exponentialRampToValueAtTime(360, t + 0.065);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.09);
    }
    playBite() {
      const ctx = this.ensure();
      if (!ctx) return;
      const t = ctx.currentTime;
      [698.46, 987.77].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t + i * 0.065);
        gain.gain.setValueAtTime(0.001, t + i * 0.065);
        gain.gain.linearRampToValueAtTime(0.17, t + i * 0.065 + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, t + i * 0.065 + 0.22);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t + i * 0.065);
        osc.stop(t + i * 0.065 + 0.25);
      });
    }
    playLeap() {
      const ctx = this.ensure();
      if (!ctx) return;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(280, t);
      osc.frequency.exponentialRampToValueAtTime(760, t + 0.28);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.34);
    }
    playCatchFanfare() {
      const ctx = this.ensure();
      if (!ctx) return;
      const t = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      notes.forEach((freq, i) => {
        const start = t + i * 0.065;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.13, start + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.44);
        osc.connect(gain).connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.46);
      });
    }
    playButton() {
      const ctx = this.ensure();
      if (!ctx) return;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(480, t);
      osc.frequency.exponentialRampToValueAtTime(640, t + 0.06);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.07, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.09);
    }
  }

  const audio = new PondAudio();

  // ---------- Image Loader ----------
  const images = {
    bg: new Image(),
    fish: FISH_SPECIES.map(() => new Image()),
    bobber: new Image(),
    basket: new Image(),
    medal: new Image()
  };

  images.bg.src = 'assets/pond-bg.webp';
  FISH_SPECIES.forEach((sp, i) => {
    images.fish[i].src = `assets/fish/fish_${sp.id}.png`;
  });
  images.bobber.src = 'assets/props/bobber.png';
  images.basket.src = 'assets/props/basket.png';
  images.medal.src = 'assets/props/medal.png';

  function hasUsableFishImg(speciesId) {
    const img = images.fish[speciesId];
    return img && img.complete && img.naturalWidth > 0;
  }

  // ---------- Persistence & State ----------
  function parseNames(text) {
    return text
      .split(/[\n,，、;；\s]+/)
      .map(s => s.trim())
      .filter(Boolean);
  }

  // ---------- Yubo Unified Read-Only Roster Integration ----------
  const yuboData = (window.YuboRollcallRoster && typeof window.YuboRollcallRoster.loadYuboClasses === 'function')
    ? window.YuboRollcallRoster.loadYuboClasses()
    : null;
  const isYuboMode = Boolean(yuboData && Array.isArray(yuboData.classes) && yuboData.classes.length > 0);
  const yuboStore = isYuboMode ? window.YuboRollcallRoster.createSessionStore(yuboData) : null;
  let yuboPanelApi = null;

  function loadState() {
    if (isYuboMode) {
      // 育博规则：每次打开点名工具默认【不勾选任何学生】，不持久化勾选名单
      let showNames = false;
      let muted = false;
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          showNames = Boolean(parsed.showNames);
          muted = Boolean(parsed.muted);
        }
      } catch (_) {}
      return {
        roster: [],
        caught: [],
        showNames,
        muted
      };
    }
    try {
      const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('fish_rollcall_state_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.roster) && parsed.roster.length > 0) {
          return {
            roster: parsed.roster,
            caught: Array.isArray(parsed.caught) ? parsed.caught : [],
            showNames: Boolean(parsed.showNames),
            muted: Boolean(parsed.muted)
          };
        }
      }
    } catch (_) {}
    return {
      roster: [...DEFAULT_ROSTER],
      caught: [],
      showNames: false,
      muted: false
    };
  }

  const state = loadState();
  audio.muted = state.muted;

  function saveState() {
    try {
      if (isYuboMode) {
        // 育博模式下仅保存UI偏好（盲钓/静音），绝不持久化勾选名单或写入育博库
        localStorage.setItem(STORAGE_KEY, JSON.stringify({
          showNames: state.showNames,
          muted: audio.muted
        }));
        return;
      }
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        roster: state.roster,
        caught: state.caught,
        showNames: state.showNames,
        muted: audio.muted
      }));
    } catch (_) {}
  }

  function getRemainingStudents() {
    const caughtNames = new Set(state.caught.map(c => c.name));
    return state.roster.filter(name => !caughtNames.has(name));
  }

  // Build an evenly shuffled species assignment map so ALL 18 species appear brightly!
  const speciesMap = new Map();
  function assignSpeciesEvenly(names) {
    const deck = [];
    const total = names.length;
    while (deck.length < total) {
      const batch = FISH_SPECIES.map(s => s.id);
      for (let i = batch.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [batch[i], batch[j]] = [batch[j], batch[i]];
      }
      deck.push(...batch);
    }
    names.forEach((name, idx) => {
      if (!speciesMap.has(name)) {
        speciesMap.set(name, deck[idx]);
      }
    });
  }

  // ---------- DOM Refs ----------
  const canvas = document.getElementById('pond-canvas');
  const ctx = canvas.getContext('2d');
  const statusLine = document.getElementById('status-line');
  const countRemainingEl = document.getElementById('count-remaining');
  const countCaughtEl = document.getElementById('count-caught');
  const btnModeToggle = document.getElementById('btn-mode-toggle');
  const modeIcon = document.getElementById('mode-icon');
  const modeLabel = document.getElementById('mode-label');
  const btnSound = document.getElementById('btn-sound');
  const soundIcon = document.getElementById('sound-icon');
  const btnRoster = document.getElementById('btn-roster');
  const btnCastOne = document.getElementById('btn-cast-one');
  const btnCastThree = document.getElementById('btn-cast-three');
  const btnResetPond = document.getElementById('btn-reset-pond');

  const revealOverlay = document.getElementById('reveal-overlay');
  const revealFishImg = document.getElementById('reveal-fish-img');
  const revealSpecies = document.getElementById('reveal-species');
  const revealName = document.getElementById('reveal-name');
  const revealPrompt = document.getElementById('reveal-prompt');
  const btnRevealClose = document.getElementById('btn-reveal-close');
  const btnReturnFish = document.getElementById('btn-return-fish');
  const btnKeepFish = document.getElementById('btn-keep-fish');

  const multiOverlay = document.getElementById('multi-overlay');
  const multiGrid = document.getElementById('multi-grid');
  const btnMultiClose = document.getElementById('btn-multi-close');
  const btnMultiReturn = document.getElementById('btn-multi-return');
  const btnMultiKeep = document.getElementById('btn-multi-keep');

  const rosterDrawer = document.getElementById('roster-drawer');
  const drawerBackdrop = document.getElementById('drawer-backdrop');
  const btnDrawerClose = document.getElementById('btn-drawer-close');
  const tabBtns = document.querySelectorAll('.tab-btn');
  const tabPanelCreel = document.getElementById('tab-panel-creel');
  const tabPanelEdit = document.getElementById('tab-panel-edit');
  const tabCaughtCount = document.getElementById('tab-caught-count');
  const tabTotalCount = document.getElementById('tab-total-count');
  const creelHeadline = document.getElementById('creel-headline');
  const creelSubline = document.getElementById('creel-subline');
  const caughtList = document.getElementById('caught-list');
  const btnDrawerReset = document.getElementById('btn-drawer-reset');
  const rosterTextarea = document.getElementById('roster-textarea');
  const editorParseCount = document.getElementById('editor-parse-count');
  const btnLoadDemo = document.getElementById('btn-load-demo');
  const btnSaveRoster = document.getElementById('btn-save-roster');
  const yuboRosterBox = document.getElementById('yubo-roster-box');
  const yuboRosterMount = document.getElementById('yubo-roster-mount');
  const btnApplyYuboRoster = document.getElementById('btn-apply-yubo-roster');
  const legacyRosterBox = document.getElementById('legacy-roster-box');
  const toastEl = document.getElementById('toast');

  // Mount Yubo checklist panel immediately when inside Yubo
  if (isYuboMode && yuboRosterBox && legacyRosterBox && yuboRosterMount) {
    yuboRosterBox.style.display = 'flex';
    legacyRosterBox.style.display = 'none';
    yuboPanelApi = window.YuboRollcallRoster.renderChecklistPanel(yuboRosterMount, {
      store: yuboStore,
      theme: 'cream',
      maxHeight: '280px'
    });
  }

  let toastTimer = null;
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.add('hidden'), 2200);
  }

  // ---------- Stage Sizing ----------
  let W = window.innerWidth;
  let H = window.innerHeight;
  let DPR = Math.min(window.devicePixelRatio || 1, 2);

  function getPondBounds() {
    return {
      left: W * 0.145,
      right: W * 0.855,
      top: Math.max(96, H * 0.16),
      bottom: H - Math.max(122, H * 0.21)
    };
  }

  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    canvas.style.width = `${W}px`;
    canvas.style.height = `${H}px`;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  // ---------- Entities & Particles ----------
  let fishEntities = [];
  let ripples = [];
  let droplets = [];
  let bubbles = [];
  let sparkles = [];
  let petals = [];
  let causticBlobs = [];
  let hoveredFish = null;

  function initAmbience() {
    sparkles = Array.from({ length: 22 }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      phase: Math.random() * Math.PI * 2,
      speed: 0.8 + Math.random() * 1.5,
      r: 2 + Math.random() * 3.8
    }));
    petals = Array.from({ length: 7 }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      vx: 7 + Math.random() * 10,
      vy: 3 + Math.random() * 5,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.55,
      size: 6 + Math.random() * 5.5
    }));
    causticBlobs = Array.from({ length: 7 }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      r: 100 + Math.random() * 140,
      phase: Math.random() * Math.PI * 2,
      speed: 0.25 + Math.random() * 0.25
    }));
  }
  initAmbience();

  function spawnRipple(x, y, maxR = 64, color = 'rgba(255,255,255,0.68)', lineW = 2.4) {
    ripples.push({ x, y, r: 6, maxR, alpha: 0.88, color, lineW });
  }

  function spawnSplash(x, y, count = 16, golden = false) {
    spawnRipple(x, y, 86, 'rgba(255, 255, 255, 0.88)', 3.2);
    spawnRipple(x, y, 54, golden ? 'rgba(255, 232, 138, 0.85)' : 'rgba(182, 245, 240, 0.78)', 2.4);
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const spd = 80 + Math.random() * 160;
      droplets.push({
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 135 - Math.random() * 95,
        g: 450,
        r: 2.8 + Math.random() * 4.5,
        life: 0.48 + Math.random() * 0.36,
        age: 0,
        color: (golden && i % 2 === 0) ? '#ffe37a' : (i % 3 === 0 ? '#fff9e6' : '#d8fffa')
      });
    }
  }

  function syncFishEntities() {
    const remaining = getRemainingStudents();
    assignSpeciesEvenly(state.roster);
    const bounds = getPondBounds();
    const existingByName = new Map(fishEntities.map(f => [f.name, f]));

    // Responsive scale so fish look bold & charming on classroom projectors
    const scaleFactor = Math.max(0.88, Math.min(1.22, Math.min(W / 1280, H / 720)));

    // Spread initial spawn points nicely using loose grid jitter to avoid clumping
    const cols = Math.ceil(Math.sqrt(Math.max(1, remaining.length) * 1.6));
    const rows = Math.ceil(Math.max(1, remaining.length) / cols);
    const cellW = (bounds.right - bounds.left) / cols;
    const cellH = (bounds.bottom - bounds.top) / rows;

    fishEntities = remaining.map((name, i) => {
      const prev = existingByName.get(name);
      if (prev) return prev;

      const speciesId = speciesMap.get(name) ?? (i % FISH_SPECIES.length);
      const col = i % cols;
      const row = Math.floor(i / cols);
      const sx = bounds.left + cellW * (col + 0.25 + Math.random() * 0.5);
      const sy = bounds.top + cellH * (row + 0.25 + Math.random() * 0.5);
      const angle = (Math.random() > 0.5 ? 0 : Math.PI) + (Math.random() - 0.5) * 0.7;
      const speed = 30 + Math.random() * 24;
      const baseScale = (0.235 + Math.random() * 0.04) * scaleFactor;
      return {
        name,
        speciesId,
        x: sx,
        y: sy,
        angle,
        targetAngle: angle,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        facing: Math.cos(angle) >= 0 ? 1 : -1,
        speed,
        baseScale,
        scale: baseScale,
        phase: Math.random() * Math.PI * 2,
        wiggleSpeed: 4.4 + Math.random() * 2.2,
        turnTimer: 2.0 + Math.random() * 4.0,
        targetX: null,
        targetY: null,
        caughtLift: 0,
        caughtRot: 0,
        leapStartX: 0,
        leapStartY: 0,
        thrashPhase: 0,
        bubbleTimer: 0.4 + Math.random() * 0.8
      };
    });
  }

  // ---------- Physics-Driven Bamboo Fishing Rod ----------
  // Placed cleanly on lower-right side so the center pond & buttons stay unobstructed!
  const fishing = {
    // 'idle' | 'windup' | 'casting' | 'approaching' | 'nibbling' | 'bite' | 'fight' | 'reeling' | 'revealed'
    phase: 'idle',
    t: 0,
    bobberStartX: 0,
    bobberStartY: 0,
    bobberX: 0,
    bobberY: 0,
    bobberTargetX: 0,
    bobberTargetY: 0,
    bobberDip: 0,
    targetFish: null,
    nibbleCount: 0,
    nextNibbleAt: 0,
    // Dynamic rod spline state
    rodBaseAngle: -2.18,      // pointing up-left across the pond
    rodTargetAngle: -2.18,
    rodAngleVel: 0,
    rodFlex: 0.1,             // positive bends downward toward the water
    rodTargetFlex: 0.1,
    rodFlexVel: 0,
    rodTipX: 0,
    rodTipY: 0,
    shake: 0,
    pendingCatch: null,
    pendingMulti: null,
    isMultiMode: false,
    lineTension: 0
  };

  function getRodOrigin() {
    return {
      x: W * 0.81,
      y: H + 16
    };
  }

  function getRodLength() {
    return Math.min(340, Math.max(220, Math.min(W * 0.28, H * 0.44)));
  }

  function computeRodGeometry() {
    const origin = getRodOrigin();
    const len = getRodLength();
    const a = fishing.rodBaseAngle;
    const ux = Math.cos(a);
    const uy = Math.sin(a);
    // Normal pointing downward/toward pond water
    const nx = -uy;
    const ny = ux;
    const bendSide = ny >= 0 ? 1 : -1; // always bend downward under gravity/fish pull
    const flexPx = fishing.rodFlex * len * 0.46 * bendSide;

    // Control point around 62% along the shaft (real fishing rods flex mostly in the upper third!)
    const ctrlX = origin.x + ux * len * 0.62;
    const ctrlY = origin.y + uy * len * 0.62;

    // Exact tip curves gracefully with flex
    const tipX = origin.x + ux * len + nx * flexPx - ux * Math.abs(fishing.rodFlex) * len * 0.14;
    const tipY = origin.y + uy * len + ny * flexPx - uy * Math.abs(fishing.rodFlex) * len * 0.14;

    fishing.rodTipX = tipX;
    fishing.rodTipY = tipY;
    return { origin, ctrlX, ctrlY, tipX, tipY, angle: a };
  }

  function drawCurvedBambooRod() {
    const { origin, ctrlX, ctrlY, tipX, tipY } = computeRodGeometry();

    ctx.save();
    // Subtle soft drop shadow on water below rod
    ctx.strokeStyle = 'rgba(10, 44, 42, 0.22)';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(origin.x + 12, origin.y + 18);
    ctx.quadraticCurveTo(ctrlX + 12, ctrlY + 26, tipX + 14, tipY + 34);
    ctx.stroke();

    // Draw tapered bamboo rod using segmented strokes from thick cork handle to delicate tip
    const segs = 26;
    const pts = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const omt = 1 - t;
      pts.push({
        x: omt * omt * origin.x + 2 * omt * t * ctrlX + t * t * tipX,
        y: omt * omt * origin.y + 2 * omt * t * ctrlY + t * t * tipY
      });
    }

    // Dark brown outer storybook outline
    for (let i = 0; i < segs; i++) {
      const t = i / segs;
      const w = 16 * (1 - t * 0.78);
      ctx.strokeStyle = '#3f2515';
      ctx.lineWidth = w + 4.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pts[i].x, pts[i].y);
      ctx.lineTo(pts[i + 1].x, pts[i + 1].y);
      ctx.stroke();
    }

    // Warm golden bamboo shaft gradient
    for (let i = 0; i < segs; i++) {
      const t = i / segs;
      const w = 16 * (1 - t * 0.78);
      // Cork handle wrap on bottom 18%
      ctx.strokeStyle = t < 0.19 ? '#c68c53' : (t < 0.6 ? '#dfa852' : '#ebd07e');
      ctx.lineWidth = w;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pts[i].x, pts[i].y);
      ctx.lineTo(pts[i + 1].x, pts[i + 1].y);
      ctx.stroke();
    }

    // Bamboo nodes & twine rings
    [0.19, 0.34, 0.50, 0.65, 0.79, 0.91].forEach(nt => {
      const idx = Math.min(segs - 1, Math.floor(nt * segs));
      const p0 = pts[idx], p1 = pts[idx + 1];
      const ang = Math.atan2(p1.y - p0.y, p1.x - p0.x) + Math.PI / 2;
      const r = 8 * (1 - nt * 0.72) + 1.5;
      ctx.strokeStyle = '#5c3820';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(p0.x - Math.cos(ang) * r, p0.y - Math.sin(ang) * r);
      ctx.lineTo(p0.x + Math.cos(ang) * r, p0.y + Math.sin(ang) * r);
      ctx.stroke();
    });

    // Glossy red tip cap eyelet
    ctx.fillStyle = '#e55c37';
    ctx.strokeStyle = '#3f2515';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(tipX, tipY, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  function aimAngleTo(tx, ty) {
    const o = getRodOrigin();
    const raw = Math.atan2(ty - o.y, tx - o.x);
    // Clamp gracefully within pond sweep arc
    return Math.max(-2.72, Math.min(-1.72, raw));
  }

  function startCast(specificFish = null, multiCount = 1) {
    if (fishing.phase !== 'idle') return;
    if (isYuboMode && state.roster.length === 0) {
      openDrawer('edit');
      showToast('请先选择班级并勾选本轮学生（或点「全选」）');
      return;
    }
    const remaining = getRemainingStudents();
    if (remaining.length === 0) {
      showToast('池塘里的鱼儿都钓完啦！点「放回重钓」再来一轮吧');
      return;
    }

    if (multiCount > 1) {
      const pool = [...fishEntities];
      const picks = [];
      const count = Math.min(multiCount, pool.length);
      for (let i = 0; i < count; i++) {
        const idx = Math.floor(Math.random() * pool.length);
        picks.push(pool.splice(idx, 1)[0]);
      }
      fishing.isMultiMode = true;
      fishing.pendingMulti = picks;
      const aimX = W * 0.48 + (Math.random() - 0.5) * W * 0.2;
      const aimY = H * 0.44 + (Math.random() - 0.5) * H * 0.14;
      beginWindup(picks[0], aimX, aimY);
      statusLine.textContent = '蓄力甩竿！丰收三连钓来啦～';
      return;
    }

    fishing.isMultiMode = false;
    fishing.pendingMulti = null;
    const target = specificFish || fishEntities[Math.floor(Math.random() * fishEntities.length)];
    if (!target) return;
    const bounds = getPondBounds();
    const aimX = Math.max(bounds.left + 26, Math.min(bounds.right - 26, target.x + Math.cos(target.angle) * 28));
    const aimY = Math.max(bounds.top + 26, Math.min(bounds.bottom - 26, target.y - 6));
    beginWindup(target, aimX, aimY);
    statusLine.textContent = '后拉蓄力中…准备抛竿！';
  }

  function beginWindup(targetFish, aimX, aimY) {
    fishing.phase = 'windup';
    fishing.t = 0;
    fishing.targetFish = targetFish;
    fishing.bobberTargetX = aimX;
    fishing.bobberTargetY = aimY;
    fishing.bobberDip = 0;
    fishing.nibbleCount = 0;
    fishing.lineTension = 0;
    btnCastOne.disabled = true;
    btnCastThree.disabled = true;
    audio.playWindup();
  }

  function openSingleReveal(fishObj) {
    const sp = FISH_SPECIES[fishObj.speciesId] || FISH_SPECIES[0];
    fishing.pendingCatch = fishObj;
    revealFishImg.src = images.fish[sp.id].src;
    revealSpecies.textContent = sp.title;
    revealSpecies.style.borderColor = sp.color;
    revealName.textContent = fishObj.name;
    revealPrompt.textContent = CLASS_PROMPTS[Math.floor(Math.random() * CLASS_PROMPTS.length)];
    revealOverlay.classList.remove('hidden');
    revealOverlay.setAttribute('aria-hidden', 'false');
    audio.playCatchFanfare();
    statusLine.textContent = `钓到啦！是 ${fishObj.name}（${sp.title}）`;
  }

  function openMultiReveal(picks) {
    fishing.pendingMulti = picks;
    multiGrid.innerHTML = picks.map(f => {
      const sp = FISH_SPECIES[f.speciesId] || FISH_SPECIES[0];
      return `
        <div class="multi-item">
          <img src="${images.fish[sp.id].src}" alt="${sp.title}" />
          <span class="m-species">${sp.title}</span>
          <div class="m-name">${f.name}</div>
        </div>
      `;
    }).join('');
    multiOverlay.classList.remove('hidden');
    multiOverlay.setAttribute('aria-hidden', 'false');
    audio.playCatchFanfare();
    statusLine.textContent = `丰收三连钓：${picks.map(p => p.name).join('、')}`;
  }

  function finishFishingCycle() {
    fishing.phase = 'idle';
    fishing.targetFish = null;
    fishing.pendingCatch = null;
    fishing.pendingMulti = null;
    fishing.isMultiMode = false;
    fishing.rodTargetAngle = -2.18;
    fishing.rodTargetFlex = 0.08;
    fishing.lineTension = 0;
    btnCastOne.disabled = false;
    btnCastThree.disabled = false;
    updateHUD();
    const rem = getRemainingStudents().length;
    statusLine.textContent = rem > 0
      ? '点击池中小鱼，或按下「抛竿点名」'
      : '全部点完啦！点「放回重钓」开启新一轮';
  }

  function keepCurrentCatch() {
    if (fishing.pendingCatch) {
      const f = fishing.pendingCatch;
      if (!state.caught.some(c => c.name === f.name)) {
        state.caught.unshift({
          name: f.name,
          speciesId: f.speciesId,
          time: new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
        });
      }
      saveState();
      syncFishEntities();
      revealOverlay.classList.add('hidden');
      revealOverlay.setAttribute('aria-hidden', 'true');
      showToast(`已将 ${f.name} 收进鱼篓`);
      finishFishingCycle();
    }
  }

  function returnCurrentCatch() {
    if (fishing.pendingCatch) {
      const f = fishing.pendingCatch;
      f.caughtLift = 0;
      f.caughtRot = 0;
      f.scale = f.baseScale;
      revealOverlay.classList.add('hidden');
      revealOverlay.setAttribute('aria-hidden', 'true');
      showToast(`${f.name} 扑通游回池塘啦`);
      finishFishingCycle();
    }
  }

  function keepMultiCatch() {
    if (fishing.pendingMulti) {
      const time = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
      fishing.pendingMulti.forEach(f => {
        if (!state.caught.some(c => c.name === f.name)) {
          state.caught.unshift({ name: f.name, speciesId: f.speciesId, time });
        }
      });
      saveState();
      syncFishEntities();
      multiOverlay.classList.add('hidden');
      multiOverlay.setAttribute('aria-hidden', 'true');
      showToast(`已收进 ${fishing.pendingMulti.length} 位同学到鱼篓`);
      finishFishingCycle();
    }
  }

  function returnMultiCatch() {
    if (fishing.pendingMulti) {
      fishing.pendingMulti.forEach(f => {
        f.caughtLift = 0;
        f.caughtRot = 0;
        f.scale = f.baseScale;
      });
      multiOverlay.classList.add('hidden');
      multiOverlay.setAttribute('aria-hidden', 'true');
      showToast('三位同学都游回池塘啦');
      finishFishingCycle();
    }
  }

  // ---------- HUD & Drawer ----------
  function updateHUD() {
    const remaining = getRemainingStudents().length;
    const caught = state.caught.length;
    countRemainingEl.textContent = String(remaining);
    countCaughtEl.textContent = String(caught);
    tabCaughtCount.textContent = String(caught);
    tabTotalCount.textContent = String(state.roster.length);

    modeIcon.textContent = state.showNames ? '👀' : '🙈';
    modeLabel.textContent = state.showNames ? '明牌' : '盲钓';
    soundIcon.textContent = audio.muted ? '🔇' : '🔊';

    if (caught === 0) {
      creelHeadline.textContent = '鱼篓还是空的';
      creelSubline.textContent = '快抛竿钓起第一位同学吧！';
    } else {
      creelHeadline.textContent = `已钓起 ${caught} 位同学`;
      creelSubline.textContent = `池中还有 ${remaining} 条小鱼在游动`;
    }

    caughtList.innerHTML = state.caught.length === 0
      ? '<li style="text-align:center;color:#9b836b;padding:24px 0;font-size:14px;">暂无记录</li>'
      : state.caught.map((item, idx) => {
          const sp = FISH_SPECIES[item.speciesId % FISH_SPECIES.length];
          return `
            <li class="caught-item">
              <img src="assets/fish/fish_${sp.id}.png" alt="${sp.title}" />
              <div class="ci-info">
                <div class="ci-name">${item.name}</div>
                <div class="ci-meta">${sp.title} · ${item.time || '刚刚'}</div>
              </div>
              <button class="ci-back" data-return-idx="${idx}" type="button">放回</button>
            </li>
          `;
        }).join('');
  }

  caughtList.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-return-idx]');
    if (!btn) return;
    const idx = Number(btn.getAttribute('data-return-idx'));
    const removed = state.caught.splice(idx, 1)[0];
    if (removed) {
      audio.playButton();
      saveState();
      syncFishEntities();
      updateHUD();
      showToast(`${removed.name} 游回池塘啦`);
    }
  });

  function openDrawer(tab = 'creel') {
    audio.playButton();
    if (isYuboMode) {
      if (yuboPanelApi) yuboPanelApi.refresh();
    } else {
      rosterTextarea.value = state.roster.join('\n');
      editorParseCount.textContent = String(state.roster.length);
    }
    setDrawerTab(tab);
    rosterDrawer.classList.remove('hidden');
    drawerBackdrop.classList.remove('hidden');
    rosterDrawer.setAttribute('aria-hidden', 'false');
  }

  if (btnApplyYuboRoster) {
    btnApplyYuboRoster.addEventListener('click', () => {
      if (!yuboStore) return;
      const selected = yuboStore.getSelectedNames();
      if (!selected.length) {
        showToast('请至少勾选 1 位学生再应用到池塘');
        return;
      }
      const unique = [...new Set(selected)];
      state.roster = unique;
      state.caught = [];
      speciesMap.clear();
      syncFishEntities();
      updateHUD();
      closeDrawer();
      audio.playPlop();
      spawnSplash(W * 0.5, H * 0.45, 22, true);
      showToast(`已从育博名单放入 ${unique.length} 条小鱼！`);
    });
  }

  function closeDrawer() {
    rosterDrawer.classList.add('hidden');
    drawerBackdrop.classList.add('hidden');
    rosterDrawer.setAttribute('aria-hidden', 'true');
  }

  function setDrawerTab(tab) {
    tabBtns.forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
    tabPanelCreel.classList.toggle('hidden', tab !== 'creel');
    tabPanelEdit.classList.toggle('hidden', tab !== 'edit');
  }

  tabBtns.forEach(b => b.addEventListener('click', () => {
    audio.playButton();
    setDrawerTab(b.dataset.tab);
  }));

  rosterTextarea.addEventListener('input', () => {
    editorParseCount.textContent = String(parseNames(rosterTextarea.value).length);
  });

  btnLoadDemo.addEventListener('click', () => {
    rosterTextarea.value = DEFAULT_ROSTER.join('\n');
    editorParseCount.textContent = String(DEFAULT_ROSTER.length);
    audio.playButton();
  });

  btnSaveRoster.addEventListener('click', () => {
    const names = parseNames(rosterTextarea.value);
    if (names.length === 0) {
      showToast('请至少输入一个学生姓名');
      return;
    }
    const unique = [...new Set(names)];
    state.roster = unique;
    speciesMap.clear();
    const validSet = new Set(unique);
    state.caught = state.caught.filter(c => validSet.has(c.name));
    saveState();
    syncFishEntities();
    updateHUD();
    closeDrawer();
    audio.playButton();
    showToast(`名单已更新，共 ${unique.length} 位同学！`);
  });

  function resetPondAll() {
    if (state.caught.length === 0) {
      showToast('所有小鱼都在池塘里啦！');
      return;
    }
    state.caught = [];
    saveState();
    syncFishEntities();
    updateHUD();
    audio.playPlop();
    spawnSplash(W * 0.5, H * 0.45, 24, true);
    showToast('全部小鱼都放回池塘啦！');
    if (fishing.phase === 'revealed') {
      revealOverlay.classList.add('hidden');
      multiOverlay.classList.add('hidden');
      finishFishingCycle();
    }
  }

  // ---------- Event Listeners ----------
  btnCastOne.addEventListener('click', () => startCast(null, 1));
  btnCastThree.addEventListener('click', () => startCast(null, 3));
  btnResetPond.addEventListener('click', resetPondAll);
  btnDrawerReset.addEventListener('click', resetPondAll);

  btnModeToggle.addEventListener('click', () => {
    state.showNames = !state.showNames;
    saveState();
    updateHUD();
    audio.playButton();
    showToast(state.showNames ? '已切换为「明牌模式」' : '已切换为「盲钓模式」');
  });

  btnSound.addEventListener('click', () => {
    audio.muted = !audio.muted;
    saveState();
    updateHUD();
    if (!audio.muted) audio.playButton();
  });

  btnRoster.addEventListener('click', () => openDrawer('creel'));
  btnDrawerClose.addEventListener('click', closeDrawer);
  drawerBackdrop.addEventListener('click', closeDrawer);

  btnKeepFish.addEventListener('click', keepCurrentCatch);
  btnReturnFish.addEventListener('click', returnCurrentCatch);
  btnRevealClose.addEventListener('click', keepCurrentCatch);

  btnMultiKeep.addEventListener('click', keepMultiCatch);
  btnMultiReturn.addEventListener('click', returnMultiCatch);
  btnMultiClose.addEventListener('click', keepMultiCatch);

  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT') return;
    if (e.code === 'Space') {
      e.preventDefault();
      if (!revealOverlay.classList.contains('hidden')) keepCurrentCatch();
      else if (!multiOverlay.classList.contains('hidden')) keepMultiCatch();
      else if (fishing.phase === 'idle') startCast(null, 1);
    } else if (e.code === 'Escape') {
      if (!rosterDrawer.classList.contains('hidden')) closeDrawer();
      else if (!revealOverlay.classList.contains('hidden')) keepCurrentCatch();
      else if (!multiOverlay.classList.contains('hidden')) keepMultiCatch();
    }
  });

  function findFishAt(px, py) {
    for (let i = fishEntities.length - 1; i >= 0; i--) {
      const f = fishEntities[i];
      const hitR = 54 * (f.scale / 0.25);
      const dx = px - f.x;
      const dy = py - f.y;
      if (dx * dx + dy * dy <= hitR * hitR) return f;
    }
    return null;
  }

  canvas.addEventListener('pointermove', (e) => {
    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    hoveredFish = fishing.phase === 'idle' ? findFishAt(px, py) : null;
    canvas.style.cursor = hoveredFish ? 'pointer' : (fishing.phase === 'idle' ? 'crosshair' : 'default');
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (fishing.phase !== 'idle') return;
    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const hit = findFishAt(px, py);
    if (hit) {
      spawnRipple(hit.x, hit.y, 50, 'rgba(255, 240, 175, 0.92)', 3);
      startCast(hit, 1);
    } else if (py > 85 && py < H - 105) {
      spawnRipple(px, py, 38, 'rgba(255, 255, 255, 0.6)', 1.9);
      audio.playButton();
    }
  });

  // ---------- Spring helper ----------
  function stepSpring(val, vel, target, stiffness, damping, dt) {
    const force = (target - val) * stiffness;
    vel += force * dt;
    vel *= Math.exp(-damping * dt);
    val += vel * dt;
    return [val, vel];
  }

  // ---------- Simulation Update ----------
  function update(dt) {
    const bounds = getPondBounds();
    const now = performance.now() / 1000;

    fishing.shake = Math.max(0, fishing.shake - dt * 34);

    // Update fishing rod state machine
    if (fishing.phase === 'idle') {
      fishing.rodTargetAngle = -2.18 + Math.sin(now * 1.1) * 0.035;
      fishing.rodTargetFlex = 0.09 + Math.sin(now * 1.7) * 0.02;
      fishing.lineTension = 0;
    } else if (fishing.phase === 'windup') {
      fishing.t += dt / 0.22;
      // Anticipation: pull rod BACK up-right before whipping forward!
      fishing.rodTargetAngle = -1.52;
      fishing.rodTargetFlex = -0.34;
      if (fishing.t >= 1) {
        computeRodGeometry();
        fishing.bobberStartX = fishing.rodTipX;
        fishing.bobberStartY = fishing.rodTipY;
        fishing.bobberX = fishing.rodTipX;
        fishing.bobberY = fishing.rodTipY;
        fishing.phase = 'casting';
        fishing.t = 0;
        fishing.rodTargetAngle = aimAngleTo(fishing.bobberTargetX, fishing.bobberTargetY);
        fishing.rodTargetFlex = 0.36;
        audio.playCast();
        statusLine.textContent = '甩竿飞出！';
      }
    } else if (fishing.phase === 'casting') {
      fishing.t += dt / 0.42;
      const p = Math.min(1, fishing.t);
      const ease = 1 - Math.pow(1 - p, 2.6);
      fishing.bobberX = fishing.bobberStartX + (fishing.bobberTargetX - fishing.bobberStartX) * ease;
      fishing.bobberY = fishing.bobberStartY + (fishing.bobberTargetY - fishing.bobberStartY) * ease - Math.sin(p * Math.PI) * 165;
      fishing.rodTargetFlex = (1 - p) * 0.28 + 0.06;
      if (Math.random() < 0.45) {
        droplets.push({
          x: fishing.bobberX, y: fishing.bobberY,
          vx: (Math.random() - 0.5) * 18, vy: -8, g: 40,
          r: 2.2, life: 0.25, age: 0, color: 'rgba(255,252,225,0.85)'
        });
      }
      if (p >= 1) {
        fishing.phase = 'approaching';
        fishing.t = 0;
        fishing.rodTargetFlex = 0.08;
        audio.playPlop();
        spawnSplash(fishing.bobberX, fishing.bobberY, 14, false);
        statusLine.textContent = '浮漂落水啦，看看哪条小鱼游过来了…';
      }
    } else if (fishing.phase === 'approaching') {
      fishing.t += dt;
      fishing.bobberDip = Math.sin(now * 4.5) * 2.5;
      const tf = fishing.targetFish;
      if (tf) {
        tf.targetX = fishing.bobberX;
        tf.targetY = fishing.bobberY + 14;
        const d = Math.hypot(tf.x - fishing.bobberX, tf.y - fishing.bobberY);
        if (d < 56 || fishing.t > 1.25) {
          fishing.phase = 'nibbling';
          fishing.t = 0;
          fishing.nibbleCount = 0;
          fishing.nextNibbleAt = 0.16;
        }
      } else {
        fishing.phase = 'bite';
        fishing.t = 0;
      }
    } else if (fishing.phase === 'nibbling') {
      fishing.t += dt;
      fishing.bobberDip *= Math.pow(0.03, dt);
      fishing.rodTargetFlex = 0.12 + fishing.bobberDip * 0.015;
      if (fishing.t >= fishing.nextNibbleAt) {
        fishing.nibbleCount++;
        fishing.bobberDip = 12;
        fishing.rodFlexVel += 2.2;
        spawnRipple(fishing.bobberX, fishing.bobberY, 50, 'rgba(255,255,255,0.82)', 2.6);
        audio.playNibble();
        if (fishing.nibbleCount >= 2) {
          fishing.phase = 'bite';
          fishing.t = 0;
          fishing.shake = 9;
          fishing.bobberDip = 20;
          fishing.rodTargetFlex = 0.86;
          fishing.lineTension = 1;
          audio.playBite();
          spawnSplash(fishing.bobberX, fishing.bobberY, 24, true);
          statusLine.textContent = '咬钩啦！快收竿！';
        } else {
          fishing.nextNibbleAt = fishing.t + 0.36 + Math.random() * 0.2;
        }
      }
    } else if (fishing.phase === 'bite') {
      fishing.t += dt;
      // Intense fight tremor: rod bends sharply & shakes!
      fishing.rodTargetFlex = 0.92 + Math.sin(fishing.t * 44) * 0.14;
      fishing.rodTargetAngle = aimAngleTo(fishing.bobberX, fishing.bobberY) + Math.sin(fishing.t * 32) * 0.035;
      fishing.bobberDip = 15 + Math.sin(fishing.t * 42) * 6;
      fishing.lineTension = 1;
      if (Math.random() < 0.55) {
        spawnRipple(fishing.bobberX + (Math.random() - 0.5) * 20, fishing.bobberY + (Math.random() - 0.5) * 10, 44, 'rgba(255,255,255,0.75)', 2.2);
      }
      if (fishing.t >= 0.58) {
        fishing.phase = 'reeling';
        fishing.t = 0;
        fishing.rodTargetAngle = -2.02;
        fishing.rodTargetFlex = 0.65;
        if (fishing.targetFish) {
          fishing.targetFish.leapStartX = fishing.targetFish.x;
          fishing.targetFish.leapStartY = fishing.targetFish.y;
          spawnSplash(fishing.targetFish.x, fishing.targetFish.y, 26, true);
        }
        audio.playLeap();
      }
    } else if (fishing.phase === 'reeling') {
      fishing.t += dt / 0.66;
      const p = Math.min(1, fishing.t);
      const easeOut = 1 - Math.pow(1 - p, 2.5);
      const tf = fishing.targetFish;
      if (tf) {
        const destX = W * 0.5;
        const destY = H * 0.41;
        tf.x = tf.leapStartX + (destX - tf.leapStartX) * easeOut;
        tf.y = tf.leapStartY + (destY - tf.leapStartY) * easeOut;
        // High joyous parabolic leap out of the pond!
        tf.caughtLift = Math.sin(p * Math.PI) * Math.min(200, H * 0.27);
        tf.caughtRot = Math.sin(p * Math.PI * 2) * 0.24 - (1 - p) * 0.35;
        tf.scale = tf.baseScale + easeOut * 0.34;
        if (Math.random() < 0.65) {
          droplets.push({
            x: tf.x + (Math.random() - 0.5) * 44,
            y: tf.y - tf.caughtLift + (Math.random() - 0.5) * 20,
            vx: (Math.random() - 0.5) * 120,
            vy: -50 - Math.random() * 90,
            g: 320,
            r: 3 + Math.random() * 3.8,
            life: 0.48,
            age: 0,
            color: Math.random() > 0.38 ? '#ffe58f' : '#ffffff'
          });
        }
      }
      fishing.rodTargetFlex = (1 - p) * 0.62 + 0.08;
      if (p >= 1) {
        fishing.phase = 'revealed';
        fishing.lineTension = 0;
        if (fishing.isMultiMode && fishing.pendingMulti) {
          openMultiReveal(fishing.pendingMulti);
        } else if (tf) {
          openSingleReveal(tf);
        }
      }
    }

    // Advance rod spring physics
    [fishing.rodBaseAngle, fishing.rodAngleVel] = stepSpring(
      fishing.rodBaseAngle, fishing.rodAngleVel, fishing.rodTargetAngle, 130, 12, dt
    );
    [fishing.rodFlex, fishing.rodFlexVel] = stepSpring(
      fishing.rodFlex, fishing.rodFlexVel, fishing.rodTargetFlex, 150, 10, dt
    );

    // Update swimming fish with smooth turning & wake bubbles
    for (const f of fishEntities) {
      f.phase += dt * f.wiggleSpeed;

      if ((fishing.phase === 'reeling' || fishing.phase === 'revealed') && f === fishing.targetFish) {
        continue;
      }

      if (fishing.phase === 'bite' && f === fishing.targetFish) {
        // Energetic splashing fight near bobber!
        f.thrashPhase += dt * 28;
        f.x += (fishing.bobberX + Math.sin(f.thrashPhase) * 14 - f.x) * dt * 12;
        f.y += (fishing.bobberY + 12 + Math.cos(f.thrashPhase * 1.3) * 8 - f.y) * dt * 12;
        f.angle = Math.sin(f.thrashPhase * 0.7) * 0.5 + (f.facing < 0 ? Math.PI : 0);
        continue;
      }

      if (fishing.phase === 'approaching' && f === fishing.targetFish && f.targetX != null) {
        const dx = f.targetX - f.x;
        const dy = f.targetY - f.y;
        f.targetAngle = Math.atan2(dy, dx);
        const targetSpd = 175;
        let diff = f.targetAngle - f.angle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        f.angle += diff * Math.min(1, dt * 6.5);
        f.vx = Math.cos(f.angle) * targetSpd;
        f.vy = Math.sin(f.angle) * targetSpd;
      } else {
        f.turnTimer -= dt;
        if (f.turnTimer <= 0) {
          f.turnTimer = 2.6 + Math.random() * 4.5;
          f.targetAngle = f.angle + (Math.random() - 0.5) * 1.2;
        }
        // Soft repulsion from bobber for non-target fish
        if (fishing.phase !== 'idle' && f !== fishing.targetFish) {
          const dx = f.x - fishing.bobberX;
          const dy = f.y - fishing.bobberY;
          const d = Math.hypot(dx, dy);
          if (d < 105 && d > 1) {
            f.targetAngle = Math.atan2(dy, dx);
          }
        }
        // Smooth boundary steering
        const pad = 44;
        if (f.x < bounds.left + pad) f.targetAngle = (Math.random() - 0.5) * 0.8;
        if (f.x > bounds.right - pad) f.targetAngle = Math.PI + (Math.random() - 0.5) * 0.8;
        if (f.y < bounds.top + pad) f.targetAngle = Math.PI * 0.5 + (Math.random() - 0.5) * 0.9;
        if (f.y > bounds.bottom - pad) f.targetAngle = -Math.PI * 0.5 + (Math.random() - 0.5) * 0.9;

        let diff = f.targetAngle - f.angle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        f.angle += diff * Math.min(1, dt * 2.2);
        f.vx = Math.cos(f.angle) * f.speed;
        f.vy = Math.sin(f.angle) * f.speed;
      }

      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.x = Math.max(bounds.left, Math.min(bounds.right, f.x));
      f.y = Math.max(bounds.top, Math.min(bounds.bottom, f.y));
      if (Math.abs(f.vx) > 5) f.facing = f.vx >= 0 ? 1 : -1;

      // Wake ripples & tiny bubbles
      f.bubbleTimer -= dt;
      if (f.bubbleTimer <= 0) {
        f.bubbleTimer = 0.65 + Math.random() * 1.1;
        bubbles.push({
          x: f.x - f.facing * 24,
          y: f.y + (Math.random() - 0.5) * 10,
          r: 2 + Math.random() * 2.8,
          alpha: 0.58,
          vy: -12 - Math.random() * 12
        });
      }
      if (Math.random() < dt * 0.28) {
        spawnRipple(f.x - f.facing * 22, f.y + 8, 30, 'rgba(255,255,255,0.26)', 1.4);
      }

      const desiredScale = f === hoveredFish ? f.baseScale * 1.18 : f.baseScale;
      if (fishing.phase !== 'reeling' && fishing.phase !== 'revealed') {
        f.scale += (desiredScale - f.scale) * dt * 10;
      }
    }

    // Ripples
    for (let i = ripples.length - 1; i >= 0; i--) {
      const r = ripples[i];
      r.r += (r.maxR - r.r) * dt * 2.9 + dt * 14;
      r.alpha -= dt * 0.92;
      if (r.alpha <= 0.02 || r.r >= r.maxR) ripples.splice(i, 1);
    }

    // Bubbles
    for (let i = bubbles.length - 1; i >= 0; i--) {
      const b = bubbles[i];
      b.y += b.vy * dt;
      b.alpha -= dt * 0.48;
      if (b.alpha <= 0.02) bubbles.splice(i, 1);
    }

    // Droplets
    for (let i = droplets.length - 1; i >= 0; i--) {
      const d = droplets[i];
      d.age += dt;
      d.vy += d.g * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      if (d.age >= d.life) droplets.splice(i, 1);
    }

    // Floating petals
    for (const p of petals) {
      p.x += p.vx * dt;
      p.y += p.vy * dt + Math.sin(now + p.rot) * 6 * dt;
      p.rot += p.vrot * dt;
      if (p.x > W + 24) p.x = -24;
      if (p.y > H + 24) p.y = -24;
    }
  }

  // ---------- Render ----------
  function drawBackgroundCover() {
    const bg = images.bg;
    if (!bg.complete || !bg.naturalWidth) {
      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, '#3ca09a');
      grad.addColorStop(1, '#1c6c6a');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
      return;
    }
    const iw = bg.naturalWidth;
    const ih = bg.naturalHeight;
    const scale = Math.max(W / iw, H / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    ctx.drawImage(bg, (W - dw) / 2, (H - dh) / 2, dw, dh);
  }

  function drawDriftingCaustics(now) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const c of causticBlobs) {
      const x = c.x + Math.sin(now * c.speed + c.phase) * 38;
      const y = c.y + Math.cos(now * c.speed * 0.8 + c.phase) * 26;
      const grad = ctx.createRadialGradient(x, y, 4, x, y, c.r);
      grad.addColorStop(0, 'rgba(255, 250, 200, 0.085)');
      grad.addColorStop(1, 'rgba(255, 250, 200, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, c.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawWaterSparkles(now) {
    ctx.save();
    for (const s of sparkles) {
      const a = (Math.sin(now * s.speed + s.phase) * 0.5 + 0.5) * 0.62;
      if (a < 0.09) continue;
      ctx.fillStyle = `rgba(255, 252, 218, ${a.toFixed(3)})`;
      const rr = s.r * (0.7 + a);
      ctx.beginPath();
      ctx.moveTo(s.x, s.y - rr * 2);
      ctx.quadraticCurveTo(s.x, s.y, s.x + rr * 2, s.y);
      ctx.quadraticCurveTo(s.x, s.y, s.x, s.y + rr * 2);
      ctx.quadraticCurveTo(s.x, s.y, s.x - rr * 2, s.y);
      ctx.quadraticCurveTo(s.x, s.y, s.x, s.y - rr * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawFish(f) {
    const img = images.fish[f.speciesId];
    if (!img || !img.complete || !img.naturalWidth) return;

    const bob = Math.sin(f.phase * 0.75) * 4.5;
    const squash = Math.sin(f.phase) * 0.05;
    const pitch = Math.sin(f.angle) * 0.24 * f.facing;
    const dw = img.naturalWidth * f.scale;
    const dh = img.naturalHeight * f.scale;
    const drawY = f.y + bob - f.caughtLift;

    ctx.save();
    // Directional sunlit underwater shadow (offset lower-right)
    const shadowAlpha = Math.max(0.06, 0.28 - f.caughtLift * 0.0014);
    ctx.fillStyle = `rgba(8, 42, 42, ${shadowAlpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(f.x + 8, f.y + 24, dw * 0.36, dh * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();

    // Soft golden spotlight ring on hover
    if (f === hoveredFish && fishing.phase === 'idle') {
      ctx.strokeStyle = 'rgba(255, 245, 178, 0.94)';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.ellipse(f.x, drawY, dw * 0.54, dh * 0.46, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Golden sun-halo behind leaping hooked fish!
    if (f === fishing.targetFish && fishing.phase === 'reeling') {
      const hg = ctx.createRadialGradient(f.x, drawY, 8, f.x, drawY, dw * 0.78);
      hg.addColorStop(0, 'rgba(255, 242, 165, 0.75)');
      hg.addColorStop(1, 'rgba(255, 242, 165, 0)');
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.arc(f.x, drawY, dw * 0.78, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.translate(f.x, drawY);
    ctx.scale(f.facing * (1 + squash), 1 - squash * 0.65);
    ctx.rotate(pitch + f.caughtRot * f.facing);
    ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
    ctx.restore();

    if (state.showNames && fishing.phase !== 'reeling' && fishing.phase !== 'revealed') {
      ctx.save();
      ctx.font = '800 13.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      const tw = ctx.measureText(f.name).width;
      const px = f.x - tw / 2 - 9;
      const py = drawY + dh * 0.42;
      ctx.fillStyle = 'rgba(255, 250, 236, 0.94)';
      ctx.strokeStyle = '#d4ad70';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(px, py, tw + 18, 24, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#4b2f1f';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(f.name, f.x, py + 12.5);
      ctx.restore();
    }
  }

  function drawPetals() {
    ctx.save();
    for (const p of petals) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = 'rgba(255, 206, 216, 0.82)';
      ctx.beginPath();
      ctx.ellipse(0, 0, p.size, p.size * 0.54, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawFishingLineAndBobber() {
    const tipX = fishing.rodTipX;
    const tipY = fishing.rodTipY;

    // In idle/windup, draw subtle short hanging line + bobber dangling gently from tip!
    if (fishing.phase === 'idle' || fishing.phase === 'windup') {
      const now = performance.now() / 1000;
      const sway = fishing.phase === 'windup' ? -18 : Math.sin(now * 2.2) * 8;
      const bx = tipX + sway;
      const by = tipY + 62;
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 240, 0.82)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(tipX, tipY);
      ctx.quadraticCurveTo((tipX + bx) / 2 + sway * 0.3, (tipY + by) / 2, bx, by - 10);
      ctx.stroke();
      drawBobberAt(bx, by, 30);
      ctx.restore();
      return;
    }

    // Active line connected seamlessly from exact curved rod tip to bobber (or leaping fish!)
    let endX = fishing.bobberX;
    let endY = fishing.bobberY + fishing.bobberDip;
    if (fishing.phase === 'reeling' && fishing.targetFish) {
      endX = fishing.targetFish.x;
      endY = fishing.targetFish.y - fishing.targetFish.caughtLift;
    }

    ctx.save();
    ctx.strokeStyle = fishing.lineTension > 0.5 ? '#fff8d4' : 'rgba(255, 255, 242, 0.9)';
    ctx.lineWidth = fishing.lineTension > 0.5 ? 2.4 : 1.9;
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    const sag = fishing.phase === 'reeling' || fishing.phase === 'bite'
      ? Math.sin(performance.now() * 0.05) * 3
      : 32;
    ctx.quadraticCurveTo((tipX + endX) / 2, (tipY + endY) / 2 + sag, endX, endY - 8);
    ctx.stroke();

    if (fishing.phase !== 'reeling') {
      drawBobberAt(endX, endY, fishing.phase === 'bite' ? 38 : 34);
    }

    // Juicy golden bite exclamation pop
    if (fishing.phase === 'bite') {
      ctx.font = '900 38px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff9df';
      ctx.strokeStyle = '#c94324';
      ctx.lineWidth = 6;
      ctx.strokeText('!', endX, endY - 38);
      ctx.fillText('!', endX, endY - 38);
    }
    ctx.restore();
  }

  function drawBobberAt(bx, by, size) {
    const bobImg = images.bobber;
    if (bobImg.complete && bobImg.naturalWidth) {
      const bh = size * (bobImg.naturalHeight / bobImg.naturalWidth);
      ctx.drawImage(bobImg, bx - size / 2, by - bh * 0.58, size, bh);
    } else {
      ctx.fillStyle = '#e55c37';
      ctx.beginPath();
      ctx.arc(bx, by, 10, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function render() {
    const now = performance.now() / 1000;
    ctx.save();
    if (fishing.shake > 0.2) {
      ctx.translate((Math.random() - 0.5) * fishing.shake, (Math.random() - 0.5) * fishing.shake);
    }

    drawBackgroundCover();
    drawDriftingCaustics(now);
    drawWaterSparkles(now);

    // Ripples
    for (const r of ripples) {
      ctx.save();
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = Math.max(0, r.alpha);
      ctx.lineWidth = r.lineW;
      ctx.beginPath();
      ctx.ellipse(r.x, r.y, r.r, r.r * 0.62, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Underwater wake bubbles
    for (const b of bubbles) {
      ctx.save();
      ctx.strokeStyle = `rgba(235, 255, 252, ${Math.max(0, b.alpha).toFixed(3)})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Fish sorted by depth Y
    const sorted = [...fishEntities].sort((a, b) => a.y - b.y);
    for (const f of sorted) {
      if (f === fishing.targetFish && (fishing.phase === 'reeling' || fishing.phase === 'revealed')) continue;
      if (!hasUsableFishImg(f.speciesId)) {
        // Fallback gently to one of the loaded sprites if a new sheet is still slicing
        const safeId = f.speciesId % 9;
        drawFish({ ...f, speciesId: safeId });
      } else {
        drawFish(f);
      }
    }

    drawPetals();

    // Always draw curved bamboo rod first, then exact connected fishing line & bobber!
    drawCurvedBambooRod();
    drawFishingLineAndBobber();

    // Hooked fish leaps prominently OVER the rod & water!
    if (fishing.targetFish && fishing.phase === 'reeling') {
      drawFish(fishing.targetFish);
    }

    // Splash droplets
    for (const d of droplets) {
      const a = 1 - d.age / d.life;
      ctx.fillStyle = d.color;
      ctx.globalAlpha = Math.max(0, a);
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r * a + 1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  let lastTs = performance.now();
  function loop(ts) {
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  syncFishEntities();
  updateHUD();
  if (isYuboMode && state.roster.length === 0) {
    statusLine.textContent = '请先点右上角「名单 / 鱼篓」勾选本轮学生';
  }
  requestAnimationFrame(loop);
})();
