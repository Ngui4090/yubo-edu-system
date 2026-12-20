/* =========================================================
 * 幸运刮刮乐 · 课堂点名
 * Pure HTML5 / Canvas / Web Audio — Zero dependencies
 * ========================================================= */

(() => {
  "use strict";

  const STORAGE_KEY = "lucky_scratch_classroom_v1";
  const STICKER_PATHS = [
    "assets/sticker-1.png",
    "assets/sticker-2.png",
    "assets/sticker-3.png",
    "assets/sticker-4.png",
  ];
  const FOIL_PATH = "assets/foil-texture.png";

  const SAMPLE_16 = [
    "林小雨", "陈思远", "张子轩", "王若曦",
    "李浩然", "周予安", "吴语桐", "赵明哲",
    "徐可欣", "孙嘉禾", "胡宇航", "朱诗涵",
    "郭俊杰", "何梦琪", "高梓豪", "罗思敏",
  ];

  const SAMPLE_40 = [
    "林小雨", "陈思远", "张子轩", "王若曦", "李浩然", "周予安", "吴语桐", "赵明哲",
    "徐可欣", "孙嘉禾", "胡宇航", "朱诗涵", "郭俊杰", "何梦琪", "高梓豪", "罗思敏",
    "郑星宇", "梁语诺", "谢天佑", "宋知夏", "唐铭泽", "许清妍", "邓书豪", "冯安然",
    "曹梓萱", "彭晨曦", "曾一鸣", "肖雨欣", "田锦程", "董乐怡", "袁浩宇", "潘若宁",
    "于明轩", "蒋心怡", "蔡泽宇", "余佳琪", "杜宇辰", "叶欣然", "程子墨", "苏沐阳",
  ];

  const AUTO_REVEAL_RATIO = 0.70;
  const GRID_COLS_MASK = 24;
  const GRID_ROWS_MASK = 14;

  // ---------------- State ----------------
  let state = loadState();
  let cards = []; // { id, slotIndex, name, theme, sticker, revealed, mask, scratchedCount, canvas, ctx, el }
  let foilImage = null;
  let foilLoaded = false;
  let toastTimer = null;
  let resizeRaf = null;
  let lastScratchSoundAt = 0;

  // AudioContext (created lazily on first gesture)
  let audioCtx = null;

  // ---------------- DOM Refs ----------------
  const stageEl = document.getElementById("stage");
  const gridEl = document.getElementById("card-grid");
  const emptyStateEl = document.getElementById("empty-state");
  const classNameBadge = document.getElementById("class-name-badge");
  const progressBadge = document.getElementById("progress-badge");

  const btnShuffle = document.getElementById("btn-shuffle");
  const btnRoster = document.getElementById("btn-roster");
  const btnSound = document.getElementById("btn-sound");
  const soundIcon = document.getElementById("sound-icon");
  const btnEmptyAdd = document.getElementById("btn-empty-add");

  const modalEl = document.getElementById("roster-modal");
  const btnModalClose = document.getElementById("btn-modal-close");
  const btnModalCancel = document.getElementById("btn-modal-cancel");
  const btnModalApply = document.getElementById("btn-modal-apply");
  const classSelect = document.getElementById("class-select");
  const btnNewClass = document.getElementById("btn-new-class");
  const btnRenameClass = document.getElementById("btn-rename-class");
  const btnDeleteClass = document.getElementById("btn-delete-class");
  const rosterTextarea = document.getElementById("roster-textarea");
  const parsedCountEl = document.getElementById("parsed-count");
  const dedupeNoteEl = document.getElementById("dedupe-note");
  const btnDedupe = document.getElementById("btn-dedupe");
  const btnSample = document.getElementById("btn-sample");
  const btnSampleBig = document.getElementById("btn-sample-big");
  const btnClearNames = document.getElementById("btn-clear-names");
  const chkShowNumbers = document.getElementById("chk-show-numbers");
  const toastEl = document.getElementById("toast");

  // FX Canvas
  const fxCanvas = document.getElementById("fx-canvas");
  const fxCtx = fxCanvas.getContext("2d");
  let particles = [];
  let fxRaf = null;

  // ---------------- Storage ----------------
  function defaultState() {
    return {
      activeClassId: "class-1",
      classes: [
        { id: "class-1", name: "三年一班", names: [...SAMPLE_16] },
      ],
      settings: {
        sound: true,
        showNumbers: true,
      },
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.classes) || parsed.classes.length === 0) {
        return defaultState();
      }
      if (!parsed.settings) {
        parsed.settings = { sound: true, showNumbers: true };
      }
      if (!parsed.classes.some((c) => c.id === parsed.activeClassId)) {
        parsed.activeClassId = parsed.classes[0].id;
      }
      return parsed;
    } catch {
      return defaultState();
    }
  }

  function saveState() {
    if (yuboStore) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore quota errors
    }
  }

  function getActiveClass() {
    return state.classes.find((c) => c.id === state.activeClassId) || state.classes[0];
  }

  // ---------------- Utilities ----------------
  function parseNames(rawText) {
    if (!rawText) return [];
    return rawText
      .split(/[\r\n,，;；\t、]+/)
      .flatMap((chunk) => chunk.trim().split(/\s+/))
      .map((s) => s.trim())
      .filter(Boolean);
  }

  function shuffleArray(arr) {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  function showToast(msg, duration = 2000) {
    toastEl.textContent = msg;
    toastEl.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.add("hidden");
    }, duration);
  }

  function padNum(num, total) {
    const width = total >= 100 ? 3 : 2;
    return String(num).padStart(width, "0");
  }

  // ---------------- Audio (Web Audio API) ----------------
  function ensureAudio() {
    if (!state.settings.sound) return null;
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      audioCtx = new Ctx();
    }
    if (audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playScratchSound() {
    const now = performance.now();
    if (now - lastScratchSoundAt < 58) return;
    lastScratchSoundAt = now;

    const ctx = ensureAudio();
    if (!ctx) return;

    const dur = 0.048;
    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 2600 + Math.random() * 1400;
    filter.Q.value = 1.6;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.05, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();
  }

  function playRevealChime() {
    const ctx = ensureAudio();
    if (!ctx) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    const t0 = ctx.currentTime;
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i === notes.length - 1 ? "triangle" : "sine";
      osc.frequency.setValueAtTime(freq, t0 + i * 0.055);
      gain.gain.setValueAtTime(0.0001, t0 + i * 0.055);
      gain.gain.linearRampToValueAtTime(0.11, t0 + i * 0.055 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0008, t0 + i * 0.055 + 0.42);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0 + i * 0.055);
      osc.stop(t0 + i * 0.055 + 0.45);
    });
  }

  function playShuffleSound() {
    const ctx = ensureAudio();
    if (!ctx) return;
    const t0 = ctx.currentTime;
    for (let i = 0; i < 6; i++) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(340 + i * 48, t0 + i * 0.032);
      gain.gain.setValueAtTime(0.04, t0 + i * 0.032);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + i * 0.032 + 0.06);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0 + i * 0.032);
      osc.stop(t0 + i * 0.032 + 0.07);
    }
  }

  function playResetSound() {
    const ctx = ensureAudio();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(480, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(320, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.07, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.16);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.17);
  }

  // ---------------- FX Particles ----------------
  function resizeFxCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    fxCanvas.width = Math.floor(window.innerWidth * dpr);
    fxCanvas.height = Math.floor(window.innerHeight * dpr);
    fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function startFxLoop() {
    if (fxRaf) return;
    const tick = () => {
      fxCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += p.g;
        p.vx *= p.drag;
        p.rot += p.vrot;
        p.life -= p.decay;
        if (p.life <= 0) {
          particles.splice(i, 1);
          continue;
        }
        fxCtx.save();
        fxCtx.globalAlpha = Math.max(0, Math.min(1, p.life));
        fxCtx.translate(p.x, p.y);
        fxCtx.rotate(p.rot);
        fxCtx.fillStyle = p.color;
        if (p.shape === "rect") {
          fxCtx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66);
        } else {
          fxCtx.beginPath();
          fxCtx.arc(0, 0, p.size / 2, 0, Math.PI * 2);
          fxCtx.fill();
        }
        fxCtx.restore();
      }
      if (particles.length > 0) {
        fxRaf = requestAnimationFrame(tick);
      } else {
        fxRaf = null;
      }
    };
    fxRaf = requestAnimationFrame(tick);
  }

  function spawnFoilCrumbs(clientX, clientY, count = 4) {
    // Silver foil crumbs matching authentic scratch coating
    const colors = ["#b8bec6", "#cfd4db", "#e3e7ec", "#9ca4ae", "#f3f5f7"];
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 1 + Math.random() * 2.5;
      particles.push({
        x: clientX + (Math.random() - 0.5) * 8,
        y: clientY + (Math.random() - 0.5) * 8,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 0.6,
        g: 0.16,
        drag: 0.96,
        size: 3 + Math.random() * 3.5,
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 0.25,
        color: colors[Math.floor(Math.random() * colors.length)],
        shape: Math.random() > 0.35 ? "rect" : "circle",
        life: 0.85,
        decay: 0.032 + Math.random() * 0.02,
      });
    }
    startFxLoop();
  }

  function spawnConfettiBurst(rect, count = 28) {
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const colors = ["#ff7f6e", "#ffd166", "#5ec9a7", "#6db8f2", "#b99cf5", "#fff0a5"];
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
      const spd = 2 + Math.random() * 5.2;
      particles.push({
        x: cx + (Math.random() - 0.5) * rect.width * 0.4,
        y: cy + (Math.random() - 0.5) * rect.height * 0.3,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 2.6,
        g: 0.17,
        drag: 0.975,
        size: 5 + Math.random() * 4.5,
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 0.26,
        color: colors[i % colors.length],
        shape: Math.random() > 0.35 ? "rect" : "circle",
        life: 0.95,
        decay: 0.016 + Math.random() * 0.012,
      });
    }
    startFxLoop();
  }

  // ---------------- Grid Layout Solver ----------------
  function computeBestGrid(count, stageW, stageH) {
    if (count <= 0) return { cols: 1, rows: 1, cardW: 160, cardH: 96, gap: 12 };
    const isNarrow = stageW < 620;
    const targetAspect = count >= 45 ? 1.55 : 1.72;
    const gap = count >= 48 ? 7 : count >= 28 ? 9 : count >= 12 ? 12 : 16;
    const padX = isNarrow ? 6 : 16;
    const padY = 8;
    const availW = Math.max(220, stageW - padX * 2);
    const availH = Math.max(180, stageH - padY * 2);

    let best = null;
    const minCols = 1;
    const maxCols = Math.min(count, isNarrow ? 5 : 10);

    for (let cols = minCols; cols <= maxCols; cols++) {
      const rows = Math.ceil(count / cols);
      const maxCardW = (availW - gap * (cols - 1)) / cols;
      const maxCardH = (availH - gap * (rows - 1)) / rows;
      if (maxCardW <= 48 || maxCardH <= 36) continue;

      let cardW = maxCardW;
      let cardH = cardW / targetAspect;
      if (cardH > maxCardH) {
        cardH = maxCardH;
        cardW = cardH * targetAspect;
      }
      const filledW = Math.min(maxCardW, cardH * 2.15);
      const filledH = Math.min(maxCardH, cardW / 1.28);
      if (filledW * cardH > cardW * cardH * 1.05 && count >= 10) {
        cardW = filledW;
      } else if (cardW * filledH > cardW * cardH * 1.05 && count >= 10) {
        cardH = filledH;
      }

      if (count <= 2) {
        cardW = Math.min(cardW, 420);
        cardH = Math.min(cardH, 240);
      } else if (count <= 4) {
        cardW = Math.min(cardW, 340);
        cardH = Math.min(cardH, 200);
      }

      const area = cardW * cardH;
      const orphanPenalty = (cols * rows - count) > 0 ? 1 - (cols * rows - count) / (cols * rows) * 0.14 : 1;
      const score = area * orphanPenalty;

      if (!best || score > best.score) {
        best = { cols, rows, cardW, cardH, gap, score };
      }
    }

    if (!best) {
      const cols = Math.min(count, isNarrow ? 3 : 6);
      const rows = Math.ceil(count / cols);
      return { cols, rows, cardW: Math.max(96, (availW - gap * (cols - 1)) / cols), cardH: 64, gap };
    }
    return best;
  }

  function layoutCards() {
    const count = cards.length;
    if (count === 0) return;

    const rect = stageEl.getBoundingClientRect();
    const { cols, cardW, cardH, gap } = computeBestGrid(count, rect.width, rect.height);
    const radius = Math.max(10, Math.min(18, Math.round(Math.min(cardW, cardH) * 0.14)));
    const tagSize = Math.max(9, Math.min(13, Math.round(cardH * 0.13)));

    gridEl.style.setProperty("--card-gap", `${gap}px`);
    gridEl.style.setProperty("--card-radius", `${radius}px`);
    gridEl.style.setProperty("--tag-size", `${tagSize}px`);
    gridEl.style.gridTemplateColumns = `repeat(${cols}, ${Math.floor(cardW)}px)`;
    gridEl.style.gridAutoRows = `${Math.floor(cardH)}px`;

    cards.forEach((card) => {
      const len = Math.max(1, card.name.length);
      const byH = cardH * 0.36;
      const byW = (cardW * 0.78) / Math.max(2.1, len * 0.96);
      const fontSize = Math.max(13, Math.min(48, Math.floor(Math.min(byH, byW))));
      const nameEl = card.el.querySelector(".student-name");
      if (nameEl) {
        nameEl.style.setProperty("--name-size", `${fontSize}px`);
      }
      if (!card.revealed) {
        drawFoilSurface(card, Math.floor(cardW), Math.floor(cardH));
      } else {
        card.canvas.width = Math.max(1, Math.floor(cardW));
        card.canvas.height = Math.max(1, Math.floor(cardH));
      }
    });
  }

  // ---------------- Authentic Silver Scratch-Off Foil ----------------
  function drawFoilSurface(card, cssW, cssH) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(cssW));
    const h = Math.max(1, Math.round(cssH));
    card.canvas.width = Math.floor(w * dpr);
    card.canvas.height = Math.floor(h * dpr);
    const ctx = card.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    ctx.clearRect(0, 0, w, h);

    if (foilLoaded && foilImage) {
      const texW = foilImage.naturalWidth || 512;
      const texH = foilImage.naturalHeight || 512;
      const ox = (card.slotIndex * 67) % Math.max(1, texW / 2);
      const oy = (card.slotIndex * 43) % Math.max(1, texH / 2);
      ctx.drawImage(foilImage, ox, oy, texW - ox, texH - oy, 0, 0, w, h);

      // Subtle diagonal satin silver sheen
      const sheen = ctx.createLinearGradient(0, 0, w, h);
      sheen.addColorStop(0, "rgba(255, 255, 255, 0.16)");
      sheen.addColorStop(0.42, "rgba(255, 255, 255, 0.03)");
      sheen.addColorStop(0.58, "rgba(130, 140, 152, 0.14)");
      sheen.addColorStop(1, "rgba(255, 255, 255, 0.14)");
      ctx.fillStyle = sheen;
      ctx.fillRect(0, 0, w, h);
    } else {
      // Crisp brushed silver-gray lottery foil fallback
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, "#cfd4da");
      grad.addColorStop(0.28, "#e6eaef");
      grad.addColorStop(0.52, "#bcc3cb");
      grad.addColorStop(0.78, "#dfe3e8");
      grad.addColorStop(1, "#aeb6c0");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
      ctx.lineWidth = 1.2;
      for (let x = -h; x < w + h; x += 12) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + h * 0.65, h);
        ctx.stroke();
      }
    }

    // Crisp scratch-area dashed frame
    ctx.strokeStyle = "rgba(74, 84, 96, 0.36)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    const insetX = Math.max(6, Math.min(10, Math.round(w * 0.06)));
    const insetY = Math.max(5, Math.min(8, Math.round(h * 0.08)));
    ctx.strokeRect(insetX, insetY, w - insetX * 2, h - insetY * 2);
    ctx.setLineDash([]);

    // Classic stamped number or "刮开区" label on the silver foil
    const showNum = state.settings.showNumbers;
    const label = showNum ? padNum(card.slotIndex + 1, cards.length) : "刮开区";
    const stampSize = showNum
      ? Math.max(16, Math.min(36, Math.round(Math.min(w, h) * 0.34)))
      : Math.max(12, Math.min(20, Math.round(h * 0.22)));

    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `900 ${stampSize}px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif`;
    ctx.fillStyle = "rgba(255, 255, 255, 0.62)";
    ctx.fillText(label, w / 2, h / 2 + 1);
    ctx.fillStyle = "rgba(62, 70, 80, 0.66)";
    ctx.fillText(label, w / 2, h / 2);

    if (showNum && h >= 68) {
      ctx.font = `700 ${Math.max(10, Math.min(13, Math.round(h * 0.13)))}px "PingFang SC", "Microsoft YaHei", sans-serif`;
      ctx.fillStyle = "rgba(62, 70, 80, 0.54)";
      ctx.fillText("刮开查看", w / 2, h / 2 + stampSize * 0.66);
    }
    ctx.restore();
  }

  function resetCardMask(card) {
    card.mask = new Uint8Array(GRID_COLS_MASK * GRID_ROWS_MASK);
    card.scratchedCount = 0;
  }

  function markMaskAt(card, nx, ny, brushNormW, brushNormH) {
    const minC = Math.max(0, Math.floor((nx - brushNormW) * GRID_COLS_MASK));
    const maxC = Math.min(GRID_COLS_MASK - 1, Math.floor((nx + brushNormW) * GRID_COLS_MASK));
    const minR = Math.max(0, Math.floor((ny - brushNormH) * GRID_ROWS_MASK));
    const maxR = Math.min(GRID_ROWS_MASK - 1, Math.floor((ny + brushNormH) * GRID_ROWS_MASK));

    for (let r = minR; r <= maxR; r++) {
      for (let c = minC; c <= maxC; c++) {
        const idx = r * GRID_COLS_MASK + c;
        if (card.mask[idx] === 0) {
          card.mask[idx] = 1;
          card.scratchedCount++;
        }
      }
    }
    return card.scratchedCount / (GRID_COLS_MASK * GRID_ROWS_MASK);
  }

  function scratchStroke(card, x0, y0, x1, y1, rect, clientX, clientY) {
    if (card.revealed) return;
    const w = rect.width;
    const h = rect.height;
    const radius = Math.max(8, Math.min(14, Math.min(w, h) * 0.11));
    const ctx = card.ctx;

    ctx.save();
    ctx.globalCompositeOperation = "destination-out";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = radius * 2;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(x1, y1, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    playScratchSound();
    spawnFoilCrumbs(clientX, clientY, 3);

    // Sample accurately along the stroke with a tighter inner radius
    const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (radius * 0.65)));
    const bw = (radius * 0.62) / Math.max(1, w);
    const bh = (radius * 0.62) / Math.max(1, h);
    let ratio = card.scratchedCount / (GRID_COLS_MASK * GRID_ROWS_MASK);
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const sx = x0 + (x1 - x0) * t;
      const sy = y0 + (y1 - y0) * t;
      ratio = markMaskAt(card, sx / Math.max(1, w), sy / Math.max(1, h), bw, bh);
    }

    if (ratio >= AUTO_REVEAL_RATIO) {
      revealCard(card);
    }
  }

  function attachScratchEvents(card) {
    let isDrawing = false;
    let lastX = 0;
    let lastY = 0;
    const canvas = card.canvas;

    const getLocalPos = (e) => {
      const rect = canvas.getBoundingClientRect();
      return {
        rect,
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      };
    };

    canvas.addEventListener("pointerdown", (e) => {
      if (card.revealed) return;
      ensureAudio();
      isDrawing = true;
      canvas.setPointerCapture(e.pointerId);
      const { rect, x, y } = getLocalPos(e);
      lastX = x;
      lastY = y;
      scratchStroke(card, x, y, x, y, rect, e.clientX, e.clientY);
    });

    canvas.addEventListener("pointermove", (e) => {
      if (!isDrawing || card.revealed) return;
      const { rect, x, y } = getLocalPos(e);
      scratchStroke(card, lastX, lastY, x, y, rect, e.clientX, e.clientY);
      lastX = x;
      lastY = y;
    });

    const endDraw = () => {
      isDrawing = false;
    };
    canvas.addEventListener("pointerup", endDraw);
    canvas.addEventListener("pointercancel", endDraw);
  }

  // ---------------- Reveal / Cover ----------------
  function revealCard(card) {
    if (card.revealed) return;
    card.revealed = true;
    card.el.classList.add("revealed");

    const rect = card.el.getBoundingClientRect();
    spawnConfettiBurst(rect, cards.length > 30 ? 20 : 30);
    playRevealChime();
    updateToolbarStatus();
  }

  function coverCard(card) {
    card.revealed = false;
    card.el.classList.remove("revealed");
    resetCardMask(card);
    const rect = card.el.getBoundingClientRect();
    drawFoilSurface(card, rect.width, rect.height);
    updateToolbarStatus();
  }

  function updateToolbarStatus() {
    const cls = getActiveClass();
    const total = cards.length;
    const revealedCount = cards.filter((c) => c.revealed).length;
    classNameBadge.textContent = cls ? cls.name : "未命名";
    progressBadge.textContent = `已刮 ${revealedCount} / ${total}`;
    btnShuffle.disabled = total === 0;
  }

  // ---------------- Build Board ----------------
  function dealRound({ shuffle = true, playAudio = false } = {}) {
    const cls = getActiveClass();
    const rawNames = cls ? cls.names : [];
    cards = [];
    gridEl.innerHTML = "";

    if (!rawNames || rawNames.length === 0) {
      emptyStateEl.classList.remove("hidden");
      gridEl.classList.add("hidden");
      updateToolbarStatus();
      return;
    }

    emptyStateEl.classList.add("hidden");
    gridEl.classList.remove("hidden");

    const ordered = shuffle ? shuffleArray(rawNames) : rawNames.slice();
    const maxDelay = Math.min(420, ordered.length * 16);

    ordered.forEach((name, idx) => {
      const theme = idx % 5;
      const sticker = STICKER_PATHS[idx % STICKER_PATHS.length];

      const el = document.createElement("div");
      el.className = `scratch-card theme-${theme}`;
      el.setAttribute("role", "listitem");
      el.style.setProperty("--deal-delay", `${Math.round((idx / Math.max(1, ordered.length)) * maxDelay)}ms`);

      const inner = document.createElement("div");
      inner.className = "card-inner";

      const numTag = document.createElement("span");
      numTag.className = "card-num-tag";
      numTag.textContent = `#${padNum(idx + 1, ordered.length)}`;

      const statusTag = document.createElement("span");
      statusTag.className = "card-status-tag";
      statusTag.textContent = "已点名 ✓";

      const watermark = document.createElement("img");
      watermark.className = "card-watermark";
      watermark.src = sticker;
      watermark.alt = "";
      watermark.onerror = () => { watermark.style.display = "none"; };

      const nameEl = document.createElement("div");
      nameEl.className = "student-name";
      nameEl.textContent = name;

      const resetBtn = document.createElement("button");
      resetBtn.className = "card-reset-btn";
      resetBtn.title = "重新盖住这一张";
      resetBtn.setAttribute("aria-label", `重新盖住 ${name}`);
      resetBtn.textContent = "↺";

      const canvas = document.createElement("canvas");
      canvas.className = "foil-canvas";

      inner.append(numTag, statusTag, watermark, nameEl);
      el.append(inner, resetBtn, canvas);
      gridEl.appendChild(el);

      const card = {
        id: `${Date.now()}-${idx}`,
        slotIndex: idx,
        name,
        theme,
        sticker,
        revealed: false,
        mask: new Uint8Array(GRID_COLS_MASK * GRID_ROWS_MASK),
        scratchedCount: 0,
        canvas,
        ctx: canvas.getContext("2d"),
        el,
      };

      resetBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        coverCard(card);
        playResetSound();
        showToast(`已重盖第 ${padNum(card.slotIndex + 1, cards.length)} 号卡片`, 1400);
      });

      attachScratchEvents(card);
      cards.push(card);
    });

    layoutCards();
    updateToolbarStatus();
    if (playAudio) playShuffleSound();
  }

  // ---------------- Yubo Roster Bridge ----------------
  const yuboData = (window.YuboRollcallRoster && typeof window.YuboRollcallRoster.loadYuboClasses === "function")
    ? window.YuboRollcallRoster.loadYuboClasses()
    : null;
  const yuboStore = (yuboData && Array.isArray(yuboData.classes) && yuboData.classes.length)
    ? window.YuboRollcallRoster.createSessionStore(yuboData)
    : null;
  const yuboRosterMount = document.getElementById("yubo-roster-mount");
  const legacyEditorHead = document.getElementById("legacy-editor-head");
  const legacyEditorTools = document.getElementById("legacy-editor-tools");

  function renderYuboChecklist() {
    if (!yuboStore || !yuboRosterMount) return;
    window.YuboRollcallRoster.renderChecklistPanel(yuboRosterMount, {
      store: yuboStore,
      theme: "cream",
      showClassSelect: false,
      maxHeight: "260px",
      onChange: () => {
        refreshClassSelect();
      },
    });
  }

  // ---------------- Roster Modal ----------------
  function refreshClassSelect() {
    classSelect.innerHTML = "";
    state.classes.forEach((cls) => {
      const opt = document.createElement("option");
      opt.value = cls.id;
      if (yuboStore) {
        const cnt = yuboStore.getCounts(cls.id);
        opt.textContent = `${cls.name} (已选 ${cnt.totalSelected}/${cnt.totalAvailable})`;
      } else {
        opt.textContent = `${cls.name} (${cls.names.length}人)`;
      }
      if (cls.id === state.activeClassId) opt.selected = true;
      classSelect.appendChild(opt);
    });
    btnDeleteClass.disabled = state.classes.length <= 1;
  }

  function updateParsedCount() {
    const list = parseNames(rosterTextarea.value);
    const unique = new Set(list);
    parsedCountEl.textContent = `已识别 ${list.length} 人`;
    const dupCount = list.length - unique.size;
    if (dupCount > 0) {
      dedupeNoteEl.textContent = `检测到 ${dupCount} 个重复姓名，可点击「去重」按钮整理`;
      dedupeNoteEl.classList.remove("hidden");
    } else {
      dedupeNoteEl.classList.add("hidden");
    }
  }

  function openRosterModal() {
    const cls = getActiveClass();
    refreshClassSelect();
    if (yuboStore) {
      if (legacyEditorHead) legacyEditorHead.style.display = "none";
      if (legacyEditorTools) legacyEditorTools.style.display = "none";
      rosterTextarea.style.display = "none";
      dedupeNoteEl.classList.add("hidden");
      btnNewClass.style.display = "none";
      btnRenameClass.style.display = "none";
      btnDeleteClass.style.display = "none";
      if (yuboRosterMount) yuboRosterMount.style.display = "block";
      renderYuboChecklist();
    } else {
      rosterTextarea.value = cls ? cls.names.join("\n") : "";
      updateParsedCount();
    }
    chkShowNumbers.checked = !!state.settings.showNumbers;
    modalEl.classList.remove("hidden");
  }

  function closeRosterModal() {
    modalEl.classList.add("hidden");
  }

  function applyRosterModal() {
    const cls = getActiveClass();
    const list = yuboStore ? yuboStore.getSelectedNames() : parseNames(rosterTextarea.value);
    cls.names = list;
    state.settings.showNumbers = chkShowNumbers.checked;
    saveState();
    closeRosterModal();
    dealRound({ shuffle: true, playAudio: list.length > 0 });
    showToast(`已生成 ${list.length} 张刮刮乐！`);
  }

  function createNewClass() {
    const name = prompt("请输入新班级名称：", `班级 ${state.classes.length + 1}`);
    if (!name || !name.trim()) return;
    const id = `class-${Date.now()}`;
    state.classes.push({ id, name: name.trim(), names: [] });
    state.activeClassId = id;
    saveState();
    refreshClassSelect();
    rosterTextarea.value = "";
    updateParsedCount();
    rosterTextarea.focus();
  }

  function renameCurrentClass() {
    const cls = getActiveClass();
    const name = prompt("重命名当前班级：", cls.name);
    if (!name || !name.trim()) return;
    cls.name = name.trim();
    saveState();
    refreshClassSelect();
    updateToolbarStatus();
  }

  function deleteCurrentClass() {
    if (state.classes.length <= 1) return;
    const cls = getActiveClass();
    if (!confirm(`确定要删除班级「${cls.name}」吗？`)) return;
    state.classes = state.classes.filter((c) => c.id !== cls.id);
    state.activeClassId = state.classes[0].id;
    saveState();
    refreshClassSelect();
    rosterTextarea.value = getActiveClass().names.join("\n");
    updateParsedCount();
  }

  // ---------------- Bind Events ----------------
  function bindEvents() {
    btnShuffle.addEventListener("click", () => {
      ensureAudio();
      dealRound({ shuffle: true, playAudio: true });
      showToast("已重新洗牌，祝好运！", 1400);
    });
    btnRoster.addEventListener("click", openRosterModal);
    btnEmptyAdd.addEventListener("click", openRosterModal);

    btnSound.addEventListener("click", () => {
      state.settings.sound = !state.settings.sound;
      soundIcon.textContent = state.settings.sound ? "🔊" : "🔇";
      btnSound.setAttribute("aria-pressed", String(state.settings.sound));
      saveState();
      if (state.settings.sound) {
        ensureAudio();
        playResetSound();
      }
    });

    btnModalClose.addEventListener("click", closeRosterModal);
    btnModalCancel.addEventListener("click", closeRosterModal);
    btnModalApply.addEventListener("click", applyRosterModal);
    modalEl.addEventListener("click", (e) => {
      if (e.target === modalEl) closeRosterModal();
    });

    classSelect.addEventListener("change", () => {
      if (yuboStore) {
        state.activeClassId = classSelect.value;
        yuboStore.setActiveClass(state.activeClassId);
        renderYuboChecklist();
        refreshClassSelect();
        return;
      }
      const prev = getActiveClass();
      if (prev) prev.names = parseNames(rosterTextarea.value);
      state.activeClassId = classSelect.value;
      saveState();
      rosterTextarea.value = getActiveClass().names.join("\n");
      updateParsedCount();
    });

    btnNewClass.addEventListener("click", createNewClass);
    btnRenameClass.addEventListener("click", renameCurrentClass);
    btnDeleteClass.addEventListener("click", deleteCurrentClass);

    rosterTextarea.addEventListener("input", updateParsedCount);
    btnDedupe.addEventListener("click", () => {
      const list = parseNames(rosterTextarea.value);
      const unique = Array.from(new Set(list));
      rosterTextarea.value = unique.join("\n");
      updateParsedCount();
      showToast(`已去重，剩余 ${unique.length} 人`, 1400);
    });
    btnSample.addEventListener("click", () => {
      rosterTextarea.value = SAMPLE_16.join("\n");
      updateParsedCount();
    });
    btnSampleBig.addEventListener("click", () => {
      rosterTextarea.value = SAMPLE_40.join("\n");
      updateParsedCount();
    });
    btnClearNames.addEventListener("click", () => {
      rosterTextarea.value = "";
      updateParsedCount();
      rosterTextarea.focus();
    });

    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !modalEl.classList.contains("hidden")) {
        closeRosterModal();
      }
    });

    window.addEventListener("resize", () => {
      resizeFxCanvas();
      cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(() => layoutCards());
    });
  }

  // ---------------- Init ----------------
  function init() {
    if (yuboStore) {
      state.classes = yuboStore.classes.map((c) => ({ id: c.id, name: c.name, names: [] }));
      state.activeClassId = yuboStore.getActiveClassId();
      const emptyTitle = document.getElementById("empty-title");
      const emptyDesc = document.getElementById("empty-desc");
      if (emptyTitle) emptyTitle.textContent = "尚未勾选本轮学生";
      if (emptyDesc) emptyDesc.textContent = "默认不勾选，请点击「去勾选学生名单」选择学生（支持一键全选或临时添加）！";
    }
    soundIcon.textContent = state.settings.sound ? "🔊" : "🔇";
    btnSound.setAttribute("aria-pressed", String(state.settings.sound));
    resizeFxCanvas();
    bindEvents();

    const img = new Image();
    img.onload = () => {
      foilImage = img;
      foilLoaded = true;
      cards.forEach((card) => {
        if (!card.revealed) {
          const rect = card.el.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            drawFoilSurface(card, rect.width, rect.height);
          }
        }
      });
    };
    img.onerror = () => {
      foilLoaded = false;
    };
    img.src = `${FOIL_PATH}?v=${Date.now()}`;

    dealRound({ shuffle: true, playAudio: false });
  }

  init();
})();
