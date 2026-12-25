/**
 * 《墨刃切字道场》水果忍者级刀光渲染引擎 + 商城实时试刀演示台
 * - Catmull-Rom 曲线平滑插值 + 尖头收尾弯月刀锋多边形网格
 * - 三层叠光渲染（外层辉光 + 特色主题刃体 + 锐利高光刃脊）
 * - 12 种刀光专属即梦手绘粒子贴图（水墨、竹叶、樱花、烈焰、雪花、雷芒、金星、泡泡、太极）
 * - 支持商城内自动挥刀演示 + 鼠标/触屏现场试刀
 */
(function () {
  const BLADE_FX_MAP = {
    ink:       { sprite: 'fx_ink',     glow: 'rgba(65, 42, 26, 0.55)',   body1: '#1e130c', body2: '#5c4033', core: '#fffdf5', additive: false, spin: 3, size: [18, 32], gravity: 160 },
    bamboo:    { sprite: 'fx_leaf',    glow: 'rgba(52, 211, 153, 0.72)', body1: '#059669', body2: '#4ade80', core: '#ecfdf5', additive: true,  spin: 5, size: [18, 30], gravity: 90 },
    sakura:    { sprite: 'fx_petal',   glow: 'rgba(244, 114, 182, 0.75)',body1: '#db2777', body2: '#f9a8d4', core: '#fff1f2', additive: true,  spin: 4, size: [18, 32], gravity: 55 },
    flame:     { sprite: 'fx_flame',   glow: 'rgba(251, 146, 60, 0.85)', body1: '#dc2626', body2: '#facc15', core: '#fefce8', additive: true,  spin: 2, size: [22, 38], gravity: -130 },
    frost:     { sprite: 'fx_snow',    glow: 'rgba(56, 189, 248, 0.82)', body1: '#0284c7', body2: '#7dd3fc', core: '#f0f9ff', additive: true,  spin: 4, size: [18, 32], gravity: 45 },
    thunder:   { sprite: 'fx_thunder', glow: 'rgba(168, 85, 247, 0.88)', body1: '#6d28d9', body2: '#e879f9', core: '#ffffff', additive: true,  spin: 8, size: [20, 34], gravity: 20, jagged: true },
    starlight: { sprite: 'fx_star',    glow: 'rgba(250, 204, 21, 0.85)', body1: '#b45309', body2: '#fde047', core: '#ffffff', additive: true,  spin: 5, size: [16, 30], gravity: 35 },
    ocean:     { sprite: 'fx_bubble',  glow: 'rgba(34, 211, 238, 0.78)', body1: '#0369a1', body2: '#38bdf8', core: '#ecfeff', additive: true,  spin: 2, size: [16, 28], gravity: -85 },
    rainbow:   { sprite: 'fx_star',    glow: 'rgba(244, 114, 182, 0.75)',body1: 'rainbow', body2: 'rainbow', core: '#ffffff', additive: true,  spin: 6, size: [16, 30], gravity: 30, rainbow: true },
    jade:      { sprite: 'fx_leaf',    glow: 'rgba(16, 185, 129, 0.84)', body1: '#047857', body2: '#6ee7b7', core: '#fef9c3', additive: true,  spin: 4, size: [18, 30], gravity: 40, goldDust: true },
    phoenix:   { sprite: 'fx_flame',   glow: 'rgba(239, 68, 68, 0.88)',  body1: '#b91c1c', body2: '#fbbf24', core: '#fffbeb', additive: true,  spin: 3, size: [22, 38], gravity: -115 },
    taiji:     { sprite: 'fx_taiji',   glow: 'rgba(253, 224, 71, 0.78)', body1: '#18181b', body2: '#facc15', core: '#ffffff', additive: false, spin: 5, size: [18, 30], gravity: 25, dualRibbon: true }
  };

  function getConfig(bladeId) {
    return BLADE_FX_MAP[bladeId] || BLADE_FX_MAP.ink;
  }

  // Catmull-Rom 样条加密，让刀光弧线丝滑如切水果
  function smoothPoints(raw) {
    if (raw.length < 3) return raw;
    const out = [];
    for (let i = 0; i < raw.length - 1; i++) {
      const p0 = raw[Math.max(0, i - 1)];
      const p1 = raw[i];
      const p2 = raw[i + 1];
      const p3 = raw[Math.min(raw.length - 1, i + 2)];
      const segs = 3;
      for (let s = 0; s < segs; s++) {
        const t = s / segs;
        const t2 = t * t, t3 = t2 * t;
        const x = 0.5 * ((2 * p1.x) + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
        const y = 0.5 * ((2 * p1.y) + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);
        const life = p1.life + (p2.life - p1.life) * t;
        out.push({ x, y, life });
      }
    }
    out.push(raw[raw.length - 1]);
    return out;
  }

  // 生成水果忍者招牌「尖头 -> 饱满刃肚 -> 细长针尾」多边形轮廓
  function buildBladePolygon(pts, maxHalfWidth, offsetY = 0, jitterAmp = 0) {
    const n = pts.length;
    if (n < 2) return null;
    const left = [];
    const right = [];
    const now = performance.now() * 0.04;

    for (let i = 0; i < n; i++) {
      const p = pts[i];
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(n - 1, i + 1)];
      const dx = next.x - prev.x;
      const dy = next.y - prev.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;

      // t: 0(尾端) -> 1(刀尖)
      const t = i / (n - 1);
      // 经典水果忍者刀锋轮廓函数：尾端细长渐宽，约 0.84 处最宽，刀尖极速收成利刃尖端
      let profile;
      if (t > 0.84) {
        profile = Math.pow(Math.max(0, (1 - t) / 0.16), 0.72);
      } else {
        profile = Math.pow(t / 0.84, 1.45);
      }
      const lifeFade = Math.min(1, p.life / 0.14);
      const hw = maxHalfWidth * profile * lifeFade;
      const j = jitterAmp > 0 ? Math.sin(now + i * 2.1) * jitterAmp * profile : 0;
      const cx = p.x + nx * j;
      const cy = p.y + offsetY + ny * j;

      left.push({ x: cx + nx * hw, y: cy + ny * hw });
      right.push({ x: cx - nx * hw, y: cy - ny * hw });
    }
    return { left, right };
  }

  function fillRibbonPoly(ctx, poly, fillStyle, alpha = 1) {
    if (!poly || poly.left.length < 2) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = fillStyle;
    ctx.beginPath();
    ctx.moveTo(poly.left[0].x, poly.left[0].y);
    for (let i = 1; i < poly.left.length; i++) ctx.lineTo(poly.left[i].x, poly.left[i].y);
    for (let i = poly.right.length - 1; i >= 0; i--) ctx.lineTo(poly.right[i].x, poly.right[i].y);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawKatanaBlade(ctx, rawPoints, bladeId, options = {}) {
    if (!rawPoints || rawPoints.length < 2) return;
    const cfg = getConfig(bladeId);
    const widthMul = options.widthMul || 1;
    const offsetY = options.offsetY || 0;
    const pts = smoothPoints(rawPoints);
    const head = pts[pts.length - 1];
    const tail = pts[0];

    ctx.save();
    if (cfg.additive && !options.noAdditive) {
      ctx.globalCompositeOperation = 'lighter';
    }

    // 1. 渐变刃体色带
    let bodyFill;
    if (cfg.rainbow) {
      const grad = ctx.createLinearGradient(tail.x, tail.y, head.x, head.y);
      const shift = (performance.now() * 0.25) % 360;
      grad.addColorStop(0.0, `hsla(${(shift + 0) % 360}, 95%, 58%, 0.2)`);
      grad.addColorStop(0.25, `hsla(${(shift + 70) % 360}, 95%, 58%, 0.9)`);
      grad.addColorStop(0.55, `hsla(${(shift + 150) % 360}, 95%, 58%, 0.95)`);
      grad.addColorStop(0.82, `hsla(${(shift + 240) % 360}, 95%, 62%, 1)`);
      grad.addColorStop(1.0, '#ffffff');
      bodyFill = grad;
    } else {
      const grad = ctx.createLinearGradient(tail.x, tail.y, head.x, head.y);
      grad.addColorStop(0.0, cfg.glow);
      grad.addColorStop(0.35, cfg.body1);
      grad.addColorStop(0.82, cfg.body2);
      grad.addColorStop(1.0, cfg.core);
      bodyFill = grad;
    }

    // 外层羽化光晕刃（宽 1.95x）
    ctx.save();
    ctx.shadowColor = cfg.glow;
    ctx.shadowBlur = 18 * widthMul;
    const auraPoly = buildBladePolygon(pts, 15.5 * widthMul, offsetY, cfg.jagged ? 3 : 0);
    fillRibbonPoly(ctx, auraPoly, cfg.glow, 0.55);
    ctx.restore();

    // 中层主体弯月刃（宽 1.0x）
    const bodyPoly = buildBladePolygon(pts, 10.5 * widthMul, offsetY, cfg.jagged ? 2 : 0);
    fillRibbonPoly(ctx, bodyPoly, bodyFill, 0.96);

    // 内层极锐利高亮刃脊（宽 0.42x）
    const corePoly = buildBladePolygon(pts, 4.4 * widthMul, offsetY, 0);
    fillRibbonPoly(ctx, corePoly, cfg.core, 0.98);

    // 太极双鱼伴生金丝刃
    if (cfg.dualRibbon) {
      const goldPoly = buildBladePolygon(pts, 4.2 * widthMul, offsetY - 9, 2.5);
      fillRibbonPoly(ctx, goldPoly, '#fde047', 0.85);
    }

    // 紫电雷霆额外分支电弧
    if (cfg.jagged && pts.length > 5) {
      ctx.save();
      ctx.strokeStyle = '#f5d0fe';
      ctx.lineWidth = 2.2 * widthMul;
      ctx.shadowColor = '#c084fc';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      for (let i = 0; i < pts.length; i += 2) {
        const jx = (Math.random() - 0.5) * 16;
        const jy = (Math.random() - 0.5) * 16;
        if (i === 0) ctx.moveTo(pts[i].x, pts[i].y + offsetY);
        else ctx.lineTo(pts[i].x + jx, pts[i].y + offsetY + jy);
      }
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  // 生成手绘贴图拖尾粒子
  function spawnBladeParticle(list, x, y, vx, vy, bladeId) {
    const cfg = getConfig(bladeId);
    const sz = cfg.size[0] + Math.random() * (cfg.size[1] - cfg.size[0]);
    list.push({
      spriteKey: cfg.sprite,
      x: x + (Math.random() - 0.5) * 14,
      y: y + (Math.random() - 0.5) * 14,
      vx: vx * 0.14 + (Math.random() - 0.5) * 65,
      vy: vy * 0.14 + (Math.random() - 0.5) * 65,
      g: cfg.gravity,
      size: sz,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * cfg.spin * 2,
      life: 0.36 + Math.random() * 0.28,
      maxLife: 0.64,
      additive: cfg.additive,
      fallbackColor: cfg.body2
    });
  }

  function updateAndDrawBladeParticles(ctx, list, dt) {
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.g * dt;
      p.rot += p.vRot * dt;
      p.life -= dt;
      if (p.life <= 0) {
        list.splice(i, 1);
        continue;
      }
      const frac = Math.max(0, p.life / p.maxLife);
      const img = window.dojoAssets && window.dojoAssets.get(p.spriteKey);
      ctx.save();
      ctx.globalAlpha = Math.min(1, frac * 1.35);
      if (p.additive) ctx.globalCompositeOperation = 'lighter';
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      const drawSize = p.size * (0.55 + 0.55 * frac);
      if (img) {
        ctx.drawImage(img, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
      } else {
        ctx.fillStyle = p.fallbackColor;
        ctx.beginPath();
        ctx.arc(0, 0, drawSize * 0.28, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // ===== 商城实时试刀演示台（自动水果忍者挥斩 + 支持玩家直接手滑试刀！） =====
  class BladeDemoStage {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.bladeId = 'ink';
      this.active = false;
      this.rafId = null;
      this.trail = [];
      this.particles = [];
      this.autoTimer = 0;
      this.autoPhase = 0;
      this.userDragging = false;
      this.lastTime = performance.now();
      this._bindInput();
    }

    _bindInput() {
      const getPos = (e) => {
        const r = this.canvas.getBoundingClientRect();
        return {
          x: (e.clientX - r.left) * (this.canvas.width / r.width),
          y: (e.clientY - r.top) * (this.canvas.height / r.height)
        };
      };
      this.canvas.addEventListener('pointerdown', (e) => {
        this.userDragging = true;
        this.canvas.setPointerCapture(e.pointerId);
        const p = getPos(e);
        this.trail = [{ x: p.x, y: p.y, life: 0.22 }];
        if (window.dojoAudio) window.dojoAudio.playWhoosh(1.2);
      });
      this.canvas.addEventListener('pointermove', (e) => {
        if (!this.userDragging) return;
        const p = getPos(e);
        const prev = this.trail[this.trail.length - 1];
        this.trail.push({ x: p.x, y: p.y, life: 0.22 });
        if (this.trail.length > 24) this.trail.shift();
        if (prev && Math.random() < 0.72) {
          spawnBladeParticle(this.particles, p.x, p.y, (p.x - prev.x) * 18, (p.y - prev.y) * 18, this.bladeId);
        }
      });
      const stop = () => { this.userDragging = false; };
      this.canvas.addEventListener('pointerup', stop);
      this.canvas.addEventListener('pointercancel', stop);
    }

    setBlade(id) {
      this.bladeId = id || 'ink';
      this.trail = [];
      this.particles = [];
      this.autoTimer = 0.05; // 切换刀光立刻挥一刀给玩家看！
    }

    start() {
      if (this.active) return;
      this.active = true;
      this.lastTime = performance.now();
      this.autoTimer = 0.1;
      const tick = (now) => {
        if (!this.active) return;
        const dt = Math.min(0.05, (now - this.lastTime) / 1000);
        this.lastTime = now;
        this._update(dt);
        this._render();
        this.rafId = requestAnimationFrame(tick);
      };
      this.rafId = requestAnimationFrame(tick);
    }

    stop() {
      this.active = false;
      if (this.rafId) cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    _update(dt) {
      const w = this.canvas.width, h = this.canvas.height;
      // 玩家未拖拽时，连续循环演示水果忍者招牌 S 形与弧形大斩
      if (!this.userDragging) {
        this.autoTimer -= dt;
        if (this.autoTimer <= 0 && this.autoPhase <= 0) {
          this.autoPhase = 1;
          this.autoT = 0;
          this.autoDir = (this.autoDir || 1) * -1;
        }
        if (this.autoPhase > 0) {
          this.autoT += dt * 1.95;
          const t = Math.min(1, this.autoT);
          const x = this.autoDir > 0
            ? w * (0.08 + 0.84 * t)
            : w * (0.92 - 0.84 * t);
          const y = h * (0.78 - 0.56 * Math.sin(t * Math.PI) + Math.sin(t * Math.PI * 2) * 0.1);
          const prev = this.trail[this.trail.length - 1];
          this.trail.push({ x, y, life: 0.38 });
          if (this.trail.length > 34) this.trail.shift();
          if (prev && Math.random() < 0.92) {
            spawnBladeParticle(this.particles, x, y, (x - prev.x) * 18, (y - prev.y) * 18, this.bladeId);
          }
          if (this.autoT >= 1) {
            this.autoPhase = 0;
            this.autoTimer = 0.35;
          }
        }
      }

      for (let i = this.trail.length - 1; i >= 0; i--) {
        this.trail[i].life -= dt;
        if (this.trail[i].life <= 0) this.trail.splice(i, 1);
      }
      this._dt = dt;
    }

    _render() {
      const ctx = this.ctx;
      const w = this.canvas.width, h = this.canvas.height;
      // 深暖木纹试刀背景，让任何亮色/暗色刀光都极具层次感
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#2a1810');
      grad.addColorStop(0.5, '#3d2417');
      grad.addColorStop(1, '#24140d');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // 微弱木板纹理线
      ctx.strokeStyle = 'rgba(255, 224, 178, 0.06)';
      ctx.lineWidth = 2;
      for (let y = 26; y < h; y += 30) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      }

      updateAndDrawBladeParticles(ctx, this.particles, this._dt || 0.016);
      drawKatanaBlade(ctx, this.trail, this.bladeId, { widthMul: 1.42 });
    }
  }

  window.DojoBladeFX = {
    drawKatanaBlade,
    spawnBladeParticle,
    updateAndDrawBladeParticles,
    BladeDemoStage,
    getConfig
  };
})();
