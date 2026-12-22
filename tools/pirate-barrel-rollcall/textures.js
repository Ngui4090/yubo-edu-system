import * as THREE from "three";

function makeCanvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

// 橡木桶竖向木板纹理 + 凹凸贴图
export function createBarrelWoodTextures() {
  const w = 1024;
  const h = 512;
  const colorCanvas = makeCanvas(w, h);
  const bumpCanvas = makeCanvas(w, h);
  const ctx = colorCanvas.getContext("2d");
  const bctx = bumpCanvas.getContext("2d");

  const staves = 16;
  const staveW = w / staves;

  for (let i = 0; i < staves; i++) {
    const x0 = i * staveW;
    // 每块木板略微不同的暖木色
    const shade = (Math.sin(i * 2.13) * 0.5 + 0.5) * 20 - 10;
    const baseR = Math.round(166 + shade);
    const baseG = Math.round(104 + shade * 0.72);
    const baseB = Math.round(52 + shade * 0.45);

    const grad = ctx.createLinearGradient(x0, 0, x0 + staveW, 0);
    grad.addColorStop(0, `rgb(${baseR - 26},${baseG - 18},${baseB - 10})`);
    grad.addColorStop(0.14, `rgb(${baseR + 8},${baseG + 6},${baseB + 4})`);
    grad.addColorStop(0.55, `rgb(${baseR + 14},${baseG + 10},${baseB + 6})`);
    grad.addColorStop(0.88, `rgb(${baseR - 6},${baseG - 4},${baseB - 2})`);
    grad.addColorStop(1, `rgb(${baseR - 30},${baseG - 22},${baseB - 12})`);
    ctx.fillStyle = grad;
    ctx.fillRect(x0, 0, staveW, h);

    // 凹凸基值
    const bGrad = bctx.createLinearGradient(x0, 0, x0 + staveW, 0);
    bGrad.addColorStop(0, "#252525");
    bGrad.addColorStop(0.08, "#b8b8b8");
    bGrad.addColorStop(0.5, "#ececec");
    bGrad.addColorStop(0.92, "#b8b8b8");
    bGrad.addColorStop(1, "#252525");
    bctx.fillStyle = bGrad;
    bctx.fillRect(x0, 0, staveW, h);

    // 纵向木纹纤维
    for (let g = 0; g < 18; g++) {
      const gx = x0 + 4 + (g / 18) * (staveW - 8);
      ctx.beginPath();
      bctx.beginPath();
      const wave = (Math.random() - 0.5) * 3.5;
      const alpha = 0.08 + Math.random() * 0.14;
      ctx.strokeStyle = g % 3 === 0 ? `rgba(255,220,175,${alpha})` : `rgba(68,36,16,${alpha})`;
      ctx.lineWidth = 1 + Math.random() * 2;
      bctx.strokeStyle = "rgba(90,90,90,0.35)";
      bctx.lineWidth = 1.2;

      ctx.moveTo(gx, 0);
      bctx.moveTo(gx, 0);
      for (let y = 0; y <= h; y += 32) {
        const dx = Math.sin(y * 0.015 + g * 1.3 + i) * wave;
        ctx.lineTo(gx + dx, y);
        bctx.lineTo(gx + dx, y);
      }
      ctx.stroke();
      bctx.stroke();
    }

    // 板缝暗线
    ctx.fillStyle = "rgba(42, 20, 8, 0.78)";
    ctx.fillRect(x0, 0, 2.5, h);
    ctx.fillRect(x0 + staveW - 1.5, 0, 1.5, h);
  }

  // 上下边缘轻微做旧暗角
  const vGrad = ctx.createLinearGradient(0, 0, 0, h);
  vGrad.addColorStop(0, "rgba(42,20,8,0.42)");
  vGrad.addColorStop(0.12, "rgba(42,20,8,0.0)");
  vGrad.addColorStop(0.88, "rgba(42,20,8,0.0)");
  vGrad.addColorStop(1, "rgba(35,16,6,0.48)");
  ctx.fillStyle = vGrad;
  ctx.fillRect(0, 0, w, h);

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.anisotropy = 4;

  return { map, bumpMap };
}

// 铁箍纹理（拉丝金属 + 铆钉）
export function createIronHoopTexture() {
  const c = makeCanvas(512, 64);
  const ctx = c.getContext("2d");

  const grad = ctx.createLinearGradient(0, 0, 0, 64);
  grad.addColorStop(0, "#5c626d");
  grad.addColorStop(0.25, "#3e444e");
  grad.addColorStop(0.65, "#2b2f38");
  grad.addColorStop(1, "#4b515c");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 64);

  // 拉丝划痕
  for (let i = 0; i < 60; i++) {
    ctx.strokeStyle = i % 2 === 0 ? "rgba(255,255,255,0.07)" : "rgba(0,0,0,0.12)";
    ctx.beginPath();
    const y = Math.random() * 64;
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  // 铆钉
  for (let x = 32; x < 512; x += 64) {
    const rg = ctx.createRadialGradient(x - 2, 30, 1, x, 32, 9);
    rg.addColorStop(0, "#9aa3b2");
    rg.addColorStop(0.6, "#4d5563");
    rg.addColorStop(1, "#1f2329");
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(x, 32, 8.5, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

// 阳光甲板木地板纹理
export function createDeckWoodTexture() {
  const w = 1024;
  const h = 1024;
  const c = makeCanvas(w, h);
  const ctx = c.getContext("2d");

  const planks = 12;
  const ph = h / planks;

  for (let i = 0; i < planks; i++) {
    const y0 = i * ph;
    const tone = (Math.sin(i * 1.9) * 0.5 + 0.5) * 18 - 9;
    ctx.fillStyle = `rgb(${198 + tone}, ${152 + tone * 0.8}, ${102 + tone * 0.55})`;
    ctx.fillRect(0, y0, w, ph);

    // 柔和木纹
    for (let g = 0; g < 20; g++) {
      ctx.strokeStyle = g % 2 === 0 ? "rgba(120,76,34,0.09)" : "rgba(255,232,196,0.12)";
      ctx.lineWidth = 1 + Math.random() * 2;
      const gy = y0 + (g / 20) * ph;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      for (let x = 0; x <= w; x += 64) {
        ctx.lineTo(x, gy + Math.sin(x * 0.01 + g + i) * 3);
      }
      ctx.stroke();
    }

    // 横缝
    ctx.fillStyle = "rgba(86, 52, 22, 0.55)";
    ctx.fillRect(0, y0, w, 3);

    // 错开的木板接缝与小木钉
    const joinX = ((i * 290 + 180) % (w - 140)) + 70;
    ctx.fillRect(joinX, y0, 3, ph);
    ctx.fillStyle = "rgba(70, 42, 18, 0.65)";
    [joinX - 14, joinX + 17].forEach((nx) => {
      ctx.beginPath();
      ctx.arc(nx, y0 + 22, 3.2, 0, Math.PI * 2);
      ctx.arc(nx, y0 + ph - 22, 3.2, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.5, 2.5);
  tex.anisotropy = 4;
  return tex;
}

// 海盗红白条纹衫纹理
export function createStripedShirtTexture() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext("2d");
  const bands = 8;
  const bh = 256 / bands;
  for (let i = 0; i < bands; i++) {
    ctx.fillStyle = i % 2 === 0 ? "#d62839" : "#fff7e8";
    ctx.fillRect(0, i * bh, 256, bh);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// 海盗船长帽金色徽章（可爱版船锚+十字骨/微笑骷髅）
export function createHatBadgeTexture() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext("2d");
  ctx.clearRect(0, 0, 256, 256);

  // 金色圆环徽章
  ctx.beginPath();
  ctx.arc(128, 128, 108, 0, Math.PI * 2);
  ctx.fillStyle = "#f5b935";
  ctx.fill();
  ctx.lineWidth = 14;
  ctx.strokeStyle = "#8a5600";
  ctx.stroke();

  // 内底
  ctx.beginPath();
  ctx.arc(128, 128, 86, 0, Math.PI * 2);
  ctx.fillStyle = "#202330";
  ctx.fill();

  // 交叉骨头
  ctx.strokeStyle = "#fff8eb";
  ctx.lineWidth = 16;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(74, 86);
  ctx.lineTo(182, 178);
  ctx.moveTo(182, 86);
  ctx.lineTo(74, 178);
  ctx.stroke();

  // 可爱卡通小骷髅
  ctx.fillStyle = "#fff8eb";
  ctx.beginPath();
  ctx.arc(128, 118, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(104, 142, 48, 28);

  // 眼睛
  ctx.fillStyle = "#202330";
  ctx.beginPath();
  ctx.arc(112, 118, 10, 0, Math.PI * 2);
  ctx.arc(144, 118, 10, 0, Math.PI * 2);
  ctx.fill();

  // 小笑脸牙齿
  ctx.strokeStyle = "#202330";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(116, 152);
  ctx.lineTo(116, 166);
  ctx.moveTo(128, 152);
  ctx.lineTo(128, 166);
  ctx.moveTo(140, 152);
  ctx.lineTo(140, 166);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 天空渐变背景贴图
export function createSkyGradientTexture() {
  const c = makeCanvas(512, 512);
  const ctx = c.getContext("2d");
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, "#2f8cd6");
  g.addColorStop(0.42, "#7ec8f2");
  g.addColorStop(0.68, "#d7eefc");
  g.addColorStop(0.84, "#fceccb");
  g.addColorStop(1, "#f2cf94");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 插口号码牌纹理（彩色圆底 + 白边 + 粗体白字号码，投影远看也清晰）
export function createSlotBadgeTexture(num, colorHex) {
  const size = 128;
  const c = makeCanvas(size, size);
  const ctx = c.getContext("2d");
  ctx.clearRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2;
  const r = 52;

  // 深色投影圈
  ctx.beginPath();
  ctx.arc(cx, cy + 4, r, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(32, 16, 6, 0.45)";
  ctx.fill();

  // 彩色底圆
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = colorHex;
  ctx.fill();

  // 外白边 + 深棕描边
  ctx.lineWidth = 10;
  ctx.strokeStyle = "#fffaf0";
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#3f2212";
  ctx.stroke();

  // 粗体数字
  const label = String(num);
  ctx.font = `900 ${label.length >= 2 ? 52 : 60}px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineWidth = 8;
  ctx.strokeStyle = "rgba(32, 16, 6, 0.72)";
  ctx.strokeText(label, cx, cy + 2);
  ctx.fillStyle = "#ffffff";
  ctx.fillText(label, cx, cy + 2);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
