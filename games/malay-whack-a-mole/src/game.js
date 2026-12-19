import { VOCAB_BY_GRADE } from './data/vocab.js';
import {
  unlockAudio,
  setMuted,
  isMuted,
  playButton,
  playPop,
  playLetterCorrect,
  playWordComplete,
  playBonkWrong,
  playStartFanfare,
  playGameOver,
} from './audio.js';

// ==================== CONFIG ====================
const MAX_HEARTS = 3;
const GRID_SIZE = 9;
const ALPHABET = 'abcdefghijklmnopqrstuvwxyz';
const BEST_KEY = 'malay_mole_best_v2';

// ==================== DOM REFS ====================
const el = {
  screenStart: document.getElementById('screen-start'),
  screenPlay: document.getElementById('screen-play'),
  screenGameover: document.getElementById('screen-gameover'),
  gradeSelector: document.getElementById('grade-selector'),
  timeSelector: document.getElementById('time-selector'),
  startBestScore: document.getElementById('start-best-score'),
  startSoundBtn: document.getElementById('start-sound-btn'),
  btnStartGame: document.getElementById('btn-start-game'),

  hudGradeLabel: document.getElementById('hud-grade-label'),
  hudHearts: document.getElementById('hud-hearts'),
  hudTime: document.getElementById('hud-time'),
  timerPill: document.getElementById('timer-pill'),
  hudTimerFill: document.getElementById('hud-timer-fill'),
  hudComboPill: document.getElementById('hud-combo-pill'),
  hudCombo: document.getElementById('hud-combo'),
  hudScore: document.getElementById('hud-score'),
  btnHome: document.getElementById('btn-home'),
  playSoundBtn: document.getElementById('play-sound-btn'),

  gameStage: document.getElementById('game-stage'),
  promptBoard: document.getElementById('prompt-board'),
  promptUnit: document.getElementById('prompt-unit'),
  promptRetryBadge: document.getElementById('prompt-retry-badge'),
  promptProgress: document.getElementById('prompt-progress'),
  promptZh: document.getElementById('prompt-zh'),
  promptBm: document.getElementById('prompt-bm'),
  moleGrid: document.getElementById('mole-grid'),
  floatLayer: document.getElementById('float-layer'),
  malletCursor: document.getElementById('mallet-cursor'),
  fxCanvas: document.getElementById('fx-canvas'),

  modalMistake: document.getElementById('modal-mistake'),
  mistakeHeartsNote: document.getElementById('mistake-hearts-note'),
  revealZh: document.getElementById('reveal-zh'),
  revealBm: document.getElementById('reveal-bm'),
  revealLetter: document.getElementById('reveal-letter'),
  btnRetryQuestion: document.getElementById('btn-retry-question'),

  goReason: document.getElementById('gameover-reason'),
  goScore: document.getElementById('go-score'),
  goNewRecord: document.getElementById('go-new-record'),
  goCorrect: document.getElementById('go-correct'),
  goMaxCombo: document.getElementById('go-max-combo'),
  goBest: document.getElementById('go-best'),
  goReviewWrap: document.getElementById('go-review-wrap'),
  goReviewList: document.getElementById('go-review-list'),
  btnPlayAgain: document.getElementById('btn-play-again'),
  btnBackStart: document.getElementById('btn-back-start'),
};

// ==================== STATE ====================
const state = {
  phase: 'START', // 'START' | 'PLAYING' | 'MISTAKE_MODAL' | 'GAMEOVER'
  grade: 1,
  duration: 60,
  timeLeft: 60,
  hearts: MAX_HEARTS,
  score: 0,
  combo: 0,
  maxCombo: 0,
  correctCount: 0,
  deck: [],
  deckIdx: 0,
  // currentQ: { bm, zh, unit, hintSet, filledSet, blankIndices, activePos, isRetry }
  currentQ: null,
  missedWords: [],
  lockedInput: false,
  trauma: 0,
  shakeTime: 0,
  holes: [],
  holeEls: [],
};

let rafId = 0;
let lastFrameTs = 0;
let spawnTimer = 0;
let particles = [];

// ==================== STORAGE ====================
function getBestKey(grade, duration) {
  return `${grade}_${duration}`;
}

function loadBestScores() {
  try {
    return JSON.parse(localStorage.getItem(BEST_KEY) || '{}');
  } catch {
    return {};
  }
}

function getBestScore(grade, duration) {
  return Number(loadBestScores()[getBestKey(grade, duration)] || 0);
}

function saveBestScore(grade, duration, score) {
  const all = loadBestScores();
  const key = getBestKey(grade, duration);
  if (score > Number(all[key] || 0)) {
    all[key] = score;
    try {
      localStorage.setItem(BEST_KEY, JSON.stringify(all));
    } catch {}
    return true;
  }
  return false;
}

// ==================== HELPERS ====================
function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Most letters are blank! Only give 1–3 helpful hint letters depending on word length.
function buildMultiBlankPlan(bm) {
  const letterIndices = [];
  for (let i = 0; i < bm.length; i++) {
    const ch = bm[i].toLowerCase();
    if (ch >= 'a' && ch <= 'z') letterIndices.push(i);
  }
  const n = letterIndices.length;
  const hintSet = new Set();

  if (n <= 2) {
    // Show first letter only
    if (n >= 1) hintSet.add(letterIndices[0]);
  } else if (n <= 5) {
    // 3–5 letters: give only 1 hint letter (prefer first letter for clarity)
    hintSet.add(letterIndices[0]);
  } else if (n <= 8) {
    // 6–8 letters: give 2 hint letters (first + one well-spaced later letter)
    hintSet.add(letterIndices[0]);
    const secondPick = Math.floor(n * 0.62);
    hintSet.add(letterIndices[secondPick]);
  } else {
    // 9+ letters / phrase: give at most 3 hint letters evenly spread
    hintSet.add(letterIndices[0]);
    hintSet.add(letterIndices[Math.floor(n * 0.42)]);
    hintSet.add(letterIndices[Math.floor(n * 0.78)]);
  }

  const blankIndices = letterIndices.filter(idx => !hintSet.has(idx));
  return {
    hintSet,
    filledSet: new Set(),
    blankIndices,
    activePos: 0,
  };
}

function getCurrentTarget() {
  const q = state.currentQ;
  if (!q || q.activePos >= q.blankIndices.length) return null;
  const blankIndex = q.blankIndices[q.activePos];
  return { blankIndex, letter: q.bm[blankIndex].toLowerCase() };
}

function pickDistractorLetter(target) {
  const t = target.toLowerCase();
  const activeLetters = new Set(
    state.holes.filter(h => h.state === 'up').map(h => h.letter)
  );
  for (let tries = 0; tries < 20; tries++) {
    const ch = ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
    if (ch !== t && !activeLetters.has(ch)) return ch;
  }
  let fallback = ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
  if (fallback === t) fallback = t === 'a' ? 'e' : 'a';
  return fallback;
}

function getGradeLabel(g) {
  return g === 1 ? '一年级' : g === 2 ? '二年级' : '三年级';
}

function showScreen(name) {
  el.screenStart.classList.toggle('active', name === 'START');
  el.screenPlay.classList.toggle('active', name === 'PLAYING');
  el.screenGameover.classList.toggle('active', name === 'GAMEOVER');
  const showMallet = name === 'PLAYING';
  el.gameStage.classList.toggle('no-native-cursor', showMallet);
  if (!showMallet) el.malletCursor.classList.add('hidden');
}

function updateSoundButtons() {
  const m = isMuted();
  el.startSoundBtn.querySelector('.sound-icon').textContent = m ? '🔇' : '🔊';
  el.startSoundBtn.querySelector('.sound-label').textContent = m ? '音效关' : '音效开';
  el.playSoundBtn.textContent = m ? '🔇' : '🔊';
}

// ==================== GRID SETUP ====================
function buildGrid() {
  el.moleGrid.innerHTML = '';
  state.holes = [];
  state.holeEls = [];

  for (let i = 0; i < GRID_SIZE; i++) {
    const hole = {
      index: i,
      state: 'down', // 'down' | 'up' | 'correct' | 'wrong'
      letter: 'a',
      timer: 0,
      cooldown: 0.1 + Math.random() * 0.4,
    };
    state.holes.push(hole);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'hole-btn';
    btn.dataset.index = String(i);
    btn.setAttribute('aria-label', `洞口 ${i + 1}`);
    btn.innerHTML = `
      <div class="hole-rim-back"></div>
      <div class="hole-clip">
        <div class="mole">
          <div class="mole-letter">a</div>
          <div class="mole-sprite"></div>
        </div>
      </div>
      <div class="hole-rim-front"></div>
      <span class="hole-key-hint">${i + 1}</span>
    `;
    btn.addEventListener('pointerdown', e => {
      e.preventDefault();
      swingMalletAt(e.clientX, e.clientY);
      whackHole(i);
    });
    el.moleGrid.appendChild(btn);
    state.holeEls.push({
      btn,
      letterEl: btn.querySelector('.mole-letter'),
    });
  }
}

function syncHoleDOM(i) {
  const h = state.holes[i];
  const dom = state.holeEls[i];
  dom.letterEl.textContent = h.letter;
  dom.btn.classList.toggle('is-up', h.state === 'up');
  dom.btn.classList.toggle('is-correct', h.state === 'correct');
  dom.btn.classList.toggle('is-wrong', h.state === 'wrong');
}

function resetAllHolesDown() {
  for (let i = 0; i < GRID_SIZE; i++) {
    const h = state.holes[i];
    h.state = 'down';
    h.timer = 0;
    h.cooldown = 0.08 + Math.random() * 0.25;
    syncHoleDOM(i);
  }
}

function popHole(index, letter) {
  const h = state.holes[index];
  h.state = 'up';
  h.letter = letter;
  const speedScale = Math.max(0.75, 1 - state.combo * 0.025);
  const baseMin = state.grade === 1 ? 2.1 : state.grade === 2 ? 1.9 : 1.75;
  const baseMax = state.grade === 1 ? 3.0 : state.grade === 2 ? 2.7 : 2.5;
  h.timer = (baseMin + Math.random() * (baseMax - baseMin)) * speedScale + 0.5;
  syncHoleDOM(index);
  playPop();
}

function seedWaveForCurrentTarget() {
  const targetObj = getCurrentTarget();
  if (!targetObj) return;
  const target = targetObj.letter;
  const indices = shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  const waveCount = 5;
  for (let k = 0; k < waveCount; k++) {
    const idx = indices[k];
    const ch = k === 0 ? target : k === 1 && state.grade === 1 ? target : pickDistractorLetter(target);
    popHole(idx, ch);
  }
  spawnTimer = 0.34;
}

// ==================== HUD & QUESTION RENDER ====================
function renderHearts(animateLostIdx = -1) {
  el.hudHearts.innerHTML = '';
  for (let i = 0; i < MAX_HEARTS; i++) {
    const span = document.createElement('span');
    span.className = 'heart';
    span.textContent = '❤️';
    if (i >= state.hearts) span.classList.add('lost');
    if (i === animateLostIdx) span.classList.add('shake');
    el.hudHearts.appendChild(span);
  }
}

function renderHUD() {
  el.hudGradeLabel.textContent = getGradeLabel(state.grade);
  el.hudScore.textContent = String(state.score);
  const secs = Math.max(0, Math.ceil(state.timeLeft));
  el.hudTime.textContent = String(secs);
  const pct = Math.max(0, Math.min(100, (state.timeLeft / state.duration) * 100));
  el.hudTimerFill.style.width = `${pct}%`;

  const urgent = secs <= 10 && state.phase === 'PLAYING';
  el.timerPill.classList.toggle('urgent', urgent);
  el.hudTimerFill.classList.toggle('urgent', urgent);

  if (state.combo >= 2) {
    el.hudComboPill.classList.remove('hidden');
    el.hudCombo.textContent = `x${state.combo}`;
  } else {
    el.hudComboPill.classList.add('hidden');
  }
}

function renderPrompt(popBoard = false) {
  const q = state.currentQ;
  if (!q) return;
  el.promptUnit.textContent = q.unit || `${getGradeLabel(state.grade)}国文`;
  el.promptZh.textContent = q.zh;
  el.promptRetryBadge.classList.toggle('hidden', !q.isRetry);
  el.promptProgress.textContent = `${q.filledSet.size} / ${q.blankIndices.length}`;

  const targetObj = getCurrentTarget();
  const activeIdx = targetObj ? targetObj.blankIndex : -1;

  el.promptBm.innerHTML = '';
  let wordGroup = document.createElement('span');
  wordGroup.className = 'bm-word-group';

  for (let i = 0; i < q.bm.length; i++) {
    const ch = q.bm[i];
    if (ch === ' ') {
      el.promptBm.appendChild(wordGroup);
      wordGroup = document.createElement('span');
      wordGroup.className = 'bm-word-group';
      continue;
    }
    const tile = document.createElement('span');
    tile.className = 'bm-tile';
    if (ch === '-' || ch === "'") {
      tile.classList.add('hyphen');
      tile.textContent = ch;
    } else if (q.hintSet.has(i)) {
      tile.classList.add('hint');
      tile.textContent = ch.toLowerCase();
    } else if (q.filledSet.has(i)) {
      tile.classList.add('filled');
      tile.textContent = ch.toLowerCase();
    } else if (i === activeIdx) {
      tile.classList.add('blank', 'active-blank');
      tile.textContent = '?';
    } else {
      tile.classList.add('blank', 'future-blank');
      tile.textContent = '_';
    }
    wordGroup.appendChild(tile);
  }
  el.promptBm.appendChild(wordGroup);

  if (popBoard) {
    el.promptBoard.classList.remove('pop');
    void el.promptBoard.offsetWidth;
    el.promptBoard.classList.add('pop');
  }
}

function nextQuestion() {
  if (state.deckIdx >= state.deck.length) {
    state.deck = shuffle(VOCAB_BY_GRADE[state.grade]);
    state.deckIdx = 0;
  }
  const item = state.deck[state.deckIdx++];
  const plan = buildMultiBlankPlan(item.bm);
  state.currentQ = {
    ...item,
    ...plan,
    isRetry: false,
  };
  state.lockedInput = false;
  renderPrompt(true);
  resetAllHolesDown();
  seedWaveForCurrentTarget();
}

// ==================== PARTICLES & FLOAT TEXT ====================
function resizeCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  el.fxCanvas.width = Math.floor(window.innerWidth * dpr);
  el.fxCanvas.height = Math.floor(window.innerHeight * dpr);
  el.fxCanvas.style.width = `${window.innerWidth}px`;
  el.fxCanvas.style.height = `${window.innerHeight}px`;
}

function spawnParticles(x, y, colors, count = 14) {
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
    const speed = 130 + Math.random() * 210;
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 90,
      size: 6 + Math.random() * 7,
      color: colors[i % colors.length],
      life: 0.45 + Math.random() * 0.3,
      maxLife: 0.75,
      rot: Math.random() * Math.PI,
      vrot: (Math.random() - 0.5) * 10,
      shape: i % 2 === 0 ? 'star' : 'circle',
    });
  }
}

function drawStar(ctx, r) {
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = (i * 4 * Math.PI) / 5 - Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
}

function updateParticles(dt) {
  const ctx = el.fxCanvas.getContext('2d');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

  if (particles.length === 0) return;
  const alive = [];
  for (const p of particles) {
    p.life -= dt;
    if (p.life <= 0) continue;
    p.vy += 520 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rot += p.vrot * dt;
    const alpha = Math.max(0, p.life / p.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillStyle = p.color;
    if (p.shape === 'star') drawStar(ctx, p.size);
    else {
      ctx.beginPath();
      ctx.arc(0, 0, p.size * 0.65, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    alive.push(p);
  }
  particles = alive;
}

function showFloatText(holeIndex, text, cls = 'good') {
  const stageRect = el.gameStage.getBoundingClientRect();
  const btnRect = state.holeEls[holeIndex].btn.getBoundingClientRect();
  const x = btnRect.left - stageRect.left + btnRect.width / 2;
  const y = btnRect.top - stageRect.top + btnRect.height * 0.25;

  const span = document.createElement('span');
  span.className = `float-text ${cls}`;
  span.textContent = text;
  span.style.left = `${x}px`;
  span.style.top = `${y}px`;
  el.floatLayer.appendChild(span);
  span.addEventListener('animationend', () => span.remove());
}

function addTrauma(amount) {
  state.trauma = Math.min(1, Math.max(state.trauma, amount));
}

function updateStageShake(dt) {
  if (state.trauma <= 0) {
    el.gameStage.style.transform = '';
    return;
  }
  state.trauma = Math.max(0, state.trauma - 2.6 * dt);
  const s = state.trauma * state.trauma;
  state.shakeTime += dt * 42;
  const dx = Math.sin(state.shakeTime * 1.7) * 10 * s;
  const dy = Math.sin(state.shakeTime * 2.3) * 7 * s;
  const rot = Math.sin(state.shakeTime * 1.1) * 1.2 * s;
  el.gameStage.style.transform = `translate(${dx}px, ${dy}px) rotate(${rot}deg)`;
}

function swingMalletAt(x, y) {
  if (state.phase !== 'PLAYING') return;
  el.malletCursor.classList.remove('hidden');
  el.malletCursor.style.transform = `translate(${x - 62}px, ${y - 68}px)`;
  el.malletCursor.classList.remove('swinging');
  void el.malletCursor.offsetWidth;
  el.malletCursor.classList.add('swinging');
}

// ==================== WHACK LOGIC ====================
function whackHole(index) {
  if (state.phase !== 'PLAYING' || state.lockedInput || !state.currentQ) return;
  const targetObj = getCurrentTarget();
  if (!targetObj) return;
  const h = state.holes[index];
  if (h.state !== 'up') return;

  const btnRect = state.holeEls[index].btn.getBoundingClientRect();
  const cx = btnRect.left + btnRect.width / 2;
  const cy = btnRect.top + btnRect.height * 0.35;

  if (h.letter === targetObj.letter) {
    // CORRECT LETTER!
    h.state = 'correct';
    syncHoleDOM(index);

    state.currentQ.filledSet.add(targetObj.blankIndex);
    state.currentQ.activePos += 1;
    state.currentQ.isRetry = false;
    state.combo += 1;
    if (state.combo > state.maxCombo) state.maxCombo = state.combo;

    const isWordDone = state.currentQ.activePos >= state.currentQ.blankIndices.length;

    if (isWordDone) {
      state.lockedInput = true;
      state.correctCount += 1;
      const pts = 100 + Math.min(state.combo - 1, 5) * 20;
      state.score += pts;

      playWordComplete(state.combo);
      addTrauma(0.45);
      spawnParticles(cx, cy, ['#FFD166', '#5FD95A', '#FFFFFF', '#FF9F1C', '#70D6FF'], 22);
      showFloatText(index, `完成! +${pts}`, 'combo');
      renderPrompt(true);
      renderHUD();

      window.setTimeout(() => {
        if (state.phase === 'PLAYING') nextQuestion();
      }, 620);
    } else {
      const pts = 30 + Math.min(state.combo - 1, 5) * 5;
      state.score += pts;
      playLetterCorrect(state.combo);
      addTrauma(0.24);
      spawnParticles(cx, cy, ['#FFD166', '#5FD95A', '#FFFFFF'], 10);
      showFloatText(index, state.combo >= 3 ? `+${pts} x${state.combo}` : `+${pts}`, 'good');
      renderPrompt(false);
      renderHUD();

      // Hide this hit mole smoothly & make sure next target letter pops up fast!
      state.lockedInput = true;
      window.setTimeout(() => {
        if (state.phase !== 'PLAYING') return;
        h.state = 'down';
        h.cooldown = 0.25;
        syncHoleDOM(index);
        state.lockedInput = false;
        ensureNextTargetImmediately();
      }, 220);
    }
  } else {
    // WRONG! Deduct 1 heart, show answer card for current blank, retry same blank!
    state.lockedInput = true;
    h.state = 'wrong';
    syncHoleDOM(index);

    state.combo = 0;
    state.hearts = Math.max(0, state.hearts - 1);
    playBonkWrong();
    addTrauma(0.55);
    spawnParticles(cx, cy, ['#FF6B6B', '#C28A5A', '#FFFFFF'], 10);
    showFloatText(index, '-1 ❤️', 'bad');
    renderHearts(state.hearts);
    renderHUD();

    if (!state.missedWords.some(w => w.bm === state.currentQ.bm)) {
      state.missedWords.push({ bm: state.currentQ.bm, zh: state.currentQ.zh });
    }

    window.setTimeout(() => {
      if (state.hearts <= 0) {
        endGame('爱心用完啦！');
      } else {
        openMistakeModal();
      }
    }, 340);
  }
}

function ensureNextTargetImmediately() {
  const targetObj = getCurrentTarget();
  if (!targetObj) return;
  const target = targetObj.letter;
  const alreadyUp = state.holes.some(h => h.state === 'up' && h.letter === target);
  if (alreadyUp) return;

  const down = state.holes.filter(h => h.state === 'down');
  if (down.length > 0) {
    const pick = down[Math.floor(Math.random() * down.length)];
    popHole(pick.index, target);
  } else {
    // Repurpose a random hole gently
    const idx = Math.floor(Math.random() * GRID_SIZE);
    popHole(idx, target);
  }
}

function openMistakeModal() {
  state.phase = 'MISTAKE_MODAL';
  el.malletCursor.classList.add('hidden');
  const q = state.currentQ;
  const targetObj = getCurrentTarget();
  if (!q || !targetObj) return;

  el.revealZh.textContent = q.zh;
  el.revealLetter.textContent = targetObj.letter;
  el.mistakeHeartsNote.textContent = `还剩 ${state.hearts} 颗爱心，记住这个字母再打一次吧！`;

  el.revealBm.innerHTML = '';
  for (let i = 0; i < q.bm.length; i++) {
    const ch = q.bm[i];
    const span = document.createElement('span');
    if (ch === ' ') {
      span.className = 'reveal-char space';
      span.textContent = ' ';
    } else {
      span.className = 'reveal-char';
      span.textContent = ch.toLowerCase();
      if (i === targetObj.blankIndex) span.classList.add('highlight');
    }
    el.revealBm.appendChild(span);
  }

  el.modalMistake.classList.remove('hidden');
}

function closeMistakeAndRetry() {
  playButton();
  el.modalMistake.classList.add('hidden');
  state.phase = 'PLAYING';
  state.lockedInput = false;
  if (state.currentQ) {
    state.currentQ.isRetry = true;
  }
  renderPrompt(true);
  resetAllHolesDown();
  seedWaveForCurrentTarget();
}

// ==================== GAME LOOP ====================
function startGame() {
  unlockAudio();
  playStartFanfare();
  state.phase = 'PLAYING';
  state.timeLeft = state.duration;
  state.hearts = MAX_HEARTS;
  state.score = 0;
  state.combo = 0;
  state.maxCombo = 0;
  state.correctCount = 0;
  state.missedWords = [];
  state.deck = shuffle(VOCAB_BY_GRADE[state.grade]);
  state.deckIdx = 0;
  state.trauma = 0;

  el.modalMistake.classList.add('hidden');
  showScreen('PLAYING');
  renderHearts();
  renderHUD();
  nextQuestion();

  lastFrameTs = performance.now();
  cancelAnimationFrame(rafId);
  rafId = requestAnimationFrame(tick);
}

function endGame(reason) {
  state.phase = 'GAMEOVER';
  cancelAnimationFrame(rafId);
  el.modalMistake.classList.add('hidden');
  el.malletCursor.classList.add('hidden');
  playGameOver();

  const isNew = saveBestScore(state.grade, state.duration, state.score);
  const best = getBestScore(state.grade, state.duration);

  el.goReason.textContent = reason;
  el.goScore.textContent = String(state.score);
  el.goCorrect.textContent = String(state.correctCount);
  el.goMaxCombo.textContent = String(state.maxCombo);
  el.goBest.textContent = String(best);
  el.goNewRecord.classList.toggle('hidden', !isNew);
  el.startBestScore.textContent = String(best);

  if (state.missedWords.length > 0) {
    el.goReviewWrap.classList.remove('hidden');
    el.goReviewList.innerHTML = state.missedWords
      .map(w => `<span class="review-chip"><b>${w.bm}</b> ${w.zh}</span>`)
      .join('');
  } else {
    el.goReviewWrap.classList.add('hidden');
  }

  showScreen('GAMEOVER');
}

function updateMoles(dt) {
  const targetObj = getCurrentTarget();
  if (!targetObj || state.lockedInput) return;
  const target = targetObj.letter;
  let upCount = 0;
  let targetUpCount = 0;

  for (let i = 0; i < GRID_SIZE; i++) {
    const h = state.holes[i];
    if (h.state === 'up') {
      h.timer -= dt;
      if (h.timer <= 0) {
        h.state = 'down';
        h.cooldown = 0.25 + Math.random() * 0.45;
        syncHoleDOM(i);
      } else {
        upCount++;
        if (h.letter === target) targetUpCount++;
      }
    } else if (h.state === 'down') {
      h.cooldown = Math.max(0, h.cooldown - dt);
    }
  }

  spawnTimer -= dt;
  const maxUp = state.grade === 1 ? 5 : 6;
  if (spawnTimer <= 0 && upCount < maxUp) {
    const ready = state.holes.filter(h => h.state === 'down' && h.cooldown <= 0);
    if (ready.length > 0) {
      const chosen = ready[Math.floor(Math.random() * ready.length)];
      const needTarget = targetUpCount === 0 || (targetUpCount < 2 && Math.random() < 0.30);
      const letter = needTarget ? target : pickDistractorLetter(target);
      popHole(chosen.index, letter);
      spawnTimer = state.grade === 1 ? 0.36 : 0.28;
    } else {
      spawnTimer = 0.08;
    }
  }
}

function tick(now) {
  const dt = Math.min(0.05, (now - lastFrameTs) / 1000);
  lastFrameTs = now;

  if (state.phase === 'PLAYING') {
    state.timeLeft -= dt;
    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      renderHUD();
      endGame('时间到！');
      return;
    }
    updateMoles(dt);
    renderHUD();
  }

  updateStageShake(dt);
  updateParticles(dt);

  if (state.phase !== 'GAMEOVER') {
    rafId = requestAnimationFrame(tick);
  }
}

// ==================== EVENTS ====================
function bindEvents() {
  window.addEventListener('resize', resizeCanvas);

  window.addEventListener('pointermove', e => {
    if (state.phase !== 'PLAYING' || e.pointerType === 'touch') return;
    el.malletCursor.classList.remove('hidden');
    el.malletCursor.style.transform = `translate(${e.clientX - 62}px, ${e.clientY - 68}px)`;
  });

  el.gradeSelector.addEventListener('click', e => {
    const btn = e.target.closest('.pill-btn');
    if (!btn) return;
    unlockAudio();
    playButton();
    state.grade = Number(btn.dataset.grade);
    el.gradeSelector.querySelectorAll('.pill-btn').forEach(b => b.classList.toggle('selected', b === btn));
    el.startBestScore.textContent = String(getBestScore(state.grade, state.duration));
  });

  el.timeSelector.addEventListener('click', e => {
    const btn = e.target.closest('.pill-btn');
    if (!btn) return;
    unlockAudio();
    playButton();
    state.duration = Number(btn.dataset.time);
    el.timeSelector.querySelectorAll('.pill-btn').forEach(b => b.classList.toggle('selected', b === btn));
    el.startBestScore.textContent = String(getBestScore(state.grade, state.duration));
  });

  const toggleMute = () => {
    setMuted(!isMuted());
    updateSoundButtons();
    if (!isMuted()) playButton();
  };
  el.startSoundBtn.addEventListener('click', toggleMute);
  el.playSoundBtn.addEventListener('click', toggleMute);

  el.btnStartGame.addEventListener('click', startGame);
  el.btnPlayAgain.addEventListener('click', startGame);

  const goHome = () => {
    playButton();
    state.phase = 'START';
    cancelAnimationFrame(rafId);
    el.modalMistake.classList.add('hidden');
    el.startBestScore.textContent = String(getBestScore(state.grade, state.duration));
    showScreen('START');
  };
  el.btnHome.addEventListener('click', goHome);
  el.btnBackStart.addEventListener('click', goHome);

  el.btnRetryQuestion.addEventListener('click', closeMistakeAndRetry);

  window.addEventListener('keydown', e => {
    if (state.phase === 'MISTAKE_MODAL' && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      closeMistakeAndRetry();
      return;
    }
    if (state.phase === 'PLAYING' && e.key >= '1' && e.key <= '9') {
      whackHole(Number(e.key) - 1);
    }
  });
}

// ==================== INIT ====================
function applyYuboUrlParams() {
  try {
    const params = new URLSearchParams(window.location.search);
    const rawGrade = (params.get('yubo_grade') || '').toUpperCase().trim();
    if (rawGrade === 'Y1' || rawGrade === 'Y2' || rawGrade === 'Y3') {
      state.grade = Number(rawGrade.slice(1));
      el.gradeSelector.querySelectorAll('.pill-btn').forEach(b => {
        b.classList.toggle('selected', Number(b.dataset.grade) === state.grade);
      });
    }
  } catch {}
}

function init() {
  applyYuboUrlParams();
  resizeCanvas();
  buildGrid();
  updateSoundButtons();
  el.startBestScore.textContent = String(getBestScore(state.grade, state.duration));
  bindEvents();
  showScreen('START');
}

init();
