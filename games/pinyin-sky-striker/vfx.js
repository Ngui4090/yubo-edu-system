/* ================================================================
 * 星际拼音战机 · High-Craft Arcade VFX Engine (v2 HDR Bloom)
 * Pre-baked additive HDR bloom textures (zero shadowBlur!),
 * muzzle flash starbursts, hit impact cross-flashes, branching
 * fractal lightning, sweeping laser beams, squash-recoil & tinted hulls.
 * ================================================================ */
window.VFX = (() => {
  const SPRITE_KEYS = [
    'hero_t1', 'hero_t2', 'hero_t3', 'hero_t4', 'hero_t5',
    'enemy_bee', 'enemy_beetle', 'enemy_ufo', 'enemy_saw', 'enemy_battery', 'enemy_slime',
    'enemy_mortar', 'enemy_bomber', 'enemy_prism', 'enemy_spinner',
    'elite_octopus', 'elite_crab', 'elite_owl', 'drone_cyan', 'drone_amber',
    'boss_kraken', 'boss_cyclops', 'boss_dragon',
    'backdrop_space'
  ];

  const sprites = {};
  const whiteFlashes = {};
  const tintedCache = {};

  // ---- 1. Pre-baked Additive HDR Bloom Textures (60fps, zero shadowBlur!) ----
  const bloomSprites = {};
  function bakeBloom(name, innerRgba, midRgba, outerRgba) {
    const size = 96;
    const c = document.createElement('canvas');
    c.width = size; c.height = size;
    const g = c.getContext('2d');
    const half = size / 2;
    const grad = g.createRadialGradient(half, half, 1, half, half, half);
    grad.addColorStop(0.0, '#ffffff');
    grad.addColorStop(0.18, innerRgba);
    grad.addColorStop(0.45, midRgba);
    grad.addColorStop(1.0, outerRgba);
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    bloomSprites[name] = c;
  }

  bakeBloom('cyan',   'rgba(125,211,252,0.95)', 'rgba(14,165,233,0.42)', 'rgba(14,165,233,0)');
  bakeBloom('gold',   'rgba(254,240,138,0.95)', 'rgba(245,158,11,0.45)', 'rgba(245,158,11,0)');
  bakeBloom('orange', 'rgba(253,186,116,0.95)', 'rgba(234,88,12,0.48)',  'rgba(234,88,12,0)');
  bakeBloom('violet', 'rgba(233,213,255,0.95)', 'rgba(168,85,247,0.45)', 'rgba(168,85,247,0)');
  bakeBloom('green',  'rgba(167,243,208,0.95)', 'rgba(16,185,129,0.45)', 'rgba(16,185,129,0)');
  bakeBloom('red',    'rgba(254,205,211,0.95)', 'rgba(244,63,94,0.48)',  'rgba(244,63,94,0)');
  bakeBloom('white',  'rgba(255,255,255,0.95)', 'rgba(186,230,253,0.4)', 'rgba(186,230,253,0)');

  function bakeWhiteSilhouette(img) {
    const c = document.createElement('canvas');
    c.width = img.naturalWidth || img.width;
    c.height = img.naturalHeight || img.height;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, c.width, c.height);
    return c;
  }

  // Pre-bake hue-shifted variants for different fighter hulls (zero per-frame filter cost!)
  function getTintedSprite(key, filterCss) {
    if (!filterCss) return sprites[key];
    const cacheKey = `${key}|${filterCss}`;
    if (tintedCache[cacheKey]) return tintedCache[cacheKey];
    const img = sprites[key];
    if (!img) return null;
    const c = document.createElement('canvas');
    c.width = img.naturalWidth || img.width;
    c.height = img.naturalHeight || img.height;
    const g = c.getContext('2d');
    g.filter = filterCss;
    g.drawImage(img, 0, 0);
    tintedCache[cacheKey] = c;
    return c;
  }

  function loadAll(onDone) {
    let remaining = SPRITE_KEYS.length;
    SPRITE_KEYS.forEach((key) => {
      const img = new Image();
      img.onload = () => {
        sprites[key] = img;
        if (key !== 'backdrop_space') {
          try { whiteFlashes[key] = bakeWhiteSilhouette(img); } catch {}
        }
        if (--remaining === 0 && onDone) onDone();
      };
      img.onerror = () => {
        if (--remaining === 0 && onDone) onDone();
      };
      img.src = `assets/${key}.webp`;
    });
  }

  // ---- VFX Pools ----
  const sparks = [];
  const shards = [];
  const rings = [];
  const bolts = [];
  const flashes = [];      // Muzzle flashes & hit-impact 4-point cross starbursts!
  const smokePuffs = [];   // Soft expanding anime explosion puffs
  const floatTexts = [];
  const shieldLances = [];
  let screenFlash = { alpha: 0, color: '#ffffff' };

  function reset() {
    sparks.length = 0;
    shards.length = 0;
    rings.length = 0;
    bolts.length = 0;
    flashes.length = 0;
    smokePuffs.length = 0;
    floatTexts.length = 0;
    shieldLances.length = 0;
    screenFlash.alpha = 0;
  }

  function triggerScreenFlash(color = '#ffffff', alpha = 0.28) {
    screenFlash.color = color;
    screenFlash.alpha = Math.max(screenFlash.alpha, alpha);
  }

  function spawnMuzzleFlash(x, y, bloomKey = 'cyan', scale = 1) {
    flashes.push({
      x, y, bloomKey,
      size: 28 * scale,
      rot: (Math.random() - 0.5) * 0.4,
      life: 0.065, maxLife: 0.065,
      kind: 'muzzle'
    });
  }

  function spawnHitImpact(x, y, bloomKey = 'cyan', scale = 1) {
    // Crisp 45-degree anime hit cross-star + bloom pop
    flashes.push({
      x, y, bloomKey,
      size: 26 * scale,
      rot: Math.random() * Math.PI,
      life: 0.10, maxLife: 0.10,
      kind: 'hit'
    });
    spawnHitSparks(x, y, bloomToHex(bloomKey), Math.round(4 + scale * 2), Math.PI / 2);
  }

  function bloomToHex(k) {
    return { cyan: '#7dd3fc', gold: '#fef08a', orange: '#fdba74', violet: '#e9d5ff', green: '#6ee7b7', red: '#fda4af', white: '#ffffff' }[k] || '#7dd3fc';
  }

  function spawnHitSparks(x, y, color = '#67e8f9', count = 6, angleCenter = Math.PI / 2) {
    for (let i = 0; i < count; i++) {
      const ang = angleCenter + (Math.random() - 0.5) * 2.3;
      const spd = 140 + Math.random() * 310;
      sparks.push({
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 0.14 + Math.random() * 0.16,
        maxLife: 0.30,
        len: 9 + Math.random() * 14,
        color,
        width: 2.2 + Math.random() * 1.6
      });
    }
  }

  function spawnRing(x, y, maxR, color = '#38bdf8', lineWidth = 5, dur = 0.28) {
    rings.push({ x, y, r: 6, maxR, color, lineWidth, life: dur, maxLife: dur });
  }

  function spawnExplosion(x, y, scale = 1, palette = ['#ffffff', '#fde047', '#f97316', '#ef4444'], bloomKey = 'orange') {
    // 1. Instant bright HDR core starburst flash
    flashes.push({ x, y, bloomKey, size: 78 * scale, rot: Math.random() * Math.PI, life: 0.16, maxLife: 0.16, kind: 'blast' });
    if (scale >= 1.5) triggerScreenFlash(palette[1], Math.min(0.32, 0.12 * scale));

    // 2. Crisp double shockwave rings
    spawnRing(x, y, 48 * scale, palette[1], 5 * Math.min(1.6, scale), 0.24);
    if (scale >= 1.1) {
      spawnRing(x, y, 86 * scale, palette[2], 3.5, 0.38);
    }

    // 3. Expanding anime fireball/smoke puffs
    const pCount = Math.round(4 + scale * 4);
    for (let i = 0; i < pCount; i++) {
      const ang = (Math.PI * 2 * i) / pCount + (Math.random() - 0.5) * 0.4;
      const dist = (10 + Math.random() * 24) * scale;
      smokePuffs.push({
        x: x + Math.cos(ang) * dist,
        y: y + Math.sin(ang) * dist,
        vx: Math.cos(ang) * (40 + Math.random() * 65) * scale,
        vy: Math.sin(ang) * (40 + Math.random() * 65) * scale,
        r: (10 + Math.random() * 10) * scale,
        color: i % 2 === 0 ? palette[2] : palette[3],
        life: 0.24 + Math.random() * 0.22,
        maxLife: 0.46
      });
    }

    // 4. High-velocity directional spark needles
    const sCount = Math.round(12 + scale * 12);
    for (let i = 0; i < sCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = (140 + Math.random() * 340) * Math.sqrt(scale);
      sparks.push({
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 0.18 + Math.random() * 0.24,
        maxLife: 0.42,
        len: (12 + Math.random() * 16) * Math.min(1.8, scale),
        color: palette[i % palette.length],
        width: 2.2 + Math.random() * 2
      });
    }

    // 5. Spinning metallic armor plates & mechanical gears
    const dCount = Math.round(6 + scale * 6);
    for (let i = 0; i < dCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = (80 + Math.random() * 230) * Math.sqrt(scale);
      shards.push({
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 18,
        size: (5 + Math.random() * 6.5) * Math.min(1.6, scale),
        kind: i % 3 === 0 ? 'gear' : 'plate',
        color: i % 2 === 0 ? '#e2e8f0' : palette[2],
        rim: '#0f172a',
        life: 0.40 + Math.random() * 0.36,
        maxLife: 0.76
      });
    }
  }

  function spawnHexShatter(x, y, radius) {
    triggerScreenFlash('#7dd3fc', 0.32);
    flashes.push({ x, y, bloomKey: 'gold', size: radius * 2.4, rot: 0, life: 0.22, maxLife: 0.22, kind: 'blast' });
    spawnRing(x, y, radius * 2.3, '#22d3ee', 7, 0.36);
    spawnRing(x, y, radius * 1.5, '#fef08a', 4.5, 0.24);
    for (let i = 0; i < 20; i++) {
      const ang = (Math.PI * 2 * i) / 20 + (Math.random() - 0.5) * 0.22;
      const spd = 160 + Math.random() * 260;
      shards.push({
        x: x + Math.cos(ang) * radius * 0.75,
        y: y + Math.sin(ang) * radius * 0.75,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        rot: ang,
        vrot: (Math.random() - 0.5) * 16,
        size: 11 + Math.random() * 7,
        kind: 'hex',
        color: i % 2 === 0 ? '#38bdf8' : '#fef08a',
        rim: '#ffffff',
        life: 0.54 + Math.random() * 0.3,
        maxLife: 0.84
      });
    }
  }

  function spawnLightning(x1, y1, x2, y2, color = '#38bdf8') {
    const segs = 8;
    const pts = [{ x: x1, y: y1 }];
    const dx = x2 - x1, dy = y2 - y1;
    const dist = Math.hypot(dx, dy) || 1;
    const nx = -dy / dist, ny = dx / dist;
    const branches = [];
    for (let i = 1; i < segs; i++) {
      const t = i / segs;
      const jitter = (Math.random() - 0.5) * Math.min(38, dist * 0.24);
      const px = x1 + dx * t + nx * jitter;
      const py = y1 + dy * t + ny * jitter;
      pts.push({ x: px, y: py });
      // Spawn jagged secondary offshoot branches for high-voltage look!
      if (i % 2 === 1 && Math.random() < 0.7) {
        const bAng = Math.atan2(dy, dx) + (Math.random() < 0.5 ? 0.65 : -0.65);
        const bLen = 18 + Math.random() * 26;
        branches.push([
          { x: px, y: py },
          { x: px + Math.cos(bAng) * bLen * 0.5 + (Math.random() - 0.5) * 10, y: py + Math.sin(bAng) * bLen * 0.5 + (Math.random() - 0.5) * 10 },
          { x: px + Math.cos(bAng) * bLen, y: py + Math.sin(bAng) * bLen }
        ]);
      }
    }
    pts.push({ x: x2, y: y2 });
    bolts.push({ pts, branches, color, life: 0.18, maxLife: 0.18 });
    flashes.push({ x: x2, y: y2, bloomKey: color === '#facc15' ? 'gold' : 'cyan', size: 32, rot: Math.random() * 3, life: 0.12, maxLife: 0.12, kind: 'hit' });
  }

  function spawnShieldLance(x1, y1, x2, y2) {
    shieldLances.push({ x1, y1, x2, y2, life: 0.30, maxLife: 0.30 });
    spawnLightning(x1, y1, x2, y2, '#facc15');
  }

  function spawnText(x, y, text, color = '#ffffff', size = 18, dur = 0.75) {
    const cx = Math.max(92, Math.min(448, x));
    floatTexts.push({ x: cx, y, vy: -62, text, color, size, life: dur, maxLife: dur });
  }

  function update(dt) {
    if (screenFlash.alpha > 0) screenFlash.alpha = Math.max(0, screenFlash.alpha - dt * 1.9);

    for (let i = flashes.length - 1; i >= 0; i--) {
      flashes[i].life -= dt;
      if (flashes[i].life <= 0) flashes.splice(i, 1);
    }
    for (let i = smokePuffs.length - 1; i >= 0; i--) {
      const p = smokePuffs[i];
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= Math.pow(0.12, dt); p.vy *= Math.pow(0.12, dt);
      p.r += 34 * dt;
      p.life -= dt;
      if (p.life <= 0) smokePuffs.splice(i, 1);
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.x += s.vx * dt; s.y += s.vy * dt;
      s.vx *= Math.pow(0.08, dt); s.vy *= Math.pow(0.08, dt);
      s.life -= dt;
      if (s.life <= 0) sparks.splice(i, 1);
    }
    for (let i = shards.length - 1; i >= 0; i--) {
      const d = shards[i];
      d.x += d.vx * dt; d.y += d.vy * dt;
      d.vx *= Math.pow(0.25, dt); d.vy *= Math.pow(0.25, dt);
      d.rot += d.vrot * dt;
      d.life -= dt;
      if (d.life <= 0) shards.splice(i, 1);
    }
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i];
      r.life -= dt;
      const p = 1 - Math.max(0, r.life / r.maxLife);
      r.r = 6 + (r.maxR - 6) * (1 - Math.pow(1 - p, 3));
      if (r.life <= 0) rings.splice(i, 1);
    }
    for (let i = bolts.length - 1; i >= 0; i--) {
      bolts[i].life -= dt;
      if (bolts[i].life <= 0) bolts.splice(i, 1);
    }
    for (let i = shieldLances.length - 1; i >= 0; i--) {
      shieldLances[i].life -= dt;
      if (shieldLances[i].life <= 0) shieldLances.splice(i, 1);
    }
    for (let i = floatTexts.length - 1; i >= 0; i--) {
      const f = floatTexts[i];
      f.y += f.vy * dt;
      f.vy *= Math.pow(0.35, dt);
      f.life -= dt;
      if (f.life <= 0) floatTexts.splice(i, 1);
    }
  }

  function drawBloom(ctx, bloomKey, x, y, diameter, alpha = 1) {
    const tex = bloomSprites[bloomKey] || bloomSprites.cyan;
    if (!tex) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha;
    ctx.drawImage(tex, x - diameter / 2, y - diameter / 2, diameter, diameter);
    ctx.restore();
  }

  // Draw Continuous Sweeping High-Energy Laser Beam with spiraling sine-wave ribbons!
  function drawContinuousBeam(ctx, x, yStart, yEnd, width, color, bloomKey, time) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const pulse = 1 + Math.sin(time * 48) * 0.14;
    const w = width * pulse;

    // Outer neon beam envelope
    ctx.globalAlpha = 0.42;
    ctx.fillStyle = color;
    ctx.fillRect(x - w * 1.15, yEnd, w * 2.3, yStart - yEnd);

    // Mid saturated beam
    ctx.globalAlpha = 0.82;
    ctx.fillStyle = color;
    ctx.fillRect(x - w * 0.58, yEnd, w * 1.16, yStart - yEnd);

    // White-hot blazing core
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x - w * 0.28, yEnd, w * 0.56, yStart - yEnd);

    // Spiraling energy ribbon wrapped around the beam!
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.2;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    for (let yy = yStart; yy >= yEnd; yy -= 14) {
      const wave = Math.sin(yy * 0.055 + time * 32) * (w * 0.95);
      if (yy === yStart) ctx.moveTo(x + wave, yy);
      else ctx.lineTo(x + wave, yy);
    }
    ctx.stroke();

    // Muzzle charge flare + top impact flare
    const tex = bloomSprites[bloomKey] || bloomSprites.cyan;
    ctx.drawImage(tex, x - w * 2.4, yStart - w * 2.4, w * 4.8, w * 4.8);
    if (yEnd > 2) {
      ctx.drawImage(tex, x - w * 2.8, yEnd - w * 2.8, w * 5.6, w * 5.6);
    }
    ctx.restore();
  }

  function drawRibbon(ctx, trail, outerColor, coreColor, maxWidth) {
    if (!trail || trail.length < 2) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 1; i < trail.length; i++) {
      const t = i / trail.length;
      const p0 = trail[i - 1], p1 = trail[i];
      ctx.strokeStyle = outerColor;
      ctx.globalAlpha = t * 0.65;
      ctx.lineWidth = Math.max(1.2, maxWidth * t);
      ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();

      ctx.strokeStyle = coreColor;
      ctx.globalAlpha = t * 0.95;
      ctx.lineWidth = Math.max(0.8, maxWidth * 0.42 * t);
      ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
    }
    ctx.restore();
  }

  function drawHexShield(ctx, x, y, radius, time, pulse = 0) {
    ctx.save();
    ctx.translate(x, y);
    ctx.globalCompositeOperation = 'lighter';
    ctx.rotate(time * 0.7);
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i;
      const px = Math.cos(a) * radius, py = Math.sin(a) * radius;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = pulse > 0 ? 'rgba(254, 240, 138, 0.30)' : 'rgba(56, 189, 248, 0.16)';
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = pulse > 0 ? '#fef08a' : '#38bdf8';
    ctx.stroke();

    ctx.rotate(-time * 1.6);
    ctx.beginPath();
    ctx.setLineDash([12, 8]);
    ctx.arc(0, 0, radius * 0.84, 0, Math.PI * 2);
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.82)';
    ctx.stroke();
    ctx.setLineDash([]);

    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(Math.cos(a) * radius, Math.sin(a) * radius, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawAll(ctx) {
    // 1. Anime fireball / smoke puffs
    ctx.save();
    for (const p of smokePuffs) {
      const a = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = a * 0.55;
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    // 2. Additive HDR Flashes, Muzzle Bursts & Hit Cross-Stars
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const fl of flashes) {
      const a = Math.max(0, fl.life / fl.maxLife);
      const tex = bloomSprites[fl.bloomKey] || bloomSprites.cyan;
      const sz = fl.size * (fl.kind === 'blast' ? (1.35 - a * 0.35) : (0.7 + a * 0.5));
      ctx.globalAlpha = a * 0.95;
      ctx.drawImage(tex, fl.x - sz / 2, fl.y - sz / 2, sz, sz);

      // Crisp 4-point anime starburst cross
      ctx.save();
      ctx.translate(fl.x, fl.y);
      ctx.rotate(fl.rot);
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = a;
      const arm = sz * (fl.kind === 'hit' ? 0.58 : 0.48);
      const w = Math.max(2, arm * 0.16);
      ctx.beginPath();
      ctx.moveTo(0, -arm); ctx.lineTo(w, -w); ctx.lineTo(arm, 0); ctx.lineTo(w, w);
      ctx.lineTo(0, arm); ctx.lineTo(-w, w); ctx.lineTo(-arm, 0); ctx.lineTo(-w, -w);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 3. Shockwave rings
    for (const r of rings) {
      const a = Math.max(0, r.life / r.maxLife);
      ctx.globalAlpha = a * 0.95;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = Math.max(1.2, r.lineWidth * a);
      ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = a * 0.8;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(0.8, r.lineWidth * 0.36 * a);
      ctx.beginPath(); ctx.arc(r.x, r.y, Math.max(2, r.r - 1.5), 0, Math.PI * 2); ctx.stroke();
    }

    // 4. Shield breaker lances
    for (const l of shieldLances) {
      const a = Math.max(0, l.life / l.maxLife);
      ctx.globalAlpha = a;
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 16 * a;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(l.x1, l.y1); ctx.lineTo(l.x2, l.y2); ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 6 * a;
      ctx.beginPath(); ctx.moveTo(l.x1, l.y1); ctx.lineTo(l.x2, l.y2); ctx.stroke();
    }

    // 5. Branching Fractal Lightning Bolts
    for (const b of bolts) {
      const a = Math.max(0, b.life / b.maxLife);
      ctx.globalAlpha = a;
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.strokeStyle = b.color;
      ctx.lineWidth = 6.5 * a;
      ctx.beginPath();
      b.pts.forEach((p, idx) => idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.6 * a;
      ctx.stroke();
      // Secondary branches
      for (const br of b.branches) {
        ctx.strokeStyle = b.color;
        ctx.lineWidth = 3.2 * a;
        ctx.beginPath();
        br.forEach((p, idx) => idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2 * a;
        ctx.stroke();
      }
    }

    // 6. Directional velocity spark needles
    for (const s of sparks) {
      const a = Math.max(0, s.life / s.maxLife);
      const spd = Math.hypot(s.vx, s.vy) || 1;
      const dx = (s.vx / spd) * s.len * a;
      const dy = (s.vy / spd) * s.len * a;
      ctx.globalAlpha = a;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.width;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - dx, s.y - dy); ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(s.x - 1.2, s.y - 1.2, 2.4, 2.4);
    }
    ctx.restore();

    // 7. Spinning metallic debris, gears & hex crystals
    for (const d of shards) {
      const a = Math.max(0, d.life / d.maxLife);
      ctx.save();
      ctx.globalAlpha = Math.min(1, a * 1.4);
      ctx.translate(d.x, d.y);
      ctx.rotate(d.rot);
      ctx.fillStyle = d.color;
      ctx.strokeStyle = d.rim;
      ctx.lineWidth = 1.6;
      const s = d.size;
      if (d.kind === 'hex') {
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const ang = (Math.PI / 3) * i;
          const px = Math.cos(ang) * s * 0.65, py = Math.sin(ang) * s * 0.65;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath(); ctx.fill(); ctx.stroke();
      } else if (d.kind === 'gear') {
        ctx.beginPath();
        for (let i = 0; i < 12; i++) {
          const ang = (Math.PI / 6) * i;
          const r = i % 2 === 0 ? s * 0.72 : s * 0.45;
          if (i === 0) ctx.moveTo(Math.cos(ang) * r, Math.sin(ang) * r);
          else ctx.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
        }
        ctx.closePath(); ctx.fill(); ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(-s * 0.7, -s * 0.4); ctx.lineTo(s * 0.7, -s * 0.2);
        ctx.lineTo(s * 0.4, s * 0.55); ctx.lineTo(-s * 0.6, s * 0.35);
        ctx.closePath(); ctx.fill(); ctx.stroke();
      }
      ctx.restore();
    }

    // 8. Floating damage callouts
    for (const f of floatTexts) {
      const a = Math.min(1, (f.life / f.maxLife) * 1.6);
      ctx.save();
      ctx.globalAlpha = Math.max(0, a);
      ctx.font = `900 ${f.size}px "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#090d1a';
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
      ctx.restore();
    }

    // 9. Brief additive screen impact flash
    if (screenFlash.alpha > 0.01) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = screenFlash.alpha;
      ctx.fillStyle = screenFlash.color;
      ctx.fillRect(0, 0, 540, 960);
      ctx.restore();
    }
  }

  function drawSprite(ctx, key, x, y, w, h, flash = false, rot = 0, alpha = 1, tintFilter = null, scaleX = 1, scaleY = 1) {
    const img = flash && whiteFlashes[key] ? whiteFlashes[key] : getTintedSprite(key, tintFilter);
    if (!img) return false;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    if (rot) ctx.rotate(rot);
    if (scaleX !== 1 || scaleY !== 1) ctx.scale(scaleX, scaleY);
    ctx.drawImage(img, -w / 2, -h / 2, w, h);
    ctx.restore();
    return true;
  }

  return {
    sprites, loadAll, reset, update, drawAll,
    drawSprite, drawRibbon, drawHexShield, drawBloom, drawContinuousBeam,
    spawnMuzzleFlash, spawnHitImpact, spawnHitSparks, spawnRing, spawnExplosion,
    spawnHexShatter, spawnLightning, spawnShieldLance, spawnText, triggerScreenFlash
  };
})();
