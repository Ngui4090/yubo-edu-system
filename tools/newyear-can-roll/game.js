(() => {
  'use strict';

  const STORAGE_KEY = 'newyear_can_roll_state_v1';

  const DEFAULT_NAMES = [
    '林小满', '陈思远', '周子轩', '吴若溪', '徐景行',
    '孙语桐', '朱明朗', '胡清晏', '郭安然', '何沐阳',
    '高星河', '罗知夏', '郑嘉禾', '梁书瑶', '谢云舒',
    '宋逸凡', '唐诗韵', '许锦程', '韩念初', '冯予安',
    '邓乐天', '曹景澄', '彭奕辰', '曾栀宁', '肖望舒',
    '田穗穗', '董煦阳', '袁清欢', '潘若初', '于知行',
  ];

  const CAN_SKINS = [
    {
      id: 'red',
      label: '红福罐',
      char: '福',
      dot: '#e0362a',
      bodyLight: '#ff4f3d',
      bodyMid: '#c61e18',
      bodyDark: '#690b08',
      band: '#f7c962',
      bandDark: '#b97a19',
      charColor: '#ffe79e',
    },
    {
      id: 'gold',
      label: '金财罐',
      char: '财',
      dot: '#f0b942',
      bodyLight: '#ffe799',
      bodyMid: '#dba027',
      bodyDark: '#7d4d07',
      band: '#c61f1a',
      bandDark: '#750c09',
      charColor: '#fff6d1',
    },
    {
      id: 'jade',
      label: '春吉罐',
      char: '吉',
      dot: '#28a97b',
      bodyLight: '#49d49d',
      bodyMid: '#18855d',
      bodyDark: '#09432d',
      band: '#f6c967',
      bandDark: '#b37918',
      charColor: '#fff6d1',
    },
  ];

  const SLOT_WIDTH = 136;
  const START_PAD = 230;
  const END_PAD = 120;
  const CAN_RADIUS = 38;
  const CAN_LENGTH = 152;

  const CHEERS = [
    '新春好运来，请这位同学回答问题！',
    '福气滚滚来，幸运之星就是你！',
    '红运当头，期待你的精彩回答！',
    '祥云环绕，今天的好运气属于你！',
    '一推即中，掌声欢迎这位同学！',
  ];

  // State
  const state = {
    allNames: [...DEFAULT_NAMES],
    skinIndex: 0,
    reduceMotion: false,
    phase: 'idle', // idle | charging | rolling | settled
    chargePower: 0,
    chargeDir: 1,
    chargePhase: 0,
    winner: null,
    winnerSlotIndex: -1,
    revealTimer: null,
  };

  // Load persisted settings
  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (Array.isArray(saved.allNames) && saved.allNames.length > 0) {
        state.allNames = saved.allNames.filter((s) => typeof s === 'string' && s.trim().length > 0);
      }
      if (typeof saved.skinIndex === 'number') state.skinIndex = saved.skinIndex % CAN_SKINS.length;
      if (typeof saved.reduceMotion === 'boolean') state.reduceMotion = saved.reduceMotion;
    } catch (_) {}
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        allNames: state.allNames,
        skinIndex: state.skinIndex,
        reduceMotion: state.reduceMotion,
      }));
    } catch (_) {}
  }

  function getActiveNames() {
    return [...state.allNames];
  }

  // DOM Refs
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  const audio = new window.FestiveAudio();

  const totalCountEl = document.getElementById('totalCount');
  const skinBtn = document.getElementById('skinBtn');
  const skinDot = document.getElementById('skinDot');
  const skinLabel = document.getElementById('skinLabel');
  const shuffleBtn = document.getElementById('shuffleBtn');
  const rosterBtn = document.getElementById('rosterBtn');
  const motionBtn = document.getElementById('motionBtn');
  const muteBtn = document.getElementById('muteBtn');
  const statusToast = document.getElementById('statusToast');
  const powerBarFill = document.getElementById('powerBarFill');
  const powerValue = document.getElementById('powerValue');
  const pushBtn = document.getElementById('pushBtn');
  const pushBtnText = document.getElementById('pushBtnText');
  const pushBtnSub = document.getElementById('pushBtnSub');
  const resetCanBtn = document.getElementById('resetCanBtn');

  const minimapTicks = document.getElementById('minimapTicks');
  const minimapViewport = document.getElementById('minimapViewport');
  const minimapCan = document.getElementById('minimapCan');

  const winnerModal = document.getElementById('winnerModal');
  const winnerSlotBadge = document.getElementById('winnerSlotBadge');
  const winnerNameEl = document.getElementById('winnerName');
  const winnerCheerEl = document.getElementById('winnerCheer');

  const rosterModal = document.getElementById('rosterModal');
  const rosterHint = document.getElementById('rosterHint');
  const yuboRosterMount = document.getElementById('yuboRosterMount');
  const yuboRosterActions = document.getElementById('yuboRosterActions');
  const applyYuboRosterBtn = document.getElementById('applyYuboRosterBtn');
  const cancelYuboRosterBtn = document.getElementById('cancelYuboRosterBtn');
  const legacyRosterBox = document.getElementById('legacyRosterBox');
  const rosterTextarea = document.getElementById('rosterTextarea');
  const rosterSummary = document.getElementById('rosterSummary');
  const closeRosterBtn = document.getElementById('closeRosterBtn');
  const cancelRosterBtn = document.getElementById('cancelRosterBtn');
  const saveRosterBtn = document.getElementById('saveRosterBtn');
  const genNumbersBtn = document.getElementById('genNumbersBtn');
  const loadDemoBtn = document.getElementById('loadDemoBtn');

  // Yubo Unified Read-Only Roster Bridge (tools/yubo-rollcall-roster.js)
  const yuboData = (window.YuboRollcallRoster && typeof window.YuboRollcallRoster.loadYuboClasses === 'function')
    ? window.YuboRollcallRoster.loadYuboClasses()
    : null;
  const yuboStore = (yuboData && Array.isArray(yuboData.classes) && yuboData.classes.length > 0)
    ? window.YuboRollcallRoster.createSessionStore(yuboData)
    : null;
  let yuboPanelHandle = null;
  let yuboRosterApplied = false;

  // Assets
  const assets = {
    bg: new Image(),
    bgLoaded: false,
    cloth: new Image(),
    clothLoaded: false,
    canSheep: new Image(),
    canSheepLoaded: false,
  };
  assets.bg.onload = () => { assets.bgLoaded = true; };
  assets.cloth.onload = () => { assets.clothLoaded = true; };
  assets.canSheep.onload = () => { assets.canSheepLoaded = true; };
  assets.bg.src = 'assets/bg_table.webp';
  assets.cloth.src = 'assets/cloth_banner.webp';
  assets.canSheep.src = 'assets/can_sheep.png';

  // Camera & Physics
  let viewW = window.innerWidth;
  let viewH = window.innerHeight;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  const can = {
    x: 118,
    vx: 0,
    angle: 0,
    wobble: 0,
    pullback: 0,
    lastSlotIndex: -1,
    bounceFlash: 0,
  };

  const camera = {
    x: 0,
    targetX: 0,
    zoom: 1,
    targetZoom: 1,
    trauma: 0,
    shakeTime: 0,
  };

  let particles = [];
  let floatingLanternGlows = Array.from({ length: 12 }, (_, i) => ({
    x: Math.random(),
    y: Math.random(),
    r: 1.5 + Math.random() * 2.5,
    speed: 0.008 + Math.random() * 0.015,
    phase: Math.random() * Math.PI * 2,
  }));

  function getTrackMetrics() {
    const names = getActiveNames();
    const clothStartX = START_PAD;
    const clothWidth = names.length * SLOT_WIDTH;
    const clothEndX = clothStartX + clothWidth;
    const worldWidth = clothEndX + END_PAD;
    const bannerH = Math.min(284, Math.max(204, viewH * 0.34));
    const bannerY = Math.round(viewH * 0.46 - bannerH / 2);
    return { names, clothStartX, clothWidth, clothEndX, worldWidth, bannerH, bannerY };
  }

  function resize() {
    viewW = window.innerWidth;
    viewH = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(viewW * dpr);
    canvas.height = Math.floor(viewH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function addTrauma(amount) {
    if (state.reduceMotion) return;
    camera.trauma = Math.min(1, camera.trauma + amount);
  }

  function spawnConfetti(worldX, worldY, count = 42, isBurst = true) {
    const palette = ['#ffd66b', '#ff4f3d', '#fff4cc', '#f6a828', '#ff825c', '#5ce1b8'];
    for (let i = 0; i < count; i++) {
      const angle = isBurst ? (Math.random() * Math.PI * 2) : (-Math.PI / 2 + (Math.random() - 0.5) * 1.4);
      const speed = isBurst ? (140 + Math.random() * 380) : (60 + Math.random() * 140);
      particles.push({
        x: worldX + (Math.random() - 0.5) * 30,
        y: worldY + (Math.random() - 0.5) * 70,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - (isBurst ? 110 : 40),
        size: 5 + Math.random() * 7,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 10,
        life: 1.0,
        decay: 0.45 + Math.random() * 0.45,
        color: palette[i % palette.length],
        shape: Math.random() > 0.35 ? 'rect' : 'circle',
      });
    }
  }

  function spawnDust(worldX, worldY, count = 6) {
    for (let i = 0; i < count; i++) {
      particles.push({
        x: worldX - 18 + (Math.random() - 0.5) * 18,
        y: worldY + (Math.random() - 0.5) * 90,
        vx: -40 - Math.random() * 90,
        vy: (Math.random() - 0.5) * 45,
        size: 3 + Math.random() * 4,
        rot: 0,
        vrot: 0,
        life: 0.65,
        decay: 1.2 + Math.random() * 0.6,
        color: '#ffe29c',
        shape: 'circle',
      });
    }
  }

  function setStatus(html, highlight = false) {
    statusToast.innerHTML = html;
    statusToast.classList.toggle('highlight', highlight);
  }

  function updateHUD() {
    const active = getActiveNames();
    totalCountEl.textContent = state.allNames.length;

    const skin = CAN_SKINS[state.skinIndex];
    skinDot.style.background = skin.dot;
    skinLabel.textContent = skin.label;

    motionBtn.classList.toggle('muted', state.reduceMotion);
    motionBtn.title = state.reduceMotion ? '已减弱晃动（点击开启）' : '点击减弱晃动';

    muteBtn.textContent = audio.muted ? '🔇' : '🔊';
    muteBtn.classList.toggle('muted', audio.muted);

    // Rebuild minimap ticks
    minimapTicks.innerHTML = '';
    const count = active.length;
    const step = count > 36 ? 2 : 1;
    for (let i = 1; i < count; i += step) {
      const tick = document.createElement('span');
      tick.className = 'minimap-tick';
      tick.style.left = `${(i / count) * 100}%`;
      minimapTicks.appendChild(tick);
    }

    // Push button state
    const isCharging = state.phase === 'charging';
    const isRolling = state.phase === 'rolling';
    pushBtn.classList.toggle('charging', isCharging);
    pushBtn.disabled = isRolling;

    if (isCharging) {
      pushBtnText.textContent = '松手推出！';
      pushBtnSub.textContent = '看准力度，冲刺好运';
    } else if (isRolling) {
      pushBtnText.textContent = '滚动中...';
      pushBtnSub.textContent = '猜猜会停在谁那里？';
    } else if (state.phase === 'settled') {
      pushBtnText.textContent = '再推一次';
      pushBtnSub.textContent = '按住蓄力 · 也可按空格';
    } else {
      pushBtnText.textContent = '按住蓄力';
      pushBtnSub.textContent = '松手推罐 · 也可按空格';
    }
  }

  function resetCanToStart(keepWinnerModalHidden = true) {
    if (state.revealTimer) {
      clearTimeout(state.revealTimer);
      state.revealTimer = null;
    }
    audio.stopCharge();
    audio.stopRoll();
    can.x = 118;
    can.vx = 0;
    can.pullback = 0;
    can.lastSlotIndex = -1;
    state.phase = 'idle';
    state.chargePower = 0;
    state.chargePhase = 0;
    state.winner = null;
    state.winnerSlotIndex = -1;
    camera.targetX = 0;
    camera.targetZoom = 1;
    powerBarFill.style.width = '0%';
    powerValue.textContent = '0%';
    if (keepWinnerModalHidden) winnerModal.classList.add('hidden');
    setStatus('按住下方按钮或 <strong>空格键</strong> 蓄力，松手推出罐子！');
    updateHUD();
  }

  function startCharging() {
    if (!winnerModal.classList.contains('hidden') || !rosterModal.classList.contains('hidden')) return;
    if (state.phase === 'rolling') return;
    if (yuboStore && !yuboRosterApplied) {
      openRosterModal();
      setStatus('请先勾选本轮参与点名的学生，再点击「应用已选名单」！', true);
      return;
    }
    if (state.phase === 'settled') {
      resetCanToStart(true);
    }
    state.phase = 'charging';
    state.chargePhase = 0;
    state.chargePower = 0.14;
    audio.startCharge();
    setStatus('蓄力中……选好力度后<strong>松手</strong>！', true);
    updateHUD();
  }

  function releasePush() {
    if (state.phase !== 'charging') return;
    audio.stopCharge();

    const { names, clothWidth } = getTrackMetrics();
    const power = state.chargePower;

    // Physics tuning so light pushes hit the first few names and full power can reach the far end
    // With deceleration a, distance = v^2 / (2a).
    const baseDecel = 560;
    const minDist = Math.min(clothWidth * 0.25, SLOT_WIDTH * 2.2);
    const maxDist = clothWidth + START_PAD * 0.85;
    const jitter = 0.92 + Math.random() * 0.16; // small natural table-feel randomness
    const targetDist = (minDist + Math.pow(power, 1.18) * (maxDist - minDist)) * jitter;
    const launchSpeed = Math.sqrt(2 * baseDecel * targetDist);

    can.vx = Math.max(460, Math.min(launchSpeed, 3400));
    can.pullback = 0;
    can.lastSlotIndex = -1;
    state.phase = 'rolling';
    state.winner = null;
    state.winnerSlotIndex = -1;
    camera.targetZoom = 1;

    audio.playLaunch(power);
    addTrauma(0.18 + power * 0.16);
    spawnDust(can.x, getTrackMetrics().bannerY + getTrackMetrics().bannerH / 2, 10);
    setStatus(`推力 <strong>${Math.round(power * 100)}%</strong> · 罐子出发啦！`, true);
    updateHUD();
  }

  function getSlotIndexAt(worldX) {
    const { names, clothStartX, clothWidth } = getTrackMetrics();
    if (worldX < clothStartX) return -1;
    if (worldX >= clothStartX + clothWidth) return names.length - 1;
    return Math.floor((worldX - clothStartX) / SLOT_WIDTH);
  }

  function finishRoll() {
    audio.stopRoll();
    const { names, bannerY, bannerH, clothStartX } = getTrackMetrics();

    // Gently snap inside the cloth range if stopped just before the first slot
    if (can.x < clothStartX + 20) {
      can.x = clothStartX + SLOT_WIDTH * 0.48;
    }

    const idx = Math.max(0, Math.min(names.length - 1, getSlotIndexAt(can.x)));
    const winnerName = names[idx];
    state.phase = 'settled';
    state.winner = winnerName;
    state.winnerSlotIndex = idx;
    can.vx = 0;

    // Dramatic reveal feedback
    audio.playWin();
    addTrauma(0.32);
    spawnConfetti(can.x, bannerY + bannerH * 0.48, 52, true);
    setStatus(`停稳啦！幸运同学是 <strong>${winnerName}</strong>！`, true);
    updateHUD();

    // Brief beat so player watches it settle on the exact name before modal pops
    if (state.revealTimer) clearTimeout(state.revealTimer);
    state.revealTimer = setTimeout(() => {
      winnerSlotBadge.textContent = `第 ${String(idx + 1).padStart(2, '0')} 格`;
      winnerNameEl.textContent = winnerName;
      winnerCheerEl.textContent = CHEERS[Math.floor(Math.random() * CHEERS.length)];
      winnerModal.classList.remove('hidden');
    }, 520);
  }

  function shuffleArray(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
  }

  // Update Simulation
  function update(realDt) {
    const dt = Math.min(realDt, 0.05);
    const { names, clothStartX, clothWidth, clothEndX, worldWidth, bannerY, bannerH } = getTrackMetrics();

    // Charge oscillation
    if (state.phase === 'charging') {
      state.chargePhase += dt * 1.95;
      // Smooth sine bounce between 0.12 and 1.0
      const wave = (Math.sin(state.chargePhase - Math.PI / 2) + 1) / 2;
      state.chargePower = 0.12 + wave * 0.88;
      can.pullback = state.chargePower * 36;
      camera.targetZoom = state.reduceMotion ? 1 : 1.035;
      audio.updateCharge(state.chargePower);
      const pct = Math.round(state.chargePower * 100);
      powerBarFill.style.width = `${pct}%`;
      powerValue.textContent = `${pct}%`;
    } else {
      can.pullback *= Math.pow(0.001, dt);
    }

    // Rolling physics
    if (state.phase === 'rolling') {
      const isSlowMo = Math.abs(can.vx) < 250 && can.x >= clothStartX - 20;
      const simDt = isSlowMo ? dt * 0.56 : dt;

      // Smooth deceleration combining linear friction + slight air drag
      const decel = 560 + Math.abs(can.vx) * 0.08;
      const prevV = can.vx;
      if (can.vx > 0) can.vx = Math.max(0, can.vx - decel * simDt);
      else if (can.vx < 0) can.vx = Math.min(0, can.vx + decel * simDt);

      can.x += ((prevV + can.vx) * 0.5) * simDt;
      can.angle += (((prevV + can.vx) * 0.5) * simDt) / CAN_RADIUS;
      can.wobble = Math.sin(can.angle * 0.9) * Math.min(1, Math.abs(can.vx) / 700) * 0.045;

      // Left boundary bounce
      if (can.x < 72) {
        can.x = 72;
        can.vx = Math.abs(can.vx) * 0.45;
        audio.playBounce();
        addTrauma(0.2);
      }

      // Right wooden scroll roller bumper bounce
      const maxX = clothEndX + 26;
      if (can.x > maxX) {
        can.x = maxX;
        can.vx = -Math.abs(can.vx) * 0.44;
        can.bounceFlash = 1;
        audio.playBounce();
        addTrauma(0.36);
        spawnDust(can.x + 24, bannerY + bannerH / 2, 12);
        setStatus('砰！撞到终点卷轴反弹回来啦！', true);
      }

      // Sound & slot tick
      audio.updateRoll(Math.abs(can.vx) / 2200);
      const curSlot = getSlotIndexAt(can.x);
      if (curSlot !== can.lastSlotIndex && curSlot >= 0 && curSlot < names.length) {
        can.lastSlotIndex = curSlot;
        audio.playTick(isSlowMo);
        if (Math.abs(can.vx) > 520 && Math.random() > 0.45) {
          spawnDust(can.x, bannerY + bannerH * 0.5, 2);
        }
      }

      // Update live power readout as decaying momentum
      const ratio = Math.min(100, Math.round((Math.abs(can.vx) / 2400) * 100));
      powerBarFill.style.width = `${ratio}%`;
      powerValue.textContent = `${ratio}%`;

      if (isSlowMo && !state.reduceMotion) {
        camera.targetZoom = 1.075;
      }

      if (Math.abs(can.vx) < 12) {
        finishRoll();
      }
    }

    // Bounce flash decay
    if (can.bounceFlash > 0) can.bounceFlash = Math.max(0, can.bounceFlash - dt * 3.5);

    // Camera follow with look-ahead
    const lookAhead = state.phase === 'rolling' ? Math.max(-80, Math.min(240, can.vx * 0.14)) : 0;
    const desiredCenter = can.x + lookAhead;
    const maxCamX = Math.max(0, worldWidth - viewW);
    if (state.phase === 'idle' || state.phase === 'charging') {
      camera.targetX = 0;
    } else {
      camera.targetX = Math.max(0, Math.min(maxCamX, desiredCenter - viewW * 0.46));
    }
    const camLerp = 1 - Math.exp(-dt * (state.phase === 'rolling' ? 7.5 : 4.8));
    camera.x += (camera.targetX - camera.x) * camLerp;
    camera.zoom += (camera.targetZoom - camera.zoom) * (1 - Math.exp(-dt * 4.5));

    // Trauma decay (real time)
    if (camera.trauma > 0) {
      camera.trauma = Math.max(0, camera.trauma - dt * 1.4);
      camera.shakeTime += dt * 32;
    }

    // Particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 420 * dt;
      p.vx *= Math.pow(0.25, dt);
      p.rot += p.vrot * dt;
      p.life -= p.decay * dt;
      if (p.life <= 0) particles.splice(i, 1);
    }

    // Ambient floating golden dust
    for (const g of floatingLanternGlows) {
      g.y -= g.speed * dt;
      g.phase += dt * 1.4;
      if (g.y < -0.05) {
        g.y = 1.05;
        g.x = Math.random();
      }
    }

    // Update minimap
    const safeWorld = Math.max(worldWidth, 1);
    const vpLeft = Math.max(0, Math.min(100, (camera.x / safeWorld) * 100));
    const vpWidth = Math.max(6, Math.min(100 - vpLeft, (viewW / safeWorld) * 100));
    minimapViewport.style.left = `${vpLeft}%`;
    minimapViewport.style.width = `${vpWidth}%`;
    minimapCan.style.left = `${Math.max(1, Math.min(99, (can.x / safeWorld) * 100))}%`;
  }

  // Rendering Helpers
  function drawBackground() {
    if (assets.bgLoaded) {
      const img = assets.bg;
      const imgRatio = img.width / img.height;
      const viewRatio = viewW / viewH;
      let dw, dh, dx, dy;
      if (viewRatio > imgRatio) {
        dw = viewW;
        dh = viewW / imgRatio;
        dx = 0;
        dy = (viewH - dh) / 2;
      } else {
        dh = viewH;
        dw = viewH * imgRatio;
        dx = (viewW - dw) / 2;
        dy = 0;
      }
      ctx.drawImage(img, dx, dy, dw, dh);
      // Warm gentle vignette so banner pops crisply
      const vig = ctx.createRadialGradient(viewW * 0.5, viewH * 0.46, viewH * 0.25, viewW * 0.5, viewH * 0.5, viewW * 0.72);
      vig.addColorStop(0, 'rgba(30, 4, 4, 0.05)');
      vig.addColorStop(1, 'rgba(18, 2, 2, 0.52)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, viewW, viewH);
    } else {
      const grad = ctx.createLinearGradient(0, 0, 0, viewH);
      grad.addColorStop(0, '#3a0d0a');
      grad.addColorStop(0.5, '#53140e');
      grad.addColorStop(1, '#2a0706');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, viewW, viewH);
    }

    // Subtle floating golden motes
    for (const g of floatingLanternGlows) {
      const alpha = 0.16 + 0.18 * Math.sin(g.phase);
      ctx.fillStyle = `rgba(255, 214, 122, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(g.x * viewW, g.y * viewH, g.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawScrollRoller(x, y, h, isEnd = false) {
    const rw = 26;
    ctx.save();
    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.48)';
    ctx.beginPath();
    ctx.roundRect(x - rw / 2 + 6, y - 16, rw, h + 38, 12);
    ctx.fill();

    // Wooden cylinder
    const grad = ctx.createLinearGradient(x - rw / 2, 0, x + rw / 2, 0);
    grad.addColorStop(0, '#2c1108');
    grad.addColorStop(0.35, '#8c441c');
    grad.addColorStop(0.6, '#5c260d');
    grad.addColorStop(1, '#240c05');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(x - rw / 2, y - 18, rw, h + 36, 10);
    ctx.fill();

    // Gold end caps
    const capGrad = ctx.createLinearGradient(x - 16, 0, x + 16, 0);
    capGrad.addColorStop(0, '#9a6414');
    capGrad.addColorStop(0.5, '#ffe696');
    capGrad.addColorStop(1, '#8c5810');
    ctx.fillStyle = capGrad;
    ctx.beginPath();
    ctx.roundRect(x - 16, y - 28, 32, 16, 6);
    ctx.roundRect(x - 16, y + h + 12, 32, 16, 6);
    ctx.fill();

    // Bottom red tassel
    const sway = Math.sin(performance.now() * 0.0024 + (isEnd ? 1.5 : 0)) * 5;
    ctx.strokeStyle = '#d4261f';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x, y + h + 28);
    ctx.quadraticCurveTo(x + sway * 0.5, y + h + 46, x + sway, y + h + 64);
    ctx.stroke();

    ctx.fillStyle = '#f6c967';
    ctx.beginPath();
    ctx.arc(x, y + h + 31, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#c41d18';
    ctx.beginPath();
    ctx.moveTo(x + sway - 8, y + h + 64);
    ctx.lineTo(x + sway + 8, y + h + 64);
    ctx.lineTo(x + sway + 4, y + h + 46);
    ctx.lineTo(x + sway - 4, y + h + 46);
    ctx.closePath();
    ctx.fill();

    if (isEnd && can.bounceFlash > 0) {
      ctx.fillStyle = `rgba(255, 224, 130, ${can.bounceFlash * 0.45})`;
      ctx.fillRect(x - 20, y - 10, 40, h + 20);
    }

    ctx.restore();
  }

  function drawClothBanner(metrics) {
    const { names, clothStartX, clothWidth, clothEndX, bannerH, bannerY } = metrics;
    const totalX = 70;
    const totalW = clothEndX + 26 - totalX;

    // Deep drop shadow under entire cloth runner
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
    ctx.beginPath();
    ctx.roundRect(totalX + 6, bannerY + 14, totalW, bannerH, 10);
    ctx.fill();

    // Clip to cloth bounds
    ctx.beginPath();
    ctx.roundRect(totalX, bannerY, totalW, bannerH, 6);
    ctx.clip();

    // Base silk cloth (tiled generated texture or rich fallback)
    if (assets.clothLoaded) {
      const tileH = bannerH;
      const tileW = (assets.cloth.width / assets.cloth.height) * tileH;
      for (let tx = totalX; tx < clothEndX + 60; tx += tileW) {
        ctx.drawImage(assets.cloth, tx, bannerY, tileW + 1, tileH);
      }
      // Subtle darkening scrim for effortless white/gold text legibility
      ctx.fillStyle = 'rgba(78, 8, 8, 0.16)';
      ctx.fillRect(totalX, bannerY, totalW, bannerH);
    } else {
      const clothGrad = ctx.createLinearGradient(0, bannerY, 0, bannerY + bannerH);
      clothGrad.addColorStop(0, '#961613');
      clothGrad.addColorStop(0.5, '#c9231d');
      clothGrad.addColorStop(1, '#8c120f');
      ctx.fillStyle = clothGrad;
      ctx.fillRect(totalX, bannerY, totalW, bannerH);
    }

    // Subtle top/bottom woven depth shadow
    const shadeTop = ctx.createLinearGradient(0, bannerY, 0, bannerY + 26);
    shadeTop.addColorStop(0, 'rgba(0,0,0,0.34)');
    shadeTop.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = shadeTop;
    ctx.fillRect(totalX, bannerY, totalW, 26);

    const shadeBot = ctx.createLinearGradient(0, bannerY + bannerH - 26, 0, bannerY + bannerH);
    shadeBot.addColorStop(0, 'rgba(0,0,0,0)');
    shadeBot.addColorStop(1, 'rgba(0,0,0,0.38)');
    ctx.fillStyle = shadeBot;
    ctx.fillRect(totalX, bannerY + bannerH - 26, totalW, 26);

    // Start zone emblem & arrow guide
    ctx.save();
    ctx.fillStyle = 'rgba(46, 5, 5, 0.24)';
    ctx.fillRect(totalX, bannerY, clothStartX - totalX, bannerH);
    ctx.strokeStyle = 'rgba(246, 201, 103, 0.45)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    ctx.moveTo(clothStartX, bannerY + 18);
    ctx.lineTo(clothStartX, bannerY + bannerH - 18);
    ctx.stroke();
    ctx.setLineDash([]);

    // "起点" label
    ctx.fillStyle = 'rgba(255, 232, 168, 0.72)';
    ctx.font = '700 14px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('起 点 推 区', totalX + (clothStartX - totalX) / 2, bannerY + 38);

    // Directional golden chevrons
    const pulse = (performance.now() * 0.004) % 1;
    for (let c = 0; c < 3; c++) {
      const cx = totalX + 95 + c * 22;
      const cy = bannerY + bannerH / 2;
      const a = 0.22 + 0.35 * Math.max(0, Math.sin((pulse - c * 0.22) * Math.PI * 2));
      ctx.strokeStyle = `rgba(255, 224, 130, ${a.toFixed(3)})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx - 7, cy - 12);
      ctx.lineTo(cx + 5, cy);
      ctx.lineTo(cx - 7, cy + 12);
      ctx.stroke();
    }
    ctx.restore();

    // Draw student name slots
    const activeSlot = getSlotIndexAt(can.x);
    const minVisible = Math.max(0, Math.floor((camera.x - clothStartX - 100) / SLOT_WIDTH));
    const maxVisible = Math.min(names.length - 1, Math.ceil((camera.x + viewW - clothStartX + 100) / SLOT_WIDTH));

    for (let i = minVisible; i <= maxVisible; i++) {
      const sx = clothStartX + i * SLOT_WIDTH;
      const name = names[i];
      const isActive = (state.phase === 'rolling' || state.phase === 'settled') && i === activeSlot;
      const isWinner = state.phase === 'settled' && i === state.winnerSlotIndex;

      // Alternating ultra-subtle panel sheen
      if (i % 2 === 1) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.08)';
        ctx.fillRect(sx, bannerY, SLOT_WIDTH, bannerH);
      }

      // Active / winner spotlight highlight
      if (isActive || isWinner) {
        const pulseGlow = isWinner ? (0.34 + 0.16 * Math.sin(performance.now() * 0.008)) : 0.28;
        const glow = ctx.createRadialGradient(
          sx + SLOT_WIDTH / 2, bannerY + bannerH / 2, 10,
          sx + SLOT_WIDTH / 2, bannerY + bannerH / 2, bannerH * 0.72
        );
        glow.addColorStop(0, `rgba(255, 228, 128, ${pulseGlow})`);
        glow.addColorStop(1, 'rgba(255, 198, 66, 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(sx, bannerY, SLOT_WIDTH, bannerH);

        ctx.strokeStyle = isWinner ? '#ffe89b' : 'rgba(255, 226, 138, 0.8)';
        ctx.lineWidth = isWinner ? 4 : 2.5;
        ctx.strokeRect(sx + 4, bannerY + 18, SLOT_WIDTH - 8, bannerH - 36);
      }

      // Gold embroidered dashed divider
      ctx.strokeStyle = 'rgba(246, 201, 103, 0.34)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 7]);
      ctx.beginPath();
      ctx.moveTo(sx + SLOT_WIDTH, bannerY + 20);
      ctx.lineTo(sx + SLOT_WIDTH, bannerY + bannerH - 20);
      ctx.stroke();
      ctx.setLineDash([]);

      // Slot number badge
      ctx.fillStyle = isWinner ? '#fff4cc' : 'rgba(246, 201, 103, 0.82)';
      ctx.font = '700 13px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(i + 1).padStart(2, '0'), sx + SLOT_WIDTH / 2, bannerY + 42);

      // Student Name (big, bold, crisp horizontal fit)
      const len = name.length;
      const fontSize = len <= 2 ? 36 : len === 3 ? 31 : len === 4 ? 26 : 21;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `700 ${fontSize}px "STKaiti", "KaiTi", "Songti SC", "Microsoft YaHei", serif`;

      ctx.shadowColor = 'rgba(28, 3, 3, 0.85)';
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 2;
      ctx.fillStyle = isWinner ? '#fffbe6' : '#fff3d1';
      ctx.fillText(name, sx + SLOT_WIDTH / 2, bannerY + bannerH * 0.54, SLOT_WIDTH - 16);
      ctx.restore();
    }

    ctx.restore();

    // Crisp outer gold trim border
    ctx.save();
    ctx.strokeStyle = '#e7b34c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(totalX, bannerY, totalW, bannerH, 6);
    ctx.stroke();
    ctx.restore();

    // Wooden scroll rollers at both ends
    drawScrollRoller(totalX, bannerY, bannerH, false);
    drawScrollRoller(clothEndX + 26, bannerY, bannerH, true);
  }

  function drawCan(metrics) {
    const { bannerY, bannerH } = metrics;
    const skin = CAN_SKINS[state.skinIndex];
    const cx = can.x - can.pullback;
    const cy = bannerY + bannerH / 2;
    const R = Math.round(CAN_RADIUS * 1.08);
    const w = R * 2;
    const h = Math.min(168, Math.round(bannerH * 0.72));
    const speedRatio = Math.min(1, Math.abs(can.vx) / 1800);
    const bounceY = Math.sin(can.angle * 2) * speedRatio * 1.8;

    ctx.save();
    ctx.translate(cx, cy + bounceY);

    // Charging anticipation power aura
    if (state.phase === 'charging') {
      const auraR = 58 + state.chargePower * 36;
      const aura = ctx.createRadialGradient(0, 0, 18, 0, 0, auraR);
      aura.addColorStop(0, `rgba(255, 214, 102, ${0.28 + state.chargePower * 0.35})`);
      aura.addColorStop(1, 'rgba(255, 118, 42, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, auraR, 0, Math.PI * 2);
      ctx.fill();

      // Forward launch arrow preview
      const arrowLen = 36 + state.chargePower * 74;
      ctx.strokeStyle = `rgba(255, 232, 148, ${0.55 + state.chargePower * 0.45})`;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(R + 12, 0);
      ctx.lineTo(R + 12 + arrowLen, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(R + arrowLen - 2, -11);
      ctx.lineTo(R + 14 + arrowLen, 0);
      ctx.lineTo(R + arrowLen - 2, 11);
      ctx.stroke();
    }

    // Subtle real-time wobble tilt only proportional to speed
    ctx.rotate(Math.sin(can.angle * 0.9) * speedRatio * 0.028);

    // Grounded contact shadow directly underneath the rolling tangent
    ctx.fillStyle = 'rgba(18, 2, 2, 0.42)';
    ctx.beginPath();
    ctx.ellipse(3, 8, R * 1.18, h * 0.52, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(12, 0, 0, 0.48)';
    ctx.beginPath();
    ctx.ellipse(0, 2, R * 0.72, h * 0.50, 0, 0, Math.PI * 2);
    ctx.fill();

    // ---- True 3D Brushed Aluminum Top & Bottom Caps ----
    const capH = 12;
    const rimGrad = ctx.createLinearGradient(-R, 0, R, 0);
    rimGrad.addColorStop(0, '#50545a');
    rimGrad.addColorStop(0.2, '#b9bec6');
    rimGrad.addColorStop(0.36, '#f6f8fb');
    rimGrad.addColorStop(0.55, '#c2c7ce');
    rimGrad.addColorStop(0.8, '#737880');
    rimGrad.addColorStop(1, '#3d4045');

    // Top aluminum tapered shoulder
    ctx.fillStyle = rimGrad;
    ctx.beginPath();
    ctx.roundRect(-R + 4, -h / 2 - capH, w - 8, capH + 8, 6);
    ctx.fill();
    // Bottom aluminum tapered rim
    ctx.beginPath();
    ctx.roundRect(-R + 4, h / 2 - 8, w - 8, capH + 8, 6);
    ctx.fill();

    // Rotating metallic crimp notches on top/bottom rims so rotation is unmistakable!
    const notchCount = 12;
    for (let k = 0; k < notchCount; k++) {
      const a = can.angle + (k / notchCount) * Math.PI * 2;
      const cosA = Math.cos(a);
      if (cosA <= 0) continue;
      const nx = Math.sin(a) * (R - 5);
      ctx.fillStyle = `rgba(40, 42, 48, ${(cosA * 0.34).toFixed(3)})`;
      ctx.fillRect(nx - 1.2, -h / 2 - capH + 2, 2.4, 7);
      ctx.fillRect(nx - 1.2, h / 2 + 2, 2.4, 7);
    }

    // ---- True 3D Cylindrical Body Wrapping ----
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(-R, -h / 2, w, h, 9);
    ctx.clip();

    // Base rich cylindrical crimson/gold/jade lacquer
    const bodyGrad = ctx.createLinearGradient(-R, 0, R, 0);
    bodyGrad.addColorStop(0, skin.bodyDark);
    bodyGrad.addColorStop(0.24, skin.bodyMid);
    bodyGrad.addColorStop(0.40, skin.bodyLight);
    bodyGrad.addColorStop(0.62, skin.bodyMid);
    bodyGrad.addColorStop(1, skin.bodyDark);
    ctx.fillStyle = bodyGrad;
    ctx.fillRect(-R, -h / 2, w, h);

    // Optional subtle hue shift for the 2 extra selectable skins
    const applySkinFilter = () => {
      if (state.skinIndex === 1) ctx.filter = 'hue-rotate(28deg) saturate(1.12) brightness(1.04)';
      else if (state.skinIndex === 2) ctx.filter = 'hue-rotate(138deg) saturate(0.95)';
    };

    // 3D slice-projected Dreamina sheep label wrapping around the cylinder front!
    const SLICES = 26;
    const TWO_PI = Math.PI * 2;
    const normAngle = ((can.angle % TWO_PI) + TWO_PI) % TWO_PI;

    // Front face wraps Dreamina sheep mascot (-0.65 rad .. +0.65 rad center -> 1.55 rad arc)
    // Back face repeats a matching gold-trimmed festive "福" emblem so the cylinder is NEVER blank!
    const drawWrappedArc = (centerTheta, arcWidth, drawFn) => {
      for (let i = 0; i < SLICES; i++) {
        const u0 = i / SLICES;
        const u1 = (i + 1) / SLICES;
        const uMid = (u0 + u1) * 0.5;
        const theta = normAngle + centerTheta + (uMid - 0.5) * arcWidth;
        const cosT = Math.cos(theta);
        if (cosT <= 0.02) continue;

        const x0 = R * Math.sin(theta - (arcWidth / SLICES) * 0.52);
        const x1 = R * Math.sin(theta + (arcWidth / SLICES) * 0.52);
        const left = Math.min(x0, x1);
        const sliceW = Math.abs(x1 - x0) + 1.0;

        drawFn(u0, u1, left, sliceW, cosT);
      }
    };

    // Wrap the actual Dreamina festive sheep artwork around the cylinder front!
    if (assets.canSheepLoaded) {
      const img = assets.canSheep;
      // Sample the clean vertical label band of can_sheep.png (skip outer aluminum edges)
      const sy = img.height * 0.14;
      const sh = img.height * 0.68;
      const sxPad = img.width * 0.06;
      const swTotal = img.width * 0.88;

      ctx.save();
      applySkinFilter();
      drawWrappedArc(0, Math.PI * 0.92, (u0, u1, left, sliceW, cosT) => {
        const sx = sxPad + u0 * swTotal;
        const sw = Math.max(1, (u1 - u0) * swTotal);
        ctx.drawImage(img, sx, sy, sw, sh, left, -h / 2 + 2, sliceW, h - 4);
      });
      ctx.filter = 'none';
      ctx.restore();
    }

    // Wrap festive gold diamond "福/财/吉" seal on the opposite side of the rolling cylinder!
    for (let b = 0; b < 2; b++) {
      const backTheta = Math.PI + (b === 0 ? 0 : 0);
      if (b === 1) continue;
      const theta = normAngle + backTheta;
      const cosT = Math.cos(theta);
      if (cosT > 0.05) {
        const bx = Math.sin(theta) * R * 0.94;
        ctx.save();
        ctx.translate(bx, 0);
        ctx.scale(Math.max(0.08, cosT), 1);

        ctx.fillStyle = 'rgba(130, 12, 10, 0.35)';
        ctx.strokeStyle = skin.band;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(0, -32);
        ctx.lineTo(28, 0);
        ctx.lineTo(0, 32);
        ctx.lineTo(-28, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = skin.charColor;
        ctx.font = '700 34px "STKaiti", "KaiTi", "Songti SC", serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(skin.char, 0, 2);
        ctx.restore();
      }
    }

    // Rotating gold seam lines (4 equidistant vertical pinstripes around the cylinder)
    for (let s = 0; s < 4; s++) {
      const theta = normAngle + s * (Math.PI / 2) + Math.PI * 0.48;
      const cosT = Math.cos(theta);
      if (cosT <= 0.05) continue;
      const lx = Math.sin(theta) * R;
      ctx.fillStyle = `rgba(255, 224, 130, ${(cosT * 0.42).toFixed(3)})`;
      ctx.fillRect(lx - 1.5, -h / 2, 3, h);
    }

    // Crisp horizontal gold rims along top and bottom of cylinder body
    ctx.fillStyle = skin.band;
    ctx.fillRect(-R, -h / 2 + 5, w, 5);
    ctx.fillRect(-R, h / 2 - 10, w, 5);

    // Fixed curved studio lighting (sells unmistakable round 3D cylinder!)
    const cylLight = ctx.createLinearGradient(-R, 0, R, 0);
    cylLight.addColorStop(0.00, 'rgba(0, 0, 0, 0.56)');
    cylLight.addColorStop(0.14, 'rgba(0, 0, 0, 0.20)');
    cylLight.addColorStop(0.28, 'rgba(255, 248, 228, 0.24)');
    cylLight.addColorStop(0.37, 'rgba(255, 255, 255, 0.42)');
    cylLight.addColorStop(0.47, 'rgba(255, 255, 255, 0.04)');
    cylLight.addColorStop(0.76, 'rgba(0, 0, 0, 0.16)');
    cylLight.addColorStop(1.00, 'rgba(0, 0, 0, 0.58)');
    ctx.fillStyle = cylLight;
    ctx.fillRect(-R, -h / 2, w, h);

    ctx.restore();

    // Subtle crisp edge outline
    ctx.strokeStyle = 'rgba(255, 232, 162, 0.6)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(-R, -h / 2, w, h, 9);
    ctx.stroke();

    // Pointer arrow above can showing the exact selected slot
    if (state.phase === 'rolling' || state.phase === 'settled') {
      const bob = state.phase === 'settled' ? Math.sin(performance.now() * 0.008) * 4 : 0;
      ctx.fillStyle = '#ffe58f';
      ctx.shadowColor = 'rgba(0,0,0,0.6)';
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.moveTo(0, -h / 2 - 22 + bob);
      ctx.lineTo(-9, -h / 2 - 38 + bob);
      ctx.lineTo(9, -h / 2 - 38 + bob);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  function drawParticles() {
    for (const p of particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      if (p.shape === 'rect') {
        ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.65);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.48, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function render() {
    ctx.clearRect(0, 0, viewW, viewH);
    drawBackground();

    const metrics = getTrackMetrics();
    const shake = camera.trauma * camera.trauma;
    const ox = shake * 12 * Math.sin(camera.shakeTime * 1.7);
    const oy = shake * 8 * Math.sin(camera.shakeTime * 2.3);

    ctx.save();
    ctx.translate(viewW / 2 + ox, viewH / 2 + oy);
    ctx.scale(camera.zoom, camera.zoom);
    ctx.translate(-viewW / 2 - camera.x, -viewH / 2);

    drawClothBanner(metrics);
    drawCan(metrics);
    drawParticles();

    ctx.restore();
  }

  // Loop
  let lastTime = performance.now();
  function frame(now) {
    const dt = (now - lastTime) / 1000;
    lastTime = now;
    update(dt);
    render();
    requestAnimationFrame(frame);
  }

  // Input Bindings
  pushBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    startCharging();
  });
  window.addEventListener('pointerup', () => {
    if (state.phase === 'charging') releasePush();
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    startCharging();
  });

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && rosterModal.classList.contains('hidden')) {
      e.preventDefault();
      if (!winnerModal.classList.contains('hidden')) {
        resetCanToStart(true);
        return;
      }
      if (!e.repeat) startCharging();
    }
    if (e.code === 'Escape') {
      rosterModal.classList.add('hidden');
      if (!winnerModal.classList.contains('hidden')) {
        resetCanToStart(true);
      }
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space' && state.phase === 'charging') {
      e.preventDefault();
      releasePush();
    }
  });

  resetCanBtn.addEventListener('click', () => {
    resetCanToStart(true);
  });

  // Click anywhere on the winner overlay to close & get ready to push the next student!
  winnerModal.addEventListener('click', () => {
    resetCanToStart(true);
  });

  skinBtn.addEventListener('click', () => {
    state.skinIndex = (state.skinIndex + 1) % CAN_SKINS.length;
    saveState();
    updateHUD();
    addTrauma(0.08);
  });

  shuffleBtn.addEventListener('click', () => {
    shuffleArray(state.allNames);
    saveState();
    resetCanToStart(true);
    setStatus('布条上的名字顺序已重新洗牌！', true);
  });

  motionBtn.addEventListener('click', () => {
    state.reduceMotion = !state.reduceMotion;
    if (state.reduceMotion) {
      camera.trauma = 0;
      camera.targetZoom = 1;
    }
    saveState();
    updateHUD();
  });

  muteBtn.addEventListener('click', () => {
    audio.setMuted(!audio.muted);
    updateHUD();
  });

  // Roster Modal
  function parseRosterText(text) {
    return text
      .split(/[\n,，、;；\s]+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
  }

  function updateRosterSummary() {
    const list = parseRosterText(rosterTextarea.value);
    rosterSummary.textContent = `当前共 ${list.length} 人`;
  }

  function renderYuboPanel() {
    if (!yuboStore || !yuboRosterMount) return;
    yuboRosterMount.style.display = 'block';
    if (yuboRosterActions) yuboRosterActions.style.display = 'flex';
    if (legacyRosterBox) legacyRosterBox.style.display = 'none';
    if (rosterHint) rosterHint.textContent = '选择育博班级并勾选本轮学生（默认全不勾选，只读不修改数据库）。';
    if (!yuboPanelHandle) {
      yuboPanelHandle = window.YuboRollcallRoster.renderChecklistPanel(yuboRosterMount, {
        store: yuboStore,
        theme: 'gold',
        showClassSelect: true,
        maxHeight: '280px',
        onChange: () => {},
      });
    } else {
      yuboPanelHandle.refresh();
    }
  }

  function openRosterModal() {
    if (yuboStore) {
      renderYuboPanel();
    } else {
      if (rosterHint) rosterHint.textContent = '每行一个名字，或用逗号、空格分隔；修改后自动保存。';
      rosterTextarea.value = state.allNames.join('\n');
      updateRosterSummary();
    }
    rosterModal.classList.remove('hidden');
  }

  rosterBtn.addEventListener('click', openRosterModal);

  rosterTextarea.addEventListener('input', updateRosterSummary);

  const closeRoster = () => rosterModal.classList.add('hidden');
  closeRosterBtn.addEventListener('click', closeRoster);
  cancelRosterBtn.addEventListener('click', closeRoster);
  if (cancelYuboRosterBtn) cancelYuboRosterBtn.addEventListener('click', closeRoster);
  if (applyYuboRosterBtn) {
    applyYuboRosterBtn.addEventListener('click', () => {
      if (!yuboStore) return;
      const selected = yuboStore.getSelectedNames();
      if (!selected || selected.length === 0) {
        setStatus('请至少勾选 1 位学生后再应用！', true);
        return;
      }
      state.allNames = Array.from(new Set(selected.map((s) => String(s).trim()).filter(Boolean)));
      yuboRosterApplied = true;
      closeRoster();
      resetCanToStart(true);
      setStatus(`已载入育博名单，共 <strong>${state.allNames.length}</strong> 位同学！`, true);
    });
  }

  genNumbersBtn.addEventListener('click', () => {
    rosterTextarea.value = Array.from({ length: 30 }, (_, i) => `${i + 1}号`).join('\n');
    updateRosterSummary();
  });

  loadDemoBtn.addEventListener('click', () => {
    rosterTextarea.value = DEFAULT_NAMES.join('\n');
    updateRosterSummary();
  });

  saveRosterBtn.addEventListener('click', () => {
    const parsed = parseRosterText(rosterTextarea.value);
    if (parsed.length === 0) {
      setStatus('请至少输入 1 个学生姓名！', true);
      return;
    }
    // Remove duplicates while preserving order
    state.allNames = Array.from(new Set(parsed));
    saveState();
    closeRoster();
    resetCanToStart(true);
    setStatus(`名单已更新，共 <strong>${state.allNames.length}</strong> 位同学！`, true);
  });

  // Boot
  if (yuboStore) {
    // Inside Yubo: obey unified roster rule (never auto-select or load demo names silently)
    state.allNames = ['请先勾选名单'];
    resize();
    window.addEventListener('resize', resize);
    updateHUD();
    setStatus('请点击右上角 <strong>📋 名单</strong> 勾选本轮学生后开始！', true);
    requestAnimationFrame(frame);
  } else {
    loadState();
    resize();
    window.addEventListener('resize', resize);
    updateHUD();
    requestAnimationFrame(frame);
  }
})();
