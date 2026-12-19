/**
 * 《单词大逃亡》 — 1-Step vs 1-Step Continuous 8-Map Chase Engine
 * - No dice! Every move onto an adjacent node requires 1 English 4-choice answer.
 * - Every node (except thiefStart) holds a collectible gem.
 * - Answer RIGHT -> move, eat gem, trigger power-up -> Police move 1 step (unless frozen or dash bonus).
 * - Answer WRONG -> stay put -> Police still move 1 step (unless frozen).
 * - Clear ALL gems on a map -> advance automatically to the next map (1..8)!
 */
(() => {
  const SVG_NS = 'http://www.w3.org/2000/svg';

  const AI_PROFILE = {
    easy: { moveChance: 0.50, randomChance: 0.42 },
    normal: { moveChance: 0.65, randomChance: 0.28 },
    hard: { moveChance: 0.80, randomChance: 0.10 },
  };

  const config = {
    grade: '1',
    diff: 'normal',
  };

  let state = null;
  let wordSession = null;
  let timers = [];

  const el = {
    app: document.getElementById('app'),
    mapBgLayer: document.getElementById('map-bg-layer'),
    mapWashLayer: document.getElementById('map-wash-layer'),
    layerEdges: document.getElementById('layer-edges'),
    layerNodes: document.getElementById('layer-nodes'),
    layerTokens: document.getElementById('layer-tokens'),
    layerFx: document.getElementById('layer-fx'),
    // HUD
    hudStage: document.getElementById('hud-stage'),
    hudMapName: document.getElementById('hud-map-name'),
    hudLives: document.getElementById('hud-lives'),
    hudGems: document.getElementById('hud-gems'),
    hudScore: document.getElementById('hud-score'),
    buffFreeze: document.getElementById('buff-freeze'),
    buffFreezeN: document.getElementById('buff-freeze-n'),
    buffSmoke: document.getElementById('buff-smoke'),
    buffDash: document.getElementById('buff-dash'),
    buffDashN: document.getElementById('buff-dash-n'),
    statusToast: document.getElementById('status-toast'),
    btnVoice: document.getElementById('btn-voice'),
    btnSound: document.getElementById('btn-sound'),
    btnMenu: document.getElementById('btn-menu'),
    // Start screen
    startScreen: document.getElementById('start-screen'),
    wordCountHint: document.getElementById('word-count-hint'),
    btnStart: document.getElementById('btn-start'),
    // Quiz
    quizModal: document.getElementById('quiz-modal'),
    quizTargetTag: document.getElementById('quiz-target-tag'),
    quizGrade: document.getElementById('quiz-grade'),
    quizWord: document.getElementById('quiz-word'),
    btnSpeakWord: document.getElementById('btn-speak-word'),
    quizOptions: document.getElementById('quiz-options'),
    quizFeedback: document.getElementById('quiz-feedback'),
    // Stage Clear
    stageClearModal: document.getElementById('stageclear-modal'),
    stageClearTitle: document.getElementById('stageclear-title'),
    stageClearSub: document.getElementById('stageclear-sub'),
    btnNextStage: document.getElementById('btn-next-stage'),
    // Game Over
    gameoverModal: document.getElementById('gameover-modal'),
    gameoverImg: document.getElementById('gameover-img'),
    gameoverTitle: document.getElementById('gameover-title'),
    gameoverSub: document.getElementById('gameover-sub'),
    sumStage: document.getElementById('sum-stage'),
    sumAcc: document.getElementById('sum-acc'),
    sumScore: document.getElementById('sum-score'),
    wrongReview: document.getElementById('wrong-review'),
    wrongList: document.getElementById('wrong-list'),
    btnRestart: document.getElementById('btn-restart'),
    btnBackSetup: document.getElementById('btn-back-setup'),
  };

  function svgEl(tag, attrs = {}) {
    const n = document.createElementNS(SVG_NS, tag);
    Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, String(v)));
    return n;
  }

  function clearTimers() {
    timers.forEach((id) => clearTimeout(id));
    timers = [];
  }

  function later(fn, ms) {
    const id = setTimeout(fn, ms);
    timers.push(id);
    return id;
  }

  function buildAdj(map) {
    const adj = {};
    map.nodes.forEach((n) => (adj[n.id] = []));
    map.edges.forEach(([a, b]) => {
      if (!adj[a].includes(b)) adj[a].push(b);
      if (!adj[b].includes(a)) adj[b].push(a);
    });
    return adj;
  }

  function bfsDistances(adj, startId) {
    const dist = { [startId]: 0 };
    const q = [startId];
    while (q.length) {
      const c = q.shift();
      for (const nx of adj[c]) {
        if (dist[nx] === undefined) {
          dist[nx] = dist[c] + 1;
          q.push(nx);
        }
      }
    }
    return dist;
  }

  function getMinCopDist() {
    const d = bfsDistances(state.adj, state.thiefNode);
    let min = Infinity;
    for (const c of state.copNodes) {
      if (d[c] !== undefined && d[c] < min) min = d[c];
    }
    return min;
  }

  function popFx(nodeId, text, color = '#ea580c') {
    const node = state.nodeMap[nodeId];
    if (!node) return;
    const t = svgEl('text', {
      x: node.x,
      y: node.y - 26,
      fill: color,
      class: 'pop-text',
    });
    t.textContent = text;
    el.layerFx.appendChild(t);
    setTimeout(() => t.remove(), 1050);
  }

  function shakeScreen() {
    el.app.classList.remove('shake');
    void el.app.offsetWidth;
    el.app.classList.add('shake');
  }

  function setToast(text, mode = '') {
    el.statusToast.textContent = text;
    el.statusToast.className = mode ? `status-toast ${mode}` : 'status-toast';
  }

  // ===== Setup UI =====
  function initUI() {
    const bindSeg = (id, attr, key) => {
      const row = document.getElementById(id);
      row.addEventListener('click', (e) => {
        const btn = e.target.closest('.seg-pill');
        if (!btn) return;
        row.querySelectorAll('.seg-pill').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        config[key] = btn.getAttribute(attr);
        if (key === 'grade') {
          el.wordCountHint.textContent = WordBank.countLabel(config.grade);
        }
      });
    };

    bindSeg('grade-pills', 'data-grade', 'grade');
    bindSeg('diff-pills', 'data-diff', 'diff');

    // Yubo SSO support: ?yubo_student=Name&yubo_grade=Y1|Y2|Y3
    try {
      const params = new URLSearchParams(window.location.search);
      const yGrade = (params.get('yubo_grade') || '').toUpperCase();
      if (yGrade === 'Y1' || yGrade === '1') config.grade = '1';
      else if (yGrade === 'Y2' || yGrade === '2') config.grade = '2';
      else if (yGrade === 'Y3' || yGrade === '3') config.grade = '3';
      else if (yGrade) config.grade = 'all';

      const gradeRow = document.getElementById('grade-pills');
      if (gradeRow && yGrade) {
        gradeRow.querySelectorAll('.seg-pill').forEach((b) => {
          b.classList.toggle('active', b.getAttribute('data-grade') === config.grade);
        });
      }
      const yStudent = params.get('yubo_student');
      if (yStudent) {
        el.wordCountHint.textContent = `欢迎 ${yStudent} · ${WordBank.countLabel(config.grade)}`;
      } else {
        el.wordCountHint.textContent = WordBank.countLabel(config.grade);
      }
    } catch {
      el.wordCountHint.textContent = WordBank.countLabel(config.grade);
    }

    el.btnStart.addEventListener('click', () => {
      el.startScreen.classList.add('hidden');
      startCampaign();
    });

    el.btnNextStage.addEventListener('click', () => {
      el.stageClearModal.classList.add('hidden');
      loadStage(state.stageIndex + 1);
    });

    el.btnRestart.addEventListener('click', () => {
      el.gameoverModal.classList.add('hidden');
      startCampaign();
    });

    el.btnBackSetup.addEventListener('click', goHome);
    el.btnMenu.addEventListener('click', goHome);

    el.btnVoice.addEventListener('click', () => {
      const on = GameAudio.toggleVoice();
      el.btnVoice.classList.toggle('muted', !on);
      el.btnVoice.textContent = on ? '🔊' : '🔇';
    });

    el.btnSound.addEventListener('click', () => {
      const on = GameAudio.toggleSound();
      el.btnSound.classList.toggle('muted', !on);
      el.btnSound.textContent = on ? '🎵' : '🔕';
    });

    el.btnSpeakWord.addEventListener('click', () => {
      if (state && state.currentQuiz) {
        GameAudio.speak(state.currentQuiz.word.en, true);
      }
    });

    window.addEventListener('keydown', (e) => {
      if (!state || state.phase !== 'quiz') return;
      if (['1', '2', '3', '4'].includes(e.key)) {
        const idx = Number(e.key) - 1;
        const btn = el.quizOptions.querySelector(`.option-btn[data-idx="${idx}"]`);
        if (btn && !btn.disabled) btn.click();
      }
    });

    // Show live first map behind the home screen
    const first = CAMPAIGN_MAPS[0];
    if (el.mapBgLayer) el.mapBgLayer.style.backgroundImage = `url("${first.bg}")`;
    if (el.mapWashLayer) el.mapWashLayer.style.background = first.theme.wash;
  }

  function goHome() {
    clearTimers();
    el.quizModal.classList.add('hidden');
    el.stageClearModal.classList.add('hidden');
    el.gameoverModal.classList.add('hidden');
    el.startScreen.classList.remove('hidden');
  }

  // ===== Campaign & Stage Loading =====
  function startCampaign() {
    clearTimers();
    wordSession = WordBank.createSession(config.grade);
    state = {
      stageIndex: 0,
      lives: 3,
      score: 0,
      streak: 0,
      totalAsked: 0,
      totalCorrect: 0,
      wrongWords: [],
      wrongKeys: new Set(),
      // Per-stage fields filled by loadStage
      map: null,
      nodeMap: {},
      adj: {},
      thiefNode: 0,
      copNodes: [],
      gemsLeft: new Set(),
      powerupsLeft: {},
      freezeTurns: 0,
      hasShield: false,
      bonusSteps: 0,
      copMoveTurn: 0,
      phase: 'play', // play | quiz | cop | teleport | stageclear | gameover
      targetNode: null,
      currentQuiz: null,
      quizLocked: false,
    };
    loadStage(0);
  }

  function loadStage(idx) {
    clearTimers();
    const map = CAMPAIGN_MAPS[idx];
    if (!map) {
      endGame(true);
      return;
    }

    state.stageIndex = idx;
    state.map = map;
    state.nodeMap = {};
    map.nodes.forEach((n) => (state.nodeMap[n.id] = n));
    state.adj = buildAdj(map);
    state.thiefNode = map.thiefStart;
    state.copNodes = map.copStarts.slice();
    state.gemsLeft = new Set(map.nodes.map((n) => n.id).filter((id) => id !== map.thiefStart));
    state.powerupsLeft = Object.assign({}, map.powerups || {});
    state.freezeTurns = 0;
    state.hasShield = false;
    state.bonusSteps = 0;
    state.copMoveTurn = 0;
    state.phase = 'play';
    state.targetNode = null;

    if (el.mapBgLayer) el.mapBgLayer.style.backgroundImage = `url("${map.bg}")`;
    if (el.mapWashLayer) el.mapWashLayer.style.background = map.theme.wash;

    renderTokens(true);
    updateAll();
    setToast(`第 ${idx + 1} 关 · ${map.name}：点击发光邻格，答词义吃光宝石！`);
  }

  // ===== Rendering =====
  function renderEdges() {
    el.layerEdges.innerHTML = '';
    const t = state.map.theme;
    const isPlaying = state.phase === 'play';
    const neighbors = isPlaying ? new Set(state.adj[state.thiefNode]) : new Set();

    state.map.edges.forEach(([a, b]) => {
      const na = state.nodeMap[a];
      const nb = state.nodeMap[b];
      const isActive =
        isPlaying &&
        ((a === state.thiefNode && neighbors.has(b) && !state.copNodes.includes(b)) ||
          (b === state.thiefNode && neighbors.has(a) && !state.copNodes.includes(a)));

      el.layerEdges.appendChild(svgEl('line', {
        x1: na.x, y1: na.y, x2: nb.x, y2: nb.y,
        class: 'path-outer', stroke: t.pathOuter, filter: 'url(#path-shadow)',
      }));
      el.layerEdges.appendChild(svgEl('line', {
        x1: na.x, y1: na.y, x2: nb.x, y2: nb.y,
        class: isActive ? 'path-inner path-active' : 'path-inner',
        stroke: t.pathInner,
      }));
      if (!isActive) {
        el.layerEdges.appendChild(svgEl('line', {
          x1: na.x, y1: na.y, x2: nb.x, y2: nb.y,
          class: 'path-dash', stroke: t.pathDash,
        }));
      }
    });
  }

  function renderNodes() {
    el.layerNodes.innerHTML = '';
    const t = state.map.theme;
    const isPlaying = state.phase === 'play';
    const isTeleport = state.phase === 'teleport';
    const neighbors = isPlaying ? state.adj[state.thiefNode] : [];

    state.map.nodes.forEach((n) => {
      const hasCop = state.copNodes.includes(n.id);
      const isHere = n.id === state.thiefNode;
      const isReachable = isPlaying && neighbors.includes(n.id) && !hasCop;
      const isTeleportTarget = isTeleport && !isHere && !hasCop;
      const powerKey = state.powerupsLeft[n.id];
      const hasGem = state.gemsLeft.has(n.id);
      const powerMeta = powerKey ? POWERUP_META[powerKey] : null;

      const g = svgEl('g', {
        class: [
          'node-group',
          isReachable ? 'reachable' : '',
          isTeleportTarget ? 'teleport-target' : '',
          powerMeta ? 'has-power' : '',
        ].filter(Boolean).join(' '),
        transform: `translate(${n.x}, ${n.y})`,
      });

      g.appendChild(svgEl('circle', { r: 24, class: 'node-halo' }));

      // Stepping stone disc organically tinted to the map theme
      const discFill = powerMeta
        ? '#ffffff'
        : hasGem
          ? t.stoneFill
          : 'rgba(255,255,255,0.52)';
      const discStroke = powerMeta ? powerMeta.color : isReachable ? t.accent : t.stoneBorder;

      g.appendChild(svgEl('circle', {
        r: powerMeta ? 26 : 22,
        fill: discFill,
        stroke: discStroke,
        'stroke-width': powerMeta ? 3.5 : isReachable ? 3.5 : 2.5,
        class: 'stone-disc',
        filter: 'url(#soft-shadow)',
      }));

      // Item sprite (Power-up takes priority visually; collecting it also eats the node's gem!)
      if (powerMeta) {
        g.appendChild(svgEl('image', {
          href: powerMeta.icon,
          x: -18, y: -18, width: 36, height: 36,
          class: 'item-bob',
        }));
      } else if (hasGem) {
        g.appendChild(svgEl('image', {
          href: 'assets/icon-gem.png',
          x: -14, y: -14, width: 28, height: 28,
          class: 'item-bob',
        }));
      }

      if (isTeleportTarget) {
        g.addEventListener('click', () => onTeleportTo(n.id));
      } else if (isReachable) {
        g.addEventListener('click', () => onStepClick(n.id));
      } else if (isPlaying && neighbors.includes(n.id) && hasCop) {
        g.style.cursor = 'not-allowed';
        g.addEventListener('click', () => {
          GameAudio.playWrong();
          popFx(n.id, '警察在这!', '#ef4444');
        });
      }

      el.layerNodes.appendChild(g);
    });
  }

  function createToken(kind, idx = 0) {
    const g = svgEl('g', {
      class: `token token-${kind}`,
      id: kind === 'thief' ? 'token-thief' : `token-cop-${idx}`,
      filter: 'url(#token-shadow)',
    });
    g.appendChild(svgEl('image', {
      href: kind === 'thief' ? 'assets/icon-thief.png' : 'assets/icon-cop.png',
      x: -28, y: -28, width: 56, height: 56,
    }));
    if (kind === 'thief') {
      const shieldRing = svgEl('circle', {
        id: 'thief-shield-ring',
        r: 30, fill: 'none', stroke: '#94a3b8', 'stroke-width': 3.5,
        'stroke-dasharray': '7 5', opacity: 0,
      });
      g.appendChild(shieldRing);
    }
    return g;
  }

  function renderTokens(rebuild = false) {
    if (rebuild || !document.getElementById('token-thief')) {
      el.layerTokens.innerHTML = '';
      el.layerTokens.appendChild(createToken('thief'));
      state.copNodes.forEach((_, idx) => {
        el.layerTokens.appendChild(createToken('cop', idx));
      });
    }

    const tp = state.nodeMap[state.thiefNode];
    const thiefEl = document.getElementById('token-thief');
    if (thiefEl && tp) {
      thiefEl.setAttribute('transform', `translate(${tp.x}, ${tp.y - 12})`);
      const ring = document.getElementById('thief-shield-ring');
      if (ring) ring.setAttribute('opacity', state.hasShield ? '0.95' : '0');
    }

    state.copNodes.forEach((nodeId, idx) => {
      const cp = state.nodeMap[nodeId];
      const copEl = document.getElementById(`token-cop-${idx}`);
      if (copEl && cp) {
        const sameSpot = state.copNodes.filter((x) => x === nodeId).length > 1;
        const ox = sameSpot ? (idx === 0 ? -15 : 15) : 0;
        copEl.setAttribute('transform', `translate(${cp.x + ox}, ${cp.y - 12})`);
        copEl.classList.toggle('token-frozen', state.freezeTurns > 0);
      }
    });
  }

  function updateHUD() {
    el.hudStage.textContent = `第 ${state.stageIndex + 1} / ${CAMPAIGN_MAPS.length} 关`;
    el.hudMapName.textContent = state.map.name;
    if (el.hudLives) {
      el.hudLives.textContent = '❤️'.repeat(Math.max(0, state.lives)) + '🤍'.repeat(Math.max(0, 3 - state.lives));
    }
    el.hudGems.textContent = String(state.gemsLeft.size);
    el.hudScore.textContent = String(state.score);

    el.buffFreeze.classList.toggle('hidden', state.freezeTurns <= 0);
    el.buffFreezeN.textContent = String(state.freezeTurns);
    el.buffSmoke.classList.toggle('hidden', !state.hasShield);
    el.buffDash.classList.toggle('hidden', state.bonusSteps <= 0);
    if (el.buffDashN) el.buffDashN.textContent = `${state.bonusSteps}步`;
  }

  function updateAll() {
    renderEdges();
    renderNodes();
    renderTokens(false);
    updateHUD();
  }

  // ===== Gameplay Actions =====
  function onStepClick(nodeId) {
    if (state.phase !== 'play') return;
    if (!state.adj[state.thiefNode].includes(nodeId)) return;
    if (state.copNodes.includes(nodeId)) return;

    state.targetNode = nodeId;
    state.phase = 'quiz';
    openQuiz(nodeId);
  }

  function openQuiz(nodeId) {
    const q = wordSession.nextQuestion();
    state.currentQuiz = q;
    state.quizLocked = false;

    const powerKey = state.powerupsLeft[nodeId];
    el.quizTargetTag.textContent = powerKey
      ? `道具格：${POWERUP_META[powerKey].name}`
      : state.bonusSteps > 0
        ? `⚡ 免费加速步（剩 ${state.bonusSteps}）`
        : '答对前进 1 步';
    el.quizGrade.textContent = `${q.word.grade}年级`;
    el.quizWord.textContent = q.word.en;
    el.quizFeedback.className = 'quiz-feedback hidden';
    el.quizOptions.innerHTML = '';

    q.options.forEach((opt, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'option-btn';
      btn.dataset.idx = String(idx);
      btn.textContent = opt.label;
      btn.addEventListener('click', () => onAnswer(opt, btn));
      el.quizOptions.appendChild(btn);
    });

    el.quizModal.classList.remove('hidden');
    updateAll();
    GameAudio.speak(q.word.en, false);
  }

  function onAnswer(opt, btn) {
    if (state.quizLocked || state.phase !== 'quiz') return;
    state.quizLocked = true;
    state.totalAsked++;

    const buttons = Array.from(el.quizOptions.querySelectorAll('.option-btn'));
    buttons.forEach((b) => (b.disabled = true));

    const q = state.currentQuiz;
    const correctIdx = q.options.findIndex((o) => o.isCorrect);

    if (opt.isCorrect) {
      btn.classList.add('correct');
      state.totalCorrect++;
      state.streak++;
      state.score += 10 + Math.min(state.streak, 5) * 2;
      el.quizFeedback.className = 'quiz-feedback good';
      el.quizFeedback.textContent = `答对了！${q.word.en} = ${q.word.zh}`;
      GameAudio.playCorrect();

      later(() => {
        el.quizModal.classList.add('hidden');
        executeThiefMove(state.targetNode);
      }, 520);
    } else {
      btn.classList.add('wrong');
      if (buttons[correctIdx]) buttons[correctIdx].classList.add('correct');
      state.streak = 0;
      const key = q.word.en.toLowerCase();
      if (!state.wrongKeys.has(key)) {
        state.wrongKeys.add(key);
        state.wrongWords.push(q.word);
      }
      el.quizFeedback.className = 'quiz-feedback bad';
      el.quizFeedback.textContent = `正确答案：${q.word.zh}（原地停留，警察前进 1 步）`;
      GameAudio.playWrong();
      GameAudio.speak(q.word.en, true);

      later(() => {
        el.quizModal.classList.add('hidden');
        popFx(state.thiefNode, '答错停留', '#ef4444');
        stepPolice();
      }, 1150);
    }
  }

  function executeThiefMove(nodeId) {
    state.thiefNode = nodeId;
    GameAudio.playStep(false);

    const usedBonus = state.bonusSteps > 0;
    if (usedBonus) state.bonusSteps--;

    // Collect gem on this node
    if (state.gemsLeft.has(nodeId)) {
      state.gemsLeft.delete(nodeId);
      state.score += 20;
      GameAudio.playGem();
      popFx(nodeId, '+20 💎', '#0891b2');
    }

    // Check power-up on this node
    const power = state.powerupsLeft[nodeId];
    let enteredTeleport = false;
    if (power) {
      delete state.powerupsLeft[nodeId];
      enteredTeleport = applyPowerup(power, nodeId);
    }

    updateAll();

    // Check stage clear!
    if (state.gemsLeft.size === 0) {
      handleStageClear();
      return;
    }

    // If portal opened, wait for player to pick destination
    if (enteredTeleport) {
      return;
    }

    // Free dash step? Skip police move!
    if (usedBonus) {
      state.phase = 'play';
      updateAll();
      setToast('⚡ 闪电加速完成！警察没来得及追上，继续走下一步！');
      return;
    }

    // Otherwise police take 1 step!
    later(stepPolice, 260);
  }

  function applyPowerup(power, nodeId) {
    if (power === 'freeze') {
      state.freezeTurns = 3;
      popFx(nodeId, '❄️ 冰冻警察 3回合', '#0284c7');
      setToast('❄️ 冰冻生效！警察暂停 3 回合，快去吃宝石！');
      return false;
    }
    if (power === 'smoke') {
      state.hasShield = true;
      popFx(nodeId, '🛡️ 获得烟雾盾', '#475569');
      setToast('🛡️ 获得烟雾护盾！被警察碰到也能无伤逃脱一次！');
      return false;
    }
    if (power === 'dash') {
      state.bonusSteps += 2;
      popFx(nodeId, '⚡ 免费加速 2步!', '#ca8a04');
      setToast('⚡ 闪电加速！接下来 2 步警察都不会追你！');
      return false;
    }
    if (power === 'magnet') {
      const distMap = bfsDistances(state.adj, nodeId);
      let sucked = 0;
      for (const n of state.map.nodes) {
        if (n.id !== nodeId && distMap[n.id] <= 2 && state.gemsLeft.has(n.id)) {
          state.gemsLeft.delete(n.id);
          state.score += 20;
          sucked++;
          popFx(n.id, '🧲 吸入!', '#ef4444');
        }
      }
      if (sucked > 0) GameAudio.playGem();
      popFx(nodeId, `🧲 吸走 ${sucked} 颗!`, '#dc2626');
      setToast(`🧲 超级磁铁发动！一口气吸走了周围 ${sucked} 颗宝石！`);
      return false;
    }
    if (power === 'portal') {
      state.phase = 'teleport';
      popFx(nodeId, '🌀 选择传送点!', '#7c3aed');
      setToast('🌀 传送门开启！点击任意紫色发光格子瞬移过去！', 'portal');
      return true;
    }
    return false;
  }

  function onTeleportTo(nodeId) {
    if (state.phase !== 'teleport') return;
    if (nodeId === state.thiefNode || state.copNodes.includes(nodeId)) return;

    state.thiefNode = nodeId;
    GameAudio.playGem();
    popFx(nodeId, '🌀 瞬移成功!', '#7c3aed');

    if (state.gemsLeft.has(nodeId)) {
      state.gemsLeft.delete(nodeId);
      state.score += 20;
    }

    const chainedPower = state.powerupsLeft[nodeId];
    let stayTeleport = false;
    if (chainedPower) {
      delete state.powerupsLeft[nodeId];
      stayTeleport = applyPowerup(chainedPower, nodeId);
    }

    updateAll();

    if (state.gemsLeft.size === 0) {
      handleStageClear();
      return;
    }
    if (stayTeleport) return;

    state.phase = 'play';
    updateAll();
    setToast('瞬移脱身成功！继续吃光剩下的宝石吧！');
  }

  function stepPolice() {
    if (state.phase === 'stageclear' || state.phase === 'gameover') return;

    // If police are frozen, decrement counter and skip move
    if (state.freezeTurns > 0) {
      state.freezeTurns--;
      state.phase = 'play';
      updateAll();
      setToast(
        state.freezeTurns > 0
          ? `❄️ 警察被冻住了（还剩 ${state.freezeTurns} 回合）！快前进！`
          : '❄️ 冰冻即将解除，小心警察追上来！'
      );
      return;
    }

    // Move 1 police officer by 1 step (alternate when there are 2 cops)
    const idx = state.copNodes.length > 1 ? state.copMoveTurn % state.copNodes.length : 0;
    const cur = state.copNodes[idx];
    const canCatchNext = state.adj[cur].includes(state.thiefNode);

    if (canCatchNext) {
      // Skip normal "thinking pause" when 1 step from catching the thief!
      // Instead, police have a dramatic 50% chance to answer wrong and fail to move.
      state.copMoveTurn++;
      if (Math.random() < 0.5) {
        GameAudio.playWrong();
        popFx(cur, '警察答错啦！无法移动', '#2563eb');
        state.phase = 'play';
        updateAll();
        setToast('👮 警察抢答出错，无法移动！趁现在快逃！');
        return;
      }
      // Police answered right -> step straight onto thief!
      const next = state.thiefNode;
      state.copNodes[idx] = next;
      GameAudio.playStep(true);
      updateAll();
      popFx(next, '警察答对了!', '#dc2626');
      handlePoliceCatch(next);
      return;
    }

    // Normal distance: police also "think about the word" — can hesitate and stay put!
    const ai = AI_PROFILE[config.diff] || AI_PROFILE.normal;
    if (Math.random() > ai.moveChance) {
      popFx(cur, '💭 思考中…', '#2563eb');
      state.phase = 'play';
      updateAll();
      setToast(`👮 警察没答出来，原地发呆！趁机再吃宝石（剩 ${state.gemsLeft.size} 颗）`);
      return;
    }

    state.copMoveTurn++;
    const next = pickCopNext(cur);
    state.copNodes[idx] = next;
    GameAudio.playStep(true);
    updateAll();

    if (next === state.thiefNode) {
      handlePoliceCatch(next);
      return;
    }

    state.phase = 'play';
    updateAll();

    const dist = getMinCopDist();
    if (dist <= 1) {
      GameAudio.playAlert();
      setToast('🚨 危险！警察就在旁边，快答对词逃跑或用道具！', 'danger');
    } else if (state.bonusSteps > 0) {
      setToast(`⚡ 免费加速生效中（剩 ${state.bonusSteps} 步），警察不会移动！`);
    } else {
      setToast(`还剩 ${state.gemsLeft.size} 颗宝石 · 距最近警察 ${dist} 步`);
    }
  }

  function handlePoliceCatch(nodeId) {
    if (state.hasShield) {
      // Smoke shield saves the player without losing a heart!
      state.hasShield = false;
      shakeScreen();
      GameAudio.playAlert();
      popFx(nodeId, '💨 烟雾逃脱!', '#475569');
      state.thiefNode = pickFarthestSafeNode(nodeId);
      state.phase = 'play';
      updateAll();
      setToast('💨 烟雾盾无伤救了你！你瞬移到了安全位置！');
      return;
    }

    if (state.lives > 1) {
      // Lose 1 heart and auto-escape to safety with 1-turn police freeze
      state.lives--;
      state.freezeTurns = Math.max(state.freezeTurns, 1);
      shakeScreen();
      GameAudio.playCaught();
      popFx(nodeId, '❤️ -1 脱身!', '#ef4444');
      state.thiefNode = pickFarthestSafeNode(nodeId);
      state.phase = 'play';
      updateAll();
      setToast(`被蹭到啦！生命 -1（剩 ${state.lives} 颗心），已自动弹射脱身！`, 'danger');
      return;
    }

    state.lives = 0;
    updateHUD();
    shakeScreen();
    popFx(nodeId, '抓住了！', '#ef4444');
    later(() => endGame(false), 480);
  }

  function pickCopNext(copNode) {
    const nbs = state.adj[copNode];
    if (!nbs.length) return copNode;
    const ai = AI_PROFILE[config.diff] || AI_PROFILE.normal;
    if (Math.random() < ai.randomChance) {
      return nbs[Math.floor(Math.random() * nbs.length)];
    }
    const dist = bfsDistances(state.adj, state.thiefNode);
    let best = Infinity;
    let cands = [];
    for (const n of nbs) {
      const d = dist[n] !== undefined ? dist[n] : Infinity;
      if (d < best) {
        best = d;
        cands = [n];
      } else if (d === best) {
        cands.push(n);
      }
    }
    return cands[Math.floor(Math.random() * cands.length)];
  }

  function pickFarthestSafeNode(fromNode) {
    const d = bfsDistances(state.adj, fromNode);
    let best = fromNode;
    let maxDist = -1;
    for (const n of state.map.nodes) {
      if (state.copNodes.includes(n.id)) continue;
      if ((d[n.id] || 0) > maxDist) {
        maxDist = d[n.id] || 0;
        best = n.id;
      }
    }
    return best;
  }

  // ===== Stage Clear & Game Over =====
  function handleStageClear() {
    GameAudio.playWin();
    state.score += 100;
    const healed = state.lives < 3;
    if (healed) state.lives++;
    updateHUD();

    if (state.stageIndex + 1 >= CAMPAIGN_MAPS.length) {
      endGame(true);
      return;
    }

    state.phase = 'stageclear';
    const nextMap = CAMPAIGN_MAPS[state.stageIndex + 1];
    el.stageClearTitle.textContent = `🎉 「${state.map.name}」通关！`;
    el.stageClearSub.textContent = `宝石全部吃光啦（+100 分${healed ? '，生命 +1 ❤️' : ''}）！下一关：${nextMap.name}`;
    el.stageClearModal.classList.remove('hidden');
  }

  function endGame(won) {
    clearTimers();
    state.phase = 'gameover';
    el.quizModal.classList.add('hidden');
    el.stageClearModal.classList.add('hidden');

    if (won) {
      GameAudio.playWin();
      el.gameoverImg.src = 'assets/icon-trophy.png';
      el.gameoverTitle.textContent = '8 大地图全部通关！';
      el.gameoverSub.textContent = '太厉害了，你是英语单词小神偷！';
    } else {
      GameAudio.playCaught();
      el.gameoverImg.src = 'assets/icon-cop.png';
      el.gameoverTitle.textContent = '被警察抓住啦！';
      el.gameoverSub.textContent = `你在第 ${state.stageIndex + 1} 关「${state.map.name}」被捕，再挑战一次吧！`;
    }

    const acc = state.totalAsked > 0 ? Math.round((state.totalCorrect / state.totalAsked) * 100) : 0;
    el.sumStage.textContent = `${state.stageIndex + 1}/${CAMPAIGN_MAPS.length}`;
    el.sumAcc.textContent = `${acc}%`;
    el.sumScore.textContent = String(state.score);

    if (state.wrongWords.length > 0) {
      el.wrongReview.classList.remove('hidden');
      el.wrongList.innerHTML = '';
      state.wrongWords.forEach((w) => {
        const tag = document.createElement('button');
        tag.type = 'button';
        tag.className = 'wrong-tag';
        tag.textContent = `🔊 ${w.en} — ${w.zh}`;
        tag.addEventListener('click', () => GameAudio.speak(w.en, true));
        el.wrongList.appendChild(tag);
      });
    } else {
      el.wrongReview.classList.add('hidden');
    }

    el.gameoverModal.classList.remove('hidden');
  }

  initUI();
})();
