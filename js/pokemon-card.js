// 宝可梦 5 层 3D 视差全息光闪卡（Pokémon TCG Holo Card）渲染与交互引擎
// 融合 holo-card Z 轴景深分层 + simeydotme/pokemon-cards-css 全息彩虹折射与动态 Glare
import { POKEMON_TYPE_THEMES, getPetStageText } from './config.js';

export const CARD_RARITY_META = [
  { stage: 0, tier: 'common',      badge: 'EGG',         label: '精灵蛋 · 普卡',       stars: '★' },
  { stage: 1, tier: 'holo',        badge: 'HOLO',        label: '初阶 · Holo 银闪',    stars: '★★' },
  { stage: 2, tier: 'ex',          badge: 'EX',          label: '进阶 · EX 彩闪',      stars: '★★★' },
  { stage: 3, tier: 'secret-gold', badge: 'SECRET GOLD', label: '终极 · 金边珍稀闪卡', stars: '★★★★' }
];

export function getCardRarityMeta(stageIndex = 0) {
  return CARD_RARITY_META[Math.max(0, Math.min(3, Number(stageIndex) || 0))] || CARD_RARITY_META[0];
}

function formatCardNumber(num) {
  const n = Math.max(1, Number(num) || 1);
  return `#${String(n).padStart(3, '0')} / 050`;
}

/**
 * 渲染单张 5 层 3D 视差宝可梦 TCG 光闪卡 HTML
 */
export function renderPokemonHoloCard({
  petObj,
  stage = 0,
  unlocked = true,
  hp = 100,
  lv = 1,
  size = 'hero', // 'hero' | 'codex' | 'inspect'
  isShowcase = false,
  interactive = true
} = {}) {
  const safeStage = Math.max(0, Math.min(3, Number(stage) || 0));
  const rarity = getCardRarityMeta(safeStage);
  const tierClass = unlocked ? `tier-${rarity.tier}` : 'tier-locked';
  const theme = petObj?.typeTheme || POKEMON_TYPE_THEMES[petObj?.type] || POKEMON_TYPE_THEMES.water;
  const imgUrl = petObj?.stages?.[safeStage] || '';
  const displayName = !unlocked
    ? '神秘宝可梦'
    : (petObj ? (safeStage === 3 ? petObj.finalName : petObj.name) : '未领养宠物');
  const stageShort = ['精灵蛋', '初阶形态', '进阶形态', '终极进化'][safeStage] || '精灵蛋';
  const cardNo = petObj ? formatCardNumber(petObj.num) : '#000 / 050';
  const safeHp = Math.max(0, Math.min(100, Math.round(Number(hp ?? 100))));
  const safeLv = Math.max(1, Math.round(Number(lv || 1)));

  const styleVars = [
    `--type-accent:${theme.accent}`,
    `--type-border:${theme.border}`,
    `--type-bg-from:${theme.bgFrom}`,
    `--type-bg-to:${theme.bgTo}`,
    `--type-glow:${theme.glow}`
  ].join(';');

  return `
    <div
      class="poke-tcg-card size-${size} ${tierClass} ${isShowcase ? 'is-showcase-card' : ''} ${interactive && unlocked ? 'is-interactive' : ''}"
      style="${styleVars}"
      data-holo-card="${interactive && unlocked ? '1' : '0'}"
      data-card-pet-id="${petObj?.id || ''}"
      data-card-stage="${safeStage}"
      data-card-unlocked="${unlocked ? '1' : '0'}"
    >
      <div class="poke-card-rotator">
        <!-- Layer 0: 外卡框与卡面底板 -->
        <div class="poke-card-frame">
          <!-- Layer 1: 属性栖息地背景图版 -->
          <div class="poke-layer-bg">
            <div class="poke-bg-energy-ring"></div>
            <div class="poke-bg-grid"></div>
          </div>

          <!-- Layer 2: 全息光闪 / 彩虹折射 / 星尘 / 动态反光层 -->
          ${unlocked ? `
            <div class="poke-layer-holo"></div>
            <div class="poke-layer-sparkle"></div>
            <div class="poke-layer-glare"></div>
          ` : ''}

          <!-- Layer 4 顶部栏: 经典 TCG 名称 + HP + 属性徽章 -->
          <div class="poke-layer-header">
            <div class="poke-hdr-left">
              <span class="poke-stage-pill">${unlocked ? rarity.badge : 'LOCKED'}</span>
              <span class="poke-card-name">${displayName}</span>
            </div>
            <div class="poke-hdr-right">
              ${unlocked ? `<span class="poke-hp-tag"><small>HP</small>${safeHp}</span>` : ''}
              <span class="poke-type-orb" title="${theme.label}">${unlocked ? theme.icon : '❓'}</span>
            </div>
          </div>

          <!-- 中央立体画框 + Layer 3 宝可梦透明 PNG 主体悬浮出框 -->
          <div class="poke-art-window">
            <div class="poke-art-backdrop"></div>
            <div class="poke-layer-subject">
              ${imgUrl
                ? `<img class="poke-subject-img ${unlocked ? '' : 'is-silhouette'}" src="${imgUrl}" loading="lazy" decoding="async" alt="${displayName}" />`
                : `<div class="poke-subject-empty">🥚</div>`}
            </div>
            ${!unlocked ? `<div class="poke-lock-overlay">🔒 未解锁</div>` : ''}
          </div>

          <!-- Layer 4 底部栏: 阶段 / 属性 / 等级 / 编号与稀有度星级 -->
          <div class="poke-layer-footer">
            <div class="poke-info-strip">
              <span>${unlocked ? `${theme.icon} ${theme.label}` : '神秘档案'}</span>
              <span>·</span>
              <span>${stageShort}</span>
              ${unlocked && size !== 'codex' ? `<span>·</span><span>LV.${safeLv}</span>` : ''}
            </div>
            <div class="poke-meta-row">
              <span class="poke-card-num">${cardNo}</span>
              <span class="poke-rarity-stars" title="${rarity.label}">${unlocked ? rarity.stars : '☆☆☆☆'}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}

/**
 * 绑定 60fps 3D 视差倾斜 + 全息光闪指针追踪（支持鼠标与触屏）
 */
export function bindHoloCardInteractions(rootEl, { maxTilt = 16 } = {}) {
  if (!rootEl) return;
  const cards = rootEl.querySelectorAll('[data-holo-card="1"]');
  cards.forEach(card => {
    if (card.dataset.holoBound === '1') return;
    card.dataset.holoBound = '1';

    let rafId = 0;
    let lastClientX = 0;
    let lastClientY = 0;

    const applyTilt = () => {
      rafId = 0;
      const rect = card.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const px = Math.max(0, Math.min(1, (lastClientX - rect.left) / rect.width));
      const py = Math.max(0, Math.min(1, (lastClientY - rect.top) / rect.height));
      const dx = px - 0.5;
      const dy = py - 0.5;
      const tiltLimit = card.classList.contains('size-inspect') ? 22 : (card.classList.contains('size-codex') ? 14 : maxTilt);
      const rotY = (dx * 2 * tiltLimit).toFixed(2);
      const rotX = (-dy * 2 * tiltLimit).toFixed(2);
      const dist = Math.min(1, Math.hypot(dx * 2, dy * 2)).toFixed(3);

      card.classList.add('is-tilting');
      card.style.setProperty('--pointer-x', `${(px * 100).toFixed(1)}%`);
      card.style.setProperty('--pointer-y', `${(py * 100).toFixed(1)}%`);
      card.style.setProperty('--bg-x', `${(25 + px * 50).toFixed(1)}%`);
      card.style.setProperty('--bg-y', `${(25 + py * 50).toFixed(1)}%`);
      card.style.setProperty('--rotate-x', `${rotX}deg`);
      card.style.setProperty('--rotate-y', `${rotY}deg`);
      card.style.setProperty('--shadow-x', `${(-dx * 22).toFixed(1)}px`);
      card.style.setProperty('--shadow-y', `${(12 - dy * 18).toFixed(1)}px`);
      card.style.setProperty('--pointer-from-center', dist);
    };

    const scheduleTilt = (clientX, clientY) => {
      lastClientX = clientX;
      lastClientY = clientY;
      if (!rafId) rafId = requestAnimationFrame(applyTilt);
    };

    const resetTilt = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      card.classList.remove('is-tilting');
      card.style.setProperty('--rotate-x', '0deg');
      card.style.setProperty('--rotate-y', '0deg');
      card.style.setProperty('--pointer-x', '50%');
      card.style.setProperty('--pointer-y', '50%');
      card.style.setProperty('--bg-x', '50%');
      card.style.setProperty('--bg-y', '50%');
      card.style.setProperty('--shadow-x', '0px');
      card.style.setProperty('--shadow-y', '14px');
      card.style.setProperty('--pointer-from-center', '0');
    };

    card.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      scheduleTilt(e.clientX, e.clientY);
    });
    card.addEventListener('pointerleave', resetTilt);
    card.addEventListener('pointercancel', resetTilt);

    // 移动端单指在卡牌上拖动即可 3D 把玩（仅在鉴赏弹窗或主页大卡阻止误滚动）
    card.addEventListener('touchmove', (e) => {
      const t = e.touches?.[0];
      if (!t) return;
      if (card.classList.contains('size-inspect')) e.preventDefault();
      scheduleTilt(t.clientX, t.clientY);
    }, { passive: !card.classList.contains('size-inspect') });
    card.addEventListener('touchend', resetTilt);
    card.addEventListener('touchcancel', resetTilt);
  });
}

/**
 * 弹出 3D 居中大图鉴赏弹窗
 */
export function openPokemonCardInspectModal({
  petObj,
  stage = 0,
  unlocked = true,
  hp = 100,
  lv = 1,
  isShowcase = false,
  onSetShowcase = null
} = {}) {
  if (!petObj || !unlocked) return;
  const existing = document.getElementById('pokeInspectBackdrop');
  if (existing) existing.remove();

  const rarity = getCardRarityMeta(stage);
  const theme = petObj.typeTheme || POKEMON_TYPE_THEMES[petObj.type] || POKEMON_TYPE_THEMES.water;
  const modal = document.createElement('div');
  modal.id = 'pokeInspectBackdrop';
  modal.className = 'modal-backdrop poke-inspect-backdrop';
  modal.innerHTML = `
    <div class="poke-inspect-stage">
      <div class="poke-inspect-topbar">
        <div class="poke-inspect-title">
          <span>${theme.icon} ${stage === 3 ? petObj.finalName : petObj.name}</span>
          <span class="mini-tag both">${rarity.label} · ${rarity.stars}</span>
        </div>
        <button class="btn btn-sm" id="btnCloseInspect">✕ 关闭</button>
      </div>

      <div class="poke-inspect-card-wrap">
        ${renderPokemonHoloCard({
          petObj,
          stage,
          unlocked: true,
          hp,
          lv,
          size: 'inspect',
          isShowcase,
          interactive: true
        })}
      </div>

      <div class="poke-inspect-hint">✨ 移动鼠标或在卡面上滑动手指，感受 3D 视差出框与全息光闪折射！</div>

      <div class="poke-inspect-actions">
        <span class="mini-tag student">${getPetStageText(stage)}</span>
        <span class="mini-tag">${theme.icon} ${theme.label}</span>
        <span class="mini-tag">${formatCardNumber(petObj.num)}</span>
        ${typeof onSetShowcase === 'function' ? `
          <button class="btn ${isShowcase ? 'btn-green' : 'btn-yellow'}" id="btnInspectSetShowcase">
            ${isShowcase ? '✅ 当前主页展示中' : '⭐ 设为主页展示宠物'}
          </button>
        ` : ''}
      </div>
    </div>
  `;

  document.body.appendChild(modal);
  bindHoloCardInteractions(modal, { maxTilt: 22 });

  const close = () => modal.remove();
  modal.addEventListener('click', (e) => { if (e.target === modal) close(); });
  modal.querySelector('#btnCloseInspect').addEventListener('click', close);

  const btnShow = modal.querySelector('#btnInspectSetShowcase');
  if (btnShow && typeof onSetShowcase === 'function') {
    btnShow.addEventListener('click', () => {
      onSetShowcase();
      close();
    });
  }
}
