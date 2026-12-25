/**
 * 《墨刃切字道场》完整核心引擎 v2
 * - 4 大华文模式（5,799+ 题库，取消全能模式，第四模式纯近反义词）
 * - 部首切换：自动清屏停水果 + 3 秒大字倒数提示 + 暂停倒计时
 * - 12 种刀光特效、9 个可升级道场道具（Lv.1~3）、17 张即梦道场背景、完整金币商城
 * - 艾宾浩斯遗忘曲线自动记录与智能优先复习
 * - 极简无冗余提示界面
 */
(function () {
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');

  // HUD
  const hud = document.getElementById('hud');
  const hudScore = document.getElementById('hudScore');
  const hudCombo = document.getElementById('hudCombo');
  const hudCoins = document.getElementById('hudCoins');
  const hudTimer = document.getElementById('hudTimer');
  const hudHearts = document.getElementById('hudHearts');
  const hudShield = document.getElementById('hudShield');
  const hudShieldCount = document.getElementById('hudShieldCount');
  const missionScroll = document.getElementById('missionScroll');
  const missionBadge = document.getElementById('missionBadge');
  const missionText = document.getElementById('missionText');
  const chipSprint = document.getElementById('chipSprint');
  const chipSpeed = document.getElementById('chipSpeed');
  const chipFever = document.getElementById('chipFever');
  const chipFrost = document.getElementById('chipFrost');
  const chipMagnet = document.getElementById('chipMagnet');
  const chipTwin = document.getElementById('chipTwin');

  const MAX_ROUND_COINS = 10;
  const ROUND_DURATION = 60;

  // 部首 3 秒切换倒数层
  const radicalSwitchOverlay = document.getElementById('radicalSwitchOverlay');
  const radicalSwitchBadge = document.getElementById('radicalSwitchBadge');
  const radicalSwitchTitle = document.getElementById('radicalSwitchTitle');
  const radicalSwitchNum = document.getElementById('radicalSwitchNum');

  // 弹窗与首页元素
  const startOverlay = document.getElementById('startOverlay');
  const shopOverlay = document.getElementById('shopOverlay');
  const reviewOverlay = document.getElementById('reviewOverlay');
  const pauseOverlay = document.getElementById('pauseOverlay');
  const resultOverlay = document.getElementById('resultOverlay');

  const homeCoins = document.getElementById('homeCoins');
  const shopCoins = document.getElementById('shopCoins');
  const dueBadge = document.getElementById('dueBadge');
  const bestRecordText = document.getElementById('bestRecordText');
  const hubRankLabel = document.getElementById('hubRankLabel');
  const quickBladeIcon = document.getElementById('quickBladeIcon');
  const quickBladeName = document.getElementById('quickBladeName');
  const quickBgThumb = document.getElementById('quickBgThumb');
  const quickBgName = document.getElementById('quickBgName');
  const shopGrid = document.getElementById('shopGrid');
  const bladeDemoWrap = document.getElementById('bladeDemoWrap');
  const bladeDemoCanvas = document.getElementById('bladeDemoCanvas');
  const bladeDemoName = document.getElementById('bladeDemoName');
  const bladeDemo = window.DojoBladeFX ? new window.DojoBladeFX.BladeDemoStage(bladeDemoCanvas) : null;

  const ebDue = document.getElementById('ebDue');
  const ebLearning = document.getElementById('ebLearning');
  const ebMastered = document.getElementById('ebMastered');
  const ebList = document.getElementById('ebList');

  const resultRank = document.getElementById('resultRank');
  const resultScore = document.getElementById('resultScore');
  const resultCoins = document.getElementById('resultCoins');
  const resultNewBest = document.getElementById('resultNewBest');
  const statHits = document.getElementById('statHits');
  const statCombo = document.getElementById('statCombo');
  const statAccuracy = document.getElementById('statAccuracy');
  const statMulti = document.getElementById('statMulti');
  const reviewList = document.getElementById('reviewList');

  const GRADE_CFG = {
    low:  { gravity: 370, waveGap: 0.45, minPerWave: 2, maxPerWave: 3, bombChance: 0.07, radiusScale: 1.08 },
    mid:  { gravity: 445, waveGap: 0.38, minPerWave: 2, maxPerWave: 4, bombChance: 0.11, radiusScale: 1.00 },
    high: { gravity: 525, waveGap: 0.34, minPerWave: 3, maxPerWave: 5, bombChance: 0.15, radiusScale: 0.96 }
  };

  const VESSELS = [
    { key: 'peach', juice: '#ff7b93', textColor: '#3a160c' },
    { key: 'melon', juice: '#42b877', textColor: '#123821' },
    { key: 'lantern', juice: '#f6b83b', textColor: '#452009' }
  ];

  const state = {
    phase: 'menu', // menu | playing | paused | result
    mode: 'typo',  // typo | idiom | radical | meaning
    grade: 'mid',
    reviewFocus: false, // 是否从艾宾浩斯复习入口进入
    shopTab: 'blades',
    shopReturnTo: 'menu',
    reduceMotion: false,

    width: window.innerWidth,
    height: window.innerHeight,
    dpr: Math.min(window.devicePixelRatio || 1, 2),

    timeLeft: 60,
    elapsed: 0,
    speedMult: 1.0,
    sprintTriggered: false,
    lastSpeedStep: 0,
    lastIntSecond: 60,
    score: 0,
    roundCoins: 0,
    coinProgress: 0,
    hearts: 3,
    maxHearts: 3,
    shields: 0,
    combo: 0,
    maxCombo: 0,
    hits: 0,
    wrongSlices: 0,
    multiSlashCount: 0,

    // 道具持续状态
    feverTimer: 0,
    frostTimer: 0,
    magnetTimer: 0,
    twinTimer: 0,
    specialCooldown: 8,
    waveTimer: 0.5,
    missionHits: 0,
    waveSeq: 0,

    // 部首切换 3 秒停水果倒数状态
    switchCountdown: 0,
    lastCountdownInt: 0,

    // 题库指针与当前题目
    currentIdiom: null,
    currentRadical: null,
    currentMeaning: null,
    idiomQueue: [],
    meaningQueue: [],
    radicalQueue: [],

    // 实体
    targets: [],
    halves: [],
    particles: [],
    bladeParticles: [],
    slashLines: [],
    floatingTexts: [],
    inkSplats: [],
    motes: [],
    lightningBolts: [],
    previewBladeId: null,

    // 刀光轨迹
    pointerDown: false,
    pointerId: null,
    trail: [],
    strokeHits: 0,
    strokeTimer: 0,
    strokeLastPos: null,

    // 手感反馈
    trauma: 0,
    shakeTime: 0,
    zoomPunch: 0,
    hitStopTimer: 0,
    flashAlpha: 0,
    flashColor: '#ffffff',

    mistakes: [],
    mistakeKeys: new Set(),
    lastFrame: performance.now()
  };

  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const shuffle = (arr) => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };

  function getBestKey(mode, grade) { return `hsd_best_${mode}_${grade}`; }
  function getBestScore(mode, grade) {
    if (window.yuboCloud && window.yuboCloud.isAllowed()) {
      return window.yuboCloud.getBestScore(mode, grade);
    }
    return parseInt(localStorage.getItem(getBestKey(mode, grade)) || '0', 10);
  }
  function saveBestScore(mode, grade, score) {
    if (window.yuboCloud && window.yuboCloud.isAllowed()) {
      return window.yuboCloud.saveBestScore(mode, grade, score);
    }
    if (score > getBestScore(mode, grade)) {
      localStorage.setItem(getBestKey(mode, grade), String(score));
      return true;
    }
    return false;
  }

  function syncWalletUI() {
    const coins = window.dojoShop.getCoins();
    homeCoins.textContent = String(coins);
    shopCoins.textContent = String(coins);

    // 同步底部当前装备刀光与背景快捷展柜
    const blade = window.dojoShop.getEquippedBlade();
    const bg = window.dojoShop.getEquippedBg();
    if (quickBladeName) quickBladeName.textContent = blade.name;
    if (quickBladeIcon && window.DojoBladeFX) {
      quickBladeIcon.src = `assets/fx/${window.DojoBladeFX.getConfig(blade.id).sprite}.png`;
    }
    if (quickBgName) quickBgName.textContent = bg.name;
    if (quickBgThumb) quickBgThumb.src = bg.src;

    const stats = window.ebbinghaus.getStats();
    if (stats.due > 0) {
      dueBadge.textContent = stats.due > 99 ? '99+' : String(stats.due);
      dueBadge.classList.remove('hidden');
    } else {
      dueBadge.classList.add('hidden');
    }
  }

  function updateBestLabel() {
    const best = getBestScore(state.mode, state.grade);
    if (bestRecordText) bestRecordText.textContent = `🏅 最高 ${best} 分`;
    if (hubRankLabel) hubRankLabel.textContent = getDojoRank(best);
  }

  function resize() {
    state.width = window.innerWidth;
    state.height = window.innerHeight;
    state.dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(state.width * state.dpr);
    canvas.height = Math.floor(state.height * state.dpr);
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
  }

  function initAmbientMotes() {
    state.motes = [];
    for (let i = 0; i < 22; i++) {
      state.motes.push({
        x: Math.random() * state.width,
        y: Math.random() * state.height,
        r: rand(1.6, 4.0),
        vx: rand(-10, 14),
        vy: rand(-18, -5),
        alpha: rand(0.16, 0.5),
        phase: rand(0, Math.PI * 2)
      });
    }
  }

  // ===== 手感系统 =====
  function addTrauma(amount) {
    if (state.reduceMotion) return;
    state.trauma = Math.min(1, Math.max(state.trauma, amount));
  }
  function triggerHitStop(sec) {
    if (state.reduceMotion) return;
    state.hitStopTimer = Math.max(state.hitStopTimer, sec);
  }
  function triggerFlash(color, alpha) {
    if (state.reduceMotion) return;
    state.flashColor = color;
    state.flashAlpha = Math.max(state.flashAlpha, alpha);
  }

  // ===== HUD 更新 =====
  function renderHearts() {
    hudHearts.innerHTML = '';
    for (let i = 0; i < state.maxHearts; i++) {
      const img = document.createElement('img');
      img.src = 'assets/sprites/heart.png';
      img.alt = '红心';
      img.className = 'heart-icon' + (i >= state.hearts ? ' lost' : '');
      hudHearts.appendChild(img);
    }
    if (state.shields > 0) {
      hudShield.classList.remove('hidden');
      hudShieldCount.textContent = String(state.shields);
    } else {
      hudShield.classList.add('hidden');
    }
  }

  function updateScoreUI(bump = false) {
    hudScore.textContent = String(state.score);
    hudCoins.textContent = String(state.roundCoins);
    if (bump) {
      hudScore.classList.remove('bump');
      void hudScore.offsetWidth;
      hudScore.classList.add('bump');
      setTimeout(() => hudScore.classList.remove('bump'), 150);
    }
    if (state.combo >= 2) {
      hudCombo.textContent = `${state.combo}连斩`;
      hudCombo.classList.add('show');
    } else {
      hudCombo.classList.remove('show');
    }
  }

  function setMissionBanner(badge, text, badgeColor) {
    missionBadge.textContent = badge;
    missionBadge.style.background = badgeColor || 'var(--vermilion)';
    missionText.textContent = text;
    missionScroll.classList.remove('pop');
    void missionScroll.offsetWidth;
    missionScroll.classList.add('pop');
  }

  function addMistake(label, tip) {
    const key = label + '|' + tip;
    if (state.mistakeKeys.has(key)) return;
    state.mistakeKeys.add(key);
    state.mistakes.push({ label, tip });
  }

  // ===== 出题与艾宾浩斯优先调度 =====
  function pickNextIdiom() {
    // 优先抽取艾宾浩斯到期待复习的成语
    const due = window.ebbinghaus.getDueItems('idiom', state.grade);
    if (due.length > 0 && (state.reviewFocus || Math.random() < 0.38)) {
      const found = due.find((d) => d.payload && d.payload.prompt && (!state.currentIdiom || d.payload.prompt !== state.currentIdiom.prompt));
      if (found) return found.payload;
    }
    if (state.idiomQueue.length === 0) {
      state.idiomQueue = shuffle(window.BANK_IDIOM[state.grade]);
    }
    return state.idiomQueue.pop();
  }

  function nextIdiomMission(playSound = true) {
    state.currentIdiom = pickNextIdiom();
    setMissionBanner('成语', state.currentIdiom.prompt, '#d97706');
    if (playSound) window.dojoAudio.playScrollSwitch();
  }

  function pickNextMeaning() {
    const due = window.ebbinghaus.getDueItems('meaning', state.grade);
    if (due.length > 0 && (state.reviewFocus || Math.random() < 0.35)) {
      const found = due.find((d) => d.payload && d.payload.title && (!state.currentMeaning || d.payload.title !== state.currentMeaning.title));
      if (found) return found.payload;
    }
    if (state.meaningQueue.length === 0) {
      state.meaningQueue = shuffle(window.BANK_MEANING[state.grade]);
    }
    return state.meaningQueue.pop();
  }

  function nextMeaningMission(playSound = true) {
    state.currentMeaning = pickNextMeaning();
    state.missionHits = 0;
    const isSyn = state.currentMeaning.type === 'syn';
    setMissionBanner(
      isSyn ? '近义词' : '反义词',
      `「${state.currentMeaning.base}」${isSyn ? '近义词' : '反义词'}`,
      isSyn ? '#2563eb' : '#9333ea'
    );
    if (playSound) window.dojoAudio.playScrollSwitch();
  }

  /**
   * 切换部首：立即停止出水果、温和清屏、居中大字倒数 3 秒再继续
   */
  function switchRadicalWithCountdown(isFirst = false) {
    if (state.radicalQueue.length === 0) {
      state.radicalQueue = shuffle(window.BANK_RADICAL[state.grade]);
    }
    state.currentRadical = state.radicalQueue.pop();
    state.missionHits = 0;
    setMissionBanner(
      `部首 ${state.currentRadical.badge}`,
      `「${state.currentRadical.badge}」${state.currentRadical.name}`,
      '#2e9a62'
    );

    if (isFirst) {
      return;
    }

    // 清掉场上尚未落地的旧水果，防止误切
    state.targets.forEach((t) => {
      spawnJuiceParticles(t.x, t.y, '#ffe599', 8, 0.65);
    });
    state.targets = [];

    // 启动 3 秒停水果倒数
    state.switchCountdown = 3.0;
    state.lastCountdownInt = 3;
    radicalSwitchBadge.textContent = state.currentRadical.badge;
    radicalSwitchTitle.textContent = state.currentRadical.name;
    radicalSwitchNum.textContent = '3';
    radicalSwitchOverlay.classList.remove('hidden');
    window.dojoAudio.playCountdown(false);
  }

  // ===== 物体抛物线生成（动态贴合手机/平板/电脑尺寸并避开顶部 HUD） =====
  function computeLaunchParams(slotX, radius, cfg) {
    const g = cfg.gravity;
    const startY = state.height + radius + 12;
    const hudRect = hud.getBoundingClientRect();
    const hudSafeBottom = hudRect && hudRect.bottom > 0 ? hudRect.bottom + radius + 14 : Math.max(150, state.height * 0.24);
    const minPeakY = Math.min(state.height * 0.52, Math.max(hudSafeBottom, state.height * 0.22));
    const maxPeakY = Math.min(state.height * 0.64, Math.max(minPeakY + 36, state.height * 0.42));
    const peakY = rand(minPeakY, maxPeakY);
    const rise = Math.max(140, startY - peakY);
    const vy = -Math.sqrt(2 * g * rise);
    const airTime = (2 * Math.abs(vy)) / g;

    const margin = Math.max(radius + 14, state.width * 0.08);
    const targetEndX = Math.min(
      state.width - margin,
      Math.max(margin, slotX + rand(-state.width * 0.14, state.width * 0.14))
    );
    const vx = (targetEndX - slotX) / Math.max(1.2, airTime);
    return { x: slotX, y: startY, vx, vy, g };
  }

  function spawnOrb(opts) {
    const cfg = GRADE_CFG[state.grade];
    // 根据屏幕宽与高动态自适应半径，手机竖屏/横屏都不挤不裁切
    const responsiveBase = Math.max(32, Math.min(54, Math.round(Math.min(state.width / 8.6, state.height / 10.8))));
    const lenExtra = opts.text && opts.text.length >= 4 ? Math.round(responsiveBase * 0.22) : opts.text && opts.text.length >= 2 ? Math.round(responsiveBase * 0.1) : 0;
    const radius = Math.min(Math.floor(state.width * 0.14), Math.round((responsiveBase + lenExtra) * cfg.radiusScale * (opts.scale || 1)));
    const launch = computeLaunchParams(opts.slotX, radius, cfg);
    const vessel = opts.vessel || pick(VESSELS);

    state.targets.push({
      id: Math.random().toString(36).slice(2),
      kind: opts.kind || 'word',
      text: opts.text || '',
      isTarget: !!opts.isTarget,
      correctLabel: opts.correctLabel || '',
      tip: opts.tip || '',
      ebMeta: opts.ebMeta || null,
      waveId: opts.waveId || 0,
      vessel,
      x: launch.x,
      y: launch.y,
      vx: launch.vx,
      vy: launch.vy,
      g: launch.g,
      r: radius,
      rot: rand(-0.18, 0.18),
      vRot: rand(-0.42, 0.42),
      sliced: false
    });
  }

  function makeSpreadSlots(count) {
    const pad = Math.max(46, Math.min(120, state.width * 0.1));
    const span = Math.max(120, state.width - pad * 2);
    const slots = [];
    for (let i = 0; i < count; i++) {
      const frac = count === 1 ? 0.5 : i / (count - 1);
      const jitter = count === 1 ? rand(-40, 40) : rand(-span / (count * 6), span / (count * 6));
      slots.push(pad + frac * span + jitter);
    }
    return shuffle(slots);
  }

  function spawnWave() {
    if (state.switchCountdown > 0) return;

    const cfg = GRADE_CFG[state.grade];
    const mode = state.mode;
    state.waveSeq++;
    const waveId = state.waveSeq;
    const isFever = state.feverTimer > 0;

    const isSprint = state.timeLeft <= 20;
    const sprintExtra = isSprint ? 1 : 0;
    let items = [];

    if (mode === 'typo') {
      const wrongs = window.BANK_TYPO.wrong[state.grade];
      const rights = window.BANK_TYPO.correct[state.grade];
      const count = isFever ? 3 + sprintExtra : Math.min(5, Math.floor(rand(cfg.minPerWave, cfg.maxPerWave + 0.99)) + sprintExtra);
      const targetCount = isFever ? count : Math.max(1, Math.min(2, Math.floor(count / 2) + (Math.random() < 0.55 ? 1 : 0)));

      // 优先混入艾宾浩斯到期错别字（自动过滤旧缓存里长度>=4的词条）
      const dueTypos = window.ebbinghaus.getDueItems('typo', state.grade).filter((d) => d.payload && d.payload.wrong && d.payload.wrong.length <= 3);
      const pickedWrongs = [];
      if (dueTypos.length > 0 && (state.reviewFocus || Math.random() < 0.4)) {
        const d = dueTypos[Math.floor(Math.random() * Math.min(4, dueTypos.length))];
        if (d.payload && d.payload.wrong) pickedWrongs.push(d.payload);
      }
      while (pickedWrongs.length < targetCount) {
        const cand = pick(wrongs);
        if (!pickedWrongs.some((x) => x.wrong === cand.wrong)) pickedWrongs.push(cand);
      }

      pickedWrongs.forEach((item) => {
        items.push({
          kind: 'word',
          text: item.wrong,
          isTarget: true,
          correctLabel: `${item.wrong} ➔ ${item.right}`,
          tip: item.tip,
          ebMeta: {
            id: `typo:${item.wrong}`,
            mode: 'typo',
            grade: state.grade,
            display: `${item.wrong} ➔ ${item.right}`,
            tip: item.tip,
            payload: item
          }
        });
      });

      const decoyCount = count - items.length;
      const usedTexts = new Set(items.map((x) => x.text));
      for (let k = 0; k < decoyCount; k++) {
        let w = pick(rights);
        let guard = 0;
        while (usedTexts.has(w) && guard++ < 15) w = pick(rights);
        usedTexts.add(w);
        items.push({
          kind: 'word',
          text: w,
          isTarget: false,
          correctLabel: `「${w}」正确`,
          tip: `「${w}」本身写法正确`
        });
      }
    } else if (mode === 'idiom') {
      const hasAlive = state.targets.some((t) => t.kind === 'word' && !t.sliced);
      if (hasAlive && !isFever) {
        state.waveTimer = 0.45;
        return;
      }
      const q = state.currentIdiom;
      const meta = {
        id: `idiom:${q.prompt}`,
        mode: 'idiom',
        grade: state.grade,
        display: `${q.prompt} ➔ ${q.full}`,
        tip: q.tip,
        payload: q
      };
      items.push({
        kind: 'word',
        text: q.answer,
        isTarget: true,
        correctLabel: q.full,
        tip: q.tip,
        ebMeta: meta
      });
      if (!isFever) {
        const dCount = state.grade === 'low' ? 2 : 3;
        shuffle(q.distractors).slice(0, dCount).forEach((ch) => {
          items.push({
            kind: 'word',
            text: ch,
            isTarget: false,
            correctLabel: q.full,
            tip: q.tip,
            ebMeta: meta
          });
        });
      } else {
        items.push({
          kind: 'word',
          text: q.answer,
          isTarget: true,
          correctLabel: q.full,
          tip: q.tip,
          ebMeta: meta
        });
      }
    } else if (mode === 'radical') {
      const m = state.currentRadical;
      const count = isFever ? 3 : Math.floor(rand(cfg.minPerWave, cfg.maxPerWave + 0.99));
      const targetCount = isFever ? count : Math.max(1, Math.min(3, Math.ceil(count * 0.55)));
      shuffle(m.targets).slice(0, targetCount).forEach((ch) => {
        items.push({
          kind: 'word',
          text: ch,
          isTarget: true,
          correctLabel: `${ch}（${m.badge}）`,
          tip: `「${ch}」部首为「${m.badge}（${m.name}）」`,
          ebMeta: {
            id: `radical:${m.badge}:${ch}`,
            mode: 'radical',
            grade: state.grade,
            display: `${ch}（${m.badge}）`,
            tip: `「${ch}」属于「${m.name}」`
          }
        });
      });
      shuffle(m.distractors).slice(0, count - items.length).forEach((ch) => {
        items.push({
          kind: 'word',
          text: ch,
          isTarget: false,
          correctLabel: `非「${m.badge}」`,
          tip: `「${ch}」不是「${m.badge}（${m.name}）」`
        });
      });
    } else if (mode === 'meaning') {
      const m = state.currentMeaning;
      const count = isFever ? 3 : Math.floor(rand(cfg.minPerWave, cfg.maxPerWave + 0.99));
      const targetCount = isFever ? count : Math.max(1, Math.min(2, Math.ceil(count * 0.5)));
      const meta = {
        id: `meaning:${m.type}:${m.base}`,
        mode: 'meaning',
        grade: state.grade,
        display: `${m.title}：${m.targets.slice(0, 2).join('、')}`,
        tip: `${m.title}`,
        payload: m
      };
      shuffle(m.targets).slice(0, targetCount).forEach((w) => {
        items.push({
          kind: 'word',
          text: w,
          isTarget: true,
          correctLabel: `${w} ✓`,
          tip: `${m.title}：${w}`,
          ebMeta: meta
        });
      });
      shuffle(m.distractors).slice(0, count - items.length).forEach((w) => {
        items.push({
          kind: 'word',
          text: w,
          isTarget: false,
          correctLabel: `非${m.badge}`,
          tip: `${m.title}（如：${m.targets[0]}）`,
          ebMeta: meta
        });
      });
    }

    // 从已解锁的商城道具池中随机投放道具
    if (!isFever && state.specialCooldown <= 0) {
      const unlockedProps = window.dojoShop.getUnlockedProps();
      if (unlockedProps.length > 0) {
        const chosen = pick(unlockedProps);
        items.push({ kind: chosen.id, isTarget: true, scale: 0.96 });
      }
      state.specialCooldown = rand(8.5, 12.5);
    } else if (!isFever && Math.random() < cfg.bombChance && state.timeLeft < 56) {
      items.push({ kind: 'bomb', isTarget: false, scale: 0.96 });
    }

    const slots = makeSpreadSlots(items.length);
    items.forEach((it, idx) => {
      spawnOrb({ ...it, waveId, slotX: slots[idx] });
    });

    window.dojoAudio.playToss();
    // 冲刺期与狂热期出波间隙更紧凑
    const speedFactor = isSprint ? 0.48 : isFever ? 0.65 : 1.0;
    state.waveTimer = Math.max(0.16, cfg.waveGap * speedFactor);
  }

  // ===== 裂片与粒子 =====
  function spawnSplitHalves(target, angle) {
    const nx = -Math.sin(angle);
    const ny = Math.cos(angle);
    [-1, 1].forEach((side) => {
      state.halves.push({
        vesselKey: target.vessel.key,
        text: target.text,
        textColor: target.vessel.textColor,
        x: target.x + nx * side * 6,
        y: target.y + ny * side * 6,
        vx: target.vx * 0.6 + nx * side * 135 + rand(-25, 25),
        vy: Math.min(target.vy * 0.45, -90) + ny * side * 135,
        g: target.g * 1.15,
        r: target.r,
        rot: target.rot,
        vRot: side * rand(3.2, 5.4),
        cutAngle: angle - target.rot,
        side,
        alpha: 1
      });
    });
  }

  function spawnJuiceParticles(x, y, color, count = 16, speedMul = 1) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = rand(85, 340) * speedMul;
      state.particles.push({
        x, y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - rand(30, 110),
        g: 680,
        r: rand(3, 8.5),
        color,
        alpha: 1,
        life: rand(0.35, 0.72),
        maxLife: 0.72
      });
    }
  }

  function spawnFloatingText(x, y, text, color, size = 24, subText = '') {
    state.floatingTexts.push({
      x: Math.min(state.width - 90, Math.max(90, x)),
      y: Math.max(125, y),
      text, subText, color, size,
      vy: -78,
      life: 0.95,
      maxLife: 0.95
    });
  }

  // ===== 9 个道场道具触发逻辑（支持 Lv.1 ~ Lv.3） =====
  function activateProp(target) {
    const lv = Math.max(1, window.dojoShop.getPropLevel(target.kind));
    const x = target.x, y = target.y;

    if (target.kind === 'fever') {
      const dur = [6.5, 8.5, 11.0][lv - 1];
      window.dojoAudio.playFever();
      addTrauma(0.42); triggerHitStop(0.05); triggerFlash('#ffe58f', 0.28);
      state.zoomPunch = 0.04;
      state.feverTimer = Math.max(state.feverTimer, dur);
      state.score += 20 * lv;
      updateScoreUI(true);
      spawnJuiceParticles(x, y, '#ffca28', 26, 1.25);
      spawnFloatingText(x, y - 16, `🔥 双倍狂热 ${dur}s`, '#d97706', 28);
      return;
    }

    if (target.kind === 'frost') {
      const dur = [5.0, 7.0, 9.0][lv - 1];
      window.dojoAudio.playFrost();
      addTrauma(0.3); triggerFlash('#bdf4ff', 0.24);
      state.frostTimer = Math.max(state.frostTimer, dur);
      state.score += 15 * lv;
      updateScoreUI(true);
      spawnJuiceParticles(x, y, '#38bdf8', 24, 1.15);
      spawnFloatingText(x, y - 16, `❄️ 寒冰慢镜 ${dur}s`, '#0284c7', 28);
      return;
    }

    if (target.kind === 'shield') {
      const add = lv >= 2 ? 2 : 1;
      window.dojoAudio.playShieldBlock();
      state.shields = Math.min(3, state.shields + add);
      renderHearts();
      spawnJuiceParticles(x, y, '#34d399', 22, 1.1);
      spawnFloatingText(x, y - 16, `🛡️ 护盾 +${add}`, '#059669', 28);
      return;
    }

    if (target.kind === 'magnet') {
      const dur = [8.0, 10.0, 12.0][lv - 1];
      window.dojoAudio.playFever();
      state.magnetTimer = Math.max(state.magnetTimer, dur);
      spawnJuiceParticles(x, y, '#10b981', 22, 1.1);
      spawnFloatingText(x, y - 16, `🧲 吸金增宽 ${dur}s`, '#047857', 28);
      return;
    }

    if (target.kind === 'elixir') {
      window.dojoAudio.playFever();
      if (lv === 3) state.hearts = state.maxHearts;
      else state.hearts = Math.min(state.maxHearts, state.hearts + 1);
      const bonus = [0, 25, 45][lv - 1];
      state.score += bonus;
      renderHearts();
      updateScoreUI(true);
      spawnJuiceParticles(x, y, '#4ade80', 22, 1.1);
      spawnFloatingText(x, y - 16, lv === 3 ? '💚 红心全满!' : '💚 红心 +1', '#15803d', 28, bonus ? `+${bonus}分` : '');
      return;
    }

    if (target.kind === 'hourglass') {
      const addSec = [5, 8, 12][lv - 1];
      window.dojoAudio.playScrollSwitch();
      state.timeLeft += addSec;
      state.lastIntSecond = Math.ceil(state.timeLeft);
      hudTimer.textContent = String(state.lastIntSecond);
      if (state.timeLeft > 10) hudTimer.classList.remove('urgent');
      spawnJuiceParticles(x, y, '#f59e0b', 22, 1.1);
      spawnFloatingText(x, y - 16, `⏳ 时间 +${addSec}s`, '#b45309', 28);
      return;
    }

    if (target.kind === 'thunder') {
      window.dojoAudio.playThunder();
      addTrauma(0.65); triggerFlash('#e0f2fe', 0.35);
      const mult = [1, 1.5, 2][lv - 1];
      let cleared = 0;
      state.targets.forEach((other) => {
        if (other.sliced || other === target) return;
        if (other.kind === 'word' && other.isTarget) {
          state.lightningBolts.push({ x1: x, y1: y, x2: other.x, y2: other.y, life: 0.32 });
          other.sliced = true;
          spawnSplitHalves(other, rand(-0.6, 0.6));
          spawnJuiceParticles(other.x, other.y, '#38bdf8', 14, 1.0);
          const pts = Math.round(15 * mult);
          state.score += pts;
          state.hits++;
          state.combo++;
          state.missionHits++;
          if (other.ebMeta) window.ebbinghaus.record(other.ebMeta, true);
          cleared++;
        } else if (other.kind === 'bomb' && lv >= 3) {
          state.lightningBolts.push({ x1: x, y1: y, x2: other.x, y2: other.y, life: 0.32 });
          other.sliced = true;
          spawnJuiceParticles(other.x, other.y, '#facc15', 16, 1.1);
        }
      });
      if (state.combo > state.maxCombo) state.maxCombo = state.combo;
      updateScoreUI(true);
      spawnFloatingText(x, y - 16, `⚡ 雷霆清屏 x${cleared}`, '#2563eb', 30);
      if (state.mode === 'idiom' && cleared > 0) nextIdiomMission(true);
      if (state.mode === 'radical' && state.missionHits >= 6) switchRadicalWithCountdown(false);
      if (state.mode === 'meaning' && state.missionHits >= 5) nextMeaningMission(true);
      return;
    }

    if (target.kind === 'koi') {
      const coins = [2, 3, 4][lv - 1];
      window.dojoAudio.playCoin();
      addTrauma(0.28);
      const before = state.roundCoins;
      state.roundCoins = Math.min(MAX_ROUND_COINS, state.roundCoins + coins);
      const gained = state.roundCoins - before;
      updateScoreUI(false);
      spawnJuiceParticles(x, y, '#fbbf24', 24, 1.2);
      spawnFloatingText(x, y - 16, gained > 0 ? `🐟 +${gained} 金币` : '🐟 本局金币已满10枚', '#b45309', 26);
      return;
    }

    if (target.kind === 'twin') {
      const dur = [9.0, 13.0, 17.0][lv - 1];
      window.dojoAudio.playFever();
      state.twinTimer = Math.max(state.twinTimer, dur);
      spawnJuiceParticles(x, y, '#a855f7', 24, 1.15);
      spawnFloatingText(x, y - 16, `⚔️ 镜像双刃 ${dur}s`, '#7c3aed', 28);
    }
  }

  // ===== 切中事件处理 =====
  function handleSliceTarget(target, cutAngle) {
    if (target.sliced) return;
    target.sliced = true;

    const blade = window.dojoShop.getEquippedBlade();
    state.slashLines.push({
      x: target.x, y: target.y, angle: cutAngle,
      len: target.r * 2.8,
      color: target.kind === 'bomb' ? '#ff4433' : blade.inner,
      life: 0.24, maxLife: 0.24
    });

    // 炸弹
    if (target.kind === 'bomb') {
      if (state.shields > 0) {
        state.shields--;
        const sLv = window.dojoShop.getPropLevel('shield');
        window.dojoAudio.playShieldBlock();
        renderHearts();
        spawnJuiceParticles(target.x, target.y, '#34d399', 20, 1.1);
        if (sLv >= 3) {
          state.score += 30;
          updateScoreUI(true);
          spawnFloatingText(target.x, target.y - 12, '🛡️ 护盾格挡 +30', '#059669', 28);
        } else {
          spawnFloatingText(target.x, target.y - 12, '🛡️ 护盾抵挡!', '#059669', 28);
        }
        return;
      }

      window.dojoAudio.playBomb();
      addTrauma(0.95); triggerHitStop(0.085); triggerFlash('#1a1210', 0.42);
      state.zoomPunch = 0.055;
      state.combo = 0;
      state.hearts = Math.max(0, state.hearts - 1);
      renderHearts(); updateScoreUI(false);
      spawnJuiceParticles(target.x, target.y, '#1e1918', 28, 1.35);
      spawnJuiceParticles(target.x, target.y, '#ff6b2b', 16, 1.15);
      state.inkSplats.push({
        x: target.x, y: target.y, r: rand(65, 95), alpha: 0.72,
        blobs: Array.from({ length: 7 }, () => ({ dx: rand(-55, 55), dy: rand(-55, 55), r: rand(12, 34) }))
      });
      spawnFloatingText(target.x, target.y - 12, '💥 -1❤', '#e63946', 30);
      if (state.hearts <= 0) setTimeout(() => endGame(), 320);
      return;
    }

    // 9 大道具
    if (target.kind !== 'word') {
      activateProp(target);
      return;
    }

    // 字词靶子物理一分为二
    spawnSplitHalves(target, cutAngle);

    if (target.isTarget) {
      state.hits++;
      state.combo++;
      state.missionHits++;
      if (state.combo > state.maxCombo) state.maxCombo = state.combo;

      // 艾宾浩斯记录：答对提升记忆阶段
      if (target.ebMeta) window.ebbinghaus.record(target.ebMeta, true);

      const feverLv = Math.max(1, window.dojoShop.getPropLevel('fever'));
      const feverMul = state.feverTimer > 0 ? (feverLv >= 3 ? 2.5 : 2) : 1;
      const sprintMul = state.timeLeft <= 20 ? 1.5 : 1;
      const comboBonus = Math.min(20, Math.floor((state.combo - 1) / 2) * 5);
      const gain = Math.round((10 + comboBonus) * feverMul * sprintMul);
      state.score += gain;

      // 少量掉落金币（单局总上限严格 10 枚）
      const magLv = window.dojoShop.getPropLevel('magnet');
      const magStep = state.magnetTimer > 0 ? (magLv >= 3 ? 2 : 1.5) : 1;
      state.coinProgress += magStep;
      if (state.coinProgress >= 4 && state.roundCoins < MAX_ROUND_COINS) {
        state.coinProgress -= 4;
        state.roundCoins = Math.min(MAX_ROUND_COINS, state.roundCoins + 1);
      }

      state.strokeHits++;
      state.strokeTimer = 0.14;
      state.strokeLastPos = { x: target.x, y: target.y };

      window.dojoAudio.playSliceCorrect(state.combo);
      addTrauma(state.combo >= 5 ? 0.34 : 0.2);
      spawnJuiceParticles(target.x, target.y, target.vessel.juice, 16, 1.0);
      spawnJuiceParticles(target.x, target.y, blade.spark, 8, 0.9);
      spawnFloatingText(target.x, target.y - 14, `+${gain}`, '#15803d', 28, target.correctLabel || '');
      updateScoreUI(true);

      if (state.mode === 'idiom') {
        state.targets.forEach((other) => {
          if (!other.sliced && other.kind === 'word' && other.waveId === target.waveId) {
            other.sliced = true;
            spawnJuiceParticles(other.x, other.y, '#ffe599', 8, 0.65);
          }
        });
        nextIdiomMission(true);
        state.waveTimer = Math.min(state.waveTimer, 0.6);
      } else if (state.mode === 'radical' && state.missionHits >= 6) {
        switchRadicalWithCountdown(false);
      } else if (state.mode === 'meaning' && state.missionHits >= 5) {
        nextMeaningMission(true);
      }
    } else {
      // 误切干扰项
      if (target.ebMeta) window.ebbinghaus.record(target.ebMeta, false);
      addMistake(`误切：${target.text}`, target.tip || target.correctLabel);

      if (state.shields > 0) {
        state.shields--;
        window.dojoAudio.playShieldBlock();
        renderHearts();
        spawnJuiceParticles(target.x, target.y, '#34d399', 16, 0.95);
        spawnFloatingText(target.x, target.y - 14, '🛡️ 护盾免伤', '#059669', 26, target.correctLabel || '');
        return;
      }

      state.wrongSlices++;
      state.combo = 0;
      state.hearts = Math.max(0, state.hearts - 1);
      window.dojoAudio.playSliceWrong();
      addTrauma(0.55); triggerHitStop(0.055); triggerFlash('#df432d', 0.22);
      renderHearts(); updateScoreUI(false);
      spawnJuiceParticles(target.x, target.y, '#ef4444', 14, 0.9);
      spawnFloatingText(target.x, target.y - 14, '✕ -1❤', '#c81e1e', 26, target.correctLabel || '');

      if (state.hearts <= 0) setTimeout(() => endGame(), 320);
    }
  }

  // ===== 线段与圆相交检测（支持磁珠宽刃 + 双刃分身） =====
  function segmentCircleHit(x1, y1, x2, y2, cx, cy, r) {
    const dx = x2 - x1, dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    let t = 0;
    if (lenSq > 0.0001) {
      t = Math.max(0, Math.min(1, ((cx - x1) * dx + (cy - y1) * dy) / lenSq));
    }
    const px = x1 + t * dx, py = y1 + t * dy;
    return (cx - px) * (cx - px) + (cy - py) * (cy - py) <= r * r;
  }

  function processSlashSegment(x1, y1, x2, y2) {
    if (state.switchCountdown > 0) return;
    const dx = x2 - x1, dy = y2 - y1;
    const dist = Math.hypot(dx, dy);
    if (dist > 18) window.dojoAudio.playWhoosh(dist / 35);
    const angle = Math.atan2(dy, dx);

    const magBonus = state.magnetTimer > 0 ? 1.24 : 1.0;
    const twinActive = state.twinTimer > 0;

    for (let i = 0; i < state.targets.length; i++) {
      const t = state.targets[i];
      if (t.sliced) continue;
      const hitR = t.kind === 'bomb' ? t.r * 0.84 : t.r * 1.08 * magBonus;
      let hit = segmentCircleHit(x1, y1, x2, y2, t.x, t.y, hitR);
      if (!hit && twinActive && t.kind !== 'bomb') {
        hit = segmentCircleHit(x1, y1 - 36, x2, y2 - 36, t.x, t.y, hitR) ||
              segmentCircleHit(x1, y1 + 36, x2, y2 + 36, t.x, t.y, hitR);
      }
      if (hit) handleSliceTarget(t, angle);
    }
  }

  function getCanvasPos(e) {
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  canvas.addEventListener('pointerdown', (e) => {
    window.dojoAudio.unlock();
    if (state.phase !== 'playing') return;
    state.pointerDown = true;
    state.pointerId = e.pointerId;
    canvas.setPointerCapture(e.pointerId);
    const p = getCanvasPos(e);
    state.trail = [{ x: p.x, y: p.y, life: 0.2 }];
    processSlashSegment(p.x - 1, p.y - 1, p.x + 1, p.y + 1);
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!state.pointerDown || e.pointerId !== state.pointerId || state.phase !== 'playing') return;
    const p = getCanvasPos(e);
    const prev = state.trail[state.trail.length - 1];
    state.trail.push({ x: p.x, y: p.y, life: 0.2 });
    if (state.trail.length > 24) state.trail.shift();

    // 装备刀光自带即梦手绘粒子贴图拖尾
    const blade = window.dojoShop.getEquippedBlade();
    const activeBladeId = state.feverTimer > 0 ? 'flame' : blade.id;
    if (prev && window.DojoBladeFX && Math.random() < 0.72) {
      window.DojoBladeFX.spawnBladeParticle(
        state.bladeParticles,
        p.x, p.y,
        (p.x - prev.x) * 20, (p.y - prev.y) * 20,
        activeBladeId
      );
    }

    if (prev) processSlashSegment(prev.x, prev.y, p.x, p.y);
  });

  function endPointer(e) {
    if (e.pointerId === state.pointerId) {
      state.pointerDown = false;
      state.pointerId = null;
    }
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!shopOverlay.classList.contains('hidden')) closeShop();
      else if (!reviewOverlay.classList.contains('hidden')) closeReviewModal();
      else if (state.phase === 'playing') pauseGame();
      else if (state.phase === 'paused') resumeGame();
    }
  });

  // ===== 流程控制 =====
  function startGame(isReviewFocus = false) {
    if (window.yuboCloud && !window.yuboCloud.isAllowed()) return;
    window.dojoAudio.unlock();
    window.dojoAudio.playClick();

    state.phase = 'playing';
    state.reviewFocus = !!isReviewFocus;
    state.timeLeft = ROUND_DURATION;
    state.elapsed = 0;
    state.speedMult = 1.0;
    state.sprintTriggered = false;
    state.lastSpeedStep = 0;
    state.lastIntSecond = ROUND_DURATION;
    state.score = 0;
    state.roundCoins = 0;
    state.coinProgress = 0;
    state.hearts = 3;
    state.shields = 0;
    state.combo = 0;
    state.maxCombo = 0;
    state.hits = 0;
    state.wrongSlices = 0;
    state.multiSlashCount = 0;

    state.feverTimer = 0;
    state.frostTimer = 0;
    state.magnetTimer = 0;
    state.twinTimer = 0;
    state.specialCooldown = rand(6.5, 9.5);
    state.waveTimer = 0.5;
    state.switchCountdown = 0;
    state.idiomQueue = [];
    state.meaningQueue = [];
    state.radicalQueue = [];
    state.targets = [];
    state.halves = [];
    state.particles = [];
    state.bladeParticles = [];
    state.slashLines = [];
    state.floatingTexts = [];
    state.inkSplats = [];
    state.lightningBolts = [];
    state.trail = [];
    state.mistakes = [];
    state.mistakeKeys.clear();
    state.trauma = 0;
    state.hitStopTimer = 0;
    state.zoomPunch = 0;

    radicalSwitchOverlay.classList.add('hidden');
    if (state.mode === 'typo') {
      setMissionBanner('斩错字', '只切错别字', '#df432d');
    } else if (state.mode === 'idiom') {
      nextIdiomMission(false);
    } else if (state.mode === 'radical') {
      switchRadicalWithCountdown(true);
    } else if (state.mode === 'meaning') {
      nextMeaningMission(false);
    }

    hudTimer.textContent = '60';
    hudTimer.classList.remove('urgent');
    [chipSprint, chipSpeed, chipFever, chipFrost, chipMagnet, chipTwin].forEach((c) => c && c.classList.remove('active'));
    if (chipSpeed) {
      chipSpeed.textContent = '🚀 1.0x';
      chipSpeed.classList.add('active');
    }
    renderHearts();
    updateScoreUI(false);

    startOverlay.classList.add('hidden');
    shopOverlay.classList.add('hidden');
    reviewOverlay.classList.add('hidden');
    pauseOverlay.classList.add('hidden');
    resultOverlay.classList.add('hidden');
    hud.classList.remove('hidden');
  }

  function pauseGame() {
    if (state.phase !== 'playing') return;
    window.dojoAudio.playClick();
    state.phase = 'paused';
    pauseOverlay.classList.remove('hidden');
  }

  function resumeGame() {
    if (state.phase !== 'paused') return;
    window.dojoAudio.playClick();
    state.phase = 'playing';
    pauseOverlay.classList.add('hidden');
    state.lastFrame = performance.now();
  }

  function backToMenu() {
    window.dojoAudio.playClick();
    state.phase = 'menu';
    hud.classList.add('hidden');
    radicalSwitchOverlay.classList.add('hidden');
    pauseOverlay.classList.add('hidden');
    resultOverlay.classList.add('hidden');
    startOverlay.classList.remove('hidden');
    syncWalletUI();
    updateBestLabel();
  }

  function getDojoRank(score) {
    if (score >= 650) return '👑 汉字剑圣';
    if (score >= 450) return '🔥 墨韵宗师';
    if (score >= 280) return '⚔️ 飞花刀客';
    if (score >= 130) return '🎋 青竹剑客';
    return '🌱 见习小刀';
  }

  function endGame() {
    if (state.phase === 'result') return;
    state.phase = 'result';
    hud.classList.add('hidden');
    radicalSwitchOverlay.classList.add('hidden');

    // 结算金币：严格封顶单局最多 10 枚金币
    const totalAttempts = state.hits + state.wrongSlices;
    const acc = totalAttempts > 0 ? Math.round((state.hits / totalAttempts) * 100) : 100;
    const scoreCoins = Math.floor(state.score / 180);
    const accBonus = state.hits >= 6 && acc >= 90 ? 1 : 0;
    const rawEarned = state.hits > 0 ? Math.max(1, state.roundCoins + scoreCoins + accBonus) : 0;
    const totalEarned = Math.min(MAX_ROUND_COINS, rawEarned);

    window.dojoShop.addCoins(totalEarned);
    syncWalletUI();

    const isNewBest = saveBestScore(state.mode, state.grade, state.score);
    if (window.yuboCloud && window.yuboCloud.isAllowed()) {
      window.yuboCloud.recordGameFinished();
    }
    window.dojoAudio.playFinish(isNewBest);

    resultRank.textContent = getDojoRank(state.score);
    resultScore.textContent = `${state.score} 分`;
    resultCoins.innerHTML = `<img src="assets/sprites/coin.png" alt="金币" class="mini-icon" /> +${totalEarned} 金币`;
    resultNewBest.textContent = isNewBest && state.score > 0
      ? '✨ 新纪录！'
      : `最高 ${getBestScore(state.mode, state.grade)} 分`;

    statHits.textContent = String(state.hits);
    statCombo.textContent = String(state.maxCombo);
    statAccuracy.textContent = `${acc}%`;
    statMulti.textContent = String(state.multiSlashCount);

    reviewList.innerHTML = '';
    if (state.mistakes.length === 0) {
      reviewList.innerHTML = '<li class="review-empty">🎉 本局零失误！</li>';
    } else {
      state.mistakes.slice(0, 12).forEach((m) => {
        const li = document.createElement('li');
        li.className = 'review-item';
        li.innerHTML = `<span class="review-word">${m.label}</span><span class="review-tip">${m.tip}</span>`;
        reviewList.appendChild(li);
      });
    }

    resultOverlay.classList.remove('hidden');
  }

  // ===== 商城 UI 渲染 =====
  function openShop(returnTo = 'menu') {
    if (window.yuboCloud && !window.yuboCloud.isAllowed()) return;
    window.dojoAudio.playClick();
    state.shopReturnTo = returnTo;
    state.previewBladeId = window.dojoShop.getEquippedBlade().id;
    syncWalletUI();
    renderShopGrid();
    shopOverlay.classList.remove('hidden');
  }

  function closeShop() {
    window.dojoAudio.playClick();
    if (bladeDemo) bladeDemo.stop();
    shopOverlay.classList.add('hidden');
    syncWalletUI();
  }

  function renderShopGrid() {
    shopGrid.innerHTML = '';
    const coins = window.dojoShop.getCoins();
    shopCoins.textContent = String(coins);

    if (state.shopTab === 'blades') {
      bladeDemoWrap.classList.remove('hidden');
      const curPreview = window.DOJO_CATALOG.BLADES.find((x) => x.id === state.previewBladeId) || window.dojoShop.getEquippedBlade();
      bladeDemoName.textContent = curPreview.name;
      if (bladeDemo) {
        bladeDemo.setBlade(curPreview.id);
        bladeDemo.start();
      }

      const unlocked = window.dojoShop.data.unlockedBlades;
      const equipped = window.dojoShop.data.equippedBlade;
      window.DOJO_CATALOG.BLADES.forEach((b) => {
        const isOwned = unlocked.includes(b.id);
        const isEq = equipped === b.id;
        const isPrev = curPreview.id === b.id;
        const fxCfg = window.DojoBladeFX ? window.DojoBladeFX.getConfig(b.id) : null;
        const card = document.createElement('div');
        card.className = 'shop-item' + (isEq ? ' equipped' : '') + (isPrev ? ' previewing' : '');
        const barBg = b.outer === 'rainbow'
          ? 'linear-gradient(90deg,#ef4444,#f59e0b,#10b981,#3b82f6,#a855f7)'
          : `linear-gradient(90deg, transparent 0%, ${b.outer} 32%, ${b.inner} 78%, #ffffff 100%)`;
        const fxIcon = fxCfg ? `<img src="assets/fx/${fxCfg.sprite}.png" alt="" style="width:30px;height:30px;object-fit:contain;position:absolute;right:8px;" />` : '';
        card.innerHTML = `
          <div class="blade-swatch" style="cursor:pointer;">
            <div class="blade-slash-bar" style="background:${barBg};box-shadow:0 0 12px ${b.spark};clip-path:polygon(0 58%, 78% 12%, 100% 48%, 76% 88%);"></div>
            ${fxIcon}
          </div>
          <div class="shop-item-name">${b.name}</div>
          <button class="shop-action-btn ${isEq ? 'maxed' : ''}">
            ${isEq ? '已装备' : isOwned ? '装备' : `<img src="assets/sprites/coin.png" class="mini-icon"/> ${b.price}`}
          </button>
        `;
        // 点击卡片直接实时在上方演示台挥刀预览！
        card.querySelector('.blade-swatch').addEventListener('click', () => {
          window.dojoAudio.playWhoosh(1.2);
          state.previewBladeId = b.id;
          bladeDemoName.textContent = b.name;
          if (bladeDemo) bladeDemo.setBlade(b.id);
          document.querySelectorAll('#shopGrid .shop-item').forEach((el) => el.classList.remove('previewing'));
          card.classList.add('previewing');
        });
        card.querySelector('button').addEventListener('click', () => {
          state.previewBladeId = b.id;
          const res = window.dojoShop.buyOrEquipBlade(b.id);
          if (res.ok) {
            res.action === 'buy' ? window.dojoAudio.playBuy() : window.dojoAudio.playClick();
            renderShopGrid();
            syncWalletUI();
          } else {
            window.dojoAudio.playSliceWrong();
            // 买不起也可以立刻在上方预览它的炫酷刀光
            bladeDemoName.textContent = b.name;
            if (bladeDemo) bladeDemo.setBlade(b.id);
          }
        });
        shopGrid.appendChild(card);
      });
    } else if (state.shopTab === 'props') {
      bladeDemoWrap.classList.add('hidden');
      if (bladeDemo) bladeDemo.stop();
      window.DOJO_CATALOG.PROPS.forEach((p) => {
        const lv = window.dojoShop.getPropLevel(p.id);
        const isMax = lv >= 3;
        const nextCost = isMax ? 0 : p.costs[lv];
        const stars = '★'.repeat(lv) + '☆'.repeat(3 - lv);
        const desc = lv === 0 ? p.effectByLv[0] : p.effectByLv[lv - 1];
        const card = document.createElement('div');
        card.className = 'shop-item' + (lv > 0 ? ' equipped' : '');
        card.innerHTML = `
          <img src="assets/sprites/${p.sprite}.png" alt="${p.name}" class="prop-thumb" />
          <div class="shop-item-name">${p.name}</div>
          <div class="lv-stars">${stars}</div>
          <div class="shop-item-sub">${desc}</div>
          <button class="shop-action-btn ${isMax ? 'maxed' : ''}">
            ${isMax ? 'Lv.3 满级' : `${lv === 0 ? '解锁' : `升Lv.${lv + 1}`} <img src="assets/sprites/coin.png" class="mini-icon"/>${nextCost}`}
          </button>
        `;
        card.querySelector('button').addEventListener('click', () => {
          if (isMax) return;
          const res = window.dojoShop.upgradeProp(p.id);
          if (res.ok) {
            window.dojoAudio.playBuy();
            renderShopGrid();
            syncWalletUI();
          } else {
            window.dojoAudio.playSliceWrong();
          }
        });
        shopGrid.appendChild(card);
      });
    } else if (state.shopTab === 'bgs') {
      bladeDemoWrap.classList.add('hidden');
      if (bladeDemo) bladeDemo.stop();
      const unlocked = window.dojoShop.data.unlockedBgs;
      const equipped = window.dojoShop.data.equippedBg;
      window.DOJO_CATALOG.BACKGROUNDS.forEach((bg) => {
        const isOwned = unlocked.includes(bg.id);
        const isEq = equipped === bg.id;
        const card = document.createElement('div');
        card.className = 'shop-item' + (isEq ? ' equipped' : '');
        card.innerHTML = `
          <img src="${bg.src}" alt="${bg.name}" class="bg-thumb" />
          <div class="shop-item-name">${bg.name}</div>
          <button class="shop-action-btn ${isEq ? 'maxed' : ''}">
            ${isEq ? '使用中' : isOwned ? '更换' : `<img src="assets/sprites/coin.png" class="mini-icon"/> ${bg.price}`}
          </button>
        `;
        card.querySelector('button').addEventListener('click', () => {
          const res = window.dojoShop.buyOrEquipBg(bg.id);
          if (res.ok) {
            res.action === 'buy' ? window.dojoAudio.playBuy() : window.dojoAudio.playClick();
            window.dojoAssets.setBackground(bg.src);
            renderShopGrid();
            syncWalletUI();
          } else {
            window.dojoAudio.playSliceWrong();
          }
        });
        shopGrid.appendChild(card);
      });
    }
  }

  // ===== 艾宾浩斯复习弹窗 =====
  function openReviewModal() {
    if (window.yuboCloud && !window.yuboCloud.isAllowed()) return;
    window.dojoAudio.playClick();
    const stats = window.ebbinghaus.getStats();
    ebDue.textContent = String(stats.due);
    ebLearning.textContent = String(stats.learning);
    ebMastered.textContent = String(stats.mastered);

    const rows = window.ebbinghaus.getAllSorted(50);
    ebList.innerHTML = '';
    if (rows.length === 0) {
      ebList.innerHTML = '<li class="review-empty">完成首局答题后自动生成遗忘曲线</li>';
    } else {
      rows.forEach((r) => {
        const isDue = r.nextReview <= Date.now();
        const li = document.createElement('li');
        li.className = 'review-item';
        li.innerHTML = `
          <span class="review-word">${r.display}</span>
          <span class="eb-stage ${isDue ? 'due' : ''}">${window.ebbinghaus.getStageLabel(r.stage)} · ${window.ebbinghaus.formatCountdown(r.nextReview)}</span>
        `;
        ebList.appendChild(li);
      });
    }
    reviewOverlay.classList.remove('hidden');
  }

  function closeReviewModal() {
    window.dojoAudio.playClick();
    reviewOverlay.classList.add('hidden');
  }

  // ===== 主循环 Update =====
  function update(realDt) {
    if (state.trauma > 0) {
      state.trauma = Math.max(0, state.trauma - 1.75 * realDt);
      state.shakeTime += realDt * 34;
    }
    if (state.zoomPunch > 0) state.zoomPunch = Math.max(0, state.zoomPunch - 0.35 * realDt);
    if (state.flashAlpha > 0) state.flashAlpha = Math.max(0, state.flashAlpha - 1.8 * realDt);

    state.motes.forEach((m) => {
      m.phase += realDt * 1.4;
      m.x += (m.vx + Math.sin(m.phase) * 8) * realDt;
      m.y += m.vy * realDt;
      if (m.y < -10) { m.y = state.height + 10; m.x = Math.random() * state.width; }
      if (m.x < -10) m.x = state.width + 10;
      if (m.x > state.width + 10) m.x = -10;
    });

    if (state.phase !== 'playing') return;

    // 部首切换 3 秒倒数期间：暂停出水果、暂停本局倒计时，仅播倒数与残留粒子
    if (state.switchCountdown > 0) {
      state.switchCountdown -= realDt;
      const curInt = Math.ceil(state.switchCountdown);
      if (curInt > 0 && curInt !== state.lastCountdownInt) {
        state.lastCountdownInt = curInt;
        radicalSwitchNum.textContent = String(curInt);
        radicalSwitchNum.style.animation = 'none';
        void radicalSwitchNum.offsetWidth;
        radicalSwitchNum.style.animation = '';
        window.dojoAudio.playCountdown(false);
      }
      if (state.switchCountdown <= 0) {
        state.switchCountdown = 0;
        radicalSwitchOverlay.classList.add('hidden');
        window.dojoAudio.playCountdown(true);
        state.waveTimer = 0.25;
      }
      // 继续淡出粒子与刀光
      for (let i = state.particles.length - 1; i >= 0; i--) {
        const p = state.particles[i];
        p.x += p.vx * realDt; p.y += p.vy * realDt; p.vy += p.g * realDt;
        p.life -= realDt; p.alpha = Math.max(0, p.life / p.maxLife);
        if (p.life <= 0) state.particles.splice(i, 1);
      }
      for (let i = state.trail.length - 1; i >= 0; i--) {
        state.trail[i].life -= realDt;
        if (state.trail[i].life <= 0) state.trail.splice(i, 1);
      }
      return;
    }

    // 每经过 5 秒速度加快 0.2 倍，最后 20 秒进入冲刺期
    state.elapsed += realDt;
    const speedStep = Math.floor(state.elapsed / 5);
    state.speedMult = Number((1.0 + speedStep * 0.2).toFixed(1));
    if (speedStep !== state.lastSpeedStep) {
      state.lastSpeedStep = speedStep;
      if (chipSpeed) {
        chipSpeed.textContent = `🚀 ${state.speedMult.toFixed(1)}x`;
        chipSpeed.classList.add('active');
      }
    }

    let simScale = 1.0;
    if (state.hitStopTimer > 0) {
      state.hitStopTimer -= realDt;
      simScale = 0.08;
    }
    const frostScale = state.frostTimer > 0 ? 0.44 : 1.0;
    const dt = realDt * simScale;
    const wdt = dt * state.speedMult * frostScale;

    state.timeLeft = Math.max(0, state.timeLeft - realDt);
    // 最后 20 秒冲刺期激活
    if (state.timeLeft <= 20 && state.timeLeft > 0) {
      if (!state.sprintTriggered) {
        state.sprintTriggered = true;
        window.dojoAudio.playFever();
        triggerFlash('#ff9f1c', 0.24);
        addTrauma(0.35);
        spawnFloatingText(state.width / 2, state.height * 0.42, '⚡ 最后20秒 · 冲刺期！', '#e11d48', 36, '得分 1.5倍 · 极速连斩');
      }
      if (chipSprint) chipSprint.classList.add('active');
    } else if (chipSprint) {
      chipSprint.classList.remove('active');
    }

    const sec = Math.ceil(state.timeLeft);
    if (sec !== state.lastIntSecond) {
      state.lastIntSecond = sec;
      hudTimer.textContent = String(sec);
      if (sec <= 10 && sec > 0) {
        hudTimer.classList.add('urgent');
        window.dojoAudio.playTick(sec <= 5);
      }
    }
    if (state.timeLeft <= 0) { endGame(); return; }

    // 更新状态条
    const syncChip = (key, el, label) => {
      if (state[key] > 0) {
        state[key] = Math.max(0, state[key] - realDt);
        el.classList.add('active');
        el.textContent = `${label} ${Math.ceil(state[key])}s`;
      } else {
        el.classList.remove('active');
      }
    };
    syncChip('feverTimer', chipFever, '🔥 双倍');
    syncChip('frostTimer', chipFrost, '❄️ 慢镜');
    syncChip('magnetTimer', chipMagnet, '🧲 吸金');
    syncChip('twinTimer', chipTwin, '⚔️ 双刃');

    state.specialCooldown -= realDt;

    // 一刀多斩结算
    if (state.strokeTimer > 0) {
      state.strokeTimer -= realDt;
      if (state.strokeTimer <= 0) {
        if (state.strokeHits >= 2 && state.strokeLastPos) {
          const twinExtra = state.twinTimer > 0 && window.dojoShop.getPropLevel('twin') >= 3 ? 15 : 0;
          const bonus = (state.strokeHits >= 3 ? 35 : 15) + twinExtra;
          state.score += bonus;
          if (state.strokeHits >= 3 && state.roundCoins < MAX_ROUND_COINS) {
            state.roundCoins = Math.min(MAX_ROUND_COINS, state.roundCoins + 1);
          }
          state.multiSlashCount++;
          updateScoreUI(true);
          window.dojoAudio.playMultiSlash(state.strokeHits);
          triggerHitStop(0.05);
          state.zoomPunch = 0.04;
          addTrauma(0.42);
          spawnFloatingText(
            state.strokeLastPos.x,
            state.strokeLastPos.y - 44,
            state.strokeHits >= 3 ? `⚡ ${state.strokeHits}连斩 +${bonus}` : `⚡ 双连斩 +${bonus}`,
            '#d97706',
            30
          );
        }
        state.strokeHits = 0;
      }
    }

    // 严格逐批出果：只有当前场上这一批全部掉出/切完后，才倒数极短间隔抛下一批
    if (state.targets.length === 0) {
      state.waveTimer -= dt;
      if (state.waveTimer <= 0) spawnWave();
    }

    for (let i = state.targets.length - 1; i >= 0; i--) {
      const t = state.targets[i];
      if (t.sliced) { state.targets.splice(i, 1); continue; }
      t.x += t.vx * wdt;
      t.y += t.vy * wdt;
      t.vy += t.g * wdt;
      t.rot += t.vRot * wdt;

      if (t.kind === 'bomb' && Math.random() < 0.45) {
        state.particles.push({
          x: t.x + Math.sin(t.rot) * (t.r * 0.8),
          y: t.y - Math.cos(t.rot) * (t.r * 0.8),
          vx: rand(-55, 55), vy: rand(-95, -20), g: 220,
          r: rand(2.2, 4.5),
          color: Math.random() < 0.5 ? '#ff9f1c' : '#ffe066',
          alpha: 1, life: 0.25, maxLife: 0.25
        });
      }

      if (t.vy > 0 && t.y > state.height + t.r + 45) {
        if (t.kind === 'word' && t.isTarget && state.mode === 'typo') {
          addMistake(`漏切：${t.text}`, t.tip || t.correctLabel);
          if (t.ebMeta) window.ebbinghaus.record(t.ebMeta, false);
          state.combo = 0;
          updateScoreUI(false);
        }
        state.targets.splice(i, 1);
      }
    }

    for (let i = state.halves.length - 1; i >= 0; i--) {
      const h = state.halves[i];
      h.x += h.vx * dt; h.y += h.vy * dt; h.vy += h.g * dt;
      h.rot += h.vRot * dt; h.alpha -= 0.72 * dt;
      if (h.alpha <= 0 || h.y > state.height + 140) state.halves.splice(i, 1);
    }

    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.g * dt;
      p.life -= dt; p.alpha = Math.max(0, p.life / p.maxLife);
      if (p.life <= 0) state.particles.splice(i, 1);
    }

    for (let i = state.slashLines.length - 1; i >= 0; i--) {
      state.slashLines[i].life -= realDt;
      if (state.slashLines[i].life <= 0) state.slashLines.splice(i, 1);
    }

    for (let i = state.lightningBolts.length - 1; i >= 0; i--) {
      state.lightningBolts[i].life -= realDt;
      if (state.lightningBolts[i].life <= 0) state.lightningBolts.splice(i, 1);
    }

    for (let i = state.floatingTexts.length - 1; i >= 0; i--) {
      const f = state.floatingTexts[i];
      f.y += f.vy * realDt; f.vy *= 0.94; f.life -= realDt;
      if (f.life <= 0) state.floatingTexts.splice(i, 1);
    }

    for (let i = state.inkSplats.length - 1; i >= 0; i--) {
      state.inkSplats[i].alpha -= 0.28 * realDt;
      if (state.inkSplats[i].alpha <= 0) state.inkSplats.splice(i, 1);
    }

    for (let i = state.trail.length - 1; i >= 0; i--) {
      state.trail[i].life -= realDt;
      if (state.trail[i].life <= 0) state.trail.splice(i, 1);
    }
  }

  // ===== 渲染 =====
  function drawBackground() {
    const bg = window.dojoAssets.get('bg');
    if (bg) {
      const scale = Math.max(state.width / bg.naturalWidth, state.height / bg.naturalHeight);
      const w = bg.naturalWidth * scale;
      const h = bg.naturalHeight * scale;
      ctx.drawImage(bg, (state.width - w) / 2, (state.height - h) / 2, w, h);
    } else {
      ctx.fillStyle = '#d4a36a';
      ctx.fillRect(0, 0, state.width, state.height);
    }

    const vig = ctx.createRadialGradient(
      state.width / 2, state.height / 2, state.height * 0.25,
      state.width / 2, state.height / 2, Math.max(state.width, state.height) * 0.72
    );
    vig.addColorStop(0, 'rgba(255, 248, 232, 0.03)');
    vig.addColorStop(1, 'rgba(46, 22, 8, 0.28)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, state.width, state.height);

    ctx.save();
    state.motes.forEach((m) => {
      ctx.globalAlpha = m.alpha;
      ctx.fillStyle = state.frostTimer > 0 ? '#e0f7ff' : '#fff6d6';
      ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2); ctx.fill();
    });
    ctx.restore();

    if (state.timeLeft <= 20 && state.phase === 'playing') {
      const pulse = 0.16 + 0.09 * Math.sin(performance.now() * 0.014);
      const sg = ctx.createRadialGradient(state.width / 2, state.height / 2, state.height * 0.36, state.width / 2, state.height / 2, Math.max(state.width, state.height) * 0.72);
      sg.addColorStop(0, 'rgba(225, 29, 72, 0)');
      sg.addColorStop(1, `rgba(225, 29, 72, ${pulse})`);
      ctx.fillStyle = sg; ctx.fillRect(0, 0, state.width, state.height);
    }
    if (state.feverTimer > 0) {
      const pulse = 0.2 + 0.1 * Math.sin(performance.now() * 0.012);
      const fg = ctx.createRadialGradient(state.width / 2, state.height / 2, state.height * 0.34, state.width / 2, state.height / 2, Math.max(state.width, state.height) * 0.7);
      fg.addColorStop(0, 'rgba(255, 200, 60, 0)');
      fg.addColorStop(1, `rgba(255, 145, 20, ${pulse})`);
      ctx.fillStyle = fg; ctx.fillRect(0, 0, state.width, state.height);
    }
    if (state.frostTimer > 0) {
      const fg = ctx.createRadialGradient(state.width / 2, state.height / 2, state.height * 0.32, state.width / 2, state.height / 2, Math.max(state.width, state.height) * 0.72);
      fg.addColorStop(0, 'rgba(130, 225, 255, 0)');
      fg.addColorStop(1, 'rgba(40, 175, 235, 0.32)');
      ctx.fillStyle = fg; ctx.fillRect(0, 0, state.width, state.height);
    }
  }

  function drawVesselSprite(key, r) {
    const img = window.dojoAssets.get(key);
    if (img) {
      const size = r * 2.22;
      ctx.drawImage(img, -size / 2, -size / 2, size, size);
      return;
    }
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = key === 'bomb' ? '#242020' : '#ffe5d9';
    ctx.fill();
  }

  function drawHanziOnOrb(text, r, color) {
    if (!text) return;
    const len = text.length;
    const fontSize = len === 1 ? Math.round(r * 0.88) : len === 2 ? Math.round(r * 0.62) : len === 3 ? Math.round(r * 0.46) : Math.round(r * 0.38);
    ctx.save();
    ctx.fillStyle = 'rgba(255, 252, 244, 0.78)';
    ctx.beginPath(); ctx.ellipse(0, 4, r * 0.74, r * 0.48, 0, 0, Math.PI * 2); ctx.fill();
    ctx.font = `900 ${fontSize}px "STKaiti", "KaiTi", "Noto Serif SC", "Microsoft YaHei", serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(4, fontSize * 0.14);
    ctx.strokeStyle = 'rgba(255, 252, 244, 0.96)';
    ctx.lineJoin = 'round';
    ctx.strokeText(text, 0, 5);
    ctx.fillStyle = color || '#2a150b';
    ctx.fillText(text, 0, 5);
    ctx.restore();
  }

  function drawTargets() {
    const now = performance.now();
    for (let i = 0; i < state.targets.length; i++) {
      const t = state.targets[i];
      ctx.save();
      ctx.translate(t.x, t.y);

      if (t.kind === 'bomb') {
        const pulse = 1 + 0.08 * Math.sin(now * 0.02);
        ctx.save();
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.78)';
        ctx.lineWidth = 4; ctx.setLineDash([8, 6]);
        ctx.beginPath(); ctx.arc(0, 0, t.r * 1.15 * pulse, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      } else if (t.kind !== 'word') {
        const pulse = 1 + 0.1 * Math.sin(now * 0.015);
        ctx.save();
        ctx.fillStyle = 'rgba(255, 224, 102, 0.30)';
        ctx.beginPath(); ctx.arc(0, 0, t.r * 1.24 * pulse, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }

      ctx.save();
      ctx.shadowColor = 'rgba(42, 18, 6, 0.28)';
      ctx.shadowBlur = 14; ctx.shadowOffsetY = 8;
      ctx.rotate(t.rot);
      drawVesselSprite(t.kind === 'word' ? t.vessel.key : t.kind, t.r);
      ctx.restore();

      if (t.kind === 'word') {
        ctx.rotate(t.rot * 0.26);
        drawHanziOnOrb(t.text, t.r, t.vessel.textColor);
      }
      ctx.restore();
    }
  }

  function drawHalves() {
    for (let i = 0; i < state.halves.length; i++) {
      const h = state.halves[i];
      ctx.save();
      ctx.globalAlpha = Math.max(0, h.alpha);
      ctx.translate(h.x, h.y);
      ctx.rotate(h.rot);
      ctx.save();
      ctx.rotate(h.cutAngle);
      ctx.beginPath();
      if (h.side < 0) ctx.rect(-h.r * 1.6, -h.r * 1.6, h.r * 3.2, h.r * 1.6);
      else ctx.rect(-h.r * 1.6, 0, h.r * 3.2, h.r * 1.6);
      ctx.clip();
      ctx.rotate(-h.cutAngle);
      drawVesselSprite(h.vesselKey, h.r);
      drawHanziOnOrb(h.text, h.r, h.textColor);
      ctx.restore();
      ctx.restore();
    }
  }

  function drawParticlesAndEffects() {
    state.inkSplats.forEach((sp) => {
      ctx.save(); ctx.globalAlpha = Math.max(0, sp.alpha); ctx.fillStyle = '#1b1615';
      ctx.beginPath(); ctx.arc(sp.x, sp.y, sp.r * 0.65, 0, Math.PI * 2); ctx.fill();
      sp.blobs.forEach((b) => { ctx.beginPath(); ctx.arc(sp.x + b.dx, sp.y + b.dy, b.r, 0, Math.PI * 2); ctx.fill(); });
      ctx.restore();
    });

    state.lightningBolts.forEach((b) => {
      ctx.save();
      ctx.globalAlpha = Math.min(1, b.life / 0.32);
      ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 8; ctx.lineCap = 'round';
      const mx = (b.x1 + b.x2) / 2 + rand(-24, 24);
      const my = (b.y1 + b.y2) / 2 + rand(-24, 24);
      ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(mx, my); ctx.lineTo(b.x2, b.y2); ctx.stroke();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(mx, my); ctx.lineTo(b.x2, b.y2); ctx.stroke();
      ctx.restore();
    });

    for (let i = 0; i < state.particles.length; i++) {
      const p = state.particles[i];
      ctx.save(); ctx.globalAlpha = p.alpha; ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    for (let i = 0; i < state.slashLines.length; i++) {
      const s = state.slashLines[i];
      const frac = s.life / s.maxLife;
      ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.angle); ctx.globalAlpha = frac; ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.moveTo(-s.len / 2, 0); ctx.quadraticCurveTo(0, -10 * frac, s.len / 2, 0);
      ctx.quadraticCurveTo(0, 10 * frac, -s.len / 2, 0); ctx.fill();
      ctx.restore();
    }
  }

  function drawBladeTrail(realDt) {
    if (window.DojoBladeFX) {
      window.DojoBladeFX.updateAndDrawBladeParticles(ctx, state.bladeParticles, realDt || 0.016);
    }
    if (state.trail.length < 2) return;
    const blade = window.dojoShop.getEquippedBlade();
    const activeId = state.feverTimer > 0 ? 'flame' : blade.id;
    const wMul = state.magnetTimer > 0 ? 1.32 : 1.05;

    if (window.DojoBladeFX) {
      window.DojoBladeFX.drawKatanaBlade(ctx, state.trail, activeId, { widthMul: wMul });
      if (state.twinTimer > 0) {
        window.DojoBladeFX.drawKatanaBlade(ctx, state.trail, 'thunder', { widthMul: 0.7, offsetY: -36 });
        window.DojoBladeFX.drawKatanaBlade(ctx, state.trail, 'thunder', { widthMul: 0.7, offsetY: 36 });
      }
    }
  }

  function drawFloatingTexts() {
    for (let i = 0; i < state.floatingTexts.length; i++) {
      const f = state.floatingTexts[i];
      ctx.save();
      ctx.globalAlpha = Math.min(1, (f.life / f.maxLife) * 1.4);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = `900 ${f.size}px "STKaiti", "KaiTi", "Microsoft YaHei", serif`;
      ctx.lineWidth = 6; ctx.strokeStyle = '#fffaf0'; ctx.lineJoin = 'round';
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y);
      if (f.subText) {
        ctx.font = `800 16px "PingFang SC", "Microsoft YaHei", sans-serif`;
        ctx.lineWidth = 4; ctx.strokeStyle = '#fffaf0';
        ctx.strokeText(f.subText, f.x, f.y + 26);
        ctx.fillStyle = '#4f2c16'; ctx.fillText(f.subText, f.x, f.y + 26);
      }
      ctx.restore();
    }
  }

  function render() {
    ctx.clearRect(0, 0, state.width, state.height);
    ctx.save();
    if (state.trauma > 0 || state.zoomPunch > 0) {
      const shake = state.trauma * state.trauma;
      const ox = 15 * shake * Math.sin(state.shakeTime * 1.7);
      const oy = 11 * shake * Math.sin(state.shakeTime * 2.3);
      ctx.translate(state.width / 2 + ox, state.height / 2 + oy);
      ctx.scale(1 + state.zoomPunch, 1 + state.zoomPunch);
      ctx.translate(-state.width / 2, -state.height / 2);
    }

    drawBackground();
    drawHalves();
    drawTargets();
    drawParticlesAndEffects();
    drawBladeTrail(state.lastRealDt);
    drawFloatingTexts();

    if (state.flashAlpha > 0.01) {
      ctx.fillStyle = state.flashColor;
      ctx.globalAlpha = state.flashAlpha;
      ctx.fillRect(0, 0, state.width, state.height);
    }
    ctx.restore();
  }

  function loop(now) {
    const realDt = Math.min(0.05, Math.max(0.001, (now - state.lastFrame) / 1000));
    state.lastFrame = now;
    state.lastRealDt = realDt;
    update(realDt);
    render();
    requestAnimationFrame(loop);
  }

  // ===== UI 事件绑定 =====
  document.querySelectorAll('#modeGrid .art-mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      window.dojoAudio.playClick();
      document.querySelectorAll('#modeGrid .art-mode-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.mode = btn.dataset.mode;
      updateBestLabel();
    });
  });

  document.querySelectorAll('#gradeRow .art-wood-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      window.dojoAudio.playClick();
      document.querySelectorAll('#gradeRow .art-wood-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.grade = btn.dataset.grade;
      updateBestLabel();
    });
  });

  document.querySelectorAll('#shopTabs .art-wood-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      window.dojoAudio.playClick();
      document.querySelectorAll('#shopTabs .art-wood-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.shopTab = btn.dataset.tab;
      renderShopGrid();
    });
  });

  const btnQuickBlade = document.getElementById('btnQuickBlade');
  if (btnQuickBlade) {
    btnQuickBlade.addEventListener('click', () => {
      state.shopTab = 'blades';
      document.querySelectorAll('#shopTabs .art-wood-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === 'blades'));
      openShop('menu');
    });
  }
  const btnQuickBg = document.getElementById('btnQuickBg');
  if (btnQuickBg) {
    btnQuickBg.addEventListener('click', () => {
      state.shopTab = 'bgs';
      document.querySelectorAll('#shopTabs .art-wood-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === 'bgs'));
      openShop('menu');
    });
  }

  const btnMute = document.getElementById('btnMute');
  function syncMuteIcon() { btnMute.textContent = window.dojoAudio.muted ? '🔇' : '🔊'; }
  syncMuteIcon();
  btnMute.addEventListener('click', () => {
    window.dojoAudio.setMuted(!window.dojoAudio.muted);
    syncMuteIcon();
    if (!window.dojoAudio.muted) window.dojoAudio.playClick();
  });

  document.getElementById('btnStart').addEventListener('click', () => startGame(false));
  document.getElementById('btnPause').addEventListener('click', pauseGame);
  document.getElementById('btnResume').addEventListener('click', resumeGame);
  document.getElementById('btnQuit').addEventListener('click', backToMenu);
  document.getElementById('btnReplay').addEventListener('click', () => startGame(false));
  document.getElementById('btnBackHome').addEventListener('click', backToMenu);
  document.getElementById('btnOpenShop').addEventListener('click', () => openShop('menu'));
  document.getElementById('btnResultShop').addEventListener('click', () => openShop('result'));
  document.getElementById('btnCloseShop').addEventListener('click', closeShop);
  document.getElementById('btnOpenReview').addEventListener('click', openReviewModal);
  document.getElementById('btnCloseReview').addEventListener('click', closeReviewModal);
  document.getElementById('btnStartReviewRound').addEventListener('click', () => {
    // 若有待复习题，自动切到待复习题所属模式与年级
    const due = window.ebbinghaus.getDueItems();
    if (due.length > 0) {
      state.mode = due[0].mode || state.mode;
      state.grade = due[0].grade || state.grade;
      document.querySelectorAll('#modeGrid .art-mode-btn').forEach((b) => b.classList.toggle('active', b.dataset.mode === state.mode));
      document.querySelectorAll('#gradeRow .art-wood-btn').forEach((b) => b.classList.toggle('active', b.dataset.grade === state.grade));
    }
    startGame(true);
  });

  window.addEventListener('resize', () => { resize(); initAmbientMotes(); });
  window.addEventListener('orientationchange', () => {
    setTimeout(() => { resize(); initAmbientMotes(); }, 120);
  });

  // ===== 初始化 =====
  resize();
  initAmbientMotes();
  if (window.yuboCloud) {
    const recGrade = window.yuboCloud.getRecommendedGrade();
    if (recGrade) {
      state.grade = recGrade;
      document.querySelectorAll('#gradeRow .art-wood-btn').forEach((b) => {
        b.classList.toggle('active', b.dataset.grade === recGrade);
      });
    }
    window.yuboCloud.onHydrated(() => {
      syncWalletUI();
      updateBestLabel();
      window.dojoAssets.setBackground(window.dojoShop.getEquippedBg().src);
      if (!shopOverlay.classList.contains('hidden')) renderShopGrid();
    });
    window.yuboCloud.boot();
  }
  syncWalletUI();
  updateBestLabel();
  window.dojoAssets.setBackground(window.dojoShop.getEquippedBg().src);
  window.dojoAssets.loadAll();
  requestAnimationFrame(loop);
})();
