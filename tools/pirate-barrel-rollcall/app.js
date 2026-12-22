import { PirateBarrelScene, SWORD_PALETTE } from "./scene.js";
import { sound } from "./audio.js";

const STORAGE_KEY = "pirate_barrel_rollcall_v1";

const DEFAULT_STUDENTS = [
  "林小满", "陈子轩", "周语桐", "张浩宇",
  "王若溪", "李明哲", "赵欣怡", "黄俊杰",
  "吴诗涵", "刘天佑", "徐嘉怡", "孙宇航",
  "胡安然", "朱博弈", "郭梓萱", "何思源",
];

// 彩带纸屑庆祝粒子
class ConfettiOverlay {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.pieces = [];
    this.running = false;
    this.resize();
    window.addEventListener("resize", () => this.resize());
  }

  resize() {
    this.canvas.width = window.innerWidth;
    this.canvas.height = window.innerHeight;
  }

  burst(count = 130) {
    const colors = ["#e63946", "#ffd166", "#06d6a0", "#4cc9f0", "#f15bb5", "#ff9f1c", "#ffffff"];
    const cx = this.canvas.width * 0.5;
    const cy = this.canvas.height * 0.36;
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 5 + Math.random() * 14;
      this.pieces.push({
        x: cx + (Math.random() - 0.5) * 60,
        y: cy + (Math.random() - 0.5) * 30,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 7.5,
        w: 7 + Math.random() * 8,
        h: 5 + Math.random() * 5,
        rot: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 0.32,
        color: colors[i % colors.length],
        life: 0,
        maxLife: 110 + Math.random() * 70,
      });
    }
    if (!this.running) {
      this.running = true;
      this.tick();
    }
  }

  tick() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    for (let i = this.pieces.length - 1; i >= 0; i--) {
      const p = this.pieces[i];
      p.life++;
      if (p.life >= p.maxLife) {
        this.pieces.splice(i, 1);
        continue;
      }
      p.vy += 0.32;
      p.vx *= 0.99;
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vr;

      const alpha = Math.min(1, (p.maxLife - p.life) / 35);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w * 0.5, -p.h * 0.5, p.w, p.h);
      ctx.restore();
    }
    if (this.pieces.length > 0) {
      requestAnimationFrame(() => this.tick());
    } else {
      this.running = false;
      ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }
  }
}

// 状态持久化
function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function saveState(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {}
}

function parseRosterText(text) {
  const parts = text
    .split(/[\n,，、;；\t ]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return [...new Set(parts)];
}

// 检测是否接入育博系统统一只读名单
const yuboData = window.YuboRollcallRoster ? window.YuboRollcallRoster.loadYuboClasses() : null;
const usingYuboRoster = Boolean(yuboData && yuboData.classes && yuboData.classes.length > 0);
const yuboStore = usingYuboRoster ? window.YuboRollcallRoster.createSessionStore(yuboData) : null;
let yuboPanelApi = null;

// 初始化应用
const saved = loadState();
const state = {
  // 育博名单规则：打开点名工具默认【不勾选任何学生】，由老师手动勾选或点「全选」
  students: usingYuboRoster
    ? []
    : (Array.isArray(saved?.students) && saved.students.length > 0 ? saved.students : [...DEFAULT_STUDENTS]),
  answered: new Set(usingYuboRoster ? [] : (Array.isArray(saved?.answered) ? saved.answered : [])),
  history: Array.isArray(saved?.history) ? saved.history : [],
  mode: saved?.mode === "random" ? "random" : "sequential",
  holeCount: [12, 16, 20, 24].includes(saved?.holeCount) ? saved.holeCount : 16,
  noRepeat: saved?.noRepeat !== undefined ? saved.noRepeat : true,
  autoRotate: false,
  showSwordTooltip: saved?.showSwordTooltip !== undefined ? saved.showSwordTooltip : true,
  soundEnabled: false,

  round: 1,
  stabCount: 0,
  trapSlot: 0,
  seqCursor: 0,
  currentStudent: "",
  currentSwordColor: SWORD_PALETTE[0],
  busy: false,
  popped: false,
};

function persist() {
  // 育博统一只读模式：绝不把勾选名单或已答状态写入持久化，仅保存设置项
  const payload = {
    history: state.history.slice(0, 80),
    mode: state.mode,
    holeCount: state.holeCount,
    noRepeat: state.noRepeat,
    autoRotate: state.autoRotate,
    showSwordTooltip: state.showSwordTooltip,
    soundEnabled: state.soundEnabled,
  };
  if (!usingYuboRoster) {
    payload.students = state.students;
    payload.answered = [...state.answered];
  }
  saveState(payload);
}

// DOM 引用
const $ = (id) => document.getElementById(id);
const els = {
  container: $("canvas-container"),
  confetti: $("confetti-canvas"),
  loading: $("loading-overlay"),
  tooltip: $("sword-tooltip"),

  roundSub: $("round-subtitle"),
  rosterCount: $("roster-count"),
  statLeft: $("stat-left"),
  statTotal: $("stat-total"),
  statProb: $("stat-prob"),
  statHeroLeft: $("stat-hero-left"),
  statHeroProb: $("stat-hero-prob"),

  modeSeq: $("mode-seq"),
  modeRand: $("mode-rand"),
  btnRoster: $("btn-roster"),
  btnSettings: $("btn-settings"),
  btnFullscreen: $("btn-fullscreen"),

  plateTurn: $("nameplate-turn"),
  platePopped: $("nameplate-popped"),
  swordSwatch: $("current-sword-swatch"),
  turnLabel: $("turn-label"),
  curName: $("current-student-name"),
  turnTip: $("turn-tip"),
  btnSkip: $("btn-skip"),
  btnAutoStab: $("btn-auto-stab"),

  poppedName: $("popped-student-name"),
  poppedDetail: $("popped-detail"),
  btnNextRound: $("btn-next-round"),

  modalRoster: $("modal-roster"),
  yuboRosterBox: $("yubo-roster-box"),
  yuboRosterMount: $("yubo-roster-mount"),
  btnYuboDone: $("btn-yubo-done"),
  localRosterBox: $("local-roster-box"),
  inputSingle: $("input-single-student"),
  btnAddSingle: $("btn-add-single"),
  textareaRoster: $("textarea-roster"),
  btnImportRoster: $("btn-import-roster"),
  btnShuffleRoster: $("btn-shuffle-roster"),
  btnDefaultRoster: $("btn-default-roster"),
  btnClearRoster: $("btn-clear-roster"),
  rosterChips: $("roster-chips"),

  modalSettings: $("modal-settings"),
  holeGroup: $("hole-count-group"),
  toggleNoRepeat: $("toggle-no-repeat"),
  toggleSwordTooltip: $("toggle-sword-tooltip"),
  btnResetBarrelNow: $("btn-reset-barrel-now"),
  btnResetAnswered: $("btn-reset-answered"),
};

sound.setEnabled(false);
const confetti = new ConfettiOverlay(els.confetti);

// 创建 3D 海盗筒场景
let scene3d;
try {
  scene3d = new PirateBarrelScene(els.container, {
    onSlotClick: (slotIdx) => handleStab(slotIdx),
    onSlotHover: () => sound.playHover(),
    onHoverSword: (info, x, y) => {
      if (!info) {
        els.tooltip.classList.add("hidden");
        return;
      }
      els.tooltip.textContent = `🗡️ ${info.studentName}（第 ${info.slotIndex + 1} 号槽）`;
      els.tooltip.style.left = `${x}px`;
      els.tooltip.style.top = `${y}px`;
      els.tooltip.classList.remove("hidden");
    },
  });
  scene3d.setAutoRotate(state.autoRotate);
  scene3d.setShowSwordTooltip(state.showSwordTooltip);
  if (state.holeCount !== 16) {
    scene3d.resetRound(state.holeCount);
  }
} catch (err) {
  console.error("3D 场景初始化失败:", err);
  els.loading.innerHTML = `
    <div class="loader-card">
      <div style="font-size:28px;">⚠️</div>
      <div class="loader-text">无法启动 3D 渲染（请确认浏览器支持 WebGL 并可加载 Three.js）</div>
      <div style="font-size:12px;color:#6f4e37;max-width:320px;text-align:center;">${err?.message || err}</div>
    </div>
  `;
}

// 挑选下一位学生
function getEligiblePool() {
  if (state.students.length === 0) return [];
  if (!state.noRepeat) return [...state.students];
  const left = state.students.filter((n) => !state.answered.has(n));
  if (left.length === 0) {
    // 全班都回答过了，自动重置已答池
    state.answered.clear();
    persist();
    return [...state.students];
  }
  return left;
}

function pickNextStudent(advance = true) {
  const pool = getEligiblePool();
  if (pool.length === 0) {
    state.currentStudent = usingYuboRoster ? "请先勾选学生" : "请先添加名单";
    return;
  }

  if (state.mode === "random") {
    if (pool.length > 1 && state.currentStudent) {
      const others = pool.filter((n) => n !== state.currentStudent);
      state.currentStudent = others[Math.floor(Math.random() * others.length)];
    } else {
      state.currentStudent = pool[Math.floor(Math.random() * pool.length)];
    }
  } else {
    // 轮流模式
    if (advance) {
      state.seqCursor = (state.seqCursor + 1) % state.students.length;
    }
    let guard = 0;
    while (guard < state.students.length) {
      const candidate = state.students[state.seqCursor % state.students.length];
      if (!state.noRepeat || !state.answered.has(candidate)) {
        state.currentStudent = candidate;
        break;
      }
      state.seqCursor = (state.seqCursor + 1) % state.students.length;
      guard++;
    }
  }

  state.currentSwordColor = SWORD_PALETTE[(state.stabCount + Math.floor(Math.random() * 3)) % SWORD_PALETTE.length];
}

function chooseNewTrap() {
  state.trapSlot = Math.floor(Math.random() * state.holeCount);
}

let prevLeftCount = null;
let prevProbVal = null;

function triggerHeroBounce(el) {
  if (!el) return;
  el.classList.remove("bounce");
  // 强制重排以重新触发弹动动画
  void el.offsetWidth;
  el.classList.add("bounce");
}

function updateHUD() {
  const availCount = scene3d ? scene3d.getAvailableSlotIndices().length : state.holeCount - state.stabCount;
  const prob = availCount > 0 ? Math.round((1 / availCount) * 100) : 100;
  const shownProb = state.popped ? 100 : prob;

  els.roundSub.textContent = `第 ${state.round} 轮 · 剩余 ${availCount} 个插口`;
  els.rosterCount.textContent = String(state.students.length);
  els.statLeft.textContent = String(availCount);
  els.statTotal.textContent = String(state.holeCount);
  els.statProb.textContent = `${shownProb}%`;

  if (prevLeftCount !== null && prevLeftCount !== availCount) {
    triggerHeroBounce(els.statHeroLeft);
  }
  if (prevProbVal !== null && prevProbVal !== shownProb) {
    triggerHeroBounce(els.statHeroProb);
  }
  prevLeftCount = availCount;
  prevProbVal = shownProb;

  els.modeSeq.classList.toggle("active", state.mode === "sequential");
  els.modeRand.classList.toggle("active", state.mode === "random");

  els.swordSwatch.style.background = state.currentSwordColor;
  els.turnLabel.textContent = state.mode === "random" ? "🎲 随机轮到插签" : "👉 顺序轮到插签";
  els.curName.textContent = state.currentStudent || (usingYuboRoster ? "请先勾选学生" : "请添加学生名单");
  if (state.students.length === 0 && usingYuboRoster) {
    els.turnTip.textContent = "点击右上角「名单」勾选本次参与点名的学生（默认不勾选）";
  }
  els.btnAutoStab.disabled = state.busy || state.popped || state.students.length === 0;
  els.btnSkip.disabled = state.busy || state.popped || state.students.length <= 1;

  if (state.popped) {
    els.plateTurn.classList.add("hidden");
    els.platePopped.classList.remove("hidden");
  } else {
    els.plateTurn.classList.remove("hidden");
    els.platePopped.classList.add("hidden");
  }
}

function handleStab(slotIdx) {
  if (!scene3d || state.busy || state.popped) return;
  if (state.students.length === 0) {
    openModal(els.modalRoster);
    return;
  }

  const avail = scene3d.getAvailableSlotIndices();
  if (!avail.includes(slotIdx)) return;

  state.busy = true;
  scene3d.setInteractionLocked(true);
  updateHUD();

  const student = state.currentStudent;
  const colorHex = state.currentSwordColor;
  const isTrap = slotIdx === state.trapSlot;
  state.stabCount++;

  if (isTrap) {
    els.turnTip.textContent = `${student} 正在插下关键一剑……`;
  } else {
    els.turnTip.textContent = `${student} 插下了第 ${state.stabCount} 剑！`;
  }

  scene3d.insertSword(slotIdx, {
    colorHex,
    studentName: student,
    isTrap,
    onComplete: () => {
      if (isTrap) {
        sound.playPiratePop();
        confetti.burst(150);
        state.popped = true;
        state.busy = false;
        state.answered.add(student);
        const now = new Date();
        const hh = String(now.getHours()).padStart(2, "0");
        const mm = String(now.getMinutes()).padStart(2, "0");
        state.history.unshift({
          name: student,
          round: state.round,
          stab: state.stabCount,
          time: `${hh}:${mm}`,
        });
        persist();

        els.poppedName.textContent = student;
        els.poppedDetail.textContent = `在第 ${state.stabCount} 剑触发了海盗机关！请起立回答问题吧 👏`;
        updateHUD();
      } else {
        sound.playStabSafe();
        state.busy = false;
        scene3d.setInteractionLocked(false);
        pickNextStudent(true);
        els.turnTip.textContent = `安全过关！下一位请点击空插口，或按空格键随机插签`;
        updateHUD();
      }
    },
  });
}

function handleAutoStab() {
  if (!scene3d || state.busy || state.popped) return;
  const avail = scene3d.getAvailableSlotIndices();
  if (avail.length === 0) return;
  const pick = avail[Math.floor(Math.random() * avail.length)];
  handleStab(pick);
}

function startNewRound(nextRoundNum = true, newHoleCount = state.holeCount) {
  if (nextRoundNum && state.popped) {
    state.round++;
  }
  state.holeCount = newHoleCount;
  state.stabCount = 0;
  state.busy = false;
  state.popped = false;
  chooseNewTrap();

  if (scene3d) {
    scene3d.setInteractionLocked(false);
    scene3d.resetRound(state.holeCount);
  }
  sound.playReset();
  pickNextStudent(true);
  els.turnTip.textContent = "请点击海盗筒上的任意空插口，或按空格键随机插签";
  els.tooltip.classList.add("hidden");
  updateHUD();
  persist();
}

// 弹窗辅助
function openModal(modal) {
  modal.classList.remove("hidden");
}
function closeModal(modal) {
  modal.classList.add("hidden");
}

function renderRosterModal() {
  if (usingYuboRoster && yuboStore) {
    els.yuboRosterBox.classList.remove("hidden");
    els.localRosterBox.classList.add("hidden");
    if (!yuboPanelApi) {
      yuboPanelApi = window.YuboRollcallRoster.renderChecklistPanel(els.yuboRosterMount, {
        store: yuboStore,
        theme: "paper",
        showClassSelect: true,
        maxHeight: "230px",
        onChange: (names) => {
          state.students = [...names];
          state.seqCursor = 0;
          state.answered = new Set([...state.answered].filter((n) => state.students.includes(n)));
          if (!state.students.includes(state.currentStudent)) {
            pickNextStudent(false);
          }
          if (state.students.length > 0 && !state.popped) {
            els.turnTip.textContent = "请点击海盗筒上的任意空插口，或按空格键随机插签";
          }
          updateHUD();
        },
      });
    } else {
      yuboPanelApi.refresh();
    }
    return;
  }

  els.yuboRosterBox.classList.add("hidden");
  els.localRosterBox.classList.remove("hidden");
  els.textareaRoster.value = state.students.join("\n");
  els.rosterChips.innerHTML = "";
  state.students.forEach((name, idx) => {
    const chip = document.createElement("span");
    const isAns = state.answered.has(name);
    chip.className = "student-chip" + (isAns ? " answered" : "");
    chip.innerHTML = `<span>${isAns ? "✓ " : ""}${name}</span>`;
    const del = document.createElement("button");
    del.type = "button";
    del.textContent = "×";
    del.title = "移除";
    del.addEventListener("click", () => {
      state.students.splice(idx, 1);
      state.answered.delete(name);
      if (state.currentStudent === name) pickNextStudent(false);
      persist();
      renderRosterModal();
      updateHUD();
    });
    chip.appendChild(del);
    els.rosterChips.appendChild(chip);
  });
}

function renderHistoryModal() {
  if (state.history.length === 0) {
    els.historyList.innerHTML = `<div class="empty-state">还没有同学被海盗弹到哦，快来插第一剑！</div>`;
    return;
  }
  els.historyList.innerHTML = state.history
    .map(
      (item, i) => `
      <div class="history-item">
        <div><strong>#${state.history.length - i} ${item.name}</strong></div>
        <div class="history-meta">第 ${item.round} 轮 · 第 ${item.stab} 剑 · ${item.time}</div>
      </div>`
    )
    .join("");
}

function syncSettingsUI() {
  els.holeGroup.querySelectorAll(".seg-btn").forEach((btn) => {
    btn.classList.toggle("active", Number(btn.dataset.holes) === state.holeCount);
  });
  els.toggleNoRepeat.checked = state.noRepeat;
  els.toggleSwordTooltip.checked = state.showSwordTooltip;
}

// 绑定 UI 事件
els.modeSeq.addEventListener("click", () => {
  sound.playClick();
  state.mode = "sequential";
  persist();
  updateHUD();
});
els.modeRand.addEventListener("click", () => {
  sound.playClick();
  state.mode = "random";
  pickNextStudent(false);
  persist();
  updateHUD();
});

els.btnSkip.addEventListener("click", () => {
  sound.playClick();
  pickNextStudent(true);
  updateHUD();
});

els.btnAutoStab.addEventListener("click", handleAutoStab);
els.btnNextRound.addEventListener("click", () => startNewRound(true));

els.btnFullscreen.addEventListener("click", () => {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen?.().catch(() => {});
  } else {
    document.exitFullscreen?.().catch(() => {});
  }
});

// 打开/关闭弹窗
els.btnRoster.addEventListener("click", () => {
  renderRosterModal();
  openModal(els.modalRoster);
});
if (els.btnYuboDone) {
  els.btnYuboDone.addEventListener("click", () => {
    closeModal(els.modalRoster);
    updateHUD();
  });
}
els.btnSettings.addEventListener("click", () => {
  syncSettingsUI();
  openModal(els.modalSettings);
});

document.querySelectorAll("[data-close]").forEach((btn) => {
  btn.addEventListener("click", () => {
    sound.playClick();
    closeModal($(btn.dataset.close));
  });
});

document.querySelectorAll(".modal-backdrop").forEach((backdrop) => {
  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) closeModal(backdrop);
  });
});

// 名单操作
function addSingleStudent() {
  const name = els.inputSingle.value.trim();
  if (!name) return;
  if (!state.students.includes(name)) {
    state.students.push(name);
    if (state.students.length === 1) pickNextStudent(false);
    persist();
    renderRosterModal();
    updateHUD();
  }
  els.inputSingle.value = "";
  els.inputSingle.focus();
}
els.btnAddSingle.addEventListener("click", addSingleStudent);
els.inputSingle.addEventListener("keydown", (e) => {
  if (e.key === "Enter") addSingleStudent();
});

els.btnImportRoster.addEventListener("click", () => {
  const parsed = parseRosterText(els.textareaRoster.value);
  state.students = parsed;
  state.seqCursor = 0;
  // 清理不在新名单中的已答状态
  state.answered = new Set([...state.answered].filter((n) => parsed.includes(n)));
  pickNextStudent(false);
  persist();
  sound.playClick();
  renderRosterModal();
  updateHUD();
});

els.btnShuffleRoster.addEventListener("click", () => {
  for (let i = state.students.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [state.students[i], state.students[j]] = [state.students[j], state.students[i]];
  }
  state.seqCursor = 0;
  pickNextStudent(false);
  persist();
  sound.playClick();
  renderRosterModal();
  updateHUD();
});

els.btnDefaultRoster.addEventListener("click", () => {
  state.students = [...DEFAULT_STUDENTS];
  state.answered.clear();
  state.seqCursor = 0;
  pickNextStudent(false);
  persist();
  sound.playClick();
  renderRosterModal();
  updateHUD();
});

els.btnClearRoster.addEventListener("click", () => {
  state.students = [];
  state.answered.clear();
  state.currentStudent = "";
  persist();
  sound.playClick();
  renderRosterModal();
  updateHUD();
});

// 设置操作
els.holeGroup.querySelectorAll(".seg-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const n = Number(btn.dataset.holes);
    if (n === state.holeCount) return;
    startNewRound(false, n);
    syncSettingsUI();
  });
});

els.toggleNoRepeat.addEventListener("change", () => {
  state.noRepeat = els.toggleNoRepeat.checked;
  persist();
});
els.toggleSwordTooltip.addEventListener("change", () => {
  state.showSwordTooltip = els.toggleSwordTooltip.checked;
  if (scene3d) scene3d.setShowSwordTooltip(state.showSwordTooltip);
  persist();
});
els.btnResetBarrelNow.addEventListener("click", () => {
  startNewRound(false, state.holeCount);
  closeModal(els.modalSettings);
});
els.btnResetAnswered.addEventListener("click", () => {
  state.answered.clear();
  persist();
  renderRosterModal();
  updateHUD();
});

// 键盘快捷键
window.addEventListener("keydown", (e) => {
  const tag = document.activeElement?.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA") return;
  const anyModalOpen = [els.modalRoster, els.modalSettings].some(
    (m) => !m.classList.contains("hidden")
  );
  if (e.code === "Escape") {
    closeModal(els.modalRoster);
    closeModal(els.modalSettings);
    return;
  }
  if (anyModalOpen) return;

  if (e.code === "Space") {
    e.preventDefault();
    if (state.popped) startNewRound(true);
    else handleAutoStab();
  } else if (e.key === "s" || e.key === "S") {
    if (!state.popped && !state.busy) {
      pickNextStudent(true);
      updateHUD();
    }
  } else if (e.key === "r" || e.key === "R") {
    startNewRound(false, state.holeCount);
  }
});

// 启动首轮
chooseNewTrap();
pickNextStudent(false);
updateHUD();

// 淡出加载页
setTimeout(() => {
  els.loading.classList.add("fade-out");
  setTimeout(() => els.loading.remove(), 450);
}, 260);
