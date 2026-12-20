(function (global) {
  'use strict';

  var canvas = null;
  var ctx = null;
  var particles = [];
  var rafId = null;
  var lastTime = 0;
  var width = 0;
  var height = 0;

  function resize() {
    if (!canvas) return;
    var dpr = Math.min(global.devicePixelRatio || 1, 2);
    width = canvas.clientWidth || global.innerWidth;
    height = canvas.clientHeight || global.innerHeight;
    canvas.width = Math.max(1, Math.floor(width * dpr));
    canvas.height = Math.max(1, Math.floor(height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function init(canvasEl) {
    canvas = canvasEl;
    if (!canvas) return;
    ctx = canvas.getContext('2d');
    resize();
    global.addEventListener('resize', resize);
  }

  function ensureLoop() {
    if (rafId !== null || !ctx) return;
    lastTime = performance.now();
    rafId = global.requestAnimationFrame(tick);
  }

  function tick(now) {
    var dt = Math.min(0.04, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;

    ctx.clearRect(0, 0, width, height);

    var next = [];
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) continue;

      p.vy += p.gravity * dt;
      p.vx *= Math.pow(p.drag, dt * 60);
      p.vy *= Math.pow(p.drag, dt * 60);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vRot * dt;

      var t = p.life / p.maxLife;
      var alpha = p.alpha * (1 - t * t);

      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);

      if (p.shape === 'rect') {
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size * 0.6, -p.size * 0.25, p.size * 1.2, p.size * 0.5);
      } else if (p.shape === 'ring') {
        var radius = p.size + t * p.expand;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(0.5, 2.6 * (1 - t));
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(0, 0, p.size * (1 - t * 0.3), 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
      next.push(p);
    }

    particles = next;
    if (particles.length > 0) {
      rafId = global.requestAnimationFrame(tick);
    } else {
      rafId = null;
      ctx.clearRect(0, 0, width, height);
    }
  }

  // 落地淡尘与微金屑
  function burstLand(x, y) {
    if (!ctx) return;
    var colors = ['#d8b982', '#c8a165', '#f3e5c7', '#b83b32'];
    for (var i = 0; i < 10; i++) {
      var angle = Math.PI + (Math.random() - 0.5) * Math.PI * 1.1;
      var speed = 35 + Math.random() * 95;
      particles.push({
        x: x + (Math.random() - 0.5) * 28,
        y: y + (Math.random() - 0.5) * 10,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 20,
        gravity: 220,
        drag: 0.94,
        size: 2.5 + Math.random() * 3.5,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 6,
        alpha: 0.85,
        color: colors[i % colors.length],
        shape: i % 3 === 0 ? 'rect' : 'dot',
        life: 0,
        maxLife: 0.45 + Math.random() * 0.35
      });
    }
    ensureLoop();
  }

  // 翻面亮名的金光星点与光环
  function burstReveal(x, y, isGrand) {
    if (!ctx) return;
    var count = isGrand ? 28 : 16;
    var colors = ['#e0b44e', '#f5d782', '#c43e33', '#fff4d4'];

    particles.push({
      x: x,
      y: y,
      vx: 0,
      vy: 0,
      gravity: 0,
      drag: 1,
      size: isGrand ? 28 : 18,
      expand: isGrand ? 110 : 72,
      rot: 0,
      vRot: 0,
      alpha: 0.65,
      color: '#dfb24c',
      shape: 'ring',
      life: 0,
      maxLife: 0.55
    });

    for (var i = 0; i < count; i++) {
      var angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
      var speed = (isGrand ? 95 : 65) + Math.random() * (isGrand ? 160 : 100);
      particles.push({
        x: x,
        y: y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 30,
        gravity: 160,
        drag: 0.93,
        size: 3 + Math.random() * 4.5,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 9,
        alpha: 0.95,
        color: colors[i % colors.length],
        shape: i % 2 === 0 ? 'rect' : 'dot',
        life: 0,
        maxLife: 0.6 + Math.random() * 0.45
      });
    }
    ensureLoop();
  }

  global.LuckyParticles = {
    init: init,
    burstLand: burstLand,
    burstReveal: burstReveal
  };
})(window);
