(() => {
  const STORAGE_KEY_ROSTER = 'nian_rollcall_roster_v1';
  const STORAGE_KEY_CALLED = 'nian_rollcall_called_v1';
  const STORAGE_KEY_HISTORY = 'nian_rollcall_history_v1';

  const DEFAULT_NAMES = [
    '林晓明', '陈雨桐', '王子豪', '张欣怡',
    '李俊杰', '周子涵', '赵晨宇', '黄可欣',
    '吴嘉豪', '徐若曦', '孙浩然', '胡思语',
    '郭铭轩', '郑语嫣', '何宇航', '邓书瑶'
  ];

  const STUDENT_SPRITE_COUNT = 9;
  const NIAN_SPRITE_COUNT = 4;

  // DOM refs
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  const loadingMask = document.getElementById('loadingMask');
  const remainCountEl = document.getElementById('remainCount');
  const totalCountEl = document.getElementById('totalCount');
  const btnAction = document.getElementById('btnAction');
  const btnRoster = document.getElementById('btnRoster');
  const btnResetRound = document.getElementById('btnResetRound');
  const btnMute = document.getElementById('btnMute');
  const chaseBanner = document.getElementById('chaseBanner');
  const shortcutHint = document.getElementById('shortcutHint');
  const historyChip = document.getElementById('historyChip');
  const historyText = document.getElementById('historyText');
  const toastEl = document.getElementById('toast');

  // Spotlight modal
  const spotlightModal = document.getElementById('spotlightModal');
  const spotlightName = document.getElementById('spotlightName');
  const spotlightSub = document.getElementById('spotlightSub');
  const spotlightAvatar = document.getElementById('spotlightAvatar');
  const btnSpotlightNext = document.getElementById('btnSpotlightNext');
  const btnSpotlightReturn = document.getElementById('btnSpotlightReturn');

  // Roster modal
  const rosterModal = document.getElementById('rosterModal');
  const rosterTextarea = document.getElementById('rosterTextarea');
  const rosterChips = document.getElementById('rosterChips');
  const btnCloseRoster = document.getElementById('btnCloseRoster');
  const btnCancelRoster = document.getElementById('btnCancelRoster');
  const btnSaveRoster = document.getElementById('btnSaveRoster');
  const btnImportFile = document.getElementById('btnImportFile');
  const fileInput = document.getElementById('fileInput');
  const btnLoadSample = document.getElementById('btnLoadSample');
  const btnClearCalled = document.getElementById('btnClearCalled');
  const yuboRosterBox = document.getElementById('yuboRosterBox');
  const yuboRosterMount = document.getElementById('yuboRosterMount');
  const legacyRosterBox = document.getElementById('legacyRosterBox');

  // Yubo unified read-only roster integration
  const yuboData = (window.YuboRollcallRoster && typeof window.YuboRollcallRoster.loadYuboClasses === 'function')
    ? window.YuboRollcallRoster.loadYuboClasses()
    : null;
  const isYuboMode = Boolean(yuboData && Array.isArray(yuboData.classes) && yuboData.classes.length > 0);
  const yuboStore = isYuboMode ? window.YuboRollcallRoster.createSessionStore(yuboData) : null;
  let yuboPanelApi = null;

  // Game assets
  const assets = {
    bg: null,
    nian: [],
    students: []
  };

  // Roster state: inside Yubo, start empty (0 checked) and never persist selections to localStorage
  let roster = isYuboMode ? [] : loadJson(STORAGE_KEY_ROSTER, DEFAULT_NAMES);
  if (!isYuboMode && (!Array.isArray(roster) || roster.length === 0)) roster = [...DEFAULT_NAMES];
  let calledSet = isYuboMode ? new Set() : new Set(loadJson(STORAGE_KEY_CALLED, []).filter(n => roster.includes(n)));
  let historyList = isYuboMode ? [] : loadJson(STORAGE_KEY_HISTORY, []);

  if (isYuboMode && yuboRosterBox && legacyRosterBox && yuboRosterMount) {
    yuboRosterBox.style.display = 'flex';
    legacyRosterBox.style.display = 'none';
    btnSaveRoster.textContent = '✅ 应用已选名单';
    yuboPanelApi = window.YuboRollcallRoster.renderChecklistPanel(yuboRosterMount, {
      store: yuboStore,
      theme: 'paper',
      maxHeight: '260px',
      onChange: () => {
        renderRosterChips();
      }
    });
  }

  // Viewport
  let vw = window.innerWidth;
  let vh = window.innerHeight;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  // Game state machine: 'idle' | 'chasing' | 'dashing' | 'caught'
  let phase = 'idle';
  let phaseTime = 0;
  let worldScroll = 0;
  let scrollSpeed = 120;
  let targetScrollSpeed = 120;
  let cameraZoom = 1;
  let cameraTargetZoom = 1;
  let shakeTrauma = 0;
  let hitStop = 0;
  let stepSoundTimer = 0;
  let caughtPopupTimer = 0;
  let lastCaughtStudent = null;
  let chaseTargetRunner = null;
  let chaseAutoDashTime = 4.6;
  let modalOpen = false;

  // Entities
  let runners = [];
  const nian = {
    x: 150,
    y: 0,
    baseY: 0,
    scale: 1,
    animPhase: 0,
    pose: 0,
    auraAlpha: 0,
    startX: 150,
    startY: 0
  };

  // Particles & ambient petals
  let dustParticles = [];
  let confetti = [];
  let petals = [];
  let toastTimer = null;

  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw);
    } catch {
      return fallback;
    }
  }

  function saveState() {
    if (isYuboMode) return; // Never persist Yubo roster selections or temp names
    try {
      localStorage.setItem(STORAGE_KEY_ROSTER, JSON.stringify(roster));
      localStorage.setItem(STORAGE_KEY_CALLED, JSON.stringify([...calledSet]));
      localStorage.setItem(STORAGE_KEY_HISTORY, JSON.stringify(historyList.slice(-12)));
    } catch {}
  }

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2200);
  }

  function hashString(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return Math.abs(h);
  }

  function secureRandomIndex(max) {
    if (max <= 1) return 0;
    if (window.crypto && window.crypto.getRandomValues) {
      const arr = new Uint32Array(1);
      window.crypto.getRandomValues(arr);
      return arr[0] % max;
    }
    return Math.floor(Math.random() * max);
  }

  function getUncalledNames() {
    return roster.filter(n => !calledSet.has(n));
  }

  function getTrackBounds() {
    // Match dirt track inside bg_track.png (drawn anchored to bottom)
    const bgH = Math.min(vh * 0.90, Math.max(vh * 0.78, vw * 0.46));
    const bgTop = vh - bgH;
    // Track occupies roughly y=68%..84% of bg_track.png
    const trackTop = bgTop + bgH * 0.69;
    const trackBottom = bgTop + bgH * 0.855;
    return { bgTop, bgH, trackTop, trackBottom, trackCenter: (trackTop + trackBottom) / 2 };
  }

  function buildRunners(includeTargetName = null) {
    const uncalled = getUncalledNames();
    let pool = [...uncalled];

    // If too many students for screen readability, sample up to 14 visible runners
    const maxVisible = vw < 720 ? 9 : 14;
    if (pool.length > maxVisible) {
      const shuffled = [...pool].sort(() => Math.random() - 0.5);
      pool = shuffled.slice(0, maxVisible);
      if (includeTargetName && !pool.includes(includeTargetName)) {
        pool[0] = includeTargetName;
      }
    }

    const { trackTop, trackBottom } = getTrackBounds();
    const lanes = Math.max(3, Math.min(4, Math.ceil(pool.length / 4)));
    const rightBound = vw * 0.91;
    const leftBound = Math.max(vw * 0.28, 260);
    // Stagger X evenly across the track so students & name pills stay super readable
    const orderedPool = [...pool];

    runners = orderedPool.map((name, idx) => {
      const laneIdx = idx % lanes;
      const laneFrac = lanes === 1 ? 0.5 : laneIdx / (lanes - 1);
      const y = trackTop + laneFrac * (trackBottom - trackTop);
      const spread = orderedPool.length === 1 ? 0.5 : idx / Math.max(1, orderedPool.length - 1);
      const laneOffset = (laneIdx % 2 === 0 ? -1 : 1) * 18;
      const baseX = leftBound + spread * (rightBound - leftBound) + laneOffset;
      // Assign distinct student sprites cyclically so adjacent kids look varied
      const spriteIdx = idx % STUDENT_SPRITE_COUNT;

      return {
        name,
        spriteIdx,
        x: Math.min(rightBound, Math.max(leftBound - 16, baseX)),
        targetX: baseX,
        y,
        laneFrac,
        depthScale: 0.88 + laneFrac * 0.20,
        bobPhase: (idx * 1.15) % (Math.PI * 2),
        speedFactor: 0.9 + Math.random() * 0.25,
        eventTimer: 0.7 + Math.random() * 1.6,
        stumbleTimer: 0,
        surgeTimer: 0,
        caught: false,
        fleeing: false,
        sweatAlpha: 0,
        badgeColor: ['#FFF8E8', '#FFEFF2', '#ECFAF4', '#EEF5FF', '#FFF3DE'][hashString(name) % 5]
      };
    });

    // Sort back-to-front by Y
    runners.sort((a, b) => a.y - b.y);
  }

  function initPetals() {
    petals = [];
    const count = Math.min(24, Math.max(12, Math.floor(vw / 75)));
    for (let i = 0; i < count; i++) {
      petals.push({
        x: Math.random() * vw,
        y: Math.random() * vh * 0.78,
        vx: -25 - Math.random() * 35,
        vy: 14 + Math.random() * 20,
        size: 4 + Math.random() * 5,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 3,
        color: Math.random() < 0.65 ? '#ffb6c1' : '#ffd97a',
        alpha: 0.5 + Math.random() * 0.4
      });
    }
  }

  function spawnDust(x, y, count = 1, tint = '#e8c896', sizeScale = 1) {
    for (let i = 0; i < count; i++) {
      dustParticles.push({
        x: x + (Math.random() - 0.5) * 14,
        y: y + (Math.random() - 0.5) * 8,
        vx: -90 - Math.random() * 130,
        vy: -20 - Math.random() * 45,
        r: (5 + Math.random() * 7) * sizeScale,
        life: 0.35 + Math.random() * 0.32,
        maxLife: 0.65,
        color: tint
      });
    }
  }

  function spawnCatchConfetti(cx, cy) {
    const colors = ['#eb4435', '#f6c23e', '#2ea47e', '#ff8fb1', '#fff5d6', '#ff9f1c'];
    for (let i = 0; i < 68; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 130 + Math.random() * 380;
      confetti.push({
        x: cx,
        y: cy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 160,
        w: 6 + Math.random() * 7,
        h: 4 + Math.random() * 6,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 12,
        color: colors[i % colors.length],
        life: 1.4 + Math.random() * 0.9,
        maxLife: 2.3
      });
    }
  }

  function updateHud() {
    const remaining = getUncalledNames().length;
    remainCountEl.textContent = String(remaining);
    totalCountEl.textContent = String(roster.length);

    if (historyList.length > 0) {
      historyChip.style.display = 'flex';
      historyText.textContent = `上一位：${historyList[historyList.length - 1]}`;
    } else {
      historyChip.style.display = 'none';
    }

    btnMute.textContent = window.SoundEngine.muted ? '🔇' : '🔊';

    if (phase === 'idle') {
      btnAction.disabled = false;
      btnAction.classList.remove('is-chasing');
      if (isYuboMode && roster.length === 0) {
        btnAction.textContent = '📋 请先选择学生';
      } else if (remaining === 0) {
        btnAction.textContent = '🔄 全员已点，重置再跑';
      } else {
        btnAction.textContent = '🏃 开始追捕';
      }
      shortcutHint.innerHTML = '按 <span class="kbd">Space</span> 开始 / 冲刺扑击';
      chaseBanner.classList.remove('visible');
    } else if (phase === 'chasing') {
      btnAction.disabled = false;
      btnAction.classList.add('is-chasing');
      btnAction.textContent = '⚡ 冲刺扑击！';
      shortcutHint.innerHTML = '再按 <span class="kbd">Space</span> 立刻扑抓！';
      chaseBanner.textContent = '年兽紧追不舍！会扑到哪位同学呢？';
      chaseBanner.classList.add('visible');
    } else if (phase === 'dashing') {
      btnAction.disabled = true;
      btnAction.classList.remove('is-chasing');
      btnAction.textContent = '🐾 飞扑中...';
      chaseBanner.textContent = '呀吼！年兽发动猛扑！';
      chaseBanner.classList.add('visible');
    } else if (phase === 'caught') {
      btnAction.disabled = false;
      btnAction.classList.remove('is-chasing');
      btnAction.textContent = '🏃 继续下一轮';
      chaseBanner.textContent = lastCaughtStudent ? `扑中啦！有请 ${lastCaughtStudent.name} 同学` : '扑中啦！';
      chaseBanner.classList.add('visible');
    }
  }

  function startChase() {
    if (modalOpen) return;
    const uncalled = getUncalledNames();
    if (roster.length === 0) {
      showToast(isYuboMode ? '请先在「名单」中选择本轮参与的学生！' : '请先添加学生名单！');
      openRosterModal();
      return;
    }
    if (uncalled.length === 0) {
      resetRound();
      showToast('本轮已全部点完，已重置名单！');
      return;
    }

    // Pick fair random target BEFORE chase animation
    const targetName = uncalled[secureRandomIndex(uncalled.length)];
    buildRunners(targetName);
    chaseTargetRunner = runners.find(r => r.name === targetName) || runners[0];
    lastCaughtStudent = chaseTargetRunner;

    phase = 'chasing';
    phaseTime = 0;
    chaseAutoDashTime = 4.5 + Math.random() * 1.4; // 4.5–5.9s chase + ~0.8s dash = 5.3–6.7s total
    targetScrollSpeed = 420;
    cameraTargetZoom = 1.02;
    stepSoundTimer = 0.08;

    const { trackCenter } = getTrackBounds();
    nian.x = Math.max(92, vw * 0.13);
    nian.y = trackCenter;
    nian.baseY = trackCenter;
    nian.auraAlpha = 0;

    window.SoundEngine.startChase();
    updateHud();
  }

  function triggerDash() {
    if (phase !== 'chasing' || !chaseTargetRunner) return;
    phase = 'dashing';
    phaseTime = 0;
    nian.startX = nian.x;
    nian.startY = nian.y;
    nian.auraAlpha = 1;
    targetScrollSpeed = 620;
    cameraTargetZoom = 1.075;
    window.SoundEngine.dashRoar();
    spawnDust(nian.x - 20, nian.y + 18, 12, '#ffdc80', 1.4);
    updateHud();
  }

  function completeCatch() {
    if (!chaseTargetRunner) return;
    phase = 'caught';
    phaseTime = 0;
    caughtPopupTimer = 0.62;
    hitStop = 0.095;
    shakeTrauma = 0.9;
    targetScrollSpeed = 65;
    cameraTargetZoom = 1.05;

    chaseTargetRunner.caught = true;
    // Mark others as fleeing happily off screen
    runners.forEach(r => {
      if (r !== chaseTargetRunner) r.fleeing = true;
    });

    calledSet.add(chaseTargetRunner.name);
    historyList.push(chaseTargetRunner.name);
    saveState();

    spawnCatchConfetti(chaseTargetRunner.x, chaseTargetRunner.y - 44);
    spawnDust(chaseTargetRunner.x, chaseTargetRunner.y + 6, 16, '#ffd27a', 1.35);
    window.SoundEngine.catchFanfare();
    updateHud();
  }

  function openSpotlightModal() {
    if (!lastCaughtStudent) return;
    modalOpen = true;
    spotlightName.textContent = lastCaughtStudent.name;
    const totalCalled = calledSet.size;
    spotlightSub.textContent = `本轮第 ${totalCalled} 位被追到的同学 · 还剩 ${getUncalledNames().length} 位`;
    spotlightAvatar.src = `assets/sprites/student_${lastCaughtStudent.spriteIdx}.png`;
    spotlightModal.classList.add('open');
  }

  function closeSpotlightModal() {
    spotlightModal.classList.remove('open');
    modalOpen = false;
  }

  function returnCaughtToPool() {
    if (!lastCaughtStudent) return;
    calledSet.delete(lastCaughtStudent.name);
    const idx = historyList.lastIndexOf(lastCaughtStudent.name);
    if (idx !== -1) historyList.splice(idx, 1);
    saveState();
    showToast(`已将「${lastCaughtStudent.name}」放回待点名单`);
    closeSpotlightModal();
    phase = 'idle';
    targetScrollSpeed = 120;
    cameraTargetZoom = 1;
    buildRunners();
    updateHud();
  }

  function resetRound() {
    calledSet.clear();
    saveState();
    closeSpotlightModal();
    phase = 'idle';
    targetScrollSpeed = 120;
    cameraTargetZoom = 1;
    buildRunners();
    updateHud();
    showToast('已重置本轮记录，全员重新开跑！');
  }

  function handlePrimaryAction() {
    window.SoundEngine.click();
    if (phase === 'idle') {
      startChase();
    } else if (phase === 'chasing') {
      triggerDash();
    } else if (phase === 'caught') {
      closeSpotlightModal();
      startChase();
    }
  }

  // Roster modal functions
  function parseNames(text) {
    const tokens = text
      .split(/[\r\n,，;；、\t ]+/)
      .map(s => s.trim())
      .filter(Boolean);
    const unique = [];
    const seen = new Set();
    for (const t of tokens) {
      if (!seen.has(t)) {
        seen.add(t);
        unique.push(t);
      }
    }
    return unique;
  }

  function renderRosterChips() {
    rosterChips.innerHTML = '';
    roster.forEach(name => {
      const chip = document.createElement('span');
      chip.className = 'student-chip' + (calledSet.has(name) ? ' called' : '');
      chip.textContent = name;
      rosterChips.appendChild(chip);
    });
  }

  function openRosterModal() {
    if (phase === 'chasing' || phase === 'dashing') return;
    modalOpen = true;
    if (isYuboMode && yuboPanelApi) {
      yuboPanelApi.refresh();
    } else {
      rosterTextarea.value = roster.join('\n');
    }
    renderRosterChips();
    rosterModal.classList.add('open');
  }

  function closeRosterModal() {
    rosterModal.classList.remove('open');
    modalOpen = false;
  }

  function saveRosterFromModal() {
    if (isYuboMode && yuboStore) {
      const selected = yuboStore.getSelectedNames();
      if (!selected || selected.length === 0) {
        showToast('请至少勾选 1 位学生！');
        return;
      }
      roster = [...selected];
      calledSet = new Set([...calledSet].filter(n => roster.includes(n)));
      buildRunners();
      updateHud();
      closeRosterModal();
      showToast(`已应用 ${roster.length} 位学生到跑道`);
      return;
    }
    const parsed = parseNames(rosterTextarea.value);
    if (parsed.length === 0) {
      showToast('名单不能为空哦！');
      return;
    }
    roster = parsed;
    calledSet = new Set([...calledSet].filter(n => roster.includes(n)));
    saveState();
    buildRunners();
    updateHud();
    closeRosterModal();
    showToast(`已保存 ${roster.length} 位同学名单`);
  }

  // Resize handler
  function resize() {
    vw = window.innerWidth;
    vh = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(vw * dpr);
    canvas.height = Math.floor(vh * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const { trackCenter } = getTrackBounds();
    if (phase === 'idle') {
      nian.y = trackCenter;
      nian.baseY = trackCenter;
      nian.x = Math.max(92, vw * 0.13);
      buildRunners();
    }
    if (petals.length === 0) initPetals();
  }

  // Update simulation
  function update(dt) {
    if (hitStop > 0) {
      hitStop = Math.max(0, hitStop - dt);
      shakeTrauma = Math.max(0, shakeTrauma - dt * 1.4);
      return;
    }

    phaseTime += dt;
    scrollSpeed += (targetScrollSpeed - scrollSpeed) * Math.min(1, dt * 4.5);
    worldScroll += scrollSpeed * dt;
    cameraZoom += (cameraTargetZoom - cameraZoom) * Math.min(1, dt * 4.2);
    shakeTrauma = Math.max(0, shakeTrauma - dt * 1.8);

    const { trackTop, trackBottom, trackCenter } = getTrackBounds();
    const minX = Math.max(vw * 0.28, 250);
    const maxX = vw * 0.90;

    // Ambient petals
    petals.forEach(p => {
      p.x += (p.vx - scrollSpeed * 0.18) * dt;
      p.y += p.vy * dt + Math.sin(phaseTime * 2 + p.rot) * 10 * dt;
      p.rot += p.vrot * dt;
      if (p.x < -30 || p.y > vh + 20) {
        p.x = vw + Math.random() * 140;
        p.y = Math.random() * vh * 0.5;
      }
    });

    // Update dust
    for (let i = dustParticles.length - 1; i >= 0; i--) {
      const d = dustParticles[i];
      d.life -= dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.r += dt * 14;
      if (d.life <= 0) dustParticles.splice(i, 1);
    }

    // Update confetti
    for (let i = confetti.length - 1; i >= 0; i--) {
      const c = confetti[i];
      c.life -= dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.vy += 460 * dt;
      c.vx *= 0.985;
      c.rot += c.vrot * dt;
      if (c.life <= 0) confetti.splice(i, 1);
    }

    // Idle trot
    if (phase === 'idle') {
      nian.animPhase += dt * 6.5;
      nian.pose = Math.floor(nian.animPhase) % 2;
      nian.x += (Math.max(92, vw * 0.13) - nian.x) * Math.min(1, dt * 4);
      nian.y = trackCenter + Math.sin(nian.animPhase * 1.1) * 5;
      nian.auraAlpha = Math.max(0, nian.auraAlpha - dt * 2);

      runners.forEach(r => {
        r.bobPhase += dt * (6 + r.speedFactor * 2.2);
        r.x += Math.sin(phaseTime * 0.9 + r.laneFrac * 5 + r.bobPhase * 0.05) * 18 * dt;
        r.x = Math.min(maxX, Math.max(minX, r.x));
        if (Math.random() < dt * 2.2) {
          spawnDust(r.x - 16, r.y + 4, 1, 'rgba(235,205,155,0.75)', 0.72);
        }
      });
    } else if (phase === 'chasing') {
      nian.animPhase += dt * 12.5;
      nian.pose = Math.floor(nian.animPhase) % 2;

      // Play playful footstep / drum pulse
      stepSoundTimer -= dt;
      if (stepSoundTimer <= 0) {
        window.SoundEngine.footstep(phaseTime > chaseAutoDashTime * 0.65);
        stepSoundTimer = phaseTime > chaseAutoDashTime * 0.65 ? 0.14 : 0.21;
      }

      // Nian creeps menacingly closer across the pack
      const progress = Math.min(1, phaseTime / chaseAutoDashTime);
      const desiredNianX = vw * 0.13 + progress * vw * 0.19;
      nian.x += (desiredNianX - nian.x) * Math.min(1, dt * 3.8);
      const desiredNianY = trackCenter + Math.sin(phaseTime * 3.4) * (trackBottom - trackTop) * 0.28;
      nian.y += (desiredNianY - nian.y) * Math.min(1, dt * 4.5);

      if (Math.random() < dt * 16) {
        spawnDust(nian.x - 36, nian.y + 18, 1, '#f4cf88', 1.15);
      }

      // Lively student surges & comic stumbles
      runners.forEach(r => {
        r.bobPhase += dt * (11.5 + r.speedFactor * 3.2);
        r.eventTimer -= dt;
        if (r.eventTimer <= 0) {
          r.eventTimer = 0.75 + Math.random() * 1.4;
          if (Math.random() < 0.36) {
            r.stumbleTimer = 0.55;
            r.targetX = Math.max(minX + 10, r.x - (45 + Math.random() * 75));
          } else {
            r.surgeTimer = 0.65;
            r.targetX = Math.min(maxX, r.x + (50 + Math.random() * 90));
          }
        }
        r.stumbleTimer = Math.max(0, r.stumbleTimer - dt);
        r.surgeTimer = Math.max(0, r.surgeTimer - dt);
        r.sweatAlpha = r.stumbleTimer > 0 ? 1 : Math.max(0.25, r.sweatAlpha - dt);

        // Keep chosen target drifting toward catchable middle-front zone near end
        if (r === chaseTargetRunner && progress > 0.55) {
          r.targetX = vw * 0.56 + Math.sin(phaseTime * 4) * 38;
        }
        r.x += (r.targetX - r.x) * Math.min(1, dt * 2.8);
        r.x = Math.min(maxX, Math.max(minX, r.x));

        if (Math.random() < dt * 6) {
          spawnDust(r.x - 16, r.y + 4, 1, '#ecd09b', 0.85);
        }
      });

      if (phaseTime >= chaseAutoDashTime) {
        triggerDash();
      }
    } else if (phase === 'dashing') {
      const dashDuration = 0.62;
      const t = Math.min(1, phaseTime / dashDuration);
      // Ease-in-out cubic with dramatic leap arc
      const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

      nian.pose = 2; // pounce lunge
      const targetX = chaseTargetRunner.x - 54;
      const targetY = chaseTargetRunner.y;
      nian.x = nian.startX + (targetX - nian.startX) * ease;
      nian.y = nian.startY + (targetY - nian.startY) * ease - Math.sin(t * Math.PI) * 58;
      nian.auraAlpha = 1;

      if (Math.random() < dt * 28) {
        spawnDust(nian.x - 32, nian.y + 12, 2, '#ffdc75', 1.25);
      }

      runners.forEach(r => {
        r.bobPhase += dt * 15;
        if (r !== chaseTargetRunner) {
          r.x += 120 * dt;
        } else {
          r.sweatAlpha = 1;
        }
      });

      if (t >= 1) {
        completeCatch();
      }
    } else if (phase === 'caught') {
      nian.pose = 3; // happy celebratory catch
      nian.animPhase += dt * 7;
      nian.auraAlpha = Math.max(0, nian.auraAlpha - dt * 1.5);

      if (chaseTargetRunner) {
        nian.x += ((chaseTargetRunner.x - 76) - nian.x) * Math.min(1, dt * 8);
        nian.y += (chaseTargetRunner.y - nian.y) * Math.min(1, dt * 8);
        chaseTargetRunner.bobPhase += dt * 8.5;
      }

      runners.forEach(r => {
        if (r.fleeing) {
          r.bobPhase += dt * 14;
          r.x += 460 * dt;
        }
      });

      if (caughtPopupTimer > 0) {
        caughtPopupTimer -= dt;
        if (caughtPopupTimer <= 0 && !modalOpen) {
          openSpotlightModal();
        }
      }
    }
  }

  // Render scene
  function drawSky() {
    const grad = ctx.createLinearGradient(0, 0, 0, vh * 0.72);
    grad.addColorStop(0, '#fff0cc');
    grad.addColorStop(0.45, '#ffe0a8');
    grad.addColorStop(1, '#ffc98d');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, vw, vh);
  }

  function drawScrollingBackground() {
    if (!assets.bg) return;
    const { bgTop, bgH } = getTrackBounds();
    const scale = bgH / assets.bg.height;
    const tileW = assets.bg.width * scale;
    const offset = ((worldScroll % tileW) + tileW) % tileW;

    // Fill warm grass under bottom edge just in case
    ctx.fillStyle = '#7bb045';
    ctx.fillRect(0, bgTop + bgH - 4, vw, vh - (bgTop + bgH) + 8);

    // Draw alternating seamlessly mirrored tiles so left/right edges always match smoothly
    const startIdx = Math.floor(worldScroll / tileW);
    let drawX = -offset;
    let idx = startIdx;
    while (drawX < vw + tileW) {
      ctx.save();
      if (Math.abs(idx) % 2 === 1) {
        ctx.translate(drawX + tileW, bgTop);
        ctx.scale(-1, 1);
        ctx.drawImage(assets.bg, 0, 0, tileW + 1, bgH);
      } else {
        ctx.drawImage(assets.bg, drawX, bgTop, tileW + 1, bgH);
      }
      ctx.restore();
      drawX += tileW;
      idx++;
    }
  }

  function drawSpeedLines() {
    if (phase !== 'dashing') return;
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 248, 210, 0.58)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 14; i++) {
      const y = ((i * 89 + worldScroll * 0.4) % vh);
      const len = 90 + (i % 4) * 55;
      const x = vw - (((worldScroll * 2.2 + i * 197) % (vw + len)));
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + len, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawShadow(x, y, rx, ry, alpha = 0.24) {
    ctx.save();
    ctx.fillStyle = `rgba(68, 34, 18, ${alpha})`;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawNamePill(name, x, y, highlighted) {
    ctx.save();
    ctx.font = highlighted
      ? '900 18px "PingFang SC", "Microsoft YaHei", sans-serif'
      : '800 14px "PingFang SC", "Microsoft YaHei", sans-serif';
    const textW = ctx.measureText(name).width;
    const padX = highlighted ? 14 : 10;
    const pillW = textW + padX * 2;
    const pillH = highlighted ? 30 : 24;
    const px = x - pillW / 2;
    const py = y - pillH;

    // Pill shadow
    ctx.fillStyle = '#4a2318';
    roundRect(ctx, px, py + 2.5, pillW, pillH, pillH / 2);
    ctx.fill();

    // Pill body
    ctx.fillStyle = highlighted ? '#ffcf48' : 'rgba(255, 249, 236, 0.96)';
    roundRect(ctx, px, py, pillW, pillH, pillH / 2);
    ctx.fill();

    ctx.lineWidth = highlighted ? 3 : 2;
    ctx.strokeStyle = highlighted ? '#a42014' : '#4a2318';
    ctx.stroke();

    ctx.fillStyle = highlighted ? '#6e140c' : '#4a2318';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(name, x, py + pillH / 2 + 0.5);
    ctx.restore();
  }

  function roundRect(context, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    context.beginPath();
    context.moveTo(x + rr, y);
    context.arcTo(x + w, y, x + w, y + h, rr);
    context.arcTo(x + w, y + h, x, y + h, rr);
    context.arcTo(x, y + h, x, y, rr);
    context.arcTo(x, y, x + w, y, rr);
    context.closePath();
  }

  function drawRunner(r) {
    const img = assets.students[r.spriteIdx];
    if (!img) return;
    if (r.x > vw + 140 || r.x < -140) return;

    const baseHeight = Math.min(126, Math.max(84, vh * 0.145));
    const h = baseHeight * r.depthScale * (r.caught ? 1.18 : 1);
    const w = h * (img.width / img.height);
    const bounce = Math.abs(Math.sin(r.bobPhase)) * (phase === 'idle' ? 7 : 12);
    const tilt = r.caught
      ? Math.sin(r.bobPhase * 0.8) * 0.08
      : r.stumbleTimer > 0
      ? -0.14
      : Math.sin(r.bobPhase) * 0.055 + 0.05;

    // Ground shadow shrinks slightly when bouncing up
    drawShadow(r.x, r.y + 4, w * 0.34 * (1 - bounce * 0.015), 9, r.caught ? 0.3 : 0.22);

    ctx.save();
    ctx.translate(r.x, r.y - bounce);
    ctx.rotate(tilt);

    // Highlight halo if caught
    if (r.caught) {
      const glow = ctx.createRadialGradient(0, -h * 0.5, 10, 0, -h * 0.5, h * 0.72);
      glow.addColorStop(0, 'rgba(255, 224, 102, 0.85)');
      glow.addColorStop(1, 'rgba(255, 224, 102, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, -h * 0.5, h * 0.72, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle squash & stretch
    const stretchY = 1 + Math.sin(r.bobPhase * 2) * 0.035;
    const stretchX = 1 / stretchY;
    ctx.scale(stretchX, stretchY);
    ctx.drawImage(img, -w / 2, -h, w, h);

    // Comic sweat drop when running scared or stumbling
    if ((phase === 'chasing' || phase === 'dashing') && r.sweatAlpha > 0.35 && !r.caught) {
      ctx.fillStyle = `rgba(110, 205, 255, ${r.sweatAlpha})`;
      ctx.beginPath();
      const sx = -w * 0.28;
      const sy = -h * 0.84 - Math.sin(phaseTime * 12) * 3;
      ctx.moveTo(sx, sy - 9);
      ctx.quadraticCurveTo(sx + 6, sy, sx, sy + 5);
      ctx.quadraticCurveTo(sx - 6, sy, sx, sy - 9);
      ctx.fill();
    }
    ctx.restore();

    // Crisp name pill above head
    drawNamePill(r.name, r.x, r.y - bounce - h - 8, r.caught);
  }

  function drawNian() {
    const img = assets.nian[nian.pose];
    if (!img) return;
    const baseHeight = Math.min(182, Math.max(120, vh * 0.215));
    const h = baseHeight * (nian.pose === 2 ? 1.08 : 1);
    const w = h * (img.width / img.height);
    const bob = phase === 'dashing' ? 0 : Math.abs(Math.sin(nian.animPhase * 0.9)) * 10;

    // Ground shadow
    const shadowY = phase === 'dashing' && chaseTargetRunner ? chaseTargetRunner.y + 8 : nian.y + 12;
    drawShadow(nian.x, shadowY, w * 0.38, 12, 0.28);

    ctx.save();
    ctx.translate(nian.x, nian.y - bob);

    // Golden charge aura during dash
    if (nian.auraAlpha > 0.05) {
      const aura = ctx.createRadialGradient(0, -h * 0.45, 16, 0, -h * 0.45, w * 0.62);
      aura.addColorStop(0, `rgba(255, 214, 70, ${0.65 * nian.auraAlpha})`);
      aura.addColorStop(0.6, `rgba(235, 76, 52, ${0.28 * nian.auraAlpha})`);
      aura.addColorStop(1, 'rgba(255, 214, 70, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.ellipse(0, -h * 0.45, w * 0.62, h * 0.66, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    const lean = nian.pose === 2 ? 0.08 : Math.sin(nian.animPhase) * 0.03;
    ctx.rotate(lean);
    ctx.drawImage(img, -w / 2, -h * 0.9, w, h);
    ctx.restore();
  }

  function drawParticles() {
    // Dust puffs
    dustParticles.forEach(d => {
      const a = Math.max(0, d.life / d.maxLife);
      ctx.save();
      ctx.globalAlpha = a * 0.72;
      ctx.fillStyle = d.color;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });

    // Floating petals
    petals.forEach(p => {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.size, p.size * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });

    // Celebratory confetti
    confetti.forEach(c => {
      const a = Math.max(0, Math.min(1, c.life / 0.55));
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.globalAlpha = a;
      ctx.fillStyle = c.color;
      ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
      ctx.restore();
    });
  }

  function render() {
    ctx.save();
    // Apply trauma shake & subtle zoom focused near center-right chase action
    const shake = shakeTrauma * shakeTrauma;
    const sx = (Math.random() - 0.5) * 18 * shake;
    const sy = (Math.random() - 0.5) * 14 * shake;

    ctx.translate(vw / 2 + sx, vh / 2 + sy);
    ctx.scale(cameraZoom, cameraZoom);
    ctx.translate(-vw / 2, -vh / 2);

    drawSky();
    drawScrollingBackground();
    drawSpeedLines();

    // Draw runners & Nian sorted by Y depth for natural overlap
    const drawList = [
      ...runners.map(r => ({ y: r.y, fn: () => drawRunner(r) })),
      { y: nian.y + (phase === 'dashing' ? 24 : 0), fn: drawNian }
    ];
    drawList.sort((a, b) => a.y - b.y);
    drawList.forEach(item => item.fn());

    drawParticles();
    ctx.restore();
  }

  // Main RAF loop
  let lastTs = 0;
  function loop(ts) {
    if (!lastTs) lastTs = ts;
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  // Asset loader
  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error(`Failed to load ${src}`));
      img.src = src;
    });
  }

  async function init() {
    try {
      const tasks = [
        loadImage('assets/sprites/bg_track.png').then(img => { assets.bg = img; })
      ];
      for (let i = 0; i < NIAN_SPRITE_COUNT; i++) {
        tasks.push(loadImage(`assets/sprites/nian_${i}.png`).then(img => { assets.nian[i] = img; }));
      }
      for (let i = 0; i < STUDENT_SPRITE_COUNT; i++) {
        tasks.push(loadImage(`assets/sprites/student_${i}.png`).then(img => { assets.students[i] = img; }));
      }
      await Promise.all(tasks);
    } catch (err) {
      console.error(err);
      showToast('部分图片加载失败，请检查素材目录');
    }

    resize();
    buildRunners();
    updateHud();
    loadingMask.classList.add('hidden');
    requestAnimationFrame(loop);
  }

  // Wire events
  window.addEventListener('resize', resize);

  btnAction.addEventListener('click', handlePrimaryAction);

  canvas.addEventListener('click', () => {
    if (modalOpen) return;
    if (phase === 'chasing') {
      triggerDash();
    } else if (phase === 'idle') {
      startChase();
    }
  });

  btnMute.addEventListener('click', () => {
    window.SoundEngine.toggleMute();
    updateHud();
  });

  btnResetRound.addEventListener('click', () => {
    window.SoundEngine.click();
    resetRound();
  });

  btnRoster.addEventListener('click', () => {
    window.SoundEngine.click();
    openRosterModal();
  });

  btnCloseRoster.addEventListener('click', closeRosterModal);
  btnCancelRoster.addEventListener('click', closeRosterModal);
  btnSaveRoster.addEventListener('click', () => {
    window.SoundEngine.click();
    saveRosterFromModal();
  });

  btnImportFile.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      rosterTextarea.value = String(reader.result || '');
      showToast(`已读取 ${file.name}，点击保存即可生效`);
    };
    reader.readAsText(file, 'utf-8');
    fileInput.value = '';
  });

  btnLoadSample.addEventListener('click', () => {
    rosterTextarea.value = DEFAULT_NAMES.join('\n');
    showToast('已填入示例名单');
  });

  btnClearCalled.addEventListener('click', () => {
    calledSet.clear();
    saveState();
    renderRosterChips();
    updateHud();
    showToast('已清空本轮已点名记录');
  });

  btnSpotlightNext.addEventListener('click', () => {
    window.SoundEngine.click();
    closeSpotlightModal();
    startChase();
  });

  btnSpotlightReturn.addEventListener('click', () => {
    window.SoundEngine.click();
    returnCaughtToPool();
  });

  spotlightModal.addEventListener('click', (e) => {
    if (e.target === spotlightModal) {
      closeSpotlightModal();
      phase = 'idle';
      targetScrollSpeed = 120;
      cameraTargetZoom = 1;
      buildRunners();
      updateHud();
    }
  });

  rosterModal.addEventListener('click', (e) => {
    if (e.target === rosterModal) closeRosterModal();
  });

  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT') return;
    if (e.code === 'Space') {
      e.preventDefault();
      if (spotlightModal.classList.contains('open')) {
        closeSpotlightModal();
        startChase();
      } else {
        handlePrimaryAction();
      }
    } else if (e.code === 'Escape') {
      if (rosterModal.classList.contains('open')) closeRosterModal();
      if (spotlightModal.classList.contains('open')) {
        closeSpotlightModal();
        phase = 'idle';
        targetScrollSpeed = 120;
        cameraTargetZoom = 1;
        buildRunners();
        updateHud();
      }
    }
  });

  init();
})();
