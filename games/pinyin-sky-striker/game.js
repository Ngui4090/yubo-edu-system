/* ================================================================
 * 星际拼音战机 · 60fps Vertical Mecha Shoot-'Em-Up Engine
 * Features: 5-Tier Dreamina Evolution, Zero-shadowBlur Arcade VFX,
 * 3-Pick-1 Roguelite Upgrades + Lv.3 Super Evolutions, Anti-Misfire
 * Chinese Pinyin Shield-Breaker Elites & Bosses, Yubo SSO + Supabase.
 * ================================================================ */
(() => {
  'use strict';

  const W = 540, H = 960;
  const SB_URL = 'https://miqqybmwkoojbqqdpzdv.supabase.co';
  const SB_KEY = 'sb_publishable_kep5-CAChp2ifjLnzy12Lg_xIAeD7cq';
  const SB_TABLE = 'pinyin_sky_striker_records';
  const LOCAL_PROFILE_KEY = 'yubo_pinyin_sky_profile_v1';
  const LOCAL_LB_KEY = 'yubo_pinyin_sky_lb_v1';

  const PINYIN_FONT = '"Comic Sans MS", "Quicksand", "Century Gothic", "PingFang SC", "Microsoft YaHei", sans-serif';
  const UI_FONT = '"Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';

  // ---- Yubo SSO & Profile ----
  const params = new URLSearchParams(window.location.search);
  const yuboStudent = (params.get('yubo_student') || '').trim();
  const yuboGradeRaw = (params.get('yubo_grade') || '').trim().toUpperCase();

  let profile = loadLocalProfile();
  function loadLocalProfile() {
    try {
      const saved = JSON.parse(localStorage.getItem(LOCAL_PROFILE_KEY) || '{}');
      return {
        name: saved.name || '',
        starCores: Number(saved.starCores) || 0,
        unlockedShips: Array.isArray(saved.unlockedShips) && saved.unlockedShips.length
          ? Array.from(new Set(['sky_striker', 'crimson_nova', 'prism_beam', ...saved.unlockedShips]))
          : ['sky_striker', 'crimson_nova', 'prism_beam'],
        selectedShip: saved.selectedShip || 'sky_striker',
        bestScore: Number(saved.bestScore) || 0,
        bestSector: Number(saved.bestSector) || 1,
        totalCorrect: Number(saved.totalCorrect) || 0,
        totalAnswered: Number(saved.totalAnswered) || 0,
        plays: Number(saved.plays) || 0,
      };
    } catch {
      return { name: '', starCores: 0, unlockedShips: ['sky_striker', 'crimson_nova', 'prism_beam'], selectedShip: 'sky_striker', bestScore: 0, bestSector: 1, totalCorrect: 0, totalAnswered: 0, plays: 0 };
    }
  }
  function saveLocalProfile() {
    try { localStorage.setItem(LOCAL_PROFILE_KEY, JSON.stringify(profile)); } catch {}
  }

  function getPlayerName() {
    if (yuboStudent) return yuboStudent;
    const inp = document.getElementById('guest-name-input');
    const typed = inp ? inp.value.trim() : '';
    return typed || profile.name || '游客机长';
  }

  let selectedGrade = ['Y1', 'Y2', 'Y3'].includes(yuboGradeRaw) ? yuboGradeRaw : 'Y2';

  // ---- 6 Distinct Fighters, Each With Its Own 3 Exclusive Evolution Paths (No Shared Weapon Soup!) ----
  const SHIPS = [
    {
      id: 'sky_striker', name: '苍穹剑影', short: '光刃', cost: 0,
      showcaseImg: 'assets/hero_t4.webp', tint: '',
      style: 'blade', bloom: 'cyan',
      paths: ['spread', 'wingman', 'saw'],
      pathLabels: '剑阵散射 / 双子剑翼 / 疾风旋刃',
      desc: '高速等离子光刃 · 专属：剑阵 / 剑翼 / 旋刃',
      hp: 4, shield: 1, speed: 535, startUpg: { spread: 1 }
    },
    {
      id: 'crimson_nova', name: '烈焰重炮', short: '爆裂', cost: 0,
      showcaseImg: 'assets/hero_t5.webp', tint: 'hue-rotate(155deg) saturate(1.45)',
      style: 'cannon', bloom: 'orange',
      paths: ['cannon', 'spread', 'shield'],
      pathLabels: '陨星重炮 / 炽焰散爆 / 熔岩重盾',
      desc: '范围爆裂重炮 · 专属：陨星炮 / 焰雨 / 重盾',
      hp: 5, shield: 2, speed: 480, startUpg: { cannon: 1 }
    },
    {
      id: 'prism_beam', name: '极光射线', short: '激光', cost: 0,
      showcaseImg: 'assets/hero_t4.webp', tint: 'hue-rotate(75deg) saturate(1.35)',
      style: 'beam', bloom: 'violet',
      paths: ['laser', 'wingman', 'magnet'],
      pathLabels: '超导极光 / 棱镜僚机 / 聚能磁核',
      desc: '持续贯穿激光柱 · 专属：极光 / 僚机 / 磁核',
      hp: 4, shield: 1, speed: 555, startUpg: { laser: 1 }
    },
    {
      id: 'volt_striker', name: '雷霆电弧', short: '雷暴', cost: 60,
      showcaseImg: 'assets/hero_t5.webp', tint: 'hue-rotate(25deg) saturate(1.3)',
      style: 'volt', bloom: 'gold',
      paths: ['lightning', 'spread', 'shield'],
      pathLabels: '雷暴电网 / 磁暴脉冲 / 静电光环',
      desc: '高频连锁跳电 · 专属：电网 / 脉冲 / 雷盾',
      hp: 4, shield: 2, speed: 545, startUpg: { lightning: 1, spread: 1 }
    },
    {
      id: 'swarm_valkyrie', name: '星翼蜂群', short: '导弹', cost: 100,
      showcaseImg: 'assets/hero_t4.webp', tint: 'hue-rotate(-60deg) saturate(1.4)',
      style: 'swarm', bloom: 'green',
      paths: ['missile', 'wingman', 'cannon'],
      pathLabels: '蜂群微导 / 轰炸僚机 / 集束空袭',
      desc: '追踪导弹蜂群 · 专属：微导 / 僚机 / 集束弹',
      hp: 4, shield: 1, speed: 585, startUpg: { missile: 1 }
    },
    {
      id: 'solar_seraph', name: '天穹光刃', short: '月牙斩', cost: 150,
      showcaseImg: 'assets/hero_t5.webp', tint: 'hue-rotate(-18deg) saturate(1.5) brightness(1.08)',
      style: 'crescent', bloom: 'gold',
      paths: ['spread', 'saw', 'magnet'],
      pathLabels: '日冕月牙斩 / 光轮护体 / 圣光磁核',
      desc: '金色穿透月牙波 · 专属：月牙斩 / 光轮 / 磁核',
      hp: 5, shield: 2, speed: 565, startUpg: { spread: 1, saw: 1 }
    },
  ];

  const TIER_INFO = [
    null,
    { name: '新兵侦察翼', sprite: 'hero_t1', size: 68, dmgMult: 1.0, ribbon: null },
    { name: '突击拦截者', sprite: 'hero_t2', size: 78, dmgMult: 1.18, ribbon: '#38bdf8' },
    { name: '重装星际猎手', sprite: 'hero_t3', size: 88, dmgMult: 1.38, ribbon: '#818cf8' },
    { name: '凌霄光翼机甲', sprite: 'hero_t4', size: 102, dmgMult: 1.62, ribbon: '#22d3ee' },
    { name: '苍穹神皇 · 终极觉醒', sprite: 'hero_t5', size: 118, dmgMult: 1.92, ribbon: '#fbbf24' },
  ];

  // Crisp custom multi-color vector mecha weapon icons (zero cheap system emoji!)
  const WEAPON_SVG = {
    spread: `<svg viewBox="0 0 64 64"><defs><linearGradient id="gsp" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#fff"/><stop offset="50%" stop-color="#38bdf8"/><stop offset="100%" stop-color="#2563eb"/></linearGradient></defs><polygon points="32,6 38,28 32,36 26,28" fill="url(#gsp)"/><polygon points="14,16 24,34 19,40 11,26" fill="#7dd3fc"/><polygon points="50,16 53,26 45,40 40,34" fill="#7dd3fc"/><rect x="24" y="42" width="16" height="14" rx="3" fill="#1e293b" stroke="#38bdf8" stroke-width="2.5"/><circle cx="32" cy="49" r="3.5" fill="#fef08a"/></svg>`,
    laser: `<svg viewBox="0 0 64 64"><rect x="25" y="6" width="14" height="44" rx="5" fill="#22d3ee" opacity="0.45"/><rect x="29" y="6" width="6" height="44" rx="3" fill="#ffffff"/><path d="M18,22 L28,16 L24,30 L42,20 L36,36 L46,32" fill="none" stroke="#f0abfc" stroke-width="2.6" stroke-linecap="round"/><polygon points="20,56 44,56 38,44 26,44" fill="#0f172a" stroke="#22d3ee" stroke-width="2.5"/></svg>`,
    cannon: `<svg viewBox="0 0 64 64"><circle cx="32" cy="30" r="18" fill="#ea580c" stroke="#fef08a" stroke-width="3"/><circle cx="32" cy="30" r="9" fill="#fef08a"/><circle cx="32" cy="30" r="4" fill="#ffffff"/><path d="M32,4 L35,12 L29,12 Z M32,56 L35,48 L29,48 Z M6,30 L14,27 L14,33 Z M58,30 L50,27 L50,33 Z" fill="#fb923c"/></svg>`,
    missile: `<svg viewBox="0 0 64 64"><g transform="rotate(35 32 32)"><path d="M32,6 C39,14 40,26 40,42 L24,42 C24,26 25,14 32,6 Z" fill="#e2e8f0" stroke="#34d399" stroke-width="2.5"/><polygon points="24,34 14,46 24,44" fill="#10b981"/><polygon points="40,34 50,46 40,44" fill="#10b981"/><circle cx="32" cy="24" r="4" fill="#34d399"/><polygon points="27,44 37,44 32,58" fill="#fbbf24"/></g></svg>`,
    wingman: `<svg viewBox="0 0 64 64"><polygon points="18,16 28,38 18,34 8,38" fill="#38bdf8" stroke="#fff" stroke-width="2"/><polygon points="46,16 56,38 46,34 36,38" fill="#a855f7" stroke="#fff" stroke-width="2"/><line x1="18" y1="6" x2="18" y2="14" stroke="#7dd3fc" stroke-width="3" stroke-linecap="round"/><line x1="46" y1="6" x2="46" y2="14" stroke="#e9d5ff" stroke-width="3" stroke-linecap="round"/><circle cx="32" cy="48" r="7" fill="#1e293b" stroke="#fbbf24" stroke-width="2.5"/></svg>`,
    lightning: `<svg viewBox="0 0 64 64"><polygon points="36,4 14,34 29,34 24,60 50,26 34,26" fill="#fde047" stroke="#ffffff" stroke-width="2.5" stroke-linejoin="round"/><path d="M12,18 L20,22 M52,42 L44,38" stroke="#38bdf8" stroke-width="3" stroke-linecap="round"/></svg>`,
    saw: `<svg viewBox="0 0 64 64"><polygon points="32,6 37,16 49,11 45,23 58,27 48,35 55,46 43,45 41,58 32,49 23,58 21,45 9,46 16,35 6,27 19,23 15,11 27,16" fill="#38bdf8" stroke="#ffffff" stroke-width="2.2"/><circle cx="32" cy="32" r="10" fill="#0f172a" stroke="#fef08a" stroke-width="3"/><circle cx="32" cy="32" r="4" fill="#fef08a"/></svg>`,
    shield: `<svg viewBox="0 0 64 64"><polygon points="32,6 54,18 54,44 32,58 10,44 10,18" fill="rgba(56,189,248,0.28)" stroke="#38bdf8" stroke-width="3.5"/><polygon points="32,14 46,22 46,40 32,49 18,40 18,22" fill="rgba(254,240,138,0.22)" stroke="#fef08a" stroke-width="2.2"/><circle cx="32" cy="32" r="6" fill="#ffffff"/></svg>`,
    magnet: `<svg viewBox="0 0 64 64"><path d="M16,14 L16,34 C16,45 23,52 32,52 C41,52 48,45 48,34 L48,14 L38,14 L38,34 C38,39 35.5,42 32,42 C28.5,42 26,39 26,34 L26,14 Z" fill="#f43f5e" stroke="#ffffff" stroke-width="2.2"/><rect x="16" y="14" width="10" height="9" fill="#e2e8f0"/><rect x="38" y="14" width="10" height="9" fill="#e2e8f0"/><path d="M24,6 L32,12 L40,6" fill="none" stroke="#38bdf8" stroke-width="2.8" stroke-linecap="round"/></svg>`,
    repair: `<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="24" fill="rgba(16,185,129,0.22)" stroke="#34d399" stroke-width="3"/><rect x="26" y="14" width="12" height="36" rx="3" fill="#34d399" stroke="#ffffff" stroke-width="2"/><rect x="14" y="26" width="36" height="12" rx="3" fill="#34d399" stroke="#ffffff" stroke-width="2"/></svg>`,
  };

  const UPGRADES = [
    // Ship-Exclusive Signature Weapons (Lv.1 -> Lv.5, Lv.5 = Super Awakening!)
    { id: 'spread', img: 'upg_spread', name: '剑阵散射', superName: '🔥 星瀑七联光刃', max: 5, desc: ['弹道数量 +1，覆盖更广', '扇形光刃强化，伤害大增', '五联高能光刃齐射', '六联高速流光剑阵', '超武觉醒：七道星瀑霓虹光刃雨！'] },
    { id: 'laser', img: 'upg_laser', name: '超导极光', superName: '🔥 终极贯穿极光', max: 5, desc: ['激光柱加粗，持续穿透', '高频脉动伤害 +35%', '宽幅紫青极光束', '超导过载，熔穿重甲', '超武觉醒：全屏宽幅终极极光巨束！'] },
    { id: 'cannon', img: 'upg_cannon', name: '陨星重炮', superName: '🔥 陨星子母连爆', max: 5, desc: ['高爆星核弹，范围溅射', '爆炸冲击波半径扩大', '双联重炮齐射爆破', '烈焰核心伤害飙升', '超武觉醒：命中分裂二次子母连爆！'] },
    { id: 'missile', img: 'upg_missile', name: '蜂群微导', superName: '🔥 蜂群制导风暴', max: 5, desc: ['发射 2 枚自动追踪微导', '齐射增至 3 枚微导', '齐射增至 4 枚高速微导', '齐射增至 5 枚爆裂微导', '超武觉醒：6 枚高频蜂群微导齐射！'] },
    { id: 'wingman', img: 'upg_wingman', name: '浮游僚机', superName: '🔥 双子光翼炮台', max: 5, desc: ['召唤 1 架护航浮游炮台', '左右双僚机协同猛射', '僚机射速与火力大幅提升', '双僚机升级双联光束', '超武觉醒：双子光翼四联高频炮台！'] },
    { id: 'lightning', img: 'upg_lightning', name: '雷暴电网', superName: '🔥 跨屏雷暴电弧', max: 5, desc: ['命中触发 2 目标跳电', '跳电增至 3 目标高伤', '跳电增至 4 目标分叉电弧', '跳电增至 5 目标高压电网', '超武觉醒：跨屏 7 目标雷暴电弧网！'] },
    { id: 'saw', img: 'upg_saw', name: '疾风旋刃', superName: '🔥 等离子风暴刃', max: 5, desc: ['2 颗旋转光刃近身绞杀', '3 颗加速光刃高伤切割', '光刃半径扩大 + 转速飙升', '4 颗高频等离子锯刃', '超武觉醒：4 把极速巨型风暴光刃！'] },
    { id: 'shield', img: 'upg_shield', name: '星核护盾', superName: '🔥 再生星核重甲', max: 5, desc: ['护盾上限 +1 并立刻充能', '护盾上限再 +1 并回满', '每 14 秒自动再生 1 格盾', '自动再生加快至 10 秒', '满级觉醒：7 秒极速再生超能重盾！'] },
    { id: 'magnet', img: 'upg_magnet', name: '聚能磁核', superName: '🔥 全屏星核磁力', max: 5, desc: ['经验吸附范围大幅扩大', '吸附加速 + 经验值 +15%', '超大范围磁吸 + 经验 +25%', '极速吸晶 + 经验 +35%', '满级觉醒：全屏磁吸 + 经验 +50%！'] },

    // 6 Universal Mecha Core Upgrades (Rich Variety for Every Ship!)
    { id: 'atk_power', img: 'upg_cannon', name: '火控核心增幅', superName: '🔥 终极火控超载', max: 5, desc: ['全武器伤害 +20%', '全武器伤害累计 +40%', '全武器伤害累计 +60%', '全武器伤害累计 +80%', '满级觉醒：全武器伤害 +105%！'] },
    { id: 'fire_rate', img: 'upg_lightning', name: '射频超频芯片', superName: '🔥 光速射频核心', max: 5, desc: ['全武器射速 +14%', '全武器射速累计 +28%', '全武器射速累计 +42%', '全武器射速累计 +56%', '满级觉醒：全武器射速 +75%！'] },
    { id: 'crit_core', img: 'upg_spread', name: '暴击锁定模块', superName: '🔥 致命弱点锁定', max: 5, desc: ['暴击率 +14%（1.8倍伤害）', '暴击率 28%，金色电花爆发', '暴击率 42%，暴伤提升至 2倍', '暴击率 56%，重创机械装甲', '满级觉醒：70% 暴击率 + 2.2倍暴伤！'] },
    { id: 'hull_armor', img: 'upg_shield', name: '纳米装甲扩容', superName: '🔥 泰坦不灭机身', max: 5, desc: ['最大生命 +1 并恢复 1 血', '最大生命 +1 + 护盾上限 +1', '最大生命 +1 并回满护盾', '最大生命 +1 + 受伤无敌延长', '满级觉醒：超厚装甲并回复全部状态！'] },
    { id: 'thruster', img: 'upg_wingman', name: '星际推进超载', superName: '🔥 曲速机动引擎', max: 5, desc: ['飞行移速 +10%，走位更灵巧', '移速 +20% + 暴击伤害 +15%', '移速 +30% + 暴击伤害 +30%', '移速 +40% + 暴击伤害 +45%', '满级觉醒：极限机动 + 暴伤 +65%！'] },
    { id: 'xp_chip', img: 'upg_magnet', name: '战术经验芯片', superName: '🔥 量子成长核心', max: 5, desc: ['获取经验 +22%，升级更快', '获取经验 +44% + 磁吸增强', '获取经验 +66% + 额外星核', '获取经验 +88%，极速觉醒', '满级觉醒：经验翻倍（+115%）！'] },
    { id: 'repair', img: 'upg_repair', name: '紧急纳米维修', superName: '紧急纳米维修', max: 99, desc: ['立刻恢复 2 格生命值 + 1 格护盾'] },
  ];
  const CORE_UPG_IDS = ['atk_power', 'fire_rate', 'crit_core', 'hull_armor', 'thruster', 'xp_chip'];

  const SECTORS = [
    { id: 1, name: '星域一 · 深蓝霓虹星云', tint: 'rgba(14, 165, 233, 0.08)', boss: 'boss_kraken', bossName: '齿轮八爪皇', bossPhases: 3, elites: ['elite_octopus', 'elite_crab'] },
    { id: 2, name: '星域二 · 紫晶雷暴带', tint: 'rgba(168, 85, 247, 0.14)', boss: 'boss_cyclops', bossName: '雷霆独眼母舰', bossPhases: 3, elites: ['elite_crab', 'elite_owl'] },
    { id: 3, name: '星域三 · 熔岩星核要塞', tint: 'rgba(249, 115, 22, 0.14)', boss: 'boss_dragon', bossName: '终极星核魔龙', bossPhases: 3, elites: ['elite_octopus', 'elite_crab', 'elite_owl'] },
  ];

  // ---- DOM Refs ----
  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');
  const hud = document.getElementById('hud');
  const questionBarEl = document.getElementById('question-bar');
  const qStatusEl = document.getElementById('q-status');
  const qSubEl = document.getElementById('q-sub');
  const qWordEl = document.getElementById('q-word');
  const bannerEl = document.getElementById('banner-toast');

  function getHudBottomCanvasY() {
    if (!hud || !hud.classList.contains('active')) return 90;
    const stageRect = canvas.getBoundingClientRect();
    if (!stageRect.height) return 90;
    const hudRect = hud.getBoundingClientRect();
    const bottomCss = Math.max(0, hudRect.bottom - stageRect.top);
    return Math.min(360, Math.round((bottomCss / stageRect.height) * H));
  }

  function updateQuestionBar() {
    if (!questionBarEl) return;
    const h = activeEliteOrBoss;
    const show = state === 'playing' || state === 'paused' || state === 'upgrade';
    if (!show || !h || !h.shielded || !h.wordObj) {
      questionBarEl.classList.remove('active', 'locked');
      return;
    }
    const isLocked = h.introLock > 0;
    questionBarEl.classList.add('active');
    questionBarEl.classList.toggle('locked', isLocked);
    if (qStatusEl) qStatusEl.textContent = isLocked ? '👀 看清题目' : '🔒 破盾题目';
    if (qSubEl) qSubEl.textContent = isLocked ? `护盾锁定 ${h.introLock.toFixed(1)}s` : '🎯 精准点射（防误伤）';
    if (qWordEl) {
      const w = h.wordObj.word || '';
      if (qWordEl.textContent !== w) {
        qWordEl.textContent = w;
        qWordEl.classList.toggle('long', w.length >= 4);
      }
    }
  }
  const titleScreen = document.getElementById('title-screen');
  const upgradeModal = document.getElementById('upgrade-modal');
  const pauseModal = document.getElementById('pause-modal');
  const hangarModal = document.getElementById('hangar-modal');
  const lbModal = document.getElementById('lb-modal');
  const resultModal = document.getElementById('result-modal');

  function resizeCanvas() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);

  // ---- Toast & Banner ----
  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
  }

  let bannerTimer = null;
  function showBanner(msg, type = 'info', dur = 2400) {
    bannerEl.textContent = msg;
    bannerEl.className = 'show' + (type === 'warn' ? ' warn' : type === 'evo' ? ' evo' : '');
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => { bannerEl.className = ''; }, dur);
  }

  // ---- Word Pool (Non-repeating shuffle from 372 authentic words) ----
  let wordDeck = [];
  function getGradePool() {
    const wb = window.PINYIN_WORDBANK || { Y1: [], Y2: [], Y3: [] };
    if (selectedGrade === 'ALL') return [...wb.Y1, ...wb.Y2, ...wb.Y3];
    return [...(wb[selectedGrade] || wb.Y2)];
  }
  function nextWord() {
    if (!wordDeck.length) {
      wordDeck = getGradePool();
      for (let i = wordDeck.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [wordDeck[i], wordDeck[j]] = [wordDeck[j], wordDeck[i]];
      }
    }
    return wordDeck.pop() || { word: '太阳', pinyin: 'tài yáng', wrong: 'tài yán' };
  }

  // ---- Game State ----
  let state = 'title'; // 'title' | 'playing' | 'upgrade' | 'paused' | 'dying' | 'gameover' | 'victory'
  let time = 0;
  let dyingTimer = 0;
  let dyingBlastTick = 0;
  let dyingRot = 0;
  let scrollY = 0;
  let hitStop = 0;
  let shakeTrauma = 0;
  let endlessMode = false;
  let sectorIdx = 0; // 0..2, or 3+ in endless
  let waveNum = 1;   // Increments every time an Elite/Boss wave is cleared!
  let waveTimer = 0;
  let sectorElapsed = 0;
  let totalElapsed = 0;
  let elitesSpawned = 0;
  let bossSpawned = false;
  let score = 0;
  let runCores = 0;
  let runCorrect = 0;
  let runWrong = 0;
  let wrongWords = []; // unique { word, pinyin }

  // Entities
  let player = null;
  let bullets = [];
  let enemyBullets = [];
  let mines = []; // Area-denial proximity bombs dropped by Bombers & Boss Phase 2/3!
  let enemies = [];
  let xpOrbs = [];
  let activeEliteOrBoss = null;
  let drones = [];
  let stars = Array.from({ length: 65 }, () => ({
    x: Math.random() * W, y: Math.random() * H,
    spd: 55 + Math.random() * 170,
    len: 2 + Math.random() * 7,
    alpha: 0.25 + Math.random() * 0.65
  }));

  // Input
  const keys = {};
  let pointerActive = false;
  let pointerMode = 'mouse'; // 'mouse' | 'touch'
  let mouseTarget = { x: W / 2, y: H - 150 };
  let lastTouch = { x: 0, y: 0 };

  function getCanvasPos(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    return {
      x: ((clientX - r.left) / r.width) * W,
      y: ((clientY - r.top) / r.height) * H
    };
  }

  window.addEventListener('keydown', (e) => {
    keys[e.code] = true;
    if (e.code === 'Escape' && (state === 'playing' || state === 'paused')) togglePause();
  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });

  canvas.addEventListener('pointerdown', (e) => {
    AudioSys.unlock();
    pointerActive = true;
    pointerMode = e.pointerType === 'touch' ? 'touch' : 'mouse';
    const pos = getCanvasPos(e.clientX, e.clientY);
    if (pointerMode === 'touch') {
      lastTouch = pos;
    } else {
      mouseTarget = pos;
    }
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (state !== 'playing') return;
    const pos = getCanvasPos(e.clientX, e.clientY);
    if (e.pointerType === 'touch') {
      if (!pointerActive) return;
      const dx = pos.x - lastTouch.x;
      const dy = pos.y - lastTouch.y;
      lastTouch = pos;
      if (player) {
        const minPy = Math.max(100, getHudBottomCanvasY() + 26);
        player.x = Math.max(32, Math.min(W - 32, player.x + dx * 1.15));
        player.y = Math.max(minPy, Math.min(H - 42, player.y + dy * 1.15));
      }
    } else {
      mouseTarget = pos;
      pointerActive = true;
      pointerMode = 'mouse';
    }
  });
  canvas.addEventListener('pointerup', () => { pointerActive = false; });
  canvas.addEventListener('pointercancel', () => { pointerActive = false; });

  // ---- Start Run ----
  function startRun(isEndless = false) {
    AudioSys.unlock();
    AudioSys.playClick(1.1);
    const ship = SHIPS.find(s => s.id === profile.selectedShip) || SHIPS[0];

    endlessMode = isEndless;
    sectorIdx = isEndless ? 3 : 0;
    waveNum = isEndless ? 7 : 1;
    score = 0;
    runCores = 0;
    runCorrect = 0;
    runWrong = 0;
    wrongWords = [];
    wordDeck = [];
    waveTimer = 0.6;
    sectorElapsed = 0;
    totalElapsed = 0;
    elitesSpawned = 0;
    bossSpawned = false;
    activeEliteOrBoss = null;
    bullets = [];
    enemyBullets = [];
    mines = [];
    enemies = [];
    xpOrbs = [];
    drones = [];
    dyingTimer = 0;
    dyingBlastTick = 0;
    dyingRot = 0;
    hitStop = 0;
    shakeTrauma = 0;
    VFX.reset();

    player = {
      x: W / 2, y: H - 145,
      ship,
      hp: ship.hp, maxHp: ship.hp,
      shield: ship.shield, maxShield: ship.shield,
      shieldRegenTimer: 0,
      speed: ship.speed,
      tier: 1,
      lv: 1,
      xp: 0,
      xpNeed: 27,
      upgradesPicked: 0,
      invuln: 0,
      recoilY: 0,
      beamState: null, // Active continuous sweeping laser beam for Prism Beam / Laser upgrade
      beamTickCd: 0,
      fireCd: 0,
      laserCd: 0,
      cannonCd: 0,
      missileCd: 0,
      wingCd: 0,
      sawAngle: 0,
      leftRibbon: [],
      rightRibbon: [],
      upg: {
        spread: 0, laser: 0, cannon: 0, missile: 0,
        wingman: 0, lightning: 0, saw: 0, shield: 0, magnet: 0,
        atk_power: 0, fire_rate: 0, crit_core: 0, hull_armor: 0, thruster: 0, xp_chip: 0,
        ...ship.startUpg
      }
    };

    mouseTarget = { x: player.x, y: player.y };
    hideAllOverlays();
    hud.classList.add('active');
    updateQuestionBar();
    state = 'playing';
    updateHUD();
    showBanner(isEndless ? '🔥 无尽星域冲分开始！' : SECTORS[0].name, 'info', 2500);
  }

  function hideAllOverlays() {
    [titleScreen, upgradeModal, pauseModal, hangarModal, lbModal, resultModal].forEach(el => el.classList.remove('active'));
  }

  // ---- HUD & XP ----
  function updateHUD() {
    if (!player) return;
    const hp = Math.max(0, player.hp);
    const sh = Math.max(0, player.shield);
    document.getElementById('hud-hp').textContent = hp > 5 ? `❤️×${hp}` : '❤️'.repeat(hp);
    document.getElementById('hud-sh').textContent = sh === 0 ? '' : sh > 4 ? ` 🛡️×${sh}` : ' ' + '🛡️'.repeat(sh);
    document.getElementById('hud-score').textContent = score.toLocaleString();
    document.getElementById('hud-tier').textContent = `T${player.tier}`;
    const hpLabel = getHpScale().toFixed(1);
    document.getElementById('hud-sector').textContent = endlessMode
      ? `无尽·W${waveNum} ×${hpLabel}`
      : `第${waveNum}波·×${hpLabel}`;
    const pct = Math.min(100, (player.xp / player.xpNeed) * 100);
    document.getElementById('xp-fill').style.width = `${pct}%`;
    const nextEvo = player.tier < 5 ? (2 - (player.upgradesPicked % 2)) : 0;
    document.getElementById('xp-lv-text').textContent = player.tier < 5
      ? `LV.${player.lv} · 再升${nextEvo}级进化T${player.tier + 1}`
      : `LV.${player.lv} · 👑 T5 苍穹神皇`;
    document.getElementById('xp-core-text').textContent = `💎 ${runCores}`;
  }

  function gainXp(amount) {
    const magBonus = player.upg.magnet * 0.10;
    const chipBonus = (player.upg.xp_chip || 0) * 0.22;
    player.xp += Math.round(amount * (1 + magBonus + chipBonus));
    if (player.xp >= player.xpNeed) {
      player.xp -= player.xpNeed;
      player.lv++;
      player.xpNeed = Math.round(player.xpNeed * 1.22 + 10.2);
      openUpgradeModal();
    }
    updateHUD();
  }

  // ---- 3-Pick-1 Rich Upgrade Modal: Ship's 3 Exclusive Paths + 6 Universal Mecha Core Upgrades! ----
  function openUpgradeModal() {
    state = 'upgrade';
    AudioSys.playLevelUp();

    const shipPaths = (player.ship && player.ship.paths) ? player.ship.paths : ['spread', 'wingman', 'saw'];
    const shipPool = shipPaths
      .map(pid => UPGRADES.find(x => x.id === pid))
      .filter(u => u && (player.upg[u.id] || 0) < u.max)
      .sort(() => Math.random() - 0.5);
    const corePool = CORE_UPG_IDS
      .map(cid => UPGRADES.find(x => x.id === cid))
      .filter(u => u && (player.upg[u.id] || 0) < u.max)
      .sort(() => Math.random() - 0.5);

    const choices = [];
    // Guarantee 1–2 ship-exclusive weapon paths + 1–2 universal mecha core upgrades for rich variety!
    if (shipPool.length) choices.push(shipPool.shift());
    if (shipPool.length && (Math.random() < 0.65 || corePool.length < 2)) choices.push(shipPool.shift());
    while (choices.length < 3 && corePool.length) choices.push(corePool.shift());
    while (choices.length < 3 && shipPool.length) choices.push(shipPool.shift());
    // Offer repair if player is hurt and slots remain
    if (player.hp < player.maxHp && choices.length === 3 && Math.random() < 0.35) {
      choices[2] = UPGRADES.find(x => x.id === 'repair');
    }
    while (choices.length < 3) choices.push(UPGRADES.find(x => x.id === 'repair'));

    const willEvolve = player.tier < 5 && ((player.upgradesPicked + 1) % 2 === 0);
    const shell = document.getElementById('upg-shell');
    shell.classList.toggle('evo-ready', willEvolve);
    document.getElementById('upg-kicker').textContent = willEvolve
      ? `★ EVOLUTION AWAKENING · T${player.tier} → T${player.tier + 1} ★`
      : `${player.ship.name} · 第 ${waveNum} 波强化`;
    document.getElementById('upg-head-title').textContent = willEvolve
      ? `进化觉醒 → T${player.tier + 1} ${TIER_INFO[player.tier + 1].name}`
      : `${player.ship.name} · 战术强化三选一`;
    document.getElementById('upg-head-sub').textContent = willEvolve
      ? '任选一张卡即刻进化形态 + 全屏清弹冲击波！'
      : `专属三路线：${player.ship.pathLabels} + 机甲核心模块`;

    const track = document.getElementById('upg-evo-track');
    track.innerHTML = [1, 2, 3, 4, 5].map((t) => {
      const cls = t <= player.tier ? 'done' : (willEvolve && t === player.tier + 1) ? 'next' : '';
      return `<div class="upg-evo-node ${cls}"><img src="assets/hero_t${t}.webp" alt="T${t}" /><span>T${t}</span></div>`;
    }).join('');

    const list = document.getElementById('upg-list');
    list.innerHTML = '';
    choices.forEach((u) => {
      const curLv = player.upg[u.id] || 0;
      const nextLv = u.id === 'repair' ? 1 : curLv + 1;
      const isSuper = u.id !== 'repair' && nextLv === u.max;
      const isExclusive = shipPaths.includes(u.id);
      const isRare = !isSuper && (isExclusive || nextLv >= 3);
      const btn = document.createElement('button');
      btn.className = 'upg-card' + (isSuper ? ' super' : isRare ? ' rare' : '');
      const rarityLabel = u.id === 'repair' ? '纳米补给'
        : isSuper ? '★ MAX 觉醒 ★'
        : isExclusive ? `专属武装 Lv.${nextLv}` : `机甲核心 Lv.${nextLv}`;
      const title = isSuper ? u.superName.replace('🔥 ', '') : u.name;
      const desc = u.id === 'repair' ? u.desc[0] : u.desc[Math.min(u.desc.length - 1, curLv)];
      const pipsHtml = u.id === 'repair'
        ? `<div class="upg-pips"><span class="upg-pip next" style="width:46px;background:#34d399;"></span></div>`
        : `<div class="upg-pips">${[1, 2, 3, 4, 5].map(n => `<span class="upg-pip ${n <= curLv ? 'filled' : n === nextLv ? 'next' : ''}" style="width:12px;"></span>`).join('')}</div>`;
      btn.innerHTML = `
        <div class="upg-rarity-strip">${rarityLabel}</div>
        <div class="upg-ico-frame"><img src="assets/${u.img || ('upg_' + u.id)}.webp" alt="${title}" /></div>
        <div class="upg-name">${title}</div>
        ${pipsHtml}
        <div class="upg-desc">${desc}</div>
        <div class="upg-cta">${isSuper ? '觉醒装备' : '选择强化'}</div>
      `;
      btn.onclick = () => applyUpgrade(u.id);
      list.appendChild(btn);
    });
    upgradeModal.classList.add('active');
  }

  function applyUpgrade(id) {
    AudioSys.playClick(1.25);
    if (id === 'repair') {
      player.hp = Math.min(player.maxHp, player.hp + 2);
      player.shield = Math.min(player.maxShield, player.shield + 1);
    } else {
      player.upg[id] = (player.upg[id] || 0) + 1;
      if (id === 'shield') {
        if (player.upg.shield <= 2) player.maxShield++;
        player.shield = player.maxShield;
      } else if (id === 'hull_armor') {
        player.maxHp++;
        player.hp = Math.min(player.maxHp, player.hp + (player.upg.hull_armor >= 5 ? player.maxHp : 1));
        if (player.upg.hull_armor === 2 || player.upg.hull_armor === 5) player.maxShield++;
        player.shield = player.maxShield;
      } else if (id === 'thruster') {
        player.speed = Math.round((player.ship ? player.ship.speed : 530) * (1 + player.upg.thruster * 0.10));
      }
    }
    player.upgradesPicked++;
    upgradeModal.classList.remove('active');
    state = 'playing';

    // Check 5-Tier Evolution Trigger!
    const targetTier = Math.min(5, 1 + Math.floor(player.upgradesPicked / 2));
    if (targetTier > player.tier) {
      player.tier = targetTier;
      AudioSys.playEvolution();
      hitStop = 0.07;
      shakeTrauma = 0.7;
      enemyBullets.length = 0; // Evolution shockwave vaporizes all enemy bullets!
      VFX.spawnRing(player.x, player.y, 260, '#fbbf24', 8, 0.45);
      VFX.spawnRing(player.x, player.y, 180, '#22d3ee', 6, 0.34);
      VFX.spawnExplosion(player.x, player.y, 1.5, ['#ffffff', '#fef08a', '#38bdf8', '#a855f7']);
      showBanner(`🔥 形态进化！T${player.tier} ${TIER_INFO[player.tier].name}`, 'evo', 2800);
    } else {
      VFX.spawnRing(player.x, player.y, 90, '#38bdf8', 4, 0.25);
    }
    updateHUD();
  }

  // ---- Player-DPS-Driven Adaptive Scaling (Early = Crisp & Killable, Late = Scales Directly With Your Firepower!) ----
  function getPlayerDps() {
    if (!player) return 115;
    const dmgMult = TIER_INFO[player.tier].dmgMult;
    const u = player.upg;
    const style = player.ship ? player.ship.style : 'blade';
    let dps = 0;

    // Primary weapon DPS estimate
    if (style === 'beam' || u.laser > 0) {
      const lv = Math.max(1, u.laser);
      dps += (((style === 'beam' ? 7 : 5) + lv * 3.5) * dmgMult) / 0.095;
    }
    if (style === 'crescent') {
      const lv = Math.max(1, u.spread);
      const waves = lv >= 3 ? 3 : lv === 2 ? 2 : 1;
      dps += (waves * (15 + lv * 5) * dmgMult) / (lv >= 3 ? 0.22 : 0.28);
    } else if (style === 'cannon') {
      const lv = Math.max(1, u.spread);
      const shots = lv >= 2 ? 2 : 1;
      dps += (shots * (18 + lv * 6) * dmgMult) / (lv >= 3 ? 0.34 : 0.42);
    } else if (style === 'swarm') {
      const lv = Math.max(1, u.spread);
      const cnt = lv >= 3 ? 4 : 2;
      dps += (cnt * (10 + lv * 3.5) * dmgMult) / (lv >= 3 ? 0.28 : 0.36);
    } else if (style !== 'beam' || u.spread > 0) {
      const lv = Math.max(1, u.spread);
      const cnt = lv === 1 ? 2 : lv === 2 ? 4 : 7;
      const cd = lv >= 3 ? 0.14 : lv === 2 ? 0.16 : 0.175;
      // Weight spread rays at 0.72 average hit efficiency on single target
      dps += (cnt * 0.72 * (8.5 + lv * 2.5) * dmgMult) / cd;
    }

    // Secondary weapons DPS
    if (u.cannon > 0 && style !== 'cannon') dps += ((22 + u.cannon * 11) * dmgMult) / (u.cannon >= 3 ? 0.78 : 1.0);
    if (u.missile > 0 && style !== 'swarm') dps += ((u.missile * 2) * (12 + u.missile * 5) * dmgMult) / 1.15;
    if (u.wingman > 0) dps += ((u.wingman === 1 ? 1 : u.wingman === 2 ? 2 : 4) * (7 + u.wingman * 3) * dmgMult) / 0.32;
    if (u.lightning > 0) dps += (u.lightning * 28 * dmgMult);
    if (u.saw > 0) dps += (u.saw * 26 * dmgMult);

    return Math.max(110, dps);
  }

  // ---- High-Tension Balanced Scaling (Brotato-style TTK-Anchored + Tighter DPS Sync + Arcade Rank/DDA) ----
  function getDdaFactor() {
    if (!player) return 1.0;
    // Slight mercy at critical 1 HP; real arcade pressure when cruising healthy
    if (player.hp <= 1 && player.shield === 0) return 0.90;
    if (player.hp >= 3 && waveNum >= 2) return 1.18;
    return 1.04;
  }
  function getHpScale() {
    // Steeper polynomial wave curve (W1:1.25 -> W2:1.80 -> W3:2.63 -> W4:3.67 -> W5:4.85 -> W6:6.17)
    const waveCurve = 1.25 + (waveNum - 1) * 0.55 + Math.pow(Math.max(0, waveNum - 2), 1.45) * 0.28;
    // Endless mode (W7+) ramps aggressively
    const endlessBoost = waveNum > 6 ? Math.pow(1.26, waveNum - 6) : 1.0;
    // Strong 60% player-DPS anchor so T3–T5 upgrades stay exciting instead of melting everything instantly
    const dpsRatio = Math.min(12.0, Math.max(1.0, getPlayerDps() / 145));
    return waveCurve * endlessBoost * (0.40 + 0.60 * dpsRatio);
  }
  function getSwarmFactor() {
    // Denser wave escalation (W1:1.00 -> W2:1.38 -> W3:1.76 -> W4:2.14 -> capped at 3.6)
    return Math.min(3.6, 1.0 + (waveNum - 1) * 0.38);
  }
  function getAtkSpeedScale() {
    return Math.min(2.55, (1.22 + (waveNum - 1) * 0.18) * getDdaFactor());
  }
  function getFlightSpeedScale() {
    return Math.min(1.60, Math.max(0.86, (1.04 + (waveNum - 1) * 0.08) * getDdaFactor()));
  }
  function getEnemyDmg(heavy = false) {
    if (waveNum >= 3 && heavy) return 2;
    if (waveNum >= 6) return 2;
    return 1;
  }

  function spawnRegularWave(isSupport = false) {
    const hpS = getHpScale();
    const spdS = getAtkSpeedScale();
    const flyS = getFlightSpeedScale();
    const swarm = getSwarmFactor();
    // High-action on-screen cap (W1:10 -> W2:13 -> W3:16 -> ... -> max 28)
    const maxOnScreen = Math.min(28, 10 + (waveNum - 1) * 3);
    if (!isSupport && enemies.length >= maxOnScreen) return;
    const roll = Math.random();

    if (isSupport) {
      const supportCap = Math.min(14, 5 + waveNum * 2);
      if (enemies.length >= supportCap) return;
      const n = Math.min(6, Math.max(2, Math.round(2 * swarm)));
      for (let i = 0; i < n; i++) {
        const isSpin = i === 0 && sectorIdx >= 1;
        const row = Math.floor(i / 5);
        enemies.push({
          kind: isSpin ? 'spinner' : 'bee', sprite: isSpin ? 'enemy_spinner' : 'enemy_bee',
          x: 65 + Math.random() * (W - 130), y: -35 - row * 52 - (i % 5) * 28,
          vx: (Math.random() - 0.5) * 45 * flyS, vy: (isSpin ? 105 : 145) * flyS,
          r: 22, size: 56, hp: Math.round((isSpin ? 58 : 34) * hpS), maxHp: Math.round((isSpin ? 58 : 34) * hpS),
          xp: 7, score: 75, flash: 0, recoil: 0, fireCd: 2.0 / spdS, t: i * 0.7
        });
      }
      return;
    }

    if (roll < 0.22) {
      // 1. Scout Bee Swarm (3 -> 4 -> 5 -> 6 -> cap 9)
      const count = Math.min(9, Math.max(3, Math.round(3 * swarm)));
      const cx = 120 + Math.random() * (W - 240);
      for (let i = 0; i < count; i++) {
        const row = Math.floor(i / 5);
        const col = (i % 5) - Math.min(2, Math.floor((Math.min(count, 5) - 1) / 2));
        enemies.push({
          kind: 'bee', sprite: 'enemy_bee',
          x: Math.max(36, Math.min(W - 36, cx + col * 52 + (row % 2 ? 22 : 0))),
          y: -38 - Math.abs(col) * 24 - row * 52,
          vx: 0, vy: 145 * flyS,
          r: 22, size: 54, hp: Math.round(34 * hpS), maxHp: Math.round(34 * hpS),
          xp: 7, score: 65, flash: 0, recoil: 0, fireCd: (2.8 + Math.random() * 1.1) / spdS, t: 0
        });
      }
    } else if (roll < 0.36) {
      // 2. Gear Beetles (2 -> 3 -> 4 -> cap 5)
      const n = Math.min(5, Math.max(2, Math.round(2 * swarm)));
      const cols = Math.min(n, 5);
      for (let i = 0; i < n; i++) {
        const row = Math.floor(i / cols);
        const col = i % cols;
        enemies.push({
          kind: 'beetle', sprite: 'enemy_beetle',
          x: cols === 1 ? W / 2 : 74 + (col * (W - 148)) / (cols - 1),
          y: -45 - (col % 2) * 32 - row * 68,
          vx: 0, vy: 90 * flyS,
          r: 25, size: 62, hp: Math.round(68 * hpS), maxHp: Math.round(68 * hpS),
          xp: 10, score: 120, flash: 0, recoil: 0, fireCd: (1.6 + Math.random() * 0.5) / spdS, t: i * 1.1
        });
      }
    } else if (roll < 0.48) {
      // 3. Lightbulb UFOs (1 -> 2 -> cap 3)
      const n = Math.min(3, Math.max(1, Math.round(1 * swarm)));
      const cols = Math.min(n, 4);
      for (let i = 0; i < n; i++) {
        const row = Math.floor(i / cols);
        const col = i % cols;
        enemies.push({
          kind: 'ufo', sprite: 'enemy_ufo',
          x: cols === 1 ? 110 + Math.random() * (W - 220) : 95 + (col * (W - 190)) / (cols - 1),
          y: -50 - row * 64, targetY: 135 + row * 56 + (col % 2) * 20,
          vx: (i % 2 === 0 ? 1 : -1) * (82 * flyS), vy: 140 * flyS,
          r: 26, size: 64, hp: Math.round(96 * hpS), maxHp: Math.round(96 * hpS),
          xp: 14, score: 165, flash: 0, recoil: 0, fireCd: (1.5 + (i % 4) * 0.3) / spdS, t: 0
        });
      }
    } else if (roll < 0.58) {
      // 4. Sawblade Rammers (1 -> 2 -> 3 -> cap 4)
      const n = Math.min(4, Math.max(1, Math.round(1 * swarm)));
      const cols = Math.min(n, 5);
      for (let i = 0; i < n; i++) {
        const row = Math.floor(i / cols);
        const col = i % cols;
        enemies.push({
          kind: 'saw', sprite: 'enemy_saw',
          x: n === 1 ? Math.max(55, Math.min(W - 55, player.x)) : 80 + (col * (W - 160)) / Math.max(1, cols - 1),
          y: -45 - col * 24 - row * 66, vx: 0, vy: 125 * flyS,
          r: 24, size: 60, hp: Math.round(64 * hpS), maxHp: Math.round(64 * hpS),
          xp: 11, score: 140, flash: 0, recoil: 0, fireCd: 0, t: 0, telegraph: Math.max(0.55, 0.9 / Math.sqrt(flyS)), dashing: false
        });
      }
    } else if (roll < 0.66) {
      // 5. Heavy Battery Turret (1 -> 2 -> cap 3)
      const n = Math.min(3, Math.max(1, Math.round(1 * swarm)));
      const cols = Math.min(n, 4);
      for (let i = 0; i < n; i++) {
        const row = Math.floor(i / cols);
        const col = i % cols;
        enemies.push({
          kind: 'battery', sprite: 'enemy_battery',
          x: cols === 1 ? 110 + Math.random() * (W - 220) : 95 + (col * (W - 190)) / (cols - 1),
          y: -60 - row * 78, vx: 0, vy: 62 * flyS,
          r: 30, size: 74, hp: Math.round(165 * hpS), maxHp: Math.round(165 * hpS),
          xp: 24, score: 250, flash: 0, recoil: 0, fireCd: (1.6 + (i % 4) * 0.35) / spdS, t: 0
        });
      }
    } else if (roll < 0.74) {
      // 6. Splitting Mechanical Slimes (2 -> 3 -> cap 4)
      const n = Math.min(4, Math.max(2, Math.round(2 * swarm)));
      const cols = Math.min(n, 5);
      for (let i = 0; i < n; i++) {
        const row = Math.floor(i / cols);
        const col = i % cols;
        enemies.push({
          kind: 'slime', sprite: 'enemy_slime',
          x: cols === 1 ? W / 2 : 90 + (col * (W - 180)) / (cols - 1),
          y: -50 - (col % 2) * 32 - row * 68,
          vx: (Math.random() - 0.5) * 65 * flyS, vy: 82 * flyS,
          r: 26, size: 66, hp: Math.round(88 * hpS), maxHp: Math.round(88 * hpS),
          xp: 12, score: 150, flash: 0, recoil: 0, fireCd: 1.9 / spdS, t: 0, canSplit: true
        });
      }
    } else if (roll < 0.82) {
      // 7. Mortar Spider Bot (1 -> 2 -> cap 3)
      const n = Math.min(3, Math.max(1, Math.round(1 * swarm)));
      const cols = Math.min(n, 4);
      for (let i = 0; i < n; i++) {
        const row = Math.floor(i / cols);
        const col = i % cols;
        enemies.push({
          kind: 'mortar', sprite: 'enemy_mortar',
          x: cols === 1 ? 120 + Math.random() * (W - 240) : 95 + (col * (W - 190)) / (cols - 1),
          y: -55 - row * 72, vx: 0, vy: 70 * flyS,
          r: 27, size: 68, hp: Math.round(115 * hpS), maxHp: Math.round(115 * hpS),
          xp: 16, score: 190, flash: 0, recoil: 0, fireCd: (1.9 + (i % 4) * 0.4) / spdS, t: 0
        });
      }
    } else if (roll < 0.88) {
      // 8. Stealth Mine-Layer Bomber (1 -> cap 2)
      const n = Math.min(2, Math.max(1, Math.round(0.9 * swarm)));
      for (let i = 0; i < n; i++) {
        const fromLeft = i % 2 === 0;
        const lane = Math.floor(i / 2);
        enemies.push({
          kind: 'bomber', sprite: 'enemy_bomber',
          x: fromLeft ? -45 - lane * 95 : W + 45 + lane * 95,
          y: 120 + (lane % 4) * 58 + Math.random() * 20,
          vx: (fromLeft ? 1 : -1) * (145 * flyS), vy: 14,
          r: 28, size: 74, hp: Math.round(125 * hpS), maxHp: Math.round(125 * hpS),
          xp: 18, score: 210, flash: 0, recoil: 0, fireCd: 1.05 / spdS, t: 0
        });
      }
    } else if (roll < 0.94) {
      // 9. Prism Laser Sniper (1 -> 2 -> cap 3)
      const n = Math.min(3, Math.max(1, Math.round(1 * swarm)));
      const cols = Math.min(n, 4);
      for (let i = 0; i < n; i++) {
        const row = Math.floor(i / cols);
        const col = i % cols;
        enemies.push({
          kind: 'prism', sprite: 'enemy_prism',
          x: cols === 1 ? 95 + Math.random() * (W - 190) : 85 + (col * (W - 170)) / (cols - 1),
          y: -50 - row * 68,
          targetY: 130 + row * 58 + (col % 2) * 20, vx: 0, vy: 155 * flyS,
          r: 24, size: 62, hp: Math.round(100 * hpS), maxHp: Math.round(100 * hpS),
          xp: 15, score: 185, flash: 0, recoil: 0, fireCd: (2.0 + (i % 4) * 0.4) / spdS,
          laserWarn: 0, laserActive: 0, t: 0
        });
      }
    } else {
      // 10. Vortex Ghost Spinner (2 -> 3 -> cap 5)
      const n = Math.min(5, Math.max(2, Math.round(2 * swarm)));
      const cols = Math.min(n, 5);
      for (let i = 0; i < n; i++) {
        const row = Math.floor(i / cols);
        const col = i % cols;
        enemies.push({
          kind: 'spinner', sprite: 'enemy_spinner',
          x: cols === 1 ? W / 2 : 90 + (col * (W - 180)) / (cols - 1),
          y: -45 - col * 24 - row * 64,
          vx: 0, vy: 100 * flyS,
          r: 24, size: 62, hp: Math.round(82 * hpS), maxHp: Math.round(82 * hpS),
          xp: 13, score: 170, flash: 0, recoil: 0, fireCd: (1.5 + (i % 4) * 0.25) / spdS, t: i * 1.4
        });
      }
    }
  }

  function spawnPinyinDrones(host) {
    drones = [];
    // QUIZ FOCUS MODE: Clear distracting enemy bullets, mines & stray mobs so students can read clearly!
    enemyBullets.length = 0;
    mines.length = 0;
    enemies.length = 0;

    const wordObj = nextWord();
    host.wordObj = wordObj;
    host.shielded = true;
    host.shieldPulse = 0;
    host.vulnTimer = 0;
    host.introLock = 1.8;
    host.laserWarn = 0;
    host.laserActive = 0;

    // During Quiz Mode, player uses pinpoint basic shots — scale drone HP cleanly for ~1.6s of focused fire!
    const droneHp = Math.round(115 * Math.pow(1.25, sectorIdx));
    const correctLeft = Math.random() < 0.5;
    const pairs = [
      { x: 122, sprite: 'drone_cyan', isCorrect: correctLeft, label: correctLeft ? wordObj.pinyin : wordObj.wrong },
      { x: W - 122, sprite: 'drone_amber', isCorrect: !correctLeft, label: !correctLeft ? wordObj.pinyin : wordObj.wrong }
    ];
    pairs.forEach((p, idx) => {
      drones.push({
        x: host.x, y: host.y,
        targetX: p.x, targetY: host.targetY + (host.isBoss ? 132 : 114),
        sprite: p.sprite, size: 66, r: 30,
        hp: droneHp, maxHp: droneHp,
        isCorrect: p.isCorrect, label: p.label,
        flash: 0, recoil: 0, bobPhase: idx * Math.PI
      });
    });
  }

  function spawnElite() {
    const sec = SECTORS[Math.min(2, sectorIdx)];
    const sprite = sec.elites[elitesSpawned % sec.elites.length];
    const names = { elite_octopus: '机械章鱼精英', elite_crab: '磁力巨蟹精英', elite_owl: '蒸汽猫头鹰精英' };
    // Challenging Elite HP (TTK-anchored + wave curve)
    const hp = Math.round(920 * getHpScale());
    activeEliteOrBoss = {
      isBoss: false,
      sprite, name: names[sprite] || '华文精英',
      x: W / 2, y: -90, targetY: 220,
      r: 46, size: 112,
      hp, maxHp: hp, flash: 0,
      shielded: true, shieldPulse: 0, introLock: 1.8,
      vulnTimer: 0, vulnMax: 11,
      fireCd: 1.5, supportCd: 3.8, t: 0,
      wordObj: null,
      xp: 65, cores: 14, score: 1100
    };
    spawnPinyinDrones(activeEliteOrBoss);
    AudioSys.playBossWarn();
    showBanner(`⚠ 第 ${waveNum} 波精英 · ${activeEliteOrBoss.name} 来袭！`, 'warn', 2800);
  }

  function spawnBoss() {
    const sec = SECTORS[Math.min(2, sectorIdx)];
    // Challenging 3-Phase Boss HP (TTK-anchored + wave curve)
    const hp = Math.round(2500 * getHpScale());
    activeEliteOrBoss = {
      isBoss: true,
      sprite: sec.boss, name: sec.bossName,
      x: W / 2, y: -130, targetY: 220,
      r: 72, size: 178,
      hp, maxHp: hp, flash: 0,
      shielded: true, shieldPulse: 0, introLock: 2.0,
      vulnTimer: 0, vulnMax: 12,
      bossPhase: 1, // Explicit 3-Phase Boss System (1 -> 2 -> 3)!
      phasesLeft: 2,
      nextPhaseHp: hp * (2 / 3),
      fireCd: 1.0, supportCd: 4.0, patternIdx: 0, t: 0,
      laserWarn: 0, laserActive: 0, laserX: W / 2,
      wordObj: null,
      xp: 160, cores: 45, score: 3800
    };
    spawnPinyinDrones(activeEliteOrBoss);
    AudioSys.playBossWarn();
    showBanner(`🚨 关底 BOSS · ${sec.bossName} 登场（共 3 阶段）！`, 'warn', 3000);
  }

  // ---- Anti-Misfire Helper ----
  function isAllowedDroneTarget(d) {
    if (d.isCorrect) return true;
    // Only allow auto-weapons to target wrong drone if player intentionally parks directly beneath it
    return Math.abs(player.x - d.x) < 62;
  }

  // ---- Player Weapons (Quiz Mode = Pinpoint Basic Shots so kids NEVER accidentally shoot wrong drone!) ----
  function isQuizMode() {
    return !!(activeEliteOrBoss && activeEliteOrBoss.shielded);
  }

  function firePlayerWeapons(dt) {
    // QUIZ MODE: Revert temporarily to clean narrow basic twin-plasma shots!
    if (isQuizMode()) {
      player.beamState = null;
      player.fireCd -= dt;
      if (player.fireCd <= 0) {
        player.fireCd = 0.16;
        player.recoilY = 3.2;
        [-10, 10].forEach((ox) => {
          bullets.push({
            kind: 'plasma',
            x: player.x + ox, y: player.y - 28,
            vx: 0, vy: -960,
            dmg: 12, r: 6, color: '#38bdf8', bloom: 'cyan',
            trail: [{ x: player.x + ox, y: player.y - 28 }]
          });
        });
        VFX.spawnMuzzleFlash(player.x, player.y - 30, 'cyan', 0.8);
        AudioSys.playShoot(1);
      }
      return;
    }

    // Apply Universal Mecha Core Multipliers (Attack Power + Fire Rate Overclock!)
    const dmgMult = TIER_INFO[player.tier].dmgMult * (1 + (player.upg.atk_power || 0) * 0.21);
    const rateDiv = 1 + (player.upg.fire_rate || 0) * 0.15;
    const style = player.ship ? player.ship.style : 'blade';

    if (style === 'beam' || player.upg.laser > 0) {
      const lv = Math.max(1, player.upg.laser);
      const beamW = (style === 'beam' ? 12 : 8) + lv * 3.5;
      const beamColor = lv >= 5 ? '#f0abfc' : style === 'beam' ? '#c084fc' : '#22d3ee';
      const beamBloom = lv >= 5 || style === 'beam' ? 'violet' : 'cyan';
      player.beamState = { x: player.x, yStart: player.y - 34, yEnd: 0, width: beamW, color: beamColor, bloom: beamBloom };
      player.beamTickCd -= dt * rateDiv;
      if (player.beamTickCd <= 0) {
        player.beamTickCd = 0.085;
        const tickDmg = Math.round(((style === 'beam' ? 13 : 9) + lv * 6) * dmgMult);
        const allTargets = [...enemies, ...drones];
        if (activeEliteOrBoss) allTargets.push(activeEliteOrBoss);
        for (const t of allTargets) {
          if (t.hp <= 0 || t.y > player.y - 20) continue;
          if (drones.includes(t) && !t.isCorrect && ((player.x < W / 2) !== (t.x < W / 2))) continue;
          if (Math.abs(t.x - player.x) < t.r + beamW * 0.95) {
            damageTarget(t, tickDmg, true);
            VFX.spawnHitImpact(player.x + (Math.random() - 0.5) * 10, t.y + t.r * 0.5, beamBloom, 0.75);
          }
        }
      }
    } else {
      player.beamState = null;
    }

    player.fireCd -= dt * rateDiv;
    if (player.fireCd <= 0) {
      const lv = Math.max(1, player.upg.spread);
      player.recoilY = 4.5;

      if (style === 'crescent') {
        player.fireCd = Math.max(0.18, 0.27 - lv * 0.018);
        const waves = lv >= 5 ? 3 : lv >= 3 ? 2 : 1;
        const dmg = Math.round((28 + lv * 10) * dmgMult);
        for (let i = 0; i < waves; i++) {
          const ang = -Math.PI / 2 + (waves === 1 ? 0 : (i / (waves - 1) - 0.5) * 0.36);
          bullets.push({
            kind: 'crescent', x: player.x, y: player.y - 32,
            vx: Math.cos(ang) * 780, vy: Math.sin(ang) * 780,
            dmg, r: 24 + lv * 4, pierce: 5, hitSet: new Set(),
            color: '#fbbf24', bloom: 'gold', trail: []
          });
        }
        VFX.spawnMuzzleFlash(player.x, player.y - 34, 'gold', 1.3);
        AudioSys.playShoot(player.tier + 1);
      } else if (style === 'cannon') {
        const clv = Math.max(1, player.upg.cannon);
        player.fireCd = Math.max(0.24, 0.38 - clv * 0.025);
        const dmg = Math.round((34 + clv * 13) * dmgMult);
        const offsets = clv >= 3 ? [-16, 16] : [0];
        offsets.forEach((ox) => {
          bullets.push({
            kind: 'cannon', x: player.x + ox, y: player.y - 30,
            vx: ox * 2.2, vy: -680,
            dmg, r: 12, blastR: 66 + clv * 14, cluster: clv >= 5,
            color: '#f97316', bloom: 'orange', trail: [{ x: player.x + ox, y: player.y - 30 }]
          });
          VFX.spawnMuzzleFlash(player.x + ox, player.y - 32, 'orange', 1.25);
        });
        AudioSys.playShoot(player.tier);
      } else if (style === 'swarm') {
        const mlv = Math.max(1, player.upg.missile);
        player.fireCd = Math.max(0.20, 0.34 - mlv * 0.025);
        const count = Math.min(6, 1 + mlv);
        const dmg = Math.round((19 + mlv * 7) * dmgMult);
        for (let i = 0; i < count; i++) {
          const side = i % 2 === 0 ? -1 : 1;
          bullets.push({
            kind: 'missile', x: player.x + side * 20, y: player.y - 16,
            vx: side * (130 + i * 25), vy: -360,
            dmg, r: 8, life: 2.5, color: '#34d399', bloom: 'green', trail: []
          });
        }
        VFX.spawnMuzzleFlash(player.x, player.y - 24, 'green', 1.0);
        AudioSys.playShoot(player.tier);
      } else if (style !== 'beam' || player.upg.spread > 0) {
        const count = Math.min(7, 1 + lv + (lv >= 5 ? 1 : 0));
        player.fireCd = Math.max(0.115, 0.165 - lv * 0.01);
        const dmg = Math.round((15 + lv * 4.5) * dmgMult);
        const spreadSpan = lv === 1 ? 0 : Math.min(0.60, 0.18 + lv * 0.09);
        const bKey = style === 'volt' ? 'gold' : (player.tier >= 5 ? 'gold' : lv >= 5 ? 'violet' : 'cyan');
        const col = style === 'volt' ? '#fde047' : (player.tier >= 5 ? '#fbbf24' : lv >= 5 ? '#c084fc' : '#38bdf8');
        for (let i = 0; i < count; i++) {
          const ratio = count === 1 ? 0 : (i / (count - 1) - 0.5);
          const ang = -Math.PI / 2 + ratio * spreadSpan;
          const xOff = lv === 1 ? (i === 0 ? -13 : 13) : ratio * 28;
          bullets.push({
            kind: 'plasma',
            x: player.x + xOff, y: player.y - 28,
            vx: Math.cos(ang) * 960, vy: Math.sin(ang) * 960,
            dmg, r: 7, forceVolt: style === 'volt',
            color: col, bloom: bKey,
            trail: [{ x: player.x + xOff, y: player.y - 28 }]
          });
        }
        VFX.spawnMuzzleFlash(player.x, player.y - 32, bKey, 0.95);
        AudioSys.playShoot(player.tier);
      }
    }

    // 2. Secondary Explosive Star Cannon (when upgraded on non-cannon ships)
    if (player.upg.cannon > 0 && style !== 'cannon') {
      player.cannonCd -= dt;
      if (player.cannonCd <= 0) {
        const lv = player.upg.cannon;
        player.cannonCd = lv >= 3 ? 0.70 : lv === 2 ? 0.88 : 1.08;
        const dmg = Math.round((34 + lv * 16) * dmgMult);
        bullets.push({
          kind: 'cannon',
          x: player.x, y: player.y - 30,
          vx: 0, vy: -600,
          dmg, r: 12, blastR: 72 + lv * 24,
          cluster: lv >= 3,
          color: '#f97316', bloom: 'orange',
          trail: [{ x: player.x, y: player.y - 30 }]
        });
        VFX.spawnMuzzleFlash(player.x, player.y - 32, 'orange', 1.2);
      }
    }

    // 3. Secondary Homing Micro-Missiles (Anti-Misfire Protected!)
    if (player.upg.missile > 0 && style !== 'swarm') {
      player.missileCd -= dt;
      if (player.missileCd <= 0) {
        const lv = player.upg.missile;
        player.missileCd = lv >= 3 ? 0.82 : lv === 2 ? 1.05 : 1.28;
        const count = lv === 1 ? 2 : lv === 2 ? 4 : 6;
        const dmg = Math.round((20 + lv * 9) * dmgMult);
        for (let i = 0; i < count; i++) {
          const side = i % 2 === 0 ? -1 : 1;
          bullets.push({
            kind: 'missile',
            x: player.x + side * (22 + Math.floor(i / 2) * 8),
            y: player.y - 10,
            vx: side * (160 + i * 25), vy: -280,
            dmg, r: 8, life: 2.6,
            color: '#34d399', bloom: 'green',
            trail: []
          });
        }
      }
    }

    // 4. Floating Wingmen
    if (player.upg.wingman > 0) {
      player.wingCd -= dt;
      if (player.wingCd <= 0) {
        const lv = player.upg.wingman;
        player.wingCd = lv >= 3 ? 0.24 : 0.32;
        const dmg = Math.round((13 + lv * 6) * dmgMult);
        const positions = lv === 1
          ? [{ x: player.x - 54, y: player.y + 8 }]
          : [{ x: player.x - 58, y: player.y + 8 }, { x: player.x + 58, y: player.y + 8 }];
        positions.forEach((pos) => {
          const shots = lv >= 3 ? [-6, 6] : [0];
          shots.forEach((ox) => {
            bullets.push({
              kind: 'plasma', fromWing: true,
              x: pos.x + ox, y: pos.y - 16,
              vx: 0, vy: -880,
              dmg, r: 5, color: '#c084fc', bloom: 'violet',
              trail: [{ x: pos.x + ox, y: pos.y - 16 }]
            });
          });
        });
      }
    }
  }

  function findBestTarget(x, y) {
    let best = null, bestDist = Infinity;
    for (const e of enemies) {
      const d = Math.hypot(e.x - x, e.y - y);
      if (d < bestDist) { bestDist = d; best = e; }
    }
    for (const dr of drones) {
      if (!isAllowedDroneTarget(dr)) continue;
      const d = Math.hypot(dr.x - x, dr.y - y);
      if (d < bestDist) { bestDist = d; best = dr; }
    }
    if (activeEliteOrBoss && !activeEliteOrBoss.shielded) {
      const d = Math.hypot(activeEliteOrBoss.x - x, activeEliteOrBoss.y - y);
      if (d < bestDist) { bestDist = d; best = activeEliteOrBoss; }
    }
    return best;
  }

  function triggerChainLightning(originX, originY, hitTarget) {
    const lv = player.upg.lightning;
    if (lv <= 0 || Math.random() > (lv >= 3 ? 0.55 : 0.36)) return;
    const jumps = lv === 1 ? 2 : lv === 2 ? 4 : 6;
    const dmg = Math.round((10 + lv * 5) * TIER_INFO[player.tier].dmgMult);
    const visited = new Set([hitTarget]);
    let cx = originX, cy = originY;
    for (let k = 0; k < jumps; k++) {
      let next = null, bestD = 260;
      const candidates = [...enemies, ...drones.filter(isAllowedDroneTarget)];
      if (activeEliteOrBoss && !activeEliteOrBoss.shielded) candidates.push(activeEliteOrBoss);
      for (const c of candidates) {
        if (visited.has(c) || c.hp <= 0) continue;
        const d = Math.hypot(c.x - cx, c.y - cy);
        if (d < bestD) { bestD = d; next = c; }
      }
      if (!next) break;
      visited.add(next);
      VFX.spawnLightning(cx, cy, next.x, next.y, lv >= 3 ? '#facc15' : '#38bdf8');
      damageTarget(next, dmg, false);
      cx = next.x; cy = next.y;
    }
  }

  // ---- Damage & Death Handlers ----
  function damageTarget(target, dmg, allowChain = true) {
    if (!target || target.hp <= 0) return;

    // Elite / Boss invulnerable shield deflect OR Read-Question Protection Lock!
    if (activeEliteOrBoss && activeEliteOrBoss.introLock > 0 && (target === activeEliteOrBoss || drones.includes(target))) {
      AudioSys.playShieldPing();
      VFX.spawnHitSparks(target.x, target.y + 18, '#fef08a', 2, Math.PI / 2);
      return;
    }
    if (target === activeEliteOrBoss && target.shielded) {
      target.shieldPulse = 0.14;
      AudioSys.playShieldPing();
      VFX.spawnHitSparks(target.x + (Math.random() - 0.5) * 40, target.y + 30, '#38bdf8', 3, Math.PI / 2);
      return;
    }

    // Apply Critical Strike Core Module!
    let finalDmg = dmg;
    const critChance = (player && player.upg.crit_core) ? player.upg.crit_core * 0.14 : 0;
    const isCrit = critChance > 0 && Math.random() < critChance;
    if (isCrit) {
      const critMult = 1.8 + (player.upg.crit_core >= 3 ? 0.2 : 0) + (player.upg.crit_core >= 5 ? 0.2 : 0) + (player.upg.thruster || 0) * 0.15;
      finalDmg = Math.round(dmg * critMult);
      VFX.spawnText(target.x + (Math.random() - 0.5) * 24, target.y - 16, `⚡${finalDmg}!`, '#fef08a', 15, 0.45);
    }

    target.hp -= finalDmg;
    target.flash = 0.055;
    target.recoil = 1.0; // Squash & knockback recoil juice!
    AudioSys.playHit(isCrit || finalDmg >= 32);
    if (allowChain) triggerChainLightning(target.x, target.y, target);

    // Check Boss 3-Phase Transition! (Phase 1 -> Phase 2 Split Bombs & Mines -> Phase 3 Ultimate Summon & Storm!)
    if (target === activeEliteOrBoss && target.isBoss && target.hp > 0 && target.phasesLeft > 0 && target.hp <= target.nextPhaseHp) {
      target.phasesLeft--;
      target.bossPhase = 3 - target.phasesLeft; // 2 then 3
      target.nextPhaseHp = target.maxHp * (target.phasesLeft / 3);
      spawnPinyinDrones(target);
      VFX.spawnRing(target.x, target.y, 180, target.bossPhase === 3 ? '#fbbf24' : '#f97316', 7, 0.38);
      const phaseMsg = target.bossPhase === 2
        ? '🔥 BOSS 二阶段！分裂炸弹与封锁雷阵启动！快破盾！'
        : '🚨 BOSS 终极三阶段！机械军团召唤 + 全屏风暴！';
      showBanner(phaseMsg, 'warn', 2800);
      return;
    }

    if (target.hp <= 0) {
      if (drones.includes(target)) onDroneDestroyed(target);
      else if (target === activeEliteOrBoss) onEliteOrBossDestroyed(target);
      else onEnemyDestroyed(target);
    }
  }

  function onDroneDestroyed(drone) {
    const idx = drones.indexOf(drone);
    if (idx >= 0) drones.splice(idx, 1);

    if (drone.isCorrect) {
      // CORRECT PINYIN! Shatter Elite/Boss Hex Shield!
      runCorrect++;
      score += 350;
      AudioSys.playShieldBreak();
      hitStop = 0.06;
      shakeTrauma = 0.65;
      VFX.spawnExplosion(drone.x, drone.y, 1.3, ['#ffffff', '#6ee7b7', '#38bdf8', '#fde047']);
      drones.length = 0; // Remove remaining wrong drone cleanly
      if (activeEliteOrBoss) {
        activeEliteOrBoss.shielded = false;
        activeEliteOrBoss.vulnTimer = activeEliteOrBoss.vulnMax;
        VFX.spawnShieldLance(drone.x, drone.y, activeEliteOrBoss.x, activeEliteOrBoss.y);
        VFX.spawnHexShatter(activeEliteOrBoss.x, activeEliteOrBoss.y, activeEliteOrBoss.r + 18);
        VFX.spawnText(activeEliteOrBoss.x, activeEliteOrBoss.y - 30, '⚡ 破盾成功！全力输出！', '#fef08a', 22, 1.2);
      }
    } else {
      // WRONG PINYIN! Warning + Penalty Ring + Refresh New Word!
      runWrong++;
      AudioSys.playWrongPinyin();
      shakeTrauma = 0.55;
      VFX.spawnExplosion(drone.x, drone.y, 1.1, ['#ffffff', '#fda4af', '#f43f5e', '#9f1239']);
      VFX.spawnText(drone.x, drone.y, '✕ 拼音错了！', '#fb7185', 22, 1.1);
      if (activeEliteOrBoss && activeEliteOrBoss.wordObj) {
        const w = activeEliteOrBoss.wordObj;
        if (!wrongWords.some(item => item.word === w.word)) {
          wrongWords.push({ word: w.word, pinyin: w.pinyin });
        }
        // Dodgable crimson warning ring with clear gaps
        for (let i = 0; i < 10; i++) {
          const ang = (Math.PI * 2 * i) / 10 + 0.15;
          enemyBullets.push({
            x: activeEliteOrBoss.x, y: activeEliteOrBoss.y,
            vx: Math.cos(ang) * 190, vy: Math.sin(ang) * 190,
            r: 7, color: '#f43f5e'
          });
        }
        showBanner(`✕ 正确读音：${w.word} (${w.pinyin}) · 已刷新新题！`, 'warn', 2600);
        spawnPinyinDrones(activeEliteOrBoss);
      }
    }
    updateHUD();
  }

  function onEnemyDestroyed(e) {
    const idx = enemies.indexOf(e);
    if (idx >= 0) enemies.splice(idx, 1);
    score += e.score;
    AudioSys.playExplode(e.kind === 'battery' ? 1.4 : 0.9);
    VFX.spawnExplosion(e.x, e.y, e.kind === 'battery' ? 1.4 : 1.0);
    if (e.kind === 'battery') shakeTrauma = Math.max(shakeTrauma, 0.35);

    // Drop XP Crystals
    const orbCount = e.kind === 'battery' ? 5 : 2;
    for (let i = 0; i < orbCount; i++) {
      xpOrbs.push({
        x: e.x + (Math.random() - 0.5) * 26,
        y: e.y + (Math.random() - 0.5) * 26,
        vx: (Math.random() - 0.5) * 90,
        vy: -50 + Math.random() * 60,
        val: Math.ceil(e.xp / orbCount),
        big: e.kind === 'battery'
      });
    }

    // Slime splits into 2 mini slimes!
    if (e.kind === 'slime' && e.canSplit) {
      [-1, 1].forEach((dir) => {
        enemies.push({
          kind: 'slime_mini', sprite: 'enemy_slime',
          x: e.x + dir * 22, y: e.y,
          vx: dir * 65, vy: 110,
          r: 17, size: 40, hp: Math.round(e.maxHp * 0.45), maxHp: Math.round(e.maxHp * 0.45),
          xp: 6, score: 50, flash: 0, fireCd: 99, t: 0, canSplit: false
        });
      });
    }
    updateHUD();
  }

  function onEliteOrBossDestroyed(host) {
    score += host.score;
    runCores += host.cores;
    AudioSys.playExplode(host.isBoss ? 2.4 : 1.8);
    hitStop = host.isBoss ? 0.09 : 0.06;
    shakeTrauma = host.isBoss ? 1.0 : 0.7;
    VFX.spawnExplosion(host.x, host.y, host.isBoss ? 2.6 : 1.8, ['#ffffff', '#fef08a', '#38bdf8', '#f97316']);
    VFX.spawnText(host.x, host.y, `+${host.cores} 💎星核!`, '#fef08a', 24, 1.4);

    for (let i = 0; i < (host.isBoss ? 14 : 7); i++) {
      xpOrbs.push({
        x: host.x + (Math.random() - 0.5) * 80,
        y: host.y + (Math.random() - 0.5) * 60,
        vx: (Math.random() - 0.5) * 140,
        vy: -90 + Math.random() * 80,
        val: Math.ceil(host.xp / (host.isBoss ? 14 : 7)),
        big: true
      });
    }

    const wasBoss = host.isBoss;
    activeEliteOrBoss = null;
    drones.length = 0;
    enemyBullets.length = 0;

    if (wasBoss) {
      if (!endlessMode && sectorIdx >= 2) {
        finishRun(true);
        return;
      }
      sectorIdx++;
      waveNum++;
      sectorElapsed = 0;
      elitesSpawned = 0;
      bossSpawned = false;
      const nextName = endlessMode ? `🔥 无尽·第 ${waveNum} 波` : `${SECTORS[Math.min(2, sectorIdx)].name} · 第 ${waveNum} 波`;
      showBanner(`🎉 击败 Boss！进入 ${nextName}（强度 ×${getHpScale().toFixed(1)}）`, 'evo', 2800);
    } else {
      waveNum++;
      showBanner(`🌊 精英击破！进入第 ${waveNum} 波 · 强度 ×${getHpScale().toFixed(1)}`, 'evo', 2400);
    }
    updateHUD();
  }

  function hurtPlayer(dmg = 1) {
    if (player.invuln > 0) return;
    player.invuln = 1.35;
    AudioSys.playPlayerHurt();
    shakeTrauma = dmg >= 2 ? 0.95 : 0.75;
    hitStop = 0.05;
    VFX.spawnRing(player.x, player.y, 110, '#f43f5e', 5, 0.28);

    let rem = dmg;
    if (player.shield > 0) {
      const absorbed = Math.min(player.shield, rem);
      player.shield -= absorbed;
      rem -= absorbed;
      VFX.spawnText(player.x, player.y - 36, `🛡️ 护盾 -${absorbed}`, '#38bdf8', 18, 0.9);
    }
    if (rem > 0) {
      player.hp = Math.max(0, player.hp - rem);
      VFX.spawnText(player.x, player.y - 54, `-${rem} ❤️`, '#fb7185', 20, 0.9);
    }
    updateHUD();
    if (player.hp <= 0) {
      // Trigger dramatic 1.85s Aircraft Crash NG Animation before Settlement Page!
      state = 'dying';
      dyingTimer = 1.85;
      dyingBlastTick = 0;
      dyingRot = 0;
      player.beamState = null;
      hitStop = 0.08;
      shakeTrauma = 1.0;
      AudioSys.playExplode(2.0);
      VFX.triggerScreenFlash('#f43f5e', 0.38);
      VFX.spawnExplosion(player.x, player.y, 1.4, ['#ffffff', '#fda4af', '#f43f5e', '#9f1239'], 'red');
      VFX.spawnText(player.x, player.y - 44, '⚠ 引擎失控！MAYDAY!', '#fda4af', 22, 1.1);
    }
  }

  // ---- Main Update Loop ----
  function update(dt) {
    time += dt;
    scrollY = (scrollY + (state === 'playing' ? 115 : 42) * dt) % (H * 2);
    for (const st of stars) {
      st.y += st.spd * (state === 'playing' ? 1 : 0.4) * dt;
      if (st.y > H) { st.y = -10; st.x = Math.random() * W; }
    }

    if (state === 'dying' && player) {
      // Dramatic NG Crash Sequence: spiraling descent + staggered wing blasts + final meltdown!
      if (hitStop > 0) { hitStop -= dt; return; }
      shakeTrauma = Math.max(0, shakeTrauma - dt * 1.1);
      dyingTimer -= dt;
      dyingBlastTick -= dt;
      dyingRot += dt * 4.8;
      player.y += 95 * dt;
      player.x += Math.sin(time * 16) * 65 * dt;
      if (dyingTimer > 0.65 && dyingBlastTick <= 0) {
        dyingBlastTick = 0.24;
        const ox = (Math.random() - 0.5) * 56, oy = (Math.random() - 0.5) * 48;
        AudioSys.playExplode(1.1);
        VFX.spawnExplosion(player.x + ox, player.y + oy, 1.0, ['#ffffff', '#fde047', '#f97316', '#ef4444'], 'orange');
      }
      if (dyingTimer <= 0.65 && !player.finalDetonated) {
        player.finalDetonated = true;
        shakeTrauma = 1.2;
        AudioSys.playExplode(2.8);
        VFX.triggerScreenFlash('#ffffff', 0.5);
        VFX.spawnExplosion(player.x, player.y, 3.0, ['#ffffff', '#fef08a', '#f97316', '#f43f5e'], 'orange');
        VFX.spawnText(W / 2, Math.max(220, player.y - 30), '💥 战机坠毁 · NG！', '#fda4af', 32, 1.4);
      }
      VFX.update(dt);
      if (dyingTimer <= 0) finishRun(false);
      return;
    }

    if (state !== 'playing' || !player) return;

    if (hitStop > 0) {
      hitStop -= dt;
      return;
    }
    shakeTrauma = Math.max(0, shakeTrauma - dt * 1.9);

    // Player Movement (Keyboard + Mouse Follow)
    let kx = 0, ky = 0;
    if (keys['ArrowLeft'] || keys['KeyA']) kx -= 1;
    if (keys['ArrowRight'] || keys['KeyD']) kx += 1;
    if (keys['ArrowUp'] || keys['KeyW']) ky -= 1;
    if (keys['ArrowDown'] || keys['KeyS']) ky += 1;
    if (kx || ky) {
      const m = Math.hypot(kx, ky);
      player.x += (kx / m) * player.speed * dt;
      player.y += (ky / m) * player.speed * dt;
      mouseTarget.x = player.x; mouseTarget.y = player.y;
    } else if (pointerMode === 'mouse' && pointerActive) {
      player.x += (mouseTarget.x - player.x) * Math.min(1, dt * 16);
      player.y += (mouseTarget.y - player.y) * Math.min(1, dt * 16);
    }
    player.x = Math.max(32, Math.min(W - 32, player.x));
    player.y = Math.max(Math.max(110, getHudBottomCanvasY() + 26), Math.min(H - 46, player.y));

    if (player.invuln > 0) player.invuln -= dt;
    if (player.recoilY > 0) player.recoilY = Math.max(0, player.recoilY - dt * 28);

    // Shield Auto-Regen at Lv.3
    if (player.upg.shield >= 3 && player.shield < player.maxShield) {
      player.shieldRegenTimer += dt;
      if (player.shieldRegenTimer >= 14) {
        player.shieldRegenTimer = 0;
        player.shield++;
        VFX.spawnRing(player.x, player.y, 70, '#38bdf8', 3, 0.25);
        updateHUD();
      }
    }

    // Wingtip Energy Ribbons for Tier 2+
    if (player.tier >= 2) {
      const wingSpan = player.tier >= 5 ? 44 : player.tier >= 4 ? 36 : 24;
      player.leftRibbon.push({ x: player.x - wingSpan, y: player.y + 16 });
      player.rightRibbon.push({ x: player.x + wingSpan, y: player.y + 16 });
      if (player.leftRibbon.length > 10) player.leftRibbon.shift();
      if (player.rightRibbon.length > 10) player.rightRibbon.shift();
    }

    // Fire Weapons
    firePlayerWeapons(dt);

    // Orbiting Sawblades (High melee damage shredder — FIX: does NOT make player invincible to bullets!)
    if (player.upg.saw > 0) {
      const lv = player.upg.saw;
      player.sawAngle += (4.0 + lv * 1.1) * dt;
      const count = lv === 1 ? 2 : lv === 2 ? 3 : 4;
      const orbitR = 64 + lv * 8;
      const sawDmg = Math.round((10 + lv * 6) * TIER_INFO[player.tier].dmgMult);
      for (let i = 0; i < count; i++) {
        const a = player.sawAngle + (Math.PI * 2 * i) / count;
        const sx = player.x + Math.cos(a) * orbitR;
        const sy = player.y + Math.sin(a) * orbitR;
        for (const e of enemies) {
          if (Math.hypot(e.x - sx, e.y - sy) < e.r + 16) {
            if (!e.sawCd || e.sawCd <= 0) {
              e.sawCd = 0.22;
              damageTarget(e, sawDmg, false);
              VFX.spawnHitImpact(sx, sy, 'gold', 0.8);
            }
          }
        }
        if (activeEliteOrBoss && !activeEliteOrBoss.shielded) {
          if (Math.hypot(activeEliteOrBoss.x - sx, activeEliteOrBoss.y - sy) < activeEliteOrBoss.r + 16) {
            if (!activeEliteOrBoss.sawCd || activeEliteOrBoss.sawCd <= 0) {
              activeEliteOrBoss.sawCd = 0.22;
              damageTarget(activeEliteOrBoss, sawDmg, false);
              VFX.spawnHitImpact(sx, sy, 'gold', 0.8);
            }
          }
        }
      }
    }

    // Sector Pacing & Smooth Time-Scaled Spawning (pauses mobs during Shield Quiz Focus!)
    sectorElapsed += dt;
    totalElapsed += dt;
    if (!activeEliteOrBoss) {
      waveTimer -= dt;
      if (waveTimer <= 0) {
        spawnRegularWave(false);
        waveTimer = Math.max(0.72, 1.38 - sectorIdx * 0.14 - (player.tier - 1) * 0.10);
      }
      const eliteLimit = sectorIdx >= 2 ? 3 : 2;
      const nextEliteTime = 16 + elitesSpawned * 24;
      if (elitesSpawned < eliteLimit && sectorElapsed >= nextEliteTime) {
        elitesSpawned++;
        spawnElite();
      } else if (elitesSpawned >= eliteLimit && !bossSpawned && sectorElapsed >= nextEliteTime + 6) {
        bossSpawned = true;
        spawnBoss();
      }
    } else if (!activeEliteOrBoss.shielded) {
      // Only spawn escort bees during UNSHIELDED combat phase (never clutter the screen during Pinyin Quiz!)
      activeEliteOrBoss.supportCd -= dt;
      if (activeEliteOrBoss.supportCd <= 0) {
        activeEliteOrBoss.supportCd = Math.max(1.85, 3.0 - sectorIdx * 0.35);
        spawnRegularWave(true);
      }
    }

    // Update Player Bullets
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      if (b.kind === 'missile') {
        b.life -= dt;
        const tgt = findBestTarget(b.x, b.y);
        if (tgt) {
          const desired = Math.atan2(tgt.y - b.y, tgt.x - b.x);
          const cur = Math.atan2(b.vy, b.vx);
          let diff = desired - cur;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          const nextAng = cur + Math.max(-7.5 * dt, Math.min(7.5 * dt, diff));
          const spd = 610;
          b.vx = Math.cos(nextAng) * spd;
          b.vy = Math.sin(nextAng) * spd;
        }
        b.trail.push({ x: b.x, y: b.y });
        if (b.trail.length > 9) b.trail.shift();
      } else if (b.trail) {
        b.trail.push({ x: b.x, y: b.y });
        if (b.trail.length > 5) b.trail.shift();
      }

      b.x += b.vx * dt;
      b.y += b.vy * dt;

      if (b.y < -100 || b.y > H + 60 || b.x < -60 || b.x > W + 60 || (b.life !== undefined && b.life <= 0)) {
        bullets.splice(i, 1);
        continue;
      }

      // Collision check against enemies, drones, elite/boss
      let consumed = false;
      const allTargets = [...enemies, ...drones];
      if (activeEliteOrBoss) allTargets.push(activeEliteOrBoss);

      for (const t of allTargets) {
        if (t.hp <= 0) continue;
        // Anti-misfire: auto-weapons never lock wrong drone; stray spread bullets from opposite half skip wrong drone
        if (drones.includes(t) && !t.isCorrect) {
          if (b.kind === 'missile' || b.fromWing) {
            if (!isAllowedDroneTarget(t)) continue;
          } else {
            const playerLeft = player.x < W / 2;
            const droneLeft = t.x < W / 2;
            if (playerLeft !== droneLeft) continue;
          }
        }
        if (b.hitSet && b.hitSet.has(t)) continue;

        if (Math.hypot(t.x - b.x, t.y - b.y) < t.r + b.r) {
          if (b.kind === 'cannon') {
            VFX.spawnExplosion(b.x, b.y, 1.15, ['#ffffff', '#fef08a', '#f97316', '#ef4444']);
            AudioSys.playExplode(0.85);
            // Blast radius hits enemies & unshielded boss (never splashes wrong drone!)
            for (const sub of allTargets) {
              if (drones.includes(sub) && sub !== t && !sub.isCorrect) continue;
              if (Math.hypot(sub.x - b.x, sub.y - b.y) <= b.blastR + sub.r) {
                damageTarget(sub, b.dmg, sub === t);
              }
            }
            if (b.cluster) {
              for (let c = 0; c < 4; c++) {
                const ang = (Math.PI / 2) * c + Math.PI / 4;
                bullets.push({
                  kind: 'plasma', x: b.x, y: b.y,
                  vx: Math.cos(ang) * 440, vy: Math.sin(ang) * 440,
                  dmg: Math.round(b.dmg * 0.45), r: 5, life: 0.28, color: '#fb923c', trail: []
                });
              }
            }
            consumed = true;
            break;
          } else {
            VFX.spawnHitImpact(b.x, b.y, b.bloom || 'cyan', b.kind === 'crescent' ? 1.25 : 0.9);
            damageTarget(t, b.dmg, true);
            if (b.forceVolt) triggerChainLightning(b.x, b.y, t);
            if (b.pierce) {
              b.hitSet.add(t);
              if (b.hitSet.size >= b.pierce) consumed = true;
            } else {
              consumed = true;
              break;
            }
          }
        }
      }
      if (consumed) bullets.splice(i, 1);
    }

    // Update Regular Enemies (dynamic crowd brake: more enemies on screen -> slower vertical descent!)
    const crowdSlow = Math.max(0.62, 1 / (1 + Math.max(0, enemies.length - 8) * 0.025));
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      e.t += dt;
      if (e.flash > 0) e.flash -= dt;
      if (e.recoil > 0) e.recoil = Math.max(0, e.recoil - dt * 9);
      if (e.sawCd > 0) e.sawCd -= dt;

      if (e.kind === 'beetle') {
        e.x += Math.sin(e.t * 3.1) * 115 * dt;
        e.y += e.vy * crowdSlow * dt;
      } else if (e.kind === 'ufo' || e.kind === 'prism') {
        if (e.y < e.targetY) e.y += e.vy * crowdSlow * dt;
        else if (e.kind === 'ufo') {
          e.x += e.vx * dt;
          if (e.x < 50 || e.x > W - 50) e.vx *= -1;
        } else {
          // Prism sniper slowly tracks player X before locking beam
          if (e.laserWarn <= 0 && e.laserActive <= 0) {
            e.x += (player.x - e.x) * Math.min(1, dt * 1.8);
          }
        }
      } else if (e.kind === 'bomber') {
        e.x += e.vx * dt;
        e.y += e.vy * crowdSlow * dt;
        if (e.x < -70 || e.x > W + 70) { enemies.splice(i, 1); continue; }
      } else if (e.kind === 'spinner') {
        // Curved spiral vortex path!
        e.x += Math.cos(e.t * 3.6) * 155 * dt;
        e.y += e.vy * crowdSlow * dt;
        e.x = Math.max(36, Math.min(W - 36, e.x));
      } else if (e.kind === 'saw') {
        if (e.y < 130) {
          e.y += e.vy * crowdSlow * dt;
        } else if (e.telegraph > 0) {
          e.telegraph -= dt;
          e.x += (player.x - e.x) * Math.min(1, dt * 3.5);
        } else {
          e.dashing = true;
          e.y += 580 * crowdSlow * dt;
        }
      } else {
        e.x += e.vx * dt;
        e.y += e.vy * crowdSlow * dt;
      }

      // Prism sniper laser update
      if (e.kind === 'prism') {
        if (e.laserWarn > 0) e.laserWarn -= dt;
        else if (e.laserActive > 0) {
          e.laserActive -= dt;
          if (Math.abs(player.x - e.x) < 18 && player.y > e.y) hurtPlayer(getEnemyDmg(true));
        }
      }

      // Enemy Firing (10 diverse enemy attack behaviors!)
      e.fireCd -= dt;
      if (e.fireCd <= 0 && e.y > 40 && e.y < H - 220) {
        const spdS = getAtkSpeedScale();
        const bSpd = Math.min(440, 275 * Math.sqrt(spdS));
        if (e.kind === 'bee') {
          e.fireCd = 2.6 / spdS;
          enemyBullets.push({ x: e.x, y: e.y + 14, vx: 0, vy: bSpd, r: 5.5, dmg: 1, color: '#fb7185' });
        } else if (e.kind === 'beetle') {
          e.fireCd = 1.6 / spdS;
          const a = Math.atan2(player.y - e.y, player.x - e.x);
          enemyBullets.push({ x: e.x, y: e.y + 16, vx: Math.cos(a) * bSpd, vy: Math.sin(a) * bSpd, r: 6.5, dmg: getEnemyDmg(false), color: '#f97316' });
        } else if (e.kind === 'ufo') {
          e.fireCd = 1.7 / spdS;
          for (let k = 0; k < 4; k++) {
            const a = (Math.PI / 2) * k + Math.PI / 4 + e.t * 0.3;
            enemyBullets.push({ x: e.x, y: e.y, vx: Math.cos(a) * (bSpd * 0.92), vy: Math.sin(a) * (bSpd * 0.92), r: 6.5, dmg: getEnemyDmg(false), color: '#ec4899' });
          }
        } else if (e.kind === 'battery') {
          e.fireCd = 1.5 / spdS;
          const heavyDmg = getEnemyDmg(true);
          for (let k = -1; k <= 1; k++) {
            const a = Math.PI / 2 + k * 0.32;
            enemyBullets.push({ x: e.x, y: e.y + 20, vx: Math.cos(a) * bSpd, vy: Math.sin(a) * bSpd, r: heavyDmg > 1 ? 9 : 7, dmg: heavyDmg, color: heavyDmg > 1 ? '#c026d3' : '#ef4444' });
          }
        } else if (e.kind === 'mortar') {
          // Fires MID-AIR SPLIT BOMB that explodes into 6 radial bullets!
          e.fireCd = 2.2 / spdS;
          enemyBullets.push({
            x: e.x, y: e.y + 22, vx: (Math.random() - 0.5) * 40, vy: 195,
            r: 11, dmg: getEnemyDmg(true), color: '#f97316',
            splitY: Math.min(H - 220, e.y + 210 + Math.random() * 110), splitCount: 6
          });
        } else if (e.kind === 'bomber') {
          // Drops Area-Denial Proximity Mine on the battlefield!
          e.fireCd = 1.15 / spdS;
          mines.push({
            x: Math.max(48, Math.min(W - 48, e.x)),
            y: Math.min(H - 140, Math.max(240, player.y + (Math.random() - 0.5) * 140)),
            r: 58, fuse: 1.45, maxFuse: 1.45, dmg: getEnemyDmg(true)
          });
        } else if (e.kind === 'prism' && e.y >= e.targetY - 8) {
          e.fireCd = 2.6 / spdS;
          e.laserWarn = 0.82;
          e.laserActive = 0.42;
        } else if (e.kind === 'spinner') {
          // 4-way rotating pinwheel danmaku!
          e.fireCd = 1.15 / spdS;
          for (let k = 0; k < 4; k++) {
            const a = e.t * 2.2 + (Math.PI / 2) * k;
            enemyBullets.push({ x: e.x, y: e.y, vx: Math.cos(a) * (bSpd * 0.85), vy: Math.sin(a) * (bSpd * 0.85), r: 6, dmg: 1, color: '#2dd4bf' });
          }
        }
      }

      // Collide with player core hitbox (forgiving 11px core!)
      if (Math.hypot(e.x - player.x, e.y - player.y) < e.r + 11) {
        hurtPlayer();
      }
      if (e.y > H + 70) enemies.splice(i, 1);
    }

    // Update Active Elite / Boss & Pinyin Drones
    if (activeEliteOrBoss) {
      const h = activeEliteOrBoss;
      h.t += dt;
      if (h.flash > 0) h.flash -= dt;
      if (h.sawCd > 0) h.sawCd -= dt;
      if (h.shieldPulse > 0) h.shieldPulse -= dt;
      if (h.introLock > 0) h.introLock -= dt;

      // Dynamically keep Elite/Boss & Pinyin drones safely below the real DOM #hud (incl. Question Bar)
      const desiredTargetY = Math.min(390, Math.max(220, getHudBottomCanvasY() + (h.isBoss ? 122 : 86)));
      h.targetY = desiredTargetY;
      if (Math.abs(h.y - h.targetY) > 2) {
        h.y += h.y < h.targetY ? Math.min(h.targetY - h.y, 180 * dt) : Math.max(h.targetY - h.y, -140 * dt);
      } else {
        h.y = h.targetY;
        h.x = W / 2 + Math.sin(h.t * (h.isBoss ? 0.75 : 1.05)) * (h.isBoss ? 88 : 65);
      }

      // Vulnerable countdown -> re-shield if timeout!
      if (!h.shielded) {
        h.vulnTimer -= dt;
        if (h.vulnTimer <= 0) {
          spawnPinyinDrones(h);
          VFX.spawnRing(h.x, h.y, h.r + 50, '#38bdf8', 5, 0.3);
          showBanner('🛡️ 护盾重新启动！快找新词的正确拼音！', 'warn', 2200);
        }
      }

      // QUIZ FOCUS MODE: Zero distracting danmaku while shielded so student can read the Chinese word clearly!
      // Once shield is SHATTERED, Boss unleashes MASSIVE arcade danmaku barrages!
      h.fireCd -= dt;
      if (!h.shielded && h.fireCd <= 0 && h.y >= h.targetY - 10) {
        const spdS = getAtkSpeedScale();
        const bSpd = Math.min(370, 225 * Math.sqrt(spdS));
        const heavyDmg = getEnemyDmg(true);
        if (!h.isBoss) {
          h.fireCd = 1.25 / spdS;
          const baseA = Math.atan2(player.y - h.y, player.x - h.x);
          for (let k = -2; k <= 2; k++) {
            const a = baseA + k * 0.24;
            enemyBullets.push({ x: h.x, y: h.y + 30, vx: Math.cos(a) * bSpd, vy: Math.sin(a) * bSpd, r: 7, dmg: getEnemyDmg(false), color: '#f43f5e' });
          }
        } else {
          // 3-PHASE BOSS ATTACK AI: Each phase uses completely different danmaku & battlefield hazards!
          h.patternIdx = (h.patternIdx + 1) % 3;
          const ph = h.bossPhase || 1;
          if (ph === 1) {
            // PHASE 1: Spiral Flower + Aimed Spread + Escort Pair
            if (h.patternIdx === 0) {
              h.fireCd = 0.95 / spdS;
              const n = 14 + sectorIdx * 3;
              for (let k = 0; k < n; k++) {
                const a = Math.PI * 0.08 + (Math.PI * 0.84 * k) / (n - 1) + Math.sin(h.t * 2) * 0.14;
                enemyBullets.push({ x: h.x, y: h.y + 36, vx: Math.cos(a) * bSpd, vy: Math.sin(a) * bSpd, r: 7, dmg: getEnemyDmg(false), color: '#ec4899' });
              }
            } else {
              h.fireCd = 1.05 / spdS;
              const half = 4 + Math.min(2, sectorIdx);
              const baseA = Math.atan2(player.y - h.y, player.x - h.x);
              for (let k = -half; k <= half; k++) {
                const a = baseA + k * 0.15;
                enemyBullets.push({ x: h.x, y: h.y + 40, vx: Math.cos(a) * (bSpd * 1.08), vy: Math.sin(a) * (bSpd * 1.08), r: 7, dmg: getEnemyDmg(false), color: '#f97316' });
              }
            }
          } else if (ph === 2) {
            // PHASE 2: MID-AIR SPLIT BOMBS + AREA-DENIAL PROXIMITY MINES!
            if (h.patternIdx === 0) {
              h.fireCd = 1.25 / spdS;
              [-80, 0, 80].forEach((ox) => {
                enemyBullets.push({
                  x: h.x + ox, y: h.y + 35, vx: ox * 0.45, vy: 215,
                  r: 12, dmg: heavyDmg, color: '#f97316',
                  splitY: 420 + Math.random() * 140, splitCount: 8 + sectorIdx * 2
                });
              });
            } else if (h.patternIdx === 1) {
              // Summon 3-4 pulsing proximity bombs locking player movement lanes!
              h.fireCd = 1.45 / spdS;
              const mCount = 3 + (sectorIdx >= 1 ? 1 : 0);
              for (let m = 0; m < mCount; m++) {
                mines.push({
                  x: 70 + Math.random() * (W - 140),
                  y: 440 + Math.random() * (H - 540),
                  r: 64, fuse: 1.4, maxFuse: 1.4, dmg: heavyDmg
                });
              }
            } else {
              h.fireCd = 1.0 / spdS;
              const n = 18;
              for (let k = 0; k < n; k++) {
                const a = (Math.PI * 2 * k) / n + h.t;
                enemyBullets.push({ x: h.x, y: h.y + 20, vx: Math.cos(a) * (bSpd * 0.92), vy: Math.sin(a) * (bSpd * 0.92), r: 6.5, dmg: getEnemyDmg(false), color: '#a855f7' });
              }
            }
          } else {
            // PHASE 3 (ULTIMATE): SPLIT BOMBS + MINES + LASER COLUMN + MINION SUMMON + 20-RING STORM!
            if (h.patternIdx === 0) {
              h.fireCd = 1.15 / spdS;
              [-95, 95].forEach((ox) => {
                enemyBullets.push({
                  x: h.x + ox, y: h.y + 35, vx: ox * 0.4, vy: 225,
                  r: 12, dmg: heavyDmg, color: '#f43f5e',
                  splitY: 450 + Math.random() * 120, splitCount: 10
                });
              });
              // Summon 3 fast escort minions!
              spawnRegularWave(true);
            } else if (h.patternIdx === 1) {
              h.fireCd = 1.5 / spdS;
              h.laserWarn = 0.72;
              h.laserActive = 0.55;
              h.laserX = player.x;
              for (let m = 0; m < 3; m++) {
                mines.push({
                  x: 75 + Math.random() * (W - 150),
                  y: 460 + Math.random() * (H - 560),
                  r: 66, fuse: 1.35, maxFuse: 1.35, dmg: heavyDmg
                });
              }
            } else {
              h.fireCd = 0.95 / spdS;
              const n = 20 + sectorIdx * 2;
              for (let k = 0; k < n; k++) {
                const a = (Math.PI * 2 * k) / n + h.t * 1.4;
                enemyBullets.push({ x: h.x, y: h.y + 25, vx: Math.cos(a) * (bSpd * 0.96), vy: Math.sin(a) * (bSpd * 0.96), r: 7, dmg: heavyDmg, color: '#ec4899' });
              }
            }
          }
        }
      }

      // Boss Telegraphed Laser
      if (h.isBoss && (h.laserWarn > 0 || h.laserActive > 0)) {
        if (h.laserWarn > 0) {
          h.laserWarn -= dt;
        } else if (h.laserActive > 0) {
          h.laserActive -= dt;
          if (Math.abs(player.x - h.laserX) < 26 && player.y > h.y) {
            hurtPlayer();
          }
        }
      }

      // Update Pinyin Drones smoothly into wide flanking positions (kept in clear middle zone)
      const droneTargetY = Math.min(H * 0.56, h.targetY + (h.isBoss ? 132 : 114));
      for (const d of drones) {
        if (d.flash > 0) d.flash -= dt;
        d.targetY = droneTargetY;
        d.bobPhase += dt * 3.2;
        d.x += (d.targetX - d.x) * Math.min(1, dt * 6);
        const ty = d.targetY + Math.sin(d.bobPhase) * 9;
        d.y += (ty - d.y) * Math.min(1, dt * 6);
      }
    }
    updateQuestionBar();

      // Update Enemy Bullets (including Mid-Air Split Bombs!)
    for (let i = enemyBullets.length - 1; i >= 0; i--) {
      const eb = enemyBullets[i];
      eb.x += eb.vx * dt;
      eb.y += eb.vy * dt;
      // Mid-air split bomb detonation!
      if (eb.splitY && eb.y >= eb.splitY) {
        VFX.spawnExplosion(eb.x, eb.y, 0.9, ['#ffffff', '#fde047', '#f97316', '#f43f5e'], 'orange');
        AudioSys.playExplode(0.75);
        const cnt = eb.splitCount || 8;
        for (let k = 0; k < cnt; k++) {
          const a = (Math.PI * 2 * k) / cnt + time;
          enemyBullets.push({ x: eb.x, y: eb.y, vx: Math.cos(a) * 205, vy: Math.sin(a) * 205, r: 6.5, dmg: 1, color: '#f43f5e' });
        }
        enemyBullets.splice(i, 1);
        continue;
      }
      if (Math.hypot(eb.x - player.x, eb.y - player.y) < eb.r + 10) {
        enemyBullets.splice(i, 1);
        hurtPlayer(eb.dmg || 1);
        continue;
      }
      if (eb.y > H + 30 || eb.y < -40 || eb.x < -40 || eb.x > W + 40) {
        enemyBullets.splice(i, 1);
      }
    }

    // Update Area-Denial Proximity Mines (countdown -> AoE explosion!)
    for (let i = mines.length - 1; i >= 0; i--) {
      const m = mines[i];
      m.fuse -= dt;
      if (m.fuse <= 0) {
        VFX.spawnExplosion(m.x, m.y, 1.45, ['#ffffff', '#fda4af', '#f43f5e', '#9f1239'], 'red');
        AudioSys.playExplode(1.2);
        if (Math.hypot(player.x - m.x, player.y - m.y) < m.r + 8) {
          hurtPlayer(m.dmg || 1);
        }
        mines.splice(i, 1);
      }
    }

    // Update XP Orbs (Magnetic Pull!)
    const magR = player.upg.magnet >= 3 ? 999 : player.upg.magnet === 2 ? 270 : player.upg.magnet === 1 ? 190 : 120;
    for (let i = xpOrbs.length - 1; i >= 0; i--) {
      const o = xpOrbs[i];
      const dx = player.x - o.x, dy = player.y - o.y;
      const dist = Math.hypot(dx, dy) || 1;
      if (dist < magR) {
        const pull = 540 + (1 - Math.min(1, dist / magR)) * 420;
        o.vx = (dx / dist) * pull;
        o.vy = (dy / dist) * pull;
      } else {
        o.vx *= Math.pow(0.2, dt);
        o.vy = Math.min(145, o.vy + 220 * dt);
      }
      o.x += o.vx * dt;
      o.y += o.vy * dt;
      if (dist < 28) {
        AudioSys.playXpPickup();
        gainXp(o.val);
        xpOrbs.splice(i, 1);
      } else if (o.y > H + 40) {
        xpOrbs.splice(i, 1);
      }
    }

    VFX.update(dt);
  }

  // ---- Render Loop (Zero-shadowBlur Crisp Arcade Rendering) ----
  function render() {
    ctx.save();
    if (shakeTrauma > 0) {
      const mag = shakeTrauma * shakeTrauma * 11;
      ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
    }

    // 1. Deep-space scrolling Dreamina backdrop (cropped top 10% to remove AI badge + mirror-tiled for zero seam!)
    const bg = VFX.sprites.backdrop_space;
    if (bg) {
      const cropY = Math.round(bg.height * 0.10);
      const cropH = bg.height - cropY;
      const period = H * 2;
      const offset = scrollY % period;
      // Tile A (normal)
      const drawNormal = (dy) => ctx.drawImage(bg, 0, cropY, bg.width, cropH, 0, dy, W, H);
      // Tile B (vertically mirrored so top/bottom seams match 100% seamlessly)
      const drawFlipped = (dy) => {
        ctx.save();
        ctx.translate(0, dy + H);
        ctx.scale(1, -1);
        ctx.drawImage(bg, 0, cropY, bg.width, cropH, 0, 0, W, H);
        ctx.restore();
      };
      drawNormal(offset - period);
      drawFlipped(offset - H);
      drawNormal(offset);
      drawFlipped(offset + H);
    } else {
      ctx.fillStyle = '#070b18';
      ctx.fillRect(0, 0, W, H);
    }
    const sec = SECTORS[Math.min(2, sectorIdx)];
    ctx.fillStyle = sec.tint;
    ctx.fillRect(0, 0, W, H);

    // Parallax speed stars
    ctx.strokeStyle = '#bae6fd';
    for (const st of stars) {
      ctx.globalAlpha = st.alpha;
      ctx.lineWidth = st.len > 6 ? 1.8 : 1.1;
      ctx.beginPath();
      ctx.moveTo(st.x, st.y);
      ctx.lineTo(st.x, st.y + st.len);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    if (state === 'title' || !player) {
      ctx.restore();
      return;
    }

    // 2. XP Crystals (Crisp rotating diamond core)
    for (const o of xpOrbs) {
      const r = o.big ? 8.5 : 5.5;
      ctx.save();
      ctx.translate(o.x, o.y);
      ctx.rotate(time * 4 + o.x);
      ctx.fillStyle = o.big ? '#fbbf24' : '#38bdf8';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, -r); ctx.lineTo(r * 0.72, 0); ctx.lineTo(0, r); ctx.lineTo(-r * 0.72, 0);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.restore();
    }

    // 3. Regular Enemies + Saw/Prism Telegraphs + Area-Denial Proximity Mines
    for (const m of mines) {
      const p = 1 - Math.max(0, m.fuse / m.maxFuse);
      ctx.save();
      ctx.fillStyle = `rgba(244, 63, 94, ${0.12 + p * 0.28})`;
      ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#fb7185';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([8, 6]);
      ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      // Shrinking detonation ring
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(m.x, m.y, Math.max(6, m.r * (1 - p)), 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 13px ${UI_FONT}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('💣', m.x, m.y);
      ctx.restore();
    }

    for (const e of enemies) {
      if (e.kind === 'saw' && !e.dashing && e.telegraph > 0) {
        ctx.save();
        ctx.strokeStyle = 'rgba(244, 63, 94, 0.75)';
        ctx.setLineDash([10, 8]);
        ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(e.x, H); ctx.stroke();
        ctx.restore();
      }
      if (e.kind === 'prism' && e.laserWarn > 0) {
        ctx.save();
        ctx.fillStyle = `rgba(192, 132, 252, ${0.14 + Math.sin(time * 28) * 0.1})`;
        ctx.fillRect(e.x - 14, e.y, 28, H - e.y);
        ctx.strokeStyle = '#e9d5ff';
        ctx.setLineDash([8, 6]); ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(e.x, H); ctx.stroke();
        ctx.restore();
      } else if (e.kind === 'prism' && e.laserActive > 0) {
        VFX.drawContinuousBeam(ctx, e.x, H, e.y, 12, '#e879f9', 'violet', time);
      }
      const rec = e.recoil || 0;
      const spinRot = e.kind === 'spinner' ? time * 6 : 0;
      VFX.drawSprite(ctx, e.sprite, e.x, e.y - rec * 5, e.size, e.size, e.flash > 0, spinRot, 1, null, 1 + rec * 0.14, 1 - rec * 0.12);
      if (e.hp < e.maxHp) {
        const bw = e.size * 0.72;
        ctx.fillStyle = 'rgba(15,23,42,0.85)';
        ctx.fillRect(e.x - bw / 2, e.y - e.size / 2 - 8, bw, 5);
        ctx.fillStyle = '#f43f5e';
        ctx.fillRect(e.x - bw / 2, e.y - e.size / 2 - 8, bw * Math.max(0, e.hp / e.maxHp), 5);
      }
    }

    // 4. Active Elite / Boss + Tactical Quiz Focus Spotlight Dimming + Hex Shield + Chinese Word Plaque
    if (activeEliteOrBoss) {
      const h = activeEliteOrBoss;
      if (h.shielded) {
        // Subtle spotlight dim overlay so the Chinese Word Bar & flanking Pinyin Drones pop with 100% clarity!
        ctx.fillStyle = 'rgba(4, 9, 24, 0.42)';
        ctx.fillRect(0, 0, W, H);
      }
      // Boss telegraphed laser
      if (h.isBoss && h.laserWarn > 0) {
        ctx.save();
        ctx.fillStyle = `rgba(244, 63, 94, ${0.15 + Math.sin(time * 28) * 0.12})`;
        ctx.fillRect(h.laserX - 24, h.y, 48, H - h.y);
        ctx.strokeStyle = '#fda4af';
        ctx.setLineDash([12, 8]);
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(h.laserX, h.y); ctx.lineTo(h.laserX, H); ctx.stroke();
        ctx.restore();
      } else if (h.isBoss && h.laserActive > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = '#f43f5e';
        ctx.fillRect(h.laserX - 24, h.y, 48, H - h.y);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(h.laserX - 9, h.y, 18, H - h.y);
        ctx.restore();
      }

      VFX.drawSprite(ctx, h.sprite, h.x, h.y, h.size, h.size, h.flash > 0);
      if (h.shielded) {
        VFX.drawHexShield(ctx, h.x, h.y, h.r + 16, time, h.shieldPulse);
      }

      // Boss / Elite HP Bar + Phase Indicator + Vulnerable Countdown Bar
      const barW = h.isBoss ? 240 : 140;
      const barY = h.y - h.size / 2 - 14;
      ctx.fillStyle = 'rgba(15,23,42,0.9)';
      ctx.fillRect(h.x - barW / 2, barY, barW, 11);
      ctx.fillStyle = h.shielded ? '#38bdf8' : (h.bossPhase === 3 ? '#fbbf24' : h.bossPhase === 2 ? '#f97316' : '#f43f5e');
      ctx.fillRect(h.x - barW / 2 + 1, barY + 1, (barW - 2) * Math.max(0, h.hp / h.maxHp), 9);
      if (h.isBoss) {
        // Phase divider notches at 1/3 and 2/3 + Phase Tag
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(h.x - barW / 2 + barW / 3, barY, 2, 11);
        ctx.fillRect(h.x - barW / 2 + (barW * 2) / 3, barY, 2, 11);
        ctx.fillStyle = '#fef08a';
        ctx.font = `900 11px ${UI_FONT}`;
        ctx.textAlign = 'center';
        ctx.fillText(`${h.name} · PHASE ${h.bossPhase || 1}/3`, h.x, barY - 6);
      }

      if (!h.shielded) {
        const vp = Math.max(0, h.vulnTimer / h.vulnMax);
        ctx.fillStyle = 'rgba(15,23,42,0.85)';
        ctx.fillRect(h.x - barW / 2, barY + 12, barW, 5);
        ctx.fillStyle = '#fde047';
        ctx.fillRect(h.x - barW / 2, barY + 12, barW * vp, 5);
      }

      // Chinese Word Question Bar is now rendered in crisp DOM flow inside #hud (never occluded by XP bar!)
    }

    // 5. Pinyin Shield Drones + Adaptive High-Contrast Pinyin Pills
    for (const d of drones) {
      // Energy tether line to Elite/Boss
      if (activeEliteOrBoss) {
        ctx.save();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
        ctx.setLineDash([6, 6]);
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(activeEliteOrBoss.x, activeEliteOrBoss.y); ctx.stroke();
        ctx.restore();
      }
      VFX.drawSprite(ctx, d.sprite, d.x, d.y, d.size, d.size, d.flash > 0);
      // Drone HP bar
      ctx.fillStyle = 'rgba(15,23,42,0.85)';
      ctx.fillRect(d.x - 28, d.y - 38, 56, 5);
      ctx.fillStyle = '#34d399';
      ctx.fillRect(d.x - 28, d.y - 38, 56 * Math.max(0, d.hp / d.maxHp), 5);
      // Adaptive Pinyin Pill below drone
      drawPinyinPill(d.x, d.y + 44, d.label);
    }

    // 6. Player Aircraft (Tier 1..5 Dreamina Sprite + Wingtip Ribbons + Wingmen + Sawblades)
    const tierMeta = TIER_INFO[player.tier];
    if (tierMeta.ribbon) {
      VFX.drawRibbon(ctx, player.leftRibbon, tierMeta.ribbon, '#ffffff', player.tier >= 5 ? 7 : 4.5);
      VFX.drawRibbon(ctx, player.rightRibbon, tierMeta.ribbon, '#ffffff', player.tier >= 5 ? 7 : 4.5);
    }

    // Dynamic Thruster Plasma Cones
    drawThrusters(player.x, player.y + tierMeta.size * 0.38, player.tier);

    // Floating Wingmen
    if (player.upg.wingman > 0) {
      const wPos = player.upg.wingman === 1
        ? [{ x: player.x - 54, y: player.y + 8 }]
        : [{ x: player.x - 58, y: player.y + 8 }, { x: player.x + 58, y: player.y + 8 }];
      wPos.forEach((p) => {
        VFX.drawSprite(ctx, 'drone_cyan', p.x, p.y + Math.sin(time * 8) * 3, 30, 30, false);
      });
    }

    // Player Jet Sprite (hide after final NG meltdown; spin during crash descent!)
    if (!(state === 'dying' && player.finalDetonated)) {
      const blink = player.invuln > 0 && Math.floor(time * 22) % 2 === 0;
      const shipTint = player.ship ? player.ship.tint : '';
      if (player.beamState && state === 'playing') {
        VFX.drawContinuousBeam(ctx, player.beamState.x, player.beamState.yStart, player.beamState.yEnd, player.beamState.width, player.beamState.color, player.beamState.bloom, time);
      }
      const rot = state === 'dying' ? dyingRot : 0;
      VFX.drawSprite(ctx, tierMeta.sprite, player.x, player.y + (player.recoilY || 0), tierMeta.size, tierMeta.size, state === 'dying' && Math.floor(time * 24) % 2 === 0, rot, blink ? 0.4 : 1, shipTint);
    }

    // Tier 5 Golden Halo Ring
    if (player.tier >= 5) {
      ctx.save();
      ctx.translate(player.x, player.y);
      ctx.rotate(time * 2.2);
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
      ctx.setLineDash([14, 10]);
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(0, 0, 62, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }

    // Forgiving Cockpit Core Hitbox Indicator
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(player.x, player.y + 2, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    // Orbiting Sawblades with Afterimage Arcs
    if (player.upg.saw > 0) {
      const lv = player.upg.saw;
      const count = lv === 1 ? 2 : lv === 2 ? 3 : 4;
      const orbitR = 64 + lv * 8;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < count; i++) {
        const a = player.sawAngle + (Math.PI * 2 * i) / count;
        const sx = player.x + Math.cos(a) * orbitR;
        const sy = player.y + Math.sin(a) * orbitR;
        // Motion afterimage arc
        ctx.strokeStyle = lv >= 3 ? 'rgba(250, 204, 21, 0.45)' : 'rgba(56, 189, 248, 0.4)';
        ctx.lineWidth = 6;
        ctx.beginPath(); ctx.arc(player.x, player.y, orbitR, a - 0.55, a); ctx.stroke();
        // Spinning saw star
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(time * 18);
        ctx.fillStyle = lv >= 3 ? '#fde047' : '#38bdf8';
        ctx.beginPath();
        for (let t = 0; t < 12; t++) {
          const ang = (Math.PI / 6) * t;
          const r = t % 2 === 0 ? 15 : 7;
          if (t === 0) ctx.moveTo(Math.cos(ang) * r, Math.sin(ang) * r);
          else ctx.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
        }
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(0, 0, 4.5, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }

    // 7. Player Bullets (Pre-baked Additive HDR Bloom + Crisp Anime Shapes!)
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const b of bullets) {
      if (b.kind === 'crescent') {
        // Giant Golden Crescent Wave Slash + 3 trailing afterimages!
        const ang = Math.atan2(b.vy, b.vx) + Math.PI / 2;
        VFX.drawBloom(ctx, 'gold', b.x, b.y, b.r * 2.8, 0.75);
        for (let k = 2; k >= 0; k--) {
          ctx.save();
          ctx.globalAlpha = k === 0 ? 1 : (0.45 - k * 0.14);
          ctx.translate(b.x - b.vx * k * 0.014, b.y - b.vy * k * 0.014);
          ctx.rotate(ang);
          ctx.strokeStyle = k === 0 ? '#ffffff' : '#fbbf24';
          ctx.lineWidth = k === 0 ? 6 : 9;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(0, b.r * 0.35, b.r, -Math.PI * 0.82, -Math.PI * 0.18);
          ctx.stroke();
          ctx.restore();
        }
      } else if (b.kind === 'cannon') {
        VFX.drawRibbon(ctx, b.trail, '#f97316', '#fef08a', 14);
        VFX.drawBloom(ctx, 'orange', b.x, b.y, b.r * 4.4, 0.9);
        ctx.fillStyle = '#fef08a';
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 0.85, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 0.48, 0, Math.PI * 2); ctx.fill();
      } else if (b.kind === 'missile') {
        VFX.drawRibbon(ctx, b.trail, '#34d399', '#ecfeff', 7.5);
        VFX.drawBloom(ctx, 'green', b.x, b.y, 32, 0.8);
        const ang = Math.atan2(b.vy, b.vx) + Math.PI / 2;
        ctx.save();
        ctx.translate(b.x, b.y); ctx.rotate(ang);
        ctx.fillStyle = '#6ee7b7';
        ctx.beginPath(); ctx.moveTo(0, -13); ctx.lineTo(6, 7); ctx.lineTo(0, 4); ctx.lineTo(-6, 7); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-1.8, -9, 3.6, 11);
        ctx.restore();
      } else {
        // High-velocity HDR Plasma Arrow + Glowing Core + Tapered Ribbon
        VFX.drawRibbon(ctx, b.trail, b.color, '#ffffff', 6.5);
        VFX.drawBloom(ctx, b.bloom || 'cyan', b.x, b.y, 28, 0.72);
        const ang = Math.atan2(b.vy, b.vx) + Math.PI / 2;
        ctx.save();
        ctx.translate(b.x, b.y); ctx.rotate(ang);
        ctx.fillStyle = b.color;
        ctx.beginPath(); ctx.moveTo(0, -18); ctx.lineTo(6, 2); ctx.lineTo(0, 11); ctx.lineTo(-6, 2); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(2.6, 1); ctx.lineTo(0, 7); ctx.lineTo(-2.6, 1); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();

    // 8. Enemy Bullets (Classic Arcade Danmaku: Soft HDR Bloom + Sharp Diamond/Orb Core!)
    for (const eb of enemyBullets) {
      const pulse = 1 + Math.sin(time * 20 + eb.x) * 0.14;
      const bKey = (eb.dmg || 1) > 1 ? 'violet' : 'red';
      VFX.drawBloom(ctx, bKey, eb.x, eb.y, eb.r * 4.2 * pulse, 0.78);
      ctx.fillStyle = eb.color;
      ctx.beginPath(); ctx.arc(eb.x, eb.y, eb.r * 1.15 * pulse, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(eb.x, eb.y, eb.r * 0.62, 0, Math.PI * 2); ctx.fill();
    }

    // 9. All VFX Layers (Shockwaves, Lightning, Metallic Gears, Hex Shards, Damage Callouts)
    VFX.drawAll(ctx);
    ctx.restore();
  }

  function drawThrusters(x, y, tier) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const flicker = 0.8 + Math.sin(time * 48) * 0.25;
    const len = (18 + tier * 6) * flicker;
    const offsets = tier >= 3 ? [-12, 12] : [0];
    offsets.forEach((ox) => {
      ctx.fillStyle = tier >= 5 ? '#fbbf24' : '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(x + ox - 6, y);
      ctx.lineTo(x + ox + 6, y);
      ctx.lineTo(x + ox, y + len);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(x + ox - 2.8, y);
      ctx.lineTo(x + ox + 2.8, y);
      ctx.lineTo(x + ox, y + len * 0.65);
      ctx.closePath();
      ctx.fill();
    });
    ctx.restore();
  }

  function drawPinyinPill(x, y, label) {
    ctx.save();
    // Auto-scale font size for long 3-5 syllable Malaysian SJK(C) words so it never clips!
    const fontSize = label.length > 15 ? 16 : label.length > 11 ? 19 : 22;
    ctx.font = `900 ${fontSize}px ${PINYIN_FONT}`;
    const tw = ctx.measureText(label).width;
    const pw = Math.min(238, Math.max(106, tw + 26));
    const ph = 36;
    const rx = Math.max(8, Math.min(W - pw - 8, x - pw / 2));
    const ry = y - ph / 2;

    ctx.fillStyle = '#f8fafc';
    roundRect(ctx, rx, ry, pw, ph, 18);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#0284c7';
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, rx + pw / 2, ry + ph / 2 + 1, pw - 14);
    ctx.restore();
  }

  function roundRect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  // ---- Result & Supabase Persistence ----
  function finishRun(isVictory) {
    state = isVictory ? 'victory' : 'gameover';
    hud.classList.remove('active');
    updateQuestionBar();
    if (isVictory) AudioSys.playVictory();

    const totalAns = runCorrect + runWrong;
    const acc = totalAns > 0 ? Math.round((runCorrect / totalAns) * 100) : 100;
    const bonusCores = isVictory ? 40 : Math.floor(score / 450);
    const totalRunCores = runCores + bonusCores;

    profile.name = getPlayerName();
    profile.starCores += totalRunCores;
    profile.bestScore = Math.max(profile.bestScore, score);
    profile.bestSector = Math.max(profile.bestSector, sectorIdx + 1);
    profile.totalCorrect += runCorrect;
    profile.totalAnswered += totalAns;
    profile.plays++;
    saveLocalProfile();
    syncToSupabase();

    const resShell = document.getElementById('res-shell');
    resShell.className = 'res-shell ' + (isVictory ? 'victory' : 'ng');
    const tierImg = player ? TIER_INFO[player.tier].sprite : 'hero_t3';
    const resJetImg = document.getElementById('res-jet-img');
    resJetImg.src = `assets/${tierImg}.webp`;
    resJetImg.style.filter = (player && player.ship && player.ship.tint) ? player.ship.tint : '';
    document.getElementById('res-stamp').textContent = isVictory ? '★ MISSION CLEAR ★' : '⚠ MAYDAY · NG CRASH';
    const starsCount = isVictory ? 3 : (score >= 4000 ? 2 : 1);
    document.getElementById('res-stars').textContent = '⭐'.repeat(starsCount) + '☆'.repeat(3 - starsCount);

    document.getElementById('res-title').textContent = isVictory ? '星域全通关 · 大获全胜！' : '战机坠毁 · 任务中断';
    document.getElementById('res-sub').textContent = isVictory
      ? `恭喜 ${profile.name} 机长击败三大 3 阶段 Boss！已解锁无尽冲分！`
      : `别气馁 ${profile.name}！升级机库战机再来迎战机械军团！`;
    document.getElementById('res-score').textContent = score.toLocaleString();
    document.getElementById('res-acc').textContent = totalAns > 0 ? `${acc}% (${runCorrect}/${totalAns})` : '100%';
    document.getElementById('res-sector').textContent = endlessMode ? `无尽 ${sectorIdx - 2}` : `星域 ${Math.min(3, sectorIdx + 1)}/3`;
    document.getElementById('res-cores').textContent = `+${totalRunCores} 💎`;
    document.getElementById('btn-endless').style.display = isVictory ? 'block' : 'none';

    const review = document.getElementById('res-review');
    if (wrongWords.length === 0) {
      review.innerHTML = `<div class="perfect-badge">🎉 本局汉语拼音零失误！精准破盾王！</div>`;
    } else {
      review.innerHTML = `<div class="review-title">📖 本局错词复盘（点击朗读正确读音）</div>` +
        wrongWords.map(w => `
          <div class="review-item" data-word="${w.word}">
            <span class="review-word">${w.word}</span>
            <span class="review-py">${w.pinyin} 🔊</span>
          </div>
        `).join('');
      review.querySelectorAll('.review-item').forEach(el => {
        el.onclick = () => AudioSys.speakWord(el.dataset.word);
      });
    }

    refreshTitleUI();
    resultModal.classList.add('active');
  }

  async function syncToSupabase() {
    const row = {
      student_name: profile.name,
      grade: yuboGradeRaw || selectedGrade,
      best_score: profile.bestScore,
      best_sector: profile.bestSector,
      total_correct: profile.totalCorrect,
      total_answered: profile.totalAnswered,
      star_cores: profile.starCores,
      unlocked_ships: profile.unlockedShips,
      selected_ship: profile.selectedShip,
      plays: profile.plays,
      updated_at: new Date().toISOString()
    };
    // Update local fallback LB
    try {
      const lb = JSON.parse(localStorage.getItem(LOCAL_LB_KEY) || '[]');
      const idx = lb.findIndex(r => r.student_name === row.student_name);
      if (idx >= 0) lb[idx] = row; else lb.push(row);
      lb.sort((a, b) => b.best_score - a.best_score);
      localStorage.setItem(LOCAL_LB_KEY, JSON.stringify(lb.slice(0, 20)));
    } catch {}

    try {
      await fetch(`${SB_URL}/rest/v1/${SB_TABLE}?on_conflict=student_name`, {
        method: 'POST',
        headers: {
          apikey: SB_KEY,
          Authorization: `Bearer ${SB_KEY}`,
          'Content-Type': 'application/json',
          Prefer: 'resolution=merge-duplicates'
        },
        body: JSON.stringify(row)
      });
    } catch {}
  }

  async function fetchProfileFromCloud() {
    if (!yuboStudent) return;
    try {
      const res = await fetch(`${SB_URL}/rest/v1/${SB_TABLE}?student_name=eq.${encodeURIComponent(yuboStudent)}&limit=1`, {
        headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}` }
      });
      if (!res.ok) return;
      const rows = await res.json();
      if (rows && rows[0]) {
        const r = rows[0];
        profile.starCores = Math.max(profile.starCores, Number(r.star_cores) || 0);
        profile.bestScore = Math.max(profile.bestScore, Number(r.best_score) || 0);
        profile.bestSector = Math.max(profile.bestSector, Number(r.best_sector) || 1);
        if (Array.isArray(r.unlocked_ships)) {
          profile.unlockedShips = Array.from(new Set([...profile.unlockedShips, ...r.unlocked_ships]));
        }
        if (r.selected_ship && profile.unlockedShips.includes(r.selected_ship)) {
          profile.selectedShip = r.selected_ship;
        }
        saveLocalProfile();
        refreshTitleUI();
      }
    } catch {}
  }

  async function openLeaderboard() {
    AudioSys.playClick();
    lbModal.classList.add('active');
    const list = document.getElementById('lb-list');
    list.innerHTML = `<div style="text-align:center;color:#94a3b8;padding:20px;">正在同步育博云端战绩...</div>`;
    let rows = [];
    try {
      const res = await fetch(`${SB_URL}/rest/v1/${SB_TABLE}?select=student_name,grade,best_score,best_sector,total_correct,total_answered&order=best_score.desc&limit=15`, {
        headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}` }
      });
      if (res.ok) rows = await res.json();
    } catch {}
    if (!rows.length) {
      try { rows = JSON.parse(localStorage.getItem(LOCAL_LB_KEY) || '[]'); } catch {}
    }
    if (!rows.length) {
      list.innerHTML = `<div style="text-align:center;color:#94a3b8;padding:24px;">还没有战绩记录，快出击抢占第一名吧！</div>`;
      return;
    }
    const me = getPlayerName();
    list.innerHTML = rows.map((r, i) => {
      const acc = r.total_answered > 0 ? Math.round((r.total_correct / r.total_answered) * 100) + '%' : '-';
      const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `#${i + 1}`;
      return `
        <div class="lb-row ${i === 0 ? 'top1' : ''} ${r.student_name === me ? 'me' : ''}">
          <span>${medal}</span>
          <span>${r.student_name} <small style="color:#94a3b8;">${r.grade || ''}</small></span>
          <span style="color:#fef08a;text-align:right;">${(r.best_score || 0).toLocaleString()}</span>
          <span style="color:#6ee7b7;text-align:right;">${acc}</span>
        </div>
      `;
    }).join('');
  }

  // ---- Hangar UI ----
  function openHangar() {
    AudioSys.playClick();
    document.getElementById('hangar-cores').textContent = profile.starCores;
    const list = document.getElementById('ship-list');
    list.innerHTML = '';
    SHIPS.forEach((s) => {
      const owned = profile.unlockedShips.includes(s.id);
      const equipped = profile.selectedShip === s.id;
      const card = document.createElement('div');
      card.className = 'ship-card' + (equipped ? ' selected' : '');
      card.innerHTML = `
        <img class="ship-thumb" src="${s.showcaseImg}" style="${s.tint ? `filter:${s.tint};` : ''}" alt="${s.name}" />
        <div class="ship-info">
          <div class="ship-name">${s.name} <small style="color:#38bdf8;">[${s.short}]</small></div>
          <div class="ship-meta">${s.desc}</div>
        </div>
        <button class="ship-action ${equipped ? 'equipped' : owned ? '' : 'buy'}">
          ${equipped ? '已出战' : owned ? '选择出战' : `💎 ${s.cost} 解锁`}
        </button>
      `;
      card.querySelector('button').onclick = () => {
        if (equipped) return;
        if (owned) {
          profile.selectedShip = s.id;
          AudioSys.playClick(1.2);
          saveLocalProfile();
          syncToSupabase();
          refreshTitleUI();
          openHangar();
        } else if (profile.starCores >= s.cost) {
          profile.starCores -= s.cost;
          profile.unlockedShips.push(s.id);
          profile.selectedShip = s.id;
          AudioSys.playEvolution();
          saveLocalProfile();
          syncToSupabase();
          refreshTitleUI();
          showToast(`🎉 已解锁 ${s.name}！`);
          openHangar();
        } else {
          AudioSys.playWrongPinyin();
          showToast(`还差 ${s.cost - profile.starCores} 颗星核，去击败精英和 Boss 吧！`);
        }
      };
      list.appendChild(card);
    });
    hangarModal.classList.add('active');
  }

  // ---- Title & Controls Wiring ----
  function refreshTitleUI() {
    const name = getPlayerName();
    const gLabel = yuboGradeRaw || selectedGrade;
    document.getElementById('student-badge').textContent = `👨‍🚀 ${name} · ${gLabel}`;
    document.getElementById('title-cores').textContent = profile.starCores;
    const ship = SHIPS.find(s => s.id === profile.selectedShip) || SHIPS[0];
    document.getElementById('selected-ship-label').textContent = ship.name;
    const showImg = document.getElementById('showcase-jet-img');
    showImg.src = ship.showcaseImg;
    showImg.style.filter = ship.tint
      ? `${ship.tint} drop-shadow(0 10px 14px rgba(0, 0, 0, 0.7))`
      : 'drop-shadow(0 10px 14px rgba(0, 0, 0, 0.7))';
    document.getElementById('showcase-style-pill').textContent = `${ship.name} · ${ship.desc}`;

    // Render 6-fighter quick selector right on the homepage!
    const homeGrid = document.getElementById('home-ship-grid');
    if (homeGrid) {
      homeGrid.innerHTML = '';
      SHIPS.forEach((s) => {
        const owned = profile.unlockedShips.includes(s.id);
        const active = profile.selectedShip === s.id;
        const btn = document.createElement('button');
        btn.className = 'ship-mini' + (active ? ' active' : '') + (!owned ? ' locked' : '');
        btn.innerHTML = `
          ${!owned ? `<span class="lock-tag">🔒</span>` : ''}
          <img src="${s.showcaseImg}" style="${s.tint ? `filter:${s.tint};` : ''}" alt="${s.name}" />
          <span>${s.short}</span>
        `;
        btn.onclick = () => {
          if (owned) {
            profile.selectedShip = s.id;
            AudioSys.playClick(1.15);
            saveLocalProfile();
            refreshTitleUI();
          } else {
            openHangar();
          }
        };
        homeGrid.appendChild(btn);
      });
    }

    document.getElementById('guest-row').style.display = yuboStudent ? 'none' : 'flex';
    if (!yuboStudent && profile.name) {
      document.getElementById('guest-name-input').value = profile.name;
    }
    document.querySelectorAll('#grade-row .grade-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.grade === selectedGrade);
    });
    const muteIco = AudioSys.isMuted() ? '🔇' : '🔊';
    document.getElementById('btn-mute').textContent = muteIco;
    document.getElementById('btn-title-mute').textContent = muteIco;
  }

  document.querySelectorAll('#grade-row .grade-btn').forEach(btn => {
    btn.onclick = () => {
      AudioSys.playClick();
      selectedGrade = btn.dataset.grade;
      refreshTitleUI();
    };
  });

  function toggleMute() {
    AudioSys.setMuted(!AudioSys.isMuted());
    refreshTitleUI();
  }
  function togglePause() {
    if (state === 'playing') {
      state = 'paused';
      pauseModal.classList.add('active');
    } else if (state === 'paused') {
      state = 'playing';
      pauseModal.classList.remove('active');
    }
  }

  document.getElementById('btn-mute').onclick = toggleMute;
  document.getElementById('btn-title-mute').onclick = toggleMute;
  document.getElementById('btn-pause').onclick = togglePause;
  document.getElementById('btn-resume').onclick = togglePause;
  document.getElementById('btn-quit').onclick = () => {
    state = 'title'; hud.classList.remove('active'); updateQuestionBar(); hideAllOverlays(); titleScreen.classList.add('active');
  };
  document.getElementById('btn-start').onclick = () => startRun(false);
  document.getElementById('btn-retry').onclick = () => startRun(false);
  document.getElementById('btn-endless').onclick = () => startRun(true);
  document.getElementById('btn-hangar').onclick = openHangar;
  document.getElementById('btn-close-hangar').onclick = () => hangarModal.classList.remove('active');
  document.getElementById('btn-lb').onclick = openLeaderboard;
  document.getElementById('btn-res-lb').onclick = openLeaderboard;
  document.getElementById('btn-close-lb').onclick = () => lbModal.classList.remove('active');
  document.getElementById('btn-res-home').onclick = () => {
    state = 'title'; hideAllOverlays(); titleScreen.classList.add('active');
  };

  // ---- RAF Loop ----
  let lastTs = performance.now();
  function loop(ts) {
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  // ---- Boot ----
  refreshTitleUI();
  fetchProfileFromCloud();
  VFX.loadAll(() => {
    // Sprites & white hit-flash silhouettes ready
  });
  requestAnimationFrame(loop);
})();
