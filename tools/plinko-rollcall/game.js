(() => {
  const STORAGE_KEY = 'plinko_classroom_v1';
  const DEFAULT_STUDENTS = [
    '林小雨', '陈子轩', '张思琪', '王浩然', '周欣怡', '李梓豪',
    '黄诗涵', '赵宇航', '吴雨桐', '徐晨曦', '孙嘉乐', '马若涵',
    '朱俊杰', '胡可心', '郭明轩', '何梓萱', '高天宇', '罗语嫣',
    '郑博文', '梁艺馨', '宋子墨', '唐欣然', '许景行', '韩舒雅'
  ];

  const BOARD = window.PLINKO_BOARD_CONFIG;
  const audio = new window.CarnivalAudio();

  // DOM refs
  const backdropLayer = document.getElementById('backdropLayer');
  const canvas = document.getElementById('plinkoCanvas');
  const ctx = canvas.getContext('2d');
  const hintPill = document.getElementById('hintPill');
  const dropBtn = document.getElementById('dropBtn');
  const shuffleSlotsBtn = document.getElementById('shuffleSlotsBtn');
  const modeBadge = document.getElementById('modeBadge');
  const ballModeGroup = document.getElementById('ballModeGroup');
  const slotCountGroup = document.getElementById('slotCountGroup');
  const slotCountLabel = document.getElementById('slotCountLabel');
  const slotRangeInput = document.getElementById('slotRangeInput');
  const slotMinusBtn = document.getElementById('slotMinusBtn');
  const slotPlusBtn = document.getElementById('slotPlusBtn');
  const remainingCountEl = document.getElementById('remainingCount');
  const layoutBadgeEl = document.getElementById('layoutBadge');
  const nextLayoutBtn = document.getElementById('nextLayoutBtn');
  const clearHistoryBtn = document.getElementById('clearHistoryBtn');
  const historyListEl = document.getElementById('historyList');
  const soundToggleBtn = document.getElementById('soundToggleBtn');
  const fxToggleBtn = document.getElementById('fxToggleBtn');
  const fullscreenBtn = document.getElementById('fullscreenBtn');
  const manageRosterBtn = document.getElementById('manageRosterBtn');
  const openSettingsBtn = document.getElementById('openSettingsBtn');
  const closeSettingsBtn = document.getElementById('closeSettingsBtn');
  const settingsModal = document.getElementById('settingsModal');
  const modeQuickBadge = document.getElementById('modeQuickBadge');
  const slotQuickBadge = document.getElementById('slotQuickBadge');
  const slotQuickLabel = document.getElementById('slotQuickLabel');

  // Winner modal
  const winnerModal = document.getElementById('winnerModal');
  const winnerNameEl = document.getElementById('winnerName');
  const winnerMetaEl = document.getElementById('winnerMeta');
  const winnerNextBtn = document.getElementById('winnerNextBtn');

  // Roster modal
  const rosterModal = document.getElementById('rosterModal');
  const rosterTextarea = document.getElementById('rosterTextarea');
  const rosterPreviewCount = document.getElementById('rosterPreviewCount');
  const loadDemoRosterBtn = document.getElementById('loadDemoRosterBtn');
  const saveRosterBtn = document.getElementById('saveRosterBtn');
  const cancelRosterBtn = document.getElementById('cancelRosterBtn');
  const closeRosterBtn = document.getElementById('closeRosterBtn');
  const yuboRosterMount = document.getElementById('yuboRosterMount');
  const yuboRosterActions = document.getElementById('yuboRosterActions');
  const applyYuboRosterBtn = document.getElementById('applyYuboRosterBtn');
  const cancelYuboRosterBtn = document.getElementById('cancelYuboRosterBtn');
  const legacyRosterBox = document.getElementById('legacyRosterBox');

  // Yubo Unified Read-Only Roster Bridge (tools/yubo-rollcall-roster.js)
  const yuboData = (window.YuboRollcallRoster && typeof window.YuboRollcallRoster.loadYuboClasses === 'function')
    ? window.YuboRollcallRoster.loadYuboClasses()
    : null;
  const yuboStore = (yuboData && Array.isArray(yuboData.classes) && yuboData.classes.length > 0)
    ? window.YuboRollcallRoster.createSessionStore(yuboData)
    : null;
  let yuboPanelHandle = null;

  function renderYuboPanel() {
    if (!yuboStore || !yuboRosterMount) return;
    yuboRosterMount.style.display = 'block';
    if (yuboRosterActions) yuboRosterActions.style.display = 'grid';
    if (legacyRosterBox) legacyRosterBox.style.display = 'none';
    if (!yuboPanelHandle) {
      yuboPanelHandle = window.YuboRollcallRoster.renderChecklistPanel(yuboRosterMount, {
        store: yuboStore,
        theme: 'wood',
        showClassSelect: true,
        maxHeight: '280px',
        onChange: () => {
          // Keep live preview ready; clicking Apply updates the Plinko pockets
        }
      });
    } else if (typeof yuboPanelHandle.refresh === 'function') {
      yuboPanelHandle.refresh();
    }
  }

  // Load generated art assets
  const assets = {
    marbles: [null, null, null],
    peg: null,
    pointer: null,
    star: null,
    bumper: null,
    spinner: null,
    deflector: null,
    rampBar: null,
    portalIn: null,
    portalOut: null,
    boosterPad: null
  };

  function loadImg(src, onLoad) {
    const img = new Image();
    img.onload = () => onLoad(img);
    img.src = src;
  }

  loadImg('./assets/backdrop.jpg', () => {
    backdropLayer.style.backgroundImage = "url('./assets/backdrop.jpg')";
    backdropLayer.classList.add('has-art');
  });
  loadImg('./assets/marble_ruby.png', (img) => { assets.marbles[0] = img; });
  loadImg('./assets/marble_teal.png', (img) => { assets.marbles[1] = img; });
  loadImg('./assets/marble_gold.png', (img) => { assets.marbles[2] = img; });
  loadImg('./assets/peg_brass.png', (img) => { assets.peg = img; });
  loadImg('./assets/pointer_arrow.png', (img) => { assets.pointer = img; });
  loadImg('./assets/star_medal.png', (img) => { assets.star = img; });
  loadImg('./assets/bumper_mushroom.png', (img) => { assets.bumper = img; });
  loadImg('./assets/spinner_wheel.png', (img) => { assets.spinner = img; });
  loadImg('./assets/deflector_chevron.png', (img) => { assets.deflector = img; });
  loadImg('./assets/ramp_bar.png', (img) => { assets.rampBar = img; });
  loadImg('./assets/portal_in.png', (img) => { assets.portalIn = img; });
  loadImg('./assets/portal_out.png', (img) => { assets.portalOut = img; });
  loadImg('./assets/booster_pad.png', (img) => { assets.boosterPad = img; });

  // Persistent state
  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  const saved = loadState();
  const state = {
    students: Array.isArray(saved?.students) && saved.students.length > 0 ? saved.students : [...DEFAULT_STUDENTS],
    picked: Array.isArray(saved?.picked) ? saved.picked : [],
    ballMode: [1, 3, 5].includes(saved?.ballMode) ? saved.ballMode : 1,
    slotCount: Number.isFinite(saved?.slotCount) ? Math.max(6, Math.min(15, Math.round(saved.slotCount))) : 8,
    soundEnabled: saved?.soundEnabled !== false,
    fxEnabled: saved?.fxEnabled !== false,
    slots: [],          // current names displayed in bottom pockets
    aimX: BOARD.dropX,
    isDropping: false,
    winnerDeclared: false,
    pendingBallCount: 1,
    settledResults: [],   // [{ slotIndex, name, combo }]
    winningSlots: new Set(),
    winningSlot: -1,
    winningStudent: null,
    winningCombo: 0,
    celebrationTimer: 0,
    timeScale: 1,
    slowMoTimer: 0,
    bulbPhase: 0,
    pointerBob: 0,
    particles: [],
    shockwaves: [],
    confetti: [],
    floatingTexts: [],
    // Fixed-step deterministic replay state for natural unique multi-ball drops
    activePlan: null,
    spawnedInPlan: 0,
    simElapsed: 0,
    simAccumulator: 0
  };

  audio.setEnabled(state.soundEnabled);

  const LAYOUTS = window.CONTRAPTION_LAYOUTS || [];
  let currentLayoutIdx = Math.floor(Math.random() * Math.max(1, LAYOUTS.length));
  const board = new window.PlinkoBoard(state.slotCount, currentLayoutIdx);

  function switchToNextLayout(announce = true) {
    if (LAYOUTS.length <= 1) return;
    let nextIdx = currentLayoutIdx;
    while (nextIdx === currentLayoutIdx) {
      nextIdx = Math.floor(Math.random() * LAYOUTS.length);
    }
    currentLayoutIdx = nextIdx;
    board.buildGeometry(state.slotCount, currentLayoutIdx);
    if (announce) {
      spawnShockwave(BOARD.width * 0.5, 310, 220, '#ffe08a', 4, 0.52);
      spawnFloatingText(BOARD.width * 0.5, 132, `新机关：#${String(currentLayoutIdx + 1).padStart(2, '0')} ${board.layoutName}`, '#ffe08a');
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        students: state.students,
        picked: state.picked,
        ballMode: state.ballMode,
        slotCount: state.slotCount,
        autoRemove: state.autoRemove,
        soundEnabled: state.soundEnabled,
        fxEnabled: state.fxEnabled
      }));
    } catch {
      // Ignore storage quota errors
    }
  }

  function shuffle(arr) {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function getRemainingStudents() {
    // Previously drawn students remain eligible across rounds!
    return [...state.students];
  }

  function fillSlots() {
    const remaining = getRemainingStudents();
    const pool = remaining.length > 0 ? shuffle(remaining) : shuffle(state.students);
    const slots = [];
    for (let i = 0; i < state.slotCount; i++) {
      if (pool.length === 0) {
        slots.push(`#${i + 1}`);
      } else if (i < pool.length) {
        slots.push(pool[i]);
      } else {
        // When fewer remaining students than slots, repeat evenly so every pocket is lively
        slots.push(pool[i % pool.length]);
      }
    }
    state.slots = slots;
  }

  function updateUI() {
    const total = state.students.length;
    remainingCountEl.textContent = String(total);
    if (layoutBadgeEl) {
      layoutBadgeEl.textContent = `#${String(currentLayoutIdx + 1).padStart(2, '0')} ${board.layoutName}`;
    }

    modeBadge.textContent = state.ballMode === 1 ? '1 珠单抽' : state.ballMode === 3 ? '3 珠同抽' : '5 珠同抽';

    dropBtn.disabled = state.isDropping;
    shuffleSlotsBtn.disabled = state.isDropping;

    soundToggleBtn.textContent = state.soundEnabled ? '🔊' : '🔇';
    soundToggleBtn.classList.toggle('muted', !state.soundEnabled);
    fxToggleBtn.textContent = state.fxEnabled ? '✨' : '◌';
    fxToggleBtn.classList.toggle('muted', !state.fxEnabled);

    slotCountLabel.textContent = `${state.slotCount} 个`;
    slotQuickLabel.textContent = `${state.slotCount} 个洞口`;
    slotRangeInput.value = String(state.slotCount);
    slotRangeInput.disabled = state.isDropping;
    slotMinusBtn.disabled = state.isDropping || state.slotCount <= 6;
    slotPlusBtn.disabled = state.isDropping || state.slotCount >= 15;

    // Sync active buttons
    ballModeGroup.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.balls) === state.ballMode);
    });
    slotCountGroup.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.slots) === state.slotCount);
    });

    // Render history chips
    historyListEl.innerHTML = '';
    if (state.picked.length === 0) {
      const empty = document.createElement('span');
      empty.className = 'history-empty';
      empty.textContent = '还没有学生被抽中';
      historyListEl.appendChild(empty);
    } else {
      const latest = [...state.picked].reverse().slice(0, 18);
      latest.forEach((name) => {
        const chip = document.createElement('span');
        chip.className = 'history-chip';
        chip.textContent = name;
        historyListEl.appendChild(chip);
      });
    }
  }

  function spawnShockwave(x, y, maxR = 68, color = '#ffe08a', lineWidth = 4, duration = 0.42) {
    if (!state.fxEnabled) return;
    state.shockwaves.push({
      x, y, r: 8, maxR, color, lineWidth, life: duration, maxLife: duration
    });
  }

  function spawnPegSparks(x, y, count = 6, color = '#ffe08a') {
    if (!state.fxEnabled) return;
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 70 + Math.random() * 210;
      state.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 45,
        size: 2.5 + Math.random() * 3.5,
        isStar: i % 3 === 0,
        life: 0.36 + Math.random() * 0.28,
        maxLife: 0.64,
        color
      });
    }
  }

  function spawnConfettiBurst(cx, cy, count = 65) {
    const palette = ['#ffe08a', '#ef5149', '#2ec4b6', '#ff9f1c', '#fff6e0', '#e04242'];
    for (let i = 0; i < count; i++) {
      const ang = -Math.PI * 0.5 + (Math.random() - 0.5) * 1.9;
      const spd = 220 + Math.random() * 420;
      state.confetti.push({
        x: cx + (Math.random() - 0.5) * 40,
        y: cy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 80,
        w: 6 + Math.random() * 7,
        h: 4 + Math.random() * 5,
        rot: Math.random() * Math.PI * 2,
        rotSpd: (Math.random() - 0.5) * 12,
        color: palette[i % palette.length],
        life: 2.2 + Math.random() * 1.1,
        maxLife: 3.3
      });
    }
  }

  function spawnFloatingText(x, y, text, color = '#ffe08a') {
    state.floatingTexts.push({
      x, y, text, color, life: 0.75, maxLife: 0.75
    });
  }

  function clampAimX(x) {
    const minX = BOARD.padLeft + BOARD.ballRadius + 18;
    const maxX = BOARD.width - BOARD.padRight - BOARD.ballRadius - 18;
    return Math.max(minX, Math.min(maxX, x));
  }

  function dropBalls() {
    if (state.isDropping) return;
    if (yuboStore && state.students.length === 0) {
      openRosterModal();
      return;
    }
    if (state.autoRemove && getRemainingStudents().length === 0) {
      state.picked = [];
      fillSlots();
      spawnFloatingText(BOARD.width * 0.5, 220, '全员已抽完，已开启新一轮！', '#ffe08a');
    }

    audio.ensureContext();
    audio.playDrop();
    hintPill.classList.add('hidden');
    board.clearBalls();

    state.aimX = BOARD.dropX;
    state.isDropping = true;
    state.winnerDeclared = false;
    state.pendingBallCount = state.ballMode;
    state.settledResults = [];
    state.winningSlots = new Set();
    state.winningSlot = -1;
    state.winningStudent = null;
    state.winningCombo = 0;
    state.celebrationTimer = 0;
    state.timeScale = 1;
    state.slowMoTimer = 0;

    // Pre-solve a 100% pure-physics trajectory set where every ball naturally lands in a DISTINCT slot!
    const plan = board.findUniqueNaturalPlan(state.ballMode, board.oscillator ? board.oscillator.phase : 0);
    board.setRngSeed(plan.seed);
    if (board.oscillator) board.oscillator.phase = plan.startOscPhase;
    // Sync spinner angles to match fresh simulation start cleanly
    board.spinners.forEach((sp, i) => { sp.angle = 0.3 + i * 0.5; });

    state.activePlan = plan;
    state.spawnedInPlan = 0;
    state.simElapsed = 0;
    state.simAccumulator = 0;

    // Spawn first ball immediately so response feels instant
    board.spawnBall({ x: plan.spawns[0], colorIndex: 0 });
    state.spawnedInPlan = 1;

    spawnShockwave(plan.spawns[0], BOARD.topZoneY, 54, '#ffe08a', 3, 0.36);
    updateUI();
  }

  function handleBallSettled(ball) {
    if (state.winnerDeclared) return;
    ball.isWinner = true;
    const finalSlotIdx = ball.slotIndex;
    const studentName = state.slots[finalSlotIdx] || `#${finalSlotIdx + 1}`;
    state.settledResults.push({
      slotIndex: finalSlotIdx,
      name: studentName,
      combo: ball.combo
    });
    state.winningSlots.add(finalSlotIdx);

    const slotCenterX = BOARD.padLeft + (finalSlotIdx + 0.5) * board.slotWidth;
    spawnPegSparks(ball.x, ball.y, 12, '#ffe08a');
    spawnFloatingText(slotCenterX, BOARD.slotTopY - 22, studentName, '#ffe08a');

    // Wait until ALL balls in this round have physically dropped into distinct slots!
    if (state.settledResults.length < state.pendingBallCount) {
      audio.playSlotEnter();
      spawnShockwave(slotCenterX, BOARD.slotTopY + 18, 72, '#ffe08a', 4, 0.45);
      spawnConfettiBurst(slotCenterX, BOARD.slotTopY - 12, 24);
      return;
    }

    // All balls settled -> finalize round together!
    state.winnerDeclared = true;
    state.celebrationTimer = 2.8;
    state.timeScale = 1;
    state.slowMoTimer = 0;

    audio.playWinFanfare();
    spawnShockwave(BOARD.width * 0.5, BOARD.slotTopY, 260, '#ffe08a', 6, 0.72);
    spawnShockwave(BOARD.width * 0.5, BOARD.slotTopY, 170, '#5ef2e2', 4, 0.55);
    spawnConfettiBurst(BOARD.width * 0.5, BOARD.slotTopY - 30, 100);

    const totalCombo = state.settledResults.reduce((acc, r) => acc + r.combo, 0);
    state.winningStudent = state.settledResults.map((r) => r.name).join('、');
    state.winningSlot = state.settledResults[0]?.slotIndex ?? -1;
    state.winningCombo = totalCombo;

    setTimeout(() => {
      if (state.settledResults.length === 1) {
        winnerNameEl.classList.remove('multi');
        winnerNameEl.textContent = state.settledResults[0].name;
        winnerMetaEl.textContent = `第 ${state.settledResults[0].slotIndex + 1} 号洞口 · 撞击 ${totalCombo} 次`;
        winnerNextBtn.textContent = '确认并继续下一位';
      } else {
        winnerNameEl.classList.add('multi');
        winnerNameEl.innerHTML = '';
        for (const r of state.settledResults) {
          const chip = document.createElement('span');
          chip.className = 'winner-chip';
          chip.textContent = r.name;
          winnerNameEl.appendChild(chip);
        }
        winnerMetaEl.textContent = `本轮 ${state.settledResults.length} 颗弹珠落入不同洞口 · 总撞击 ${totalCombo} 次`;
        winnerNextBtn.textContent = '确认并继续下一轮';
      }
      winnerModal.classList.add('open');
      state.isDropping = false;
      updateUI();
    }, 560);
  }

  function commitWinner() {
    audio.playUiClick();
    if (state.settledResults.length > 0) {
      for (const r of state.settledResults) {
        state.picked.push(r.name);
      }
    }
    winnerModal.classList.remove('open');
    state.winningSlot = -1;
    state.winningSlots.clear();
    state.settledResults = [];
    board.clearBalls();
    // Every drop is one round -> rotate to a brand new contraption layout & refresh names!
    switchToNextLayout(true);
    fillSlots();
    saveState();
    updateUI();
  }

  // Controls
  dropBtn.addEventListener('click', () => dropBalls());
  shuffleSlotsBtn.addEventListener('click', () => {
    audio.playUiClick();
    fillSlots();
    spawnFloatingText(BOARD.width * 0.5, BOARD.slotTopY - 26, '候选名单已刷新', '#ffe08a');
  });
  nextLayoutBtn?.addEventListener('click', () => {
    if (state.isDropping) return;
    audio.playUiClick();
    board.clearBalls();
    switchToNextLayout(true);
    updateUI();
  });

  ballModeGroup.addEventListener('click', (e) => {
    const btn = e.target.closest('.seg-btn');
    if (!btn || state.isDropping) return;
    audio.playUiClick();
    state.ballMode = Number(btn.dataset.balls);
    saveState();
    updateUI();
  });

  function applySlotCount(nextCount) {
    if (state.isDropping) return;
    const clamped = Math.max(6, Math.min(15, Math.round(nextCount)));
    if (clamped === state.slotCount) return;
    audio.playUiClick();
    state.slotCount = clamped;
    board.buildGeometry(state.slotCount);
    board.clearBalls();
    state.winningSlots.clear();
    fillSlots();
    saveState();
    updateUI();
  }

  slotCountGroup.addEventListener('click', (e) => {
    const btn = e.target.closest('.seg-btn');
    if (!btn) return;
    applySlotCount(Number(btn.dataset.slots));
  });
  slotRangeInput.addEventListener('input', () => {
    applySlotCount(Number(slotRangeInput.value));
  });
  slotMinusBtn.addEventListener('click', () => applySlotCount(state.slotCount - 1));
  slotPlusBtn.addEventListener('click', () => applySlotCount(state.slotCount + 1));

  function openSettingsModal() {
    audio.playUiClick();
    settingsModal.classList.add('open');
  }
  function closeSettingsModal() {
    audio.playUiClick();
    settingsModal.classList.remove('open');
  }
  openSettingsBtn.addEventListener('click', openSettingsModal);
  closeSettingsBtn.addEventListener('click', closeSettingsModal);
  modeQuickBadge.addEventListener('click', openSettingsModal);
  slotQuickBadge.addEventListener('click', openSettingsModal);
  settingsModal.addEventListener('click', (e) => {
    if (e.target === settingsModal) closeSettingsModal();
  });

  winnerNextBtn.addEventListener('click', () => commitWinner());

  clearHistoryBtn.addEventListener('click', () => {
    audio.playUiClick();
    state.picked = [];
    saveState();
    updateUI();
  });

  soundToggleBtn.addEventListener('click', () => {
    state.soundEnabled = !state.soundEnabled;
    audio.setEnabled(state.soundEnabled);
    if (state.soundEnabled) audio.playUiClick();
    saveState();
    updateUI();
  });

  fxToggleBtn.addEventListener('click', () => {
    audio.playUiClick();
    state.fxEnabled = !state.fxEnabled;
    if (!state.fxEnabled) {
      state.shockwaves = [];
      state.particles = [];
    }
    saveState();
    updateUI();
  });

  fullscreenBtn.addEventListener('click', () => {
    audio.playUiClick();
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  });

  // Click anywhere on board or press Space/Enter to drop
  canvas.addEventListener('pointerdown', () => {
    if (
      winnerModal.classList.contains('open') ||
      rosterModal.classList.contains('open') ||
      settingsModal.classList.contains('open')
    ) return;
    if (!state.isDropping) {
      dropBalls();
    }
  });

  window.addEventListener('keydown', (e) => {
    if (rosterModal.classList.contains('open')) {
      if (e.key === 'Escape') closeRosterModal();
      return;
    }
    if (settingsModal.classList.contains('open')) {
      if (e.key === 'Escape') closeSettingsModal();
      return;
    }
    if (winnerModal.classList.contains('open')) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') {
        e.preventDefault();
        commitWinner();
      }
      return;
    }
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      if (!state.isDropping) dropBalls();
    }
  });

  // Roster modal
  function parseRoster(text) {
    return text
      .split(/[\n,，;；\t]+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
  }

  function openRosterModal() {
    audio.playUiClick();
    if (yuboStore) {
      renderYuboPanel();
    } else {
      rosterTextarea.value = state.students.join('\n');
      rosterPreviewCount.textContent = String(state.students.length);
    }
    rosterModal.classList.add('open');
  }

  function closeRosterModal() {
    audio.playUiClick();
    rosterModal.classList.remove('open');
  }

  applyYuboRosterBtn?.addEventListener('click', () => {
    if (!yuboStore) return;
    const selected = yuboStore.getSelectedNames();
    if (!selected || selected.length === 0) {
      spawnFloatingText(BOARD.width * 0.5, 130, '请先勾选至少 1 位学生', '#ffe08a');
      return;
    }
    audio.playUiClick();
    state.students = [...new Set(selected)];
    state.picked = [];
    board.clearBalls();
    state.isDropping = false;
    state.winningSlot = -1;
    state.winningSlots.clear();
    state.settledResults = [];
    fillSlots();
    updateUI();
    rosterModal.classList.remove('open');
    spawnFloatingText(BOARD.width * 0.5, BOARD.slotTopY - 26, `已载入 ${state.students.length} 位学生`, '#ffe08a');
  });
  cancelYuboRosterBtn?.addEventListener('click', closeRosterModal);

  manageRosterBtn.addEventListener('click', openRosterModal);
  closeRosterBtn.addEventListener('click', closeRosterModal);
  cancelRosterBtn.addEventListener('click', closeRosterModal);

  rosterTextarea.addEventListener('input', () => {
    const parsed = parseRoster(rosterTextarea.value);
    rosterPreviewCount.textContent = String(parsed.length);
  });

  loadDemoRosterBtn.addEventListener('click', () => {
    audio.playUiClick();
    rosterTextarea.value = DEFAULT_STUDENTS.join('\n');
    rosterPreviewCount.textContent = String(DEFAULT_STUDENTS.length);
  });

  saveRosterBtn.addEventListener('click', () => {
    const parsed = parseRoster(rosterTextarea.value);
    if (parsed.length === 0) {
      rosterTextarea.focus();
      return;
    }
    audio.playUiClick();
    // Deduplicate while preserving order
    state.students = [...new Set(parsed)];
    state.picked = [];
    board.clearBalls();
    state.isDropping = false;
    state.winningSlot = -1;
    state.winningSlots.clear();
    state.settledResults = [];
    fillSlots();
    saveState();
    updateUI();
    rosterModal.classList.remove('open');
  });

  // Rendering helpers
  function drawBackgroundBoard() {
    // Rich emerald-velvet playfield
    const bgGrad = ctx.createLinearGradient(0, 0, 0, BOARD.height);
    bgGrad.addColorStop(0, '#1e4d3f');
    bgGrad.addColorStop(0.55, '#15392e');
    bgGrad.addColorStop(1, '#0e2720');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, BOARD.width, BOARD.height);

    // Subtle vintage felt diamond lattice
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 224, 138, 0.045)';
    ctx.lineWidth = 1;
    const step = 42;
    for (let x = -BOARD.height; x < BOARD.width + BOARD.height; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + BOARD.height, BOARD.height);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x - BOARD.height, BOARD.height);
      ctx.stroke();
    }
    ctx.restore();

    // Warm overhead carnival spotlight
    const spot = ctx.createRadialGradient(state.aimX, 40, 20, BOARD.width * 0.5, 240, 480);
    spot.addColorStop(0, 'rgba(255, 218, 128, 0.22)');
    spot.addColorStop(0.5, 'rgba(255, 190, 90, 0.06)');
    spot.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = spot;
    ctx.fillRect(0, 0, BOARD.width, BOARD.height);

    // Inner wooden side walls
    const wallGradL = ctx.createLinearGradient(0, 0, BOARD.padLeft, 0);
    wallGradL.addColorStop(0, '#2a1309');
    wallGradL.addColorStop(0.75, '#592b15');
    wallGradL.addColorStop(1, '#d9a036');
    ctx.fillStyle = wallGradL;
    ctx.fillRect(0, 0, BOARD.padLeft, BOARD.height);

    const wallGradR = ctx.createLinearGradient(BOARD.width - BOARD.padRight, 0, BOARD.width, 0);
    wallGradR.addColorStop(0, '#d9a036');
    wallGradR.addColorStop(0.25, '#592b15');
    wallGradR.addColorStop(1, '#2a1309');
    ctx.fillStyle = wallGradR;
    ctx.fillRect(BOARD.width - BOARD.padRight, 0, BOARD.padRight, BOARD.height);

    // Bottom wooden plinth
    const floorGrad = ctx.createLinearGradient(0, BOARD.slotBottomY, 0, BOARD.height);
    floorGrad.addColorStop(0, '#d9a036');
    floorGrad.addColorStop(0.18, '#5c2e16');
    floorGrad.addColorStop(1, '#261007');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, BOARD.slotBottomY, BOARD.width, BOARD.height - BOARD.slotBottomY);

    // Top drop rail wood beam
    const railGrad = ctx.createLinearGradient(0, 0, 0, 56);
    railGrad.addColorStop(0, '#3a1a0c');
    railGrad.addColorStop(0.82, '#69341a');
    railGrad.addColorStop(1, '#c8922f');
    ctx.fillStyle = railGrad;
    ctx.fillRect(0, 0, BOARD.width, 46);

    // Subtle brass guide track for aim pointer
    ctx.strokeStyle = 'rgba(255, 224, 138, 0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(BOARD.padLeft + 18, 60);
    ctx.lineTo(BOARD.width - BOARD.padRight - 18, 60);
    ctx.stroke();

    // Animated carnival marquee bulbs on left & right wooden pillars
    const bulbCount = 11;
    const speed = state.celebrationTimer > 0 ? 14 : 3.2;
    for (let i = 0; i < bulbCount; i++) {
      const by = 68 + i * 56;
      const lit = Math.sin(state.bulbPhase * speed + i * 0.9) > 0.1;
      [26, BOARD.width - 26].forEach((bx) => {
        if (lit) {
          const glow = ctx.createRadialGradient(bx, by, 2, bx, by, 18);
          glow.addColorStop(0, 'rgba(255, 232, 148, 0.9)');
          glow.addColorStop(1, 'rgba(255, 190, 64, 0)');
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(bx, by, 18, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = lit ? '#fff3b8' : '#5e4324';
        ctx.beginPath();
        ctx.arc(bx, by, 6.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#d9a036';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      });
    }
  }

  function drawAimGuide() {
    const previewCount = state.ballMode;
    const minX = BOARD.padLeft + 74;
    const maxX = BOARD.width - BOARD.padRight - 74;
    const span = maxX - minX;
    const laneXs = previewCount <= 1
      ? [BOARD.dropX]
      : Array.from({ length: previewCount }, (_, i) => minX + (span * i) / (previewCount - 1));

    const bobY = state.isDropping ? 0 : Math.sin(state.pointerBob * 4.2) * 5;

    laneXs.forEach((x, idx) => {
      // Vintage brass drop chute housing for each active lane
      ctx.save();
      const chuteGrad = ctx.createLinearGradient(x - 26, 0, x + 26, 0);
      chuteGrad.addColorStop(0, '#6e4211');
      chuteGrad.addColorStop(0.5, '#ffe08a');
      chuteGrad.addColorStop(1, '#6e4211');
      ctx.fillStyle = chuteGrad;
      ctx.fillRect(x - 22, 38, 44, 14);
      ctx.restore();

      if (!state.isDropping) {
        ctx.save();
        ctx.setLineDash([6, 7]);
        ctx.strokeStyle = 'rgba(255, 224, 138, 0.28)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x, BOARD.topZoneY + 12);
        ctx.lineTo(x, 162);
        ctx.stroke();
        ctx.restore();

        drawMarbleSprite(x, BOARD.topZoneY - 12, board.ballRadius * 0.94, idx % 3, 0, 1, 1);
      }

      if (assets.pointer) {
        const h = previewCount > 1 ? 34 : 44;
        const w = h * (assets.pointer.width / assets.pointer.height);
        ctx.drawImage(assets.pointer, x - w * 0.5, (previewCount > 1 ? 16 : 10) + bobY, w, h);
      }
    });
  }

  function drawContraptions() {
    // 0a. Painted wooden & brass pinball ramps (rotated to exact ramp angle!)
    for (const rm of board.ramps) {
      const dx = rm.x2 - rm.x1;
      const dy = rm.y2 - rm.y1;
      const len = Math.hypot(dx, dy);
      const angle = Math.atan2(dy, dx);
      const mx = (rm.x1 + rm.x2) * 0.5;
      const my = (rm.y1 + rm.y2) * 0.5;
      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(angle);

      if (rm.flash > 0.04) {
        ctx.shadowColor = '#ffe58f';
        ctx.shadowBlur = 18 * rm.flash;
      }

      if (assets.rampBar) {
        const w = len + 26;
        const h = Math.max(26, w * (assets.rampBar.height / assets.rampBar.width));
        // Soft drop shadow beneath ramp
        ctx.fillStyle = 'rgba(0,0,0,0.34)';
        ctx.fillRect(-w * 0.48, -h * 0.25 + 4, w * 0.96, h * 0.55);
        ctx.drawImage(assets.rampBar, -w * 0.5, -h * 0.5, w, h);
      } else {
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#6f3618';
        ctx.lineWidth = rm.r * 2 + 2;
        ctx.beginPath();
        ctx.moveTo(-len * 0.5, 0);
        ctx.lineTo(len * 0.5, 0);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 0b. Paired painted swirling arcane portals (with rotating clockwork aura!)
    for (const pt of board.portals) {
      ctx.save();
      // Subtle dashed tether connecting entry -> exit
      ctx.setLineDash([5, 7]);
      ctx.strokeStyle = pt.color;
      ctx.globalAlpha = 0.24 + pt.flash * 0.45;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pt.ax, pt.ay);
      ctx.lineTo(pt.bx, pt.by);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;

      const drawPortalSprite = (x, y, isEntry) => {
        const pulse = 1 + Math.sin(state.bulbPhase * 5.2) * 0.06 + pt.flash * 0.2;
        const r = pt.r * pulse;
        const glow = ctx.createRadialGradient(x, y, r * 0.15, x, y, r * 1.65);
        glow.addColorStop(0, isEntry ? 'rgba(125,240,255,0.65)' : 'rgba(255,220,120,0.6)');
        glow.addColorStop(0.55, isEntry ? 'rgba(56,189,248,0.28)' : 'rgba(52,211,153,0.28)');
        glow.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(x, y, r * 1.65, 0, Math.PI * 2);
        ctx.fill();

        const img = isEntry ? assets.portalIn : assets.portalOut;
        if (img) {
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(state.bulbPhase * (isEntry ? 1.6 : -1.6));
          const size = r * 2.28;
          ctx.drawImage(img, -size * 0.5, -size * 0.5, size, size);
          ctx.restore();
        } else {
          ctx.fillStyle = '#120b24';
          ctx.beginPath();
          ctx.arc(x, y, r * 0.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = pt.color;
          ctx.lineWidth = 4;
          ctx.stroke();
        }
      };
      drawPortalSprite(pt.ax, pt.ay, true);
      drawPortalSprite(pt.bx, pt.by, false);
      ctx.restore();
    }

    // 0c. Painted vintage spring trampoline launch booster pad
    for (const bo of board.boosters) {
      ctx.save();
      const bounceOff = bo.flash * 7;
      const scaleX = 1 + bo.flash * 0.12;
      const scaleY = 1 - bo.flash * 0.14;
      ctx.translate(bo.x, bo.y - bounceOff);
      ctx.scale(scaleX, scaleY);

      if (bo.flash > 0.05) {
        const g = ctx.createRadialGradient(0, 0, 8, 0, 0, bo.w * 0.72);
        g.addColorStop(0, `rgba(255, 224, 128, ${bo.flash * 0.7})`);
        g.addColorStop(1, 'rgba(255, 190, 64, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, bo.w * 0.72, 0, Math.PI * 2);
        ctx.fill();
      }

      if (assets.boosterPad) {
        const w = bo.w * 1.18;
        const h = w * (assets.boosterPad.height / assets.boosterPad.width);
        ctx.drawImage(assets.boosterPad, -w * 0.5, -h * 0.5, w, h);
      } else {
        ctx.fillStyle = '#e04242';
        ctx.strokeStyle = '#ffe08a';
        ctx.lineWidth = 2.5;
        ctx.fillRect(-bo.w * 0.5, -bo.h * 0.5, bo.w, bo.h);
        ctx.strokeRect(-bo.w * 0.5, -bo.h * 0.5, bo.w, bo.h);
      }
      ctx.restore();
    }

    // 1. Oscillating lower deflector track & sweeping chevron paddle
    if (board.oscillator) {
      const osc = board.oscillator;
      ctx.save();
      // Brass rail slot behind the moving deflector
      ctx.strokeStyle = 'rgba(255, 224, 138, 0.25)';
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(osc.centerX - osc.amplitude, osc.y);
      ctx.lineTo(osc.centerX + osc.amplitude, osc.y);
      ctx.stroke();

      if (osc.flash > 0.02) {
        const g = ctx.createRadialGradient(osc.x, osc.y, 10, osc.x, osc.y, 62);
        g.addColorStop(0, `rgba(46, 196, 182, ${0.7 * osc.flash})`);
        g.addColorStop(1, 'rgba(46, 196, 182, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(osc.x, osc.y, 62, 0, Math.PI * 2);
        ctx.fill();
      }

      if (assets.deflector) {
        const dw = osc.w * 1.18;
        const dh = dw * (assets.deflector.height / assets.deflector.width);
        ctx.drawImage(assets.deflector, osc.x - dw * 0.5, osc.y - dh * 0.45, dw, dh);
      } else {
        ctx.fillStyle = '#2a9d8f';
        ctx.fillRect(osc.x - osc.w * 0.5, osc.y - osc.h * 0.5, osc.w, osc.h);
      }
      ctx.restore();
    }

    // 2. Spinning 4-blade brass pinwheels
    for (const sp of board.spinners) {
      ctx.save();
      ctx.translate(sp.x, sp.y);
      if (sp.flash > 0.02) {
        const g = ctx.createRadialGradient(0, 0, 12, 0, 0, sp.bladeLen + 26);
        g.addColorStop(0, `rgba(255, 224, 138, ${0.65 * sp.flash})`);
        g.addColorStop(1, 'rgba(255, 190, 64, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, sp.bladeLen + 26, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.rotate(sp.angle);
      if (assets.spinner) {
        const size = sp.bladeLen * 2.28;
        ctx.drawImage(assets.spinner, -size * 0.5, -size * 0.5, size, size);
      } else {
        ctx.fillStyle = '#d9a036';
        ctx.fillRect(-sp.bladeLen, -sp.bladeR, sp.bladeLen * 2, sp.bladeR * 2);
        ctx.fillRect(-sp.bladeR, -sp.bladeLen, sp.bladeR * 2, sp.bladeLen * 2);
      }
      ctx.restore();
    }

    // 3. Elastic mushroom bumpers
    for (const bmp of board.bumpers) {
      const scale = 1 + bmp.squash * 0.24;
      const drawR = bmp.r * scale;
      ctx.save();
      if (bmp.flash > 0.02) {
        const glow = ctx.createRadialGradient(bmp.x, bmp.y, drawR * 0.5, bmp.x, bmp.y, drawR * 2.2);
        glow.addColorStop(0, `rgba(255, 232, 130, ${0.85 * bmp.flash})`);
        glow.addColorStop(1, 'rgba(239, 81, 73, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(bmp.x, bmp.y, drawR * 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.beginPath();
      ctx.arc(bmp.x + 2, bmp.y + 4, drawR * 1.05, 0, Math.PI * 2);
      ctx.fill();

      if (assets.bumper) {
        const size = drawR * 2.24;
        ctx.drawImage(assets.bumper, bmp.x - size * 0.5, bmp.y - size * 0.5, size, size);
      } else {
        ctx.fillStyle = '#e04242';
        ctx.beginPath();
        ctx.arc(bmp.x, bmp.y, drawR, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawSlots() {
    const slotTop = BOARD.slotTopY;
    const slotH = BOARD.slotBottomY - BOARD.slotTopY;

    for (let i = 0; i < state.slotCount; i++) {
      const x = BOARD.padLeft + i * board.slotWidth;
      const isWin = state.winningSlots.has(i);
      const isEven = i % 2 === 0;

      // Pocket background
      const grad = ctx.createLinearGradient(0, slotTop, 0, BOARD.slotBottomY);
      if (isWin) {
        grad.addColorStop(0, '#f6c445');
        grad.addColorStop(1, '#c97a16');
      } else if (isEven) {
        grad.addColorStop(0, '#7c2228');
        grad.addColorStop(1, '#481216');
      } else {
        grad.addColorStop(0, '#1e5b47');
        grad.addColorStop(1, '#103528');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(x + 1, slotTop, board.slotWidth - 2, slotH);

      // Winning slot shimmer glow + upward spotlight beam
      if (isWin) {
        const pulse = 0.28 + 0.2 * Math.sin(state.bulbPhase * 12);
        ctx.fillStyle = `rgba(255, 252, 224, ${pulse})`;
        ctx.fillRect(x + 1, slotTop, board.slotWidth - 2, slotH);

        if (state.fxEnabled) {
          const beam = ctx.createLinearGradient(0, slotTop, 0, slotTop - 135);
          beam.addColorStop(0, 'rgba(255, 224, 128, 0.34)');
          beam.addColorStop(1, 'rgba(255, 224, 128, 0)');
          ctx.fillStyle = beam;
          ctx.fillRect(x + 2, slotTop - 135, board.slotWidth - 4, 135);
        }
      }

      // Top highlight lip
      ctx.fillStyle = isWin ? '#fff7d4' : 'rgba(255, 224, 138, 0.32)';
      ctx.fillRect(x + 3, slotTop, board.slotWidth - 6, 3.5);

      // Slot number badge
      const cx = x + board.slotWidth * 0.5;
      ctx.fillStyle = isWin ? '#3c1b09' : 'rgba(255, 224, 138, 0.85)';
      ctx.font = `bold ${state.slotCount >= 12 ? 11 : 12}px "PingFang SC", "Microsoft YaHei", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(`${i + 1}`, cx, slotTop + 6);

      // Student name: horizontal for 6-10 slots, vertical stacked for 11-15 narrow slots!
      const name = state.slots[i] || '';
      ctx.fillStyle = isWin ? '#2a1105' : '#fff8e7';
      ctx.shadowColor = isWin ? 'transparent' : 'rgba(0,0,0,0.65)';
      ctx.shadowBlur = 4;

      if (state.slotCount >= 11) {
        const chars = Array.from(name);
        const availH = slotH - 30;
        const maxFont = Math.min(18, Math.floor(availH / Math.max(1, chars.length) - 2));
        const fontSize = Math.max(11, maxFont);
        const stepY = Math.min(fontSize + 3, availH / Math.max(1, chars.length));
        const startY = slotTop + 26 + (availH - stepY * (chars.length - 1)) * 0.5;
        ctx.font = `800 ${fontSize}px "PingFang SC", "Microsoft YaHei", sans-serif`;
        ctx.textBaseline = 'middle';
        chars.forEach((ch, ci) => {
          ctx.fillText(ch, cx, startY + ci * stepY);
        });
      } else {
        const maxTextW = board.slotWidth - 10;
        let fontSize = state.slotCount <= 6 ? 20 : state.slotCount <= 8 ? 17 : 15;
        ctx.font = `800 ${fontSize}px "PingFang SC", "Microsoft YaHei", sans-serif`;
        while (fontSize > 11 && ctx.measureText(name).width > maxTextW) {
          fontSize -= 1;
          ctx.font = `800 ${fontSize}px "PingFang SC", "Microsoft YaHei", sans-serif`;
        }
        ctx.textBaseline = 'middle';
        ctx.fillText(name, cx, slotTop + slotH * 0.58, maxTextW);
      }
      ctx.shadowBlur = 0;
    }

    // Brass dividers between pockets
    for (const div of board.dividers) {
      const grad = ctx.createLinearGradient(div.x - div.halfW, 0, div.x + div.halfW, 0);
      grad.addColorStop(0, '#8d5b14');
      grad.addColorStop(0.5, '#ffe599');
      grad.addColorStop(1, '#7a4b0e');
      ctx.fillStyle = grad;
      ctx.fillRect(div.x - div.halfW, div.topY, div.halfW * 2, div.bottomY - div.topY);

      // Rounded brass cap
      ctx.beginPath();
      ctx.arc(div.x, div.topY, div.halfW + 1.5, 0, Math.PI * 2);
      ctx.fillStyle = '#ffdf88';
      ctx.fill();
      ctx.strokeStyle = '#6f440e';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  function drawPegs() {
    for (const peg of board.pegs) {
      const scale = 1 + peg.squash * 0.28;
      const drawR = peg.r * scale;

      // Hit halo glow
      if (peg.flash > 0.02) {
        const glowR = drawR * (2.1 + peg.flash * 0.9);
        const g = ctx.createRadialGradient(peg.x, peg.y, drawR * 0.4, peg.x, peg.y, glowR);
        g.addColorStop(0, `rgba(255, 228, 128, ${0.75 * peg.flash})`);
        g.addColorStop(1, 'rgba(255, 190, 64, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(peg.x, peg.y, glowR, 0, Math.PI * 2);
        ctx.fill();
      }

      // Soft contact shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
      ctx.beginPath();
      ctx.arc(peg.x + 2, peg.y + 3, drawR, 0, Math.PI * 2);
      ctx.fill();

      if (assets.peg) {
        ctx.drawImage(assets.peg, peg.x - drawR, peg.y - drawR, drawR * 2, drawR * 2);
      } else {
        const grad = ctx.createRadialGradient(peg.x - 3, peg.y - 3, 1, peg.x, peg.y, drawR);
        grad.addColorStop(0, '#fff2b2');
        grad.addColorStop(0.65, '#d9a036');
        grad.addColorStop(1, '#7a4e11');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(peg.x, peg.y, drawR, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawMarbleSprite(x, y, r, colorIndex, angle, sx, sy) {
    const img = assets.marbles[colorIndex % assets.marbles.length];
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sx, sy);

    // Shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
    ctx.beginPath();
    ctx.ellipse(2, 4, r, r * 0.96, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(angle);
    if (img) {
      ctx.drawImage(img, -r * 1.08, -r * 1.08, r * 2.16, r * 2.16);
    } else {
      const colors = ['#e63946', '#2a9d8f', '#f4a261'];
      ctx.fillStyle = colors[colorIndex % 3];
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.beginPath();
      ctx.arc(-r * 0.32, -r * 0.32, r * 0.25, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawBalls() {
    const trailColors = [
      'rgba(239, 81, 73, 0.45)',
      'rgba(46, 196, 182, 0.45)',
      'rgba(255, 214, 102, 0.48)'
    ];
    for (const b of board.balls) {
      // Glowing trail
      if (b.trail.length > 1) {
        ctx.save();
        for (let i = 1; i < b.trail.length; i++) {
          const t = i / b.trail.length;
          ctx.fillStyle = trailColors[b.colorIndex % 3];
          ctx.globalAlpha = t * 0.55;
          ctx.beginPath();
          ctx.arc(b.trail[i].x, b.trail[i].y, b.r * t * 0.72, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      drawMarbleSprite(b.x, b.y, b.r, b.colorIndex, b.angle, b.squashX, b.squashY);
    }
  }

  function drawEffects(dt) {
    // Expanding shockwave rings (replaces screen shake with crisp tactile light pulses!)
    for (let i = state.shockwaves.length - 1; i >= 0; i--) {
      const sw = state.shockwaves[i];
      sw.life -= dt;
      if (sw.life <= 0) {
        state.shockwaves.splice(i, 1);
        continue;
      }
      const p = 1 - sw.life / sw.maxLife;
      const eased = 1 - Math.pow(1 - p, 3);
      const radius = sw.r + (sw.maxR - sw.r) * eased;
      ctx.save();
      ctx.globalAlpha = (1 - p) * 0.85;
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = Math.max(1, sw.lineWidth * (1 - p * 0.7));
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Hit sparks & diamond glints
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        state.particles.splice(i, 1);
        continue;
      }
      p.vy += 420 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      if (p.isStar) {
        const s = p.size * (0.9 + alpha * 0.8);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(alpha * 2.5);
        ctx.fillRect(-s * 0.5, -s * 0.5, s, s);
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * alpha, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    // Confetti ribbons
    for (let i = state.confetti.length - 1; i >= 0; i--) {
      const c = state.confetti[i];
      c.life -= dt;
      if (c.life <= 0) {
        state.confetti.splice(i, 1);
        continue;
      }
      c.vy += 520 * dt;
      c.vx *= 0.992;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.rot += c.rotSpd * dt;

      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.globalAlpha = Math.min(1, c.life / 0.8);
      ctx.fillStyle = c.color;
      ctx.fillRect(-c.w * 0.5, -c.h * 0.5, c.w, c.h);
      ctx.restore();
    }

    // Floating status callouts
    for (let i = state.floatingTexts.length - 1; i >= 0; i--) {
      const ft = state.floatingTexts[i];
      ft.life -= dt;
      if (ft.life <= 0) {
        state.floatingTexts.splice(i, 1);
        continue;
      }
      ft.y -= 42 * dt;
      ctx.save();
      ctx.globalAlpha = Math.min(1, ft.life / ft.maxLife * 1.4);
      ctx.font = '800 18px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = ft.color;
      ctx.shadowColor = 'rgba(0,0,0,0.75)';
      ctx.shadowBlur = 6;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }
  }

  // Main animation loop
  let lastTime = performance.now();
  function frame(now) {
    const rawDt = Math.min(0.033, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;

    state.bulbPhase += rawDt;
    state.pointerBob += rawDt;
    if (state.celebrationTimer > 0) state.celebrationTimer = Math.max(0, state.celebrationTimer - rawDt);

    // Smooth slow-motion suspense easing
    if (state.slowMoTimer > 0) {
      state.slowMoTimer = Math.max(0, state.slowMoTimer - rawDt);
      state.timeScale += (0.44 - state.timeScale) * Math.min(1, rawDt * 12);
    } else {
      state.timeScale += (1.0 - state.timeScale) * Math.min(1, rawDt * 10);
    }

    // Fixed 60Hz accumulator so live multi-ball replays match pre-checked pure-physics plans identically!
    const FIXED_DT = 1 / 60;
    const physicsCallbacks = {
      onPegHit: (ball, peg, impact) => {
        audio.playPegHit(impact, ball.combo);
        spawnPegSparks(peg.x, peg.y, impact > 0.55 ? 8 : 5, '#ffe08a');
        if (impact > 0.58) spawnShockwave(peg.x, peg.y, 34, 'rgba(255,224,138,0.85)', 2.2, 0.28);
      },
      onBumperHit: (_ball, bmp) => {
        audio.playBumperHit();
        spawnPegSparks(bmp.x, bmp.y, 16, '#ffcf5c');
        spawnShockwave(bmp.x, bmp.y, 82, '#ffcf5c', 4.5, 0.42);
      },
      onSpinnerHit: (_ball, sp) => {
        audio.playSpinnerHit();
        spawnPegSparks(sp.x, sp.y, 11, '#5ef2e2');
        spawnShockwave(sp.x, sp.y, 68, '#5ef2e2', 3.2, 0.36);
      },
      onPortalWarp: (_ball, pt) => {
        audio.playPortalWarp();
        spawnShockwave(pt.ax, pt.ay, 62, pt.color, 4, 0.38);
        spawnShockwave(pt.bx, pt.by, 74, pt.color, 4.5, 0.44);
        spawnPegSparks(pt.bx, pt.by, 14, pt.color);
      },
      onBoosterHit: (_ball, bo) => {
        audio.playBoosterBounce();
        spawnShockwave(bo.x, bo.y, 76, '#ffe08a', 4.5, 0.38);
        spawnPegSparks(bo.x, bo.y - 6, 14, '#ffcf5c');
      },
      onWallHit: (_ball, impact) => {
        audio.playWallBounce(impact);
      },
      onSlotZoneEnter: () => {
        if (!state.winnerDeclared) {
          audio.playSlotEnter();
          if (state.ballMode === 1) {
            state.slowMoTimer = 0.65;
          }
        }
      },
      onBallSettled: (ball) => {
        handleBallSettled(ball);
      }
    };

    state.simAccumulator += rawDt * state.timeScale;
    let steps = 0;
    while (state.simAccumulator >= FIXED_DT && steps < 4) {
      if (state.activePlan && state.isDropping && state.spawnedInPlan < state.activePlan.spawns.length) {
        if (state.simElapsed >= state.spawnedInPlan * state.activePlan.stagger) {
          const sx = state.activePlan.spawns[state.spawnedInPlan];
          board.spawnBall({ x: sx, colorIndex: state.spawnedInPlan % 3 });
          spawnShockwave(sx, BOARD.topZoneY, 48, '#ffe08a', 2.8, 0.3);
          audio.playDrop();
          state.spawnedInPlan++;
        }
      }
      board.update(FIXED_DT, physicsCallbacks);
      state.simElapsed += FIXED_DT;
      state.simAccumulator -= FIXED_DT;
      steps++;
    }

    // Render frame (zero screen shake — crisp steady board with light/particle VFX!)
    ctx.save();
    ctx.clearRect(0, 0, BOARD.width, BOARD.height);
    drawBackgroundBoard();
    drawAimGuide();
    drawSlots();
    drawContraptions();
    drawPegs();
    drawBalls();
    drawEffects(rawDt);
    ctx.restore();

    requestAnimationFrame(frame);
  }

  // Initialize (if connected to Yubo, start cleanly from Yubo roster rule: default unchecked -> teacher picks)
  if (yuboStore) {
    state.students = [];
    // Show Yubo checklist modal promptly on first open so teacher selects the class & students
    setTimeout(() => {
      renderYuboPanel();
      rosterModal.classList.add('open');
    }, 260);
  }
  fillSlots();
  updateUI();
  requestAnimationFrame(frame);
})();
