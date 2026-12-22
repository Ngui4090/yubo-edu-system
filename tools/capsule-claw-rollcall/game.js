/**
 * 课堂幸运扭蛋抓娃娃机 v2
 * - 全屏放满娃娃机，无右侧表格（已抽中名单收进顶部弹出小条）
 * - 真实 2D 刚体球碰撞物理（重力、弹跳、摩擦、旋转、球与球实体碰撞推开、出球口挡板）
 * - 玩家操控：拖动摇杆 / 方向键 ← → / A D / 触屏按钮 / 点击玻璃柜瞄准 → 按空格或抓取按钮下爪
 * - 抓取真实坐标下的实体球；约 35% 概率触发“手滑掉回池里”物理彩蛋
 */
(() => {
  const STORAGE_KEY_STUDENTS = 'classroom_students_list';
  const STORAGE_KEY_PICKED = 'capsule_claw_picked_round';
  const STORAGE_KEY_NO_REPEAT = 'capsule_claw_no_repeat';
  const STORAGE_KEY_FAKEOUT = 'capsule_claw_fakeout';
  const STORAGE_KEY_LABELS = 'capsule_claw_show_labels';

  const DEFAULT_STUDENTS = [
    '林小雨', '陈子豪', '王乐乐', '张思琪',
    '李浩然', '黄芷萱', '周明轩', '吴欣怡',
    '徐嘉俊', '郑晓彤', '刘宇泽', '马可心',
    '赵启铭', '孙若溪', '胡致远', '朱安然',
    '何思远', '高若曦', '郭子涵', '罗安妮'
  ];

  const CAPSULE_DEFS = [
    { key: 'blue', src: 'assets/capsule_blue.png', tint: '#dce9f0' },
    { key: 'pink', src: 'assets/capsule_pink.png', tint: '#f7d9df' },
    { key: 'yellow', src: 'assets/capsule_yellow.png', tint: '#fbf0c8' },
    { key: 'mint', src: 'assets/capsule_mint.png', tint: '#d9ece3' },
    { key: 'lavender', src: 'assets/capsule_lavender.png', tint: '#e4dcf0' },
    { key: 'gold', src: 'assets/capsule_gold.png', tint: '#fceec2' }
  ];

  const SLIP_MESSAGES = [
    '哎呀手滑了！再抓一次试试！',
    '呜哇太圆啦没抓稳！再来一次！',
    '差点就抓到啦！机械爪加把劲！',
    '这颗球涂了黄油吗！再试一次！'
  ];

  const spriteImages = {};
  CAPSULE_DEFS.forEach((def) => {
    const img = new Image();
    img.src = def.src;
    spriteImages[def.key] = img;
  });

  let students = [];
  let pickedNames = [];
  // 育博统一只读班级名单（tools/yubo-rollcall-roster.js）
  const yuboData = (window.YuboRollcallRoster && typeof window.YuboRollcallRoster.loadYuboClasses === 'function')
    ? window.YuboRollcallRoster.loadYuboClasses()
    : null;
  let yuboStore = null;
  let yuboPanel = null;

  // 已取消抓不到与手滑效果：每次下爪 100% 稳稳抓中
  let noRepeat = true;
  let fakeoutEnabled = false;

  let cabW = 900;
  let cabH = 440;
  let chuteWidth = 148;
  let chuteWallH = 128;
  let ballRadius = 32;

  let balls = [];
  let nextBallId = 1;
  let airBlowTimer = 0;

  let mode = 'aiming';
  let clawX = 360;
  let clawVx = 0;
  let clawTargetX = null;
  let clawCable = 36;
  let clawCableMin = 34;
  let clawAngle = 0;
  let clawAngVel = 0;
  let clawOpen = 0.25;
  let clawOpenTarget = 0.25;
  let heldBall = null;
  let fakeoutPending = false;
  let fakeoutSlipY = 0;
  let modeTimer = 0;
  let lastMoveTick = 0;
  let lastCollisionSound = 0;

  let keys = { left: false, right: false };
  let joystickAxis = 0;
  let joystickDragging = false;
  let btnHoldDir = 0;

  const els = {
    canvas: document.getElementById('machine-canvas'),
    glassCabinet: document.getElementById('glass-cabinet'),
    clawMachine: document.getElementById('claw-machine'),
    slipToast: document.getElementById('slip-toast'),
    slipToastText: document.getElementById('slip-toast-text'),
    joystickZone: document.getElementById('joystick-zone'),
    joystickImg: document.getElementById('joystick-img'),
    btnLeft: document.getElementById('btn-move-left'),
    btnRight: document.getElementById('btn-move-right'),
    btnShuffle: document.getElementById('btn-shuffle'),
    btnGrab: document.getElementById('btn-grab'),
    phaseBadge: document.getElementById('phase-badge'),
    chuteBall: document.getElementById('chute-ball'),
    chuteBallImg: document.getElementById('chute-ball-img'),
    remainingCount: document.getElementById('remaining-count'),
    totalCount: document.getElementById('total-count'),
    pickedPillCount: document.getElementById('picked-pill-count'),
    btnHistoryToggle: document.getElementById('btn-history-toggle'),
    historyPopover: document.getElementById('history-popover'),
    pickedList: document.getElementById('picked-list'),
    btnResetRound: document.getElementById('btn-reset-round'),
    btnMute: document.getElementById('btn-mute'),
    muteIcon: document.getElementById('mute-icon'),
    muteLabel: document.getElementById('mute-label'),
    btnOpenSettings: document.getElementById('btn-open-settings'),
    btnSettingsLabel: document.getElementById('btn-settings-label'),
    emptyRosterOverlay: document.getElementById('empty-roster-overlay'),
    btnEmptyOpenRoster: document.getElementById('btn-empty-open-roster'),
    yuboRosterWrap: document.getElementById('yubo-roster-wrap'),
    yuboChecklistContainer: document.getElementById('yubo-checklist-container'),
    manualRosterWrap: document.getElementById('manual-roster-wrap'),
    settingsModal: document.getElementById('settings-modal'),
    btnCloseSettings: document.getElementById('btn-close-settings'),
    rosterTextarea: document.getElementById('roster-textarea'),
    draftCount: document.getElementById('draft-count'),
    btnFillSample: document.getElementById('btn-fill-sample'),
    modalToggleNoRepeat: document.getElementById('modal-toggle-no-repeat'),
    modalRemainingCount: document.getElementById('modal-remaining-count'),
    btnModalResetRound: document.getElementById('btn-modal-reset-round'),
    btnSaveSettings: document.getElementById('btn-save-settings'),
    revealModal: document.getElementById('reveal-modal'),
    revealContent: document.getElementById('reveal-content'),
    popStage: document.getElementById('pop-capsule-stage'),
    popClosedImg: document.getElementById('pop-closed-img'),
    popOpenBottom: document.getElementById('pop-open-bottom'),
    popOpenTop: document.getElementById('pop-open-top'),
    revealName: document.getElementById('reveal-name'),
    revealNameInline: document.getElementById('reveal-name-inline'),
    btnPutBack: document.getElementById('btn-put-back'),
    btnConfirmPicked: document.getElementById('btn-confirm-picked'),
    confettiCanvas: document.getElementById('confetti-canvas')
  };

  const ctx = els.canvas.getContext('2d');
  const rand = (min, max) => min + Math.random() * (max - min);
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const pickRandom = (arr) => arr[Math.floor(Math.random() * arr.length)];

  function parseStudentList(rawText) {
    return rawText
      .split(/\r?\n|,|，|、|;/)
      .map((s) => s.trim())
      .filter(Boolean);
  }

  function loadStorage() {
    if (yuboData) {
      // 育博规则：只读读取，每次打开默认【不勾选任何学生】，仅本次会话内存有效
      yuboStore = window.YuboRollcallRoster.createSessionStore(yuboData);
      students = [];
      pickedNames = [];
      if (els.btnSettingsLabel) els.btnSettingsLabel.textContent = '班级名单';
      noRepeat = localStorage.getItem(STORAGE_KEY_NO_REPEAT) !== '0';
      fakeoutEnabled = false;
      return;
    }

    try {
      const saved = localStorage.getItem(STORAGE_KEY_STUDENTS);
      if (saved && saved.trim()) {
        if (saved.trim().startsWith('[')) {
          const parsed = JSON.parse(saved);
          students = Array.isArray(parsed) ? parsed.map((x) => String(x).trim()).filter(Boolean) : [];
        } else {
          students = parseStudentList(saved);
        }
      } else {
        students = [...DEFAULT_STUDENTS];
        localStorage.setItem(STORAGE_KEY_STUDENTS, students.join('\n'));
      }
    } catch {
      students = [...DEFAULT_STUDENTS];
    }

    try {
      const p = JSON.parse(localStorage.getItem(STORAGE_KEY_PICKED) || '[]');
      pickedNames = Array.isArray(p) ? p.filter((n) => students.includes(n)) : [];
    } catch {
      pickedNames = [];
    }

    noRepeat = localStorage.getItem(STORAGE_KEY_NO_REPEAT) !== '0';
    fakeoutEnabled = false;
  }

  function saveStudents() {
    if (yuboStore) return; // 育博模式下严禁写入任何持久化名单
    localStorage.setItem(STORAGE_KEY_STUDENTS, students.join('\n'));
  }

  function savePicked() {
    if (yuboStore) return; // 育博模式下勾选与已抽仅保留在当前会话内存
    localStorage.setItem(STORAGE_KEY_PICKED, JSON.stringify(pickedNames));
  }

  function syncEmptyRosterOverlay() {
    if (!els.emptyRosterOverlay) return;
    const show = !!yuboStore && students.length === 0;
    els.emptyRosterOverlay.hidden = !show;
  }

  function getAvailableStudents() {
    if (!noRepeat) return [...students];
    const pickedSet = new Set(pickedNames);
    return students.filter((n) => !pickedSet.has(n));
  }

  function resizeCanvas() {
    const rect = els.glassCabinet.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    cabW = Math.max(320, rect.width);
    cabH = Math.max(260, rect.height);
    els.canvas.width = Math.round(cabW * dpr);
    els.canvas.height = Math.round(cabH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    chuteWidth = clamp(cabW * 0.16, 110, 158);
    chuteWallH = clamp(cabH * 0.28, 100, 138);
    ballRadius = clamp(Math.min(cabW, cabH) * 0.072, 24, 34);
    clawX = clamp(clawX, ballRadius + 24, cabW - chuteWidth - ballRadius - 14);
  }

  function spawnBalls() {
    const available = getAvailableStudents();
    const list = available.length > 0 ? available : [];
    const playRight = cabW - chuteWidth - 10;
    const cols = Math.max(4, Math.floor((playRight - 24) / (ballRadius * 2.18)));

    balls = list.map((name, i) => {
      const def = i === list.length - 1 ? CAPSULE_DEFS[5] : CAPSULE_DEFS[i % 5];
      const col = i % cols;
      const row = Math.floor(i / cols);
      const spacingX = (playRight - 40 - ballRadius * 2) / Math.max(1, cols - 1);
      const x = 20 + ballRadius + col * spacingX + rand(-6, 6);
      const y = cabH - ballRadius - 12 - row * (ballRadius * 2.02) - rand(0, 20);
      return {
        id: nextBallId++,
        name,
        def,
        r: ballRadius,
        x: clamp(x, ballRadius + 6, playRight - ballRadius - 6),
        y: Math.max(ballRadius + 60, y),
        vx: rand(-25, 25),
        vy: rand(-20, 10),
        angle: rand(-0.4, 0.4),
        vAngle: rand(-0.6, 0.6),
        grabbed: false,
        delivered: false
      };
    });

    if (balls.length > 0 && clawX > playRight - ballRadius) {
      clawX = playRight * 0.5;
    }
  }

  function triggerShuffle() {
    if (mode !== 'aiming' || balls.length === 0) return;
    window.clawAudio.ensureContext();
    window.clawAudio.playShuffle(1050);
    airBlowTimer = 1.1;
    els.clawMachine.classList.add('shaking');
    setStatus('吹风洗牌中…');
    balls.forEach((b) => {
      if (b.grabbed || b.delivered) return;
      b.vy -= rand(280, 560);
      b.vx += rand(-260, 260);
      b.vAngle += rand(-6, 6);
    });
    setTimeout(() => {
      els.clawMachine.classList.remove('shaking');
      if (mode === 'aiming') setStatus('自由瞄准中');
    }, 1050);
  }

  function stepPhysics(dt) {
    const gravity = 820;
    const playRight = cabW - chuteWidth - 8;
    const wallTopY = cabH - chuteWallH;
    const wallThick = 12;

    if (airBlowTimer > 0) {
      airBlowTimer -= dt;
      balls.forEach((b) => {
        if (b.grabbed || b.delivered) return;
        const heightFactor = Math.max(0.25, b.y / cabH);
        b.vy -= 920 * heightFactor * dt;
        b.vx += Math.sin(performance.now() * 0.008 + b.id * 1.9) * 320 * dt;
        b.vAngle += rand(-3, 3) * dt;
      });
    }

    for (const b of balls) {
      if (b.grabbed) continue;
      if (!b.delivered) {
        b.vy += gravity * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.angle += b.vAngle * dt;
        b.vx *= 0.992;
        b.vy *= 0.994;
        b.vAngle *= 0.96;

        if (b.x - b.r < 6) {
          b.x = 6 + b.r;
          b.vx = Math.abs(b.vx) * 0.42;
          b.vAngle += b.vy * 0.002;
        }
        if (b.x + b.r > cabW - 6) {
          b.x = cabW - 6 - b.r;
          b.vx = -Math.abs(b.vx) * 0.42;
        }
        if (b.y - b.r < 28) {
          b.y = 28 + b.r;
          b.vy = Math.abs(b.vy) * 0.3;
        }
        if (b.y + b.r > cabH - 6) {
          b.y = cabH - 6 - b.r;
          if (Math.abs(b.vy) > 120) playSoftClack(Math.min(1, Math.abs(b.vy) / 500));
          b.vy = -Math.abs(b.vy) * 0.28;
          if (Math.abs(b.vy) < 18) b.vy = 0;
          b.vx *= 0.88;
          b.vAngle = (b.vx / b.r) * 0.6;
        }

        if (b.y + b.r > wallTopY) {
          const wallLeft = playRight;
          const wallRight = playRight + wallThick;
          if (b.x + b.r > wallLeft && b.x < wallLeft + wallThick * 0.5) {
            b.x = wallLeft - b.r;
            b.vx = -Math.abs(b.vx) * 0.35;
          } else if (b.x - b.r < wallRight && b.x >= wallLeft + wallThick * 0.5) {
            b.x = wallRight + b.r;
            b.vx = Math.abs(b.vx) * 0.35;
          }
        }
        const dx = b.x - (playRight + wallThick * 0.5);
        const dy = b.y - wallTopY;
        const dist = Math.hypot(dx, dy);
        const minD = b.r + wallThick * 0.5;
        if (dist < minD && dist > 0.001 && b.y < wallTopY + 8) {
          const nx = dx / dist;
          const ny = dy / dist;
          b.x += nx * (minD - dist);
          b.y += ny * (minD - dist);
          const vn = b.vx * nx + b.vy * ny;
          if (vn < 0) {
            b.vx -= 1.3 * vn * nx;
            b.vy -= 1.3 * vn * ny;
          }
        }
      }
    }

    const active = balls.filter((b) => !b.grabbed && !b.delivered);
    for (let iter = 0; iter < 5; iter++) {
      for (let i = 0; i < active.length; i++) {
        for (let j = i + 1; j < active.length; j++) {
          const a = active[i];
          const b = active[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy);
          const minDist = a.r + b.r;
          if (dist < minDist && dist > 0.0001) {
            const overlap = (minDist - dist) * 0.52;
            const nx = dx / dist;
            const ny = dy / dist;
            a.x -= nx * overlap;
            a.y -= ny * overlap;
            b.x += nx * overlap;
            b.y += ny * overlap;

            const rvx = b.vx - a.vx;
            const rvy = b.vy - a.vy;
            const velAlongNormal = rvx * nx + rvy * ny;
            if (velAlongNormal < 0) {
              const restitution = 0.25;
              const jImp = -(1 + restitution) * velAlongNormal * 0.5;
              a.vx -= jImp * nx;
              a.vy -= jImp * ny;
              b.vx += jImp * nx;
              b.vy += jImp * ny;
              const tx = -ny;
              const ty = nx;
              const vt = rvx * tx + rvy * ty;
              a.vAngle += vt * 0.002;
              b.vAngle -= vt * 0.002;
              if (iter === 0 && Math.abs(velAlongNormal) > 130) {
                playSoftClack(Math.min(0.7, Math.abs(velAlongNormal) / 550));
              }
            }
          }
        }
      }
      for (const b of active) {
        if (b.x - b.r < 6) b.x = 6 + b.r;
        if (b.y + b.r > cabH - 6) b.y = cabH - 6 - b.r;
        if (b.y + b.r > wallTopY && b.x + b.r > playRight && b.x < playRight + wallThick) {
          b.x = playRight - b.r;
        }
      }
    }
  }

  function playSoftClack(intensity) {
    const now = performance.now();
    if (now - lastCollisionSound < 70) return;
    lastCollisionSound = now;
    window.clawAudio.playTick(540 + Math.random() * 240, 0.032 * (0.6 + intensity * 0.5));
  }

  function getClawCenterY() {
    return 24 + clawCable + 48;
  }

  function getClawSpeedInput() {
    let dir = 0;
    if (keys.left || btnHoldDir === -1) dir -= 1;
    if (keys.right || btnHoldDir === 1) dir += 1;
    if (Math.abs(joystickAxis) > 0.08) dir = joystickAxis;
    return clamp(dir, -1, 1);
  }

  function startGrabAction() {
    if (mode !== 'aiming') return;
    if (students.length === 0) {
      openSettingsModal();
      return;
    }
    if (balls.length === 0) {
      setStatus('本轮全员已点名');
      return;
    }

    window.clawAudio.ensureContext();
    clawTargetX = null;
    mode = 'descending';
    clawOpenTarget = 1;
    els.btnGrab.disabled = true;
    els.btnShuffle.disabled = true;
    els.chuteBall.hidden = true;
    hideSlipToast();
    fakeoutPending = false;
    setStatus('施法抓取中…');
  }

  function findClosestGrabbableBall() {
    const tipX = clawX + Math.sin(clawAngle) * 32;
    const tipY = getClawCenterY() + 18;
    let best = null;
    let bestScore = Infinity;

    for (const b of balls) {
      if (b.grabbed || b.delivered) continue;
      const dx = Math.abs(b.x - tipX);
      const dy = Math.abs(b.y - tipY);
      if (dx < ballRadius * 1.45 && dy < ballRadius * 1.6) {
        const score = dx * 1.3 + dy;
        if (score < bestScore) {
          bestScore = score;
          best = b;
        }
      }
    }
    return best;
  }

  function stepClaw(dt) {
    const playRight = cabW - chuteWidth - ballRadius - 14;
    const minX = ballRadius + 16;
    let visualTilt = 0;

    if (mode === 'aiming') {
      const input = getClawSpeedInput();
      if (Math.abs(input) > 0.04) {
        clawTargetX = null;
        clawVx = input * 310;
        visualTilt = input * 22;
      } else if (clawTargetX !== null) {
        const diff = clawTargetX - clawX;
        if (Math.abs(diff) > 3) {
          clawVx = clamp(diff * 6, -340, 340);
          visualTilt = clamp(clawVx / 300, -1, 1) * 18;
        } else {
          clawX = clawTargetX;
          clawTargetX = null;
          clawVx = 0;
        }
      } else {
        clawVx *= 0.78;
      }

      clawX = clamp(clawX + clawVx * dt, minX, playRight);
      clawOpenTarget = 0.28;
      clawCable += (clawCableMin - clawCable) * Math.min(1, dt * 8);

      if (Math.abs(clawVx) > 35 && performance.now() - lastMoveTick > 115) {
        lastMoveTick = performance.now();
        window.clawAudio.playTick(610 + Math.random() * 120, 0.03);
      }
    } else if (mode === 'descending') {
      clawVx *= 0.85;
      clawCable += 250 * dt;
      const hitBall = findClosestGrabbableBall();
      const maxReach = cabH - 76 - ballRadius;
      if (hitBall && getClawCenterY() + 26 >= hitBall.y) {
        heldBall = hitBall;
        mode = 'grabbing';
        modeTimer = 0.28;
        clawOpenTarget = 0.04;
        window.clawAudio.playGrab();
        setStatus('抓住啦！');
      } else if (clawCable >= maxReach) {
        // 100% 稳稳吸附最近一颗魔法球（取消抓不到效果）
        let nearest = null;
        let minDx = Infinity;
        for (const b of balls) {
          if (b.grabbed || b.delivered) continue;
          const d = Math.abs(b.x - clawX);
          if (d < minDx) {
            minDx = d;
            nearest = b;
          }
        }
        if (nearest) {
          heldBall = nearest;
          mode = 'grabbing';
          modeTimer = 0.25;
          clawOpenTarget = 0.04;
          window.clawAudio.playGrab();
          setStatus('稳稳抓到啦！');
        } else {
          mode = 'returning';
          clawOpenTarget = 0.28;
        }
      }
    } else if (mode === 'grabbing') {
      modeTimer -= dt;
      if (heldBall) {
        heldBall.grabbed = true;
        heldBall.x += (clawX - heldBall.x) * Math.min(1, dt * 16);
        heldBall.y += (getClawCenterY() + 20 - heldBall.y) * Math.min(1, dt * 16);
      }
      if (modeTimer <= 0) {
        mode = 'lifting';
        fakeoutSlipY = clawCableMin + (clawCable - clawCableMin) * 0.52;
        setStatus('拉升中…');
      }
    } else if (mode === 'lifting') {
      clawCable -= 190 * dt;
      if (heldBall) {
        heldBall.x = clawX + Math.sin(clawAngle) * 28;
        heldBall.y = getClawCenterY() + 22;
        heldBall.angle *= 0.92;
      }

      if (fakeoutPending && clawCable <= fakeoutSlipY) {
        fakeoutPending = false;
        mode = 'slipping';
        modeTimer = 0.95;
        clawOpenTarget = 1;
        clawAngVel += (Math.random() < 0.5 ? -1 : 1) * 4.2;
        window.clawAudio.playSlip();
        showSlipToast();
        setStatus('哎呀手滑了！');
        if (heldBall) {
          heldBall.grabbed = false;
          heldBall.vx = rand(-90, 90);
          heldBall.vy = 20;
          heldBall.vAngle = rand(-5, 5);
          heldBall = null;
        }
      } else if (clawCable <= clawCableMin) {
        clawCable = clawCableMin;
        mode = 'delivering';
        setStatus('稳稳送往出球口！');
      }
    } else if (mode === 'slipping') {
      modeTimer -= dt;
      clawCable += (clawCableMin - clawCable) * Math.min(1, dt * 5);
      if (modeTimer <= 0) {
        hideSlipToast();
        mode = 'aiming';
        clawOpenTarget = 0.28;
        els.btnGrab.disabled = false;
        els.btnShuffle.disabled = false;
        setStatus('再试一次！瞄准好下爪');
      }
    } else if (mode === 'delivering') {
      const dropX = cabW - chuteWidth * 0.5;
      const diff = dropX - clawX;
      clawVx = clamp(diff * 4.5, -240, 240);
      clawX += clawVx * dt;
      visualTilt = 14;
      if (heldBall) {
        heldBall.x = clawX + Math.sin(clawAngle) * 28;
        heldBall.y = getClawCenterY() + 22;
      }
      if (performance.now() - lastMoveTick > 115) {
        lastMoveTick = performance.now();
        window.clawAudio.playTick(680, 0.03);
      }
      if (Math.abs(diff) < 4) {
        clawX = dropX;
        clawVx = 0;
        mode = 'dropping';
        modeTimer = 0.55;
        clawOpenTarget = 1;
        if (heldBall) {
          heldBall.grabbed = false;
          heldBall.delivered = true;
          heldBall.vx = 0;
          heldBall.vy = 140;
        }
        window.clawAudio.playTick(480, 0.06);
        setStatus('扭蛋掉入出球口！');
      }
    } else if (mode === 'dropping') {
      modeTimer -= dt;
      if (heldBall) {
        heldBall.vy += 900 * dt;
        heldBall.y += heldBall.vy * dt;
        if (heldBall.y > cabH - 36 && els.chuteBall.hidden) {
          els.chuteBallImg.src = heldBall.def.src;
          els.chuteBall.hidden = false;
        }
      }
      if (modeTimer <= 0) {
        openRevealModal(heldBall);
      }
    } else if (mode === 'returning') {
      clawCable += (clawCableMin - clawCable) * Math.min(1, dt * 7);
      if (Math.abs(clawCable - clawCableMin) < 4) {
        clawCable = clawCableMin;
        mode = 'aiming';
        els.btnGrab.disabled = false;
        els.btnShuffle.disabled = false;
      }
    }

    const targetAng = clamp(-clawVx * 0.00055, -0.22, 0.22);
    clawAngVel += (targetAng - clawAngle) * 28 * dt;
    clawAngVel *= 0.88;
    clawAngle += clawAngVel * dt;
    clawOpen += (clawOpenTarget - clawOpen) * Math.min(1, dt * 10);

    if (!joystickDragging) {
      els.joystickImg.style.transform = `rotate(${visualTilt}deg)`;
    }
  }

  function render() {
    ctx.clearRect(0, 0, cabW, cabH);

    // 参考图同款：浅薄荷色卡通齿轮与管道工厂背景
    ctx.save();
    ctx.fillStyle = '#c5efdd';
    ctx.strokeStyle = '#c5efdd';
    // 左侧横竖管道剪影
    roundRect(ctx, 42, cabH * 0.24, 24, cabH * 0.56, 12); ctx.fill();
    roundRect(ctx, 42, cabH * 0.52, cabW * 0.28, 22, 11); ctx.fill();
    // 背景齿轮剪影
    drawBgGear(cabW * 0.26, cabH * 0.58, 54, 8, '#bfead7');
    drawBgGear(cabW * 0.82, cabH * 0.34, 62, 9, '#bfead7');
    drawBgGear(cabW * 0.14, cabH * 0.18, 38, 7, '#bfead7');
    ctx.restore();

    ctx.save();
    ctx.fillStyle = '#ffd454';
    ctx.strokeStyle = '#3c3442';
    ctx.lineWidth = 3.5;
    roundRect(ctx, 14, 14, cabW - 28, 12, 6);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    if (airBlowTimer > 0) {
      const alpha = Math.min(0.65, airBlowTimer);
      ctx.save();
      for (let i = 0; i < 10; i++) {
        const px = 40 + (i / 9) * (cabW - chuteWidth - 80);
        const offset = (performance.now() * 0.32 + i * 67) % (cabH - 40);
        const grad = ctx.createLinearGradient(0, cabH, 0, cabH - offset - 90);
        grad.addColorStop(0, `rgba(180,220,235,${alpha})`);
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(px - 4, cabH - offset - 80, 8, 72, 4);
        ctx.fill();
      }
      ctx.restore();
    }

    if (mode === 'aiming' && balls.length > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(184, 111, 97, 0.52)';
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 7]);
      ctx.beginPath();
      ctx.moveTo(clawX, getClawCenterY() + 26);
      ctx.lineTo(clawX, cabH - 12);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    for (const b of balls) {
      if (b.grabbed) continue;
      if (b.delivered && b.y > cabH + b.r) continue;
      drawCapsule(b);
    }

    drawClawAndHeldBall();

    const chuteLeft = cabW - chuteWidth;
    const wallTopY = cabH - chuteWallH;
    ctx.save();
    ctx.fillStyle = '#ffd454';
    ctx.strokeStyle = '#3c3442';
    ctx.lineWidth = 4;
    roundRect(ctx, chuteLeft - 2, wallTopY, chuteWidth + 4, chuteWallH + 6, [20, 0, 0, 0]);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#484052';
    ctx.strokeStyle = '#3c3442';
    ctx.lineWidth = 3.5;
    roundRect(ctx, chuteLeft + 18, wallTopY + 38, chuteWidth - 34, chuteWallH - 34, [16, 16, 0, 0]);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#3c3442';
    ctx.font = '900 15px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('取球口', chuteLeft + chuteWidth * 0.5, wallTopY + 25);
    ctx.restore();
  }

  function drawCapsule(b) {
    const img = spriteImages[b.def.key];
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.angle);

    ctx.fillStyle = 'rgba(110, 88, 128, 0.14)';
    ctx.beginPath();
    ctx.ellipse(0, b.r * 0.88, b.r * 0.7, b.r * 0.18, 0, 0, Math.PI * 2);
    ctx.fill();

    if (img && img.complete && img.naturalWidth > 0) {
      const size = b.r * 2.16;
      ctx.drawImage(img, -size / 2, -size / 2, size, size);
    } else {
      ctx.fillStyle = b.def.tint;
      ctx.strokeStyle = '#d3b8dc';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, b.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawBgGear(cx, cy, r, teeth, color) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < teeth * 2; i++) {
      const a = (i / (teeth * 2)) * Math.PI * 2;
      const rad = i % 2 === 0 ? r : r * 0.78;
      if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
      else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#e8fcf2';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 参考图同款：大眼黄色小机器人机械爪 + 抓球电弧火花
  function drawClawAndHeldBall() {
    // 顶部滑车
    ctx.save();
    ctx.fillStyle = '#ff7259';
    ctx.strokeStyle = '#3c3442';
    ctx.lineWidth = 3.5;
    roundRect(ctx, clawX - 26, 7, 52, 18, 8);
    ctx.fill();
    ctx.stroke();

    // 灰色伸缩金属杆
    ctx.fillStyle = '#7b7482';
    ctx.strokeStyle = '#3c3442';
    ctx.lineWidth = 3;
    const pivotX = clawX + Math.sin(clawAngle) * clawCable * 0.14;
    const pivotY = 24 + clawCable;
    ctx.beginPath();
    ctx.moveTo(clawX - 7, 24);
    ctx.lineTo(clawX + 7, 24);
    ctx.lineTo(pivotX + 7, pivotY);
    ctx.lineTo(pivotX - 7, pivotY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 被抓的球 + 可爱蓝色电弧火花（参考图亮点）
    if (heldBall && heldBall.grabbed) {
      ctx.save();
      ctx.strokeStyle = '#3ec5f0';
      ctx.lineWidth = 3;
      const bx = heldBall.x;
      const by = heldBall.y;
      const rr = heldBall.r + 7;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + performance.now() * 0.008;
        ctx.beginPath();
        ctx.moveTo(bx + Math.cos(a) * (rr - 4), by + Math.sin(a) * (rr - 4));
        ctx.lineTo(bx + Math.cos(a + 0.12) * (rr + 7), by + Math.sin(a + 0.12) * (rr + 7));
        ctx.stroke();
      }
      ctx.restore();
      drawCapsule(heldBall);
    }

    const spread = 0.08 + clawOpen * 0.48;
    ctx.save();
    ctx.translate(pivotX, pivotY);
    ctx.rotate(clawAngle);

    // 蓝色关节与灰色爪尖（左右）
    ctx.save();
    ctx.translate(-22, 34);
    ctx.rotate(spread);
    drawProng(-1);
    ctx.restore();

    ctx.save();
    ctx.translate(22, 34);
    ctx.rotate(-spread);
    drawProng(1);
    ctx.restore();

    // 珊瑚橙颈圈
    ctx.fillStyle = '#ff7259';
    ctx.strokeStyle = '#3c3442';
    ctx.lineWidth = 3.5;
    roundRect(ctx, -20, -4, 40, 14, 7);
    ctx.fill();
    ctx.stroke();

    // 大眼黄色机器人爪头
    ctx.fillStyle = '#ffd44f';
    roundRect(ctx, -40, 6, 80, 42, 18);
    ctx.fill();
    ctx.stroke();

    // 左右圆圆大眼睛
    [-19, 19].forEach((ex) => {
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(ex, 26, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#4a3531';
      ctx.beginPath();
      ctx.arc(ex + clawAngle * 6, 26, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(ex - 2.5, 23, 2.8, 0, Math.PI * 2);
      ctx.fill();
    });

    // 中间可爱小粉鼻
    ctx.fillStyle = '#ff7259';
    ctx.beginPath();
    ctx.arc(0, 31, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawProng(side) {
    ctx.fillStyle = '#469ef2';
    ctx.strokeStyle = '#3c3442';
    ctx.lineWidth = 3.2;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(side * 16, 14);
    ctx.lineTo(side * 6, 28);
    ctx.lineTo(-side * 4, 16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#756f7a';
    ctx.beginPath();
    ctx.moveTo(side * 8, 22);
    ctx.lineTo(side * 2, 34);
    ctx.lineTo(-side * 4, 24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  function roundRect(c, x, y, w, h, r) {
    c.beginPath();
    c.roundRect(x, y, w, h, r);
  }

  let lastFrame = performance.now();
  function loop(now) {
    const dt = Math.min(0.033, (now - lastFrame) / 1000);
    lastFrame = now;
    stepClaw(dt);
    stepPhysics(dt);
    render();
    requestAnimationFrame(loop);
  }

  function setStatus(text) {
    els.phaseBadge.textContent = text;
  }

  function showSlipToast() {
    els.slipToastText.textContent = pickRandom(SLIP_MESSAGES);
    els.slipToast.hidden = false;
  }

  function hideSlipToast() {
    els.slipToast.hidden = true;
  }

  let revealTimers = [];
  function clearRevealTimers() {
    revealTimers.forEach((id) => clearTimeout(id));
    revealTimers = [];
  }

  const LID_HUE_FILTERS = {
    pink: 'none',
    blue: 'hue-rotate(192deg) saturate(0.75) brightness(0.98)',
    yellow: 'hue-rotate(42deg) saturate(0.88) brightness(1.0)',
    mint: 'hue-rotate(138deg) saturate(0.65) brightness(0.96)',
    lavender: 'hue-rotate(24deg) saturate(0.62) brightness(0.88)',
    gold: 'hue-rotate(36deg) saturate(0.92) brightness(1.0)'
  };

  function openRevealModal(ball) {
    if (!ball) {
      mode = 'aiming';
      els.btnGrab.disabled = false;
      els.btnShuffle.disabled = false;
      return;
    }
    clearRevealTimers();
    mode = 'revealed';
    els.revealName.textContent = ball.name;
    els.revealNameInline.textContent = ball.name;
    els.popClosedImg.src = ball.def.src;
    els.popOpenTop.style.filter = LID_HUE_FILTERS[ball.def.key] || 'none';
    els.popStage.classList.remove('shaking', 'opened');
    els.revealContent.classList.remove('visible');
    els.revealModal.hidden = false;

    // 阶段1：完整闭合扭蛋剧烈晃动发光蓄力
    window.clawAudio.playTick(520, 0.05);
    requestAnimationFrame(() => {
      els.popStage.classList.add('shaking');
    });
    revealTimers.push(setTimeout(() => window.clawAudio.playTick(660, 0.05), 220));
    revealTimers.push(setTimeout(() => window.clawAudio.playTick(820, 0.05), 420));

    // 阶段2：切换为真实 3D 镂空底碗与顶盖掀开 + 闪光环 + 星星飞溅 + 全屏纸屑
    revealTimers.push(setTimeout(() => {
      els.popStage.classList.remove('shaking');
      els.popStage.classList.add('opened');
      window.clawAudio.playPopAndCelebrate();
      launchConfetti();
    }, 640));

    // 阶段3：中奖姓名从发光底碗中弹跳显现
    revealTimers.push(setTimeout(() => {
      els.revealContent.classList.add('visible');
    }, 820));
  }

  function finishReveal(confirmPicked) {
    clearRevealTimers();
    if (heldBall) {
      if (confirmPicked) {
        if (!pickedNames.includes(heldBall.name) || !noRepeat) {
          pickedNames.push(heldBall.name);
          savePicked();
        }
        if (noRepeat) {
          balls = balls.filter((b) => b !== heldBall);
        } else {
          heldBall.delivered = false;
          heldBall.grabbed = false;
          heldBall.x = clamp(rand(60, cabW - chuteWidth - 60), ballRadius + 10, cabW - chuteWidth - ballRadius - 10);
          heldBall.y = ballRadius + 40;
          heldBall.vx = rand(-60, 60);
          heldBall.vy = 0;
        }
      } else {
        heldBall.delivered = false;
        heldBall.grabbed = false;
        heldBall.x = clamp(rand(60, cabW - chuteWidth - 60), ballRadius + 10, cabW - chuteWidth - ballRadius - 10);
        heldBall.y = ballRadius + 38;
        heldBall.vx = rand(-80, 80);
        heldBall.vy = 20;
      }
    }

    heldBall = null;
    els.revealModal.hidden = true;
    els.popStage.classList.remove('shaking', 'opened');
    els.revealContent.classList.remove('visible');
    els.chuteBall.hidden = true;
    clawCable = clawCableMin;
    clawOpenTarget = 0.28;
    mode = 'aiming';
    els.btnGrab.disabled = false;
    els.btnShuffle.disabled = false;
    updateCountsAndUI();
    setStatus(balls.length === 0 && students.length > 0 ? '本轮全员已点名' : '自由瞄准中');
  }

  function updateCountsAndUI() {
    const avail = getAvailableStudents();
    els.totalCount.textContent = String(students.length);
    els.remainingCount.textContent = String(avail.length);
    els.modalRemainingCount.textContent = String(avail.length);
    els.pickedPillCount.textContent = `已答 ${pickedNames.length}`;

    els.pickedList.innerHTML = '';
    if (pickedNames.length === 0) {
      const p = document.createElement('p');
      p.className = 'empty-tip';
      p.textContent = '还没有抽中同学～';
      els.pickedList.appendChild(p);
    } else {
      pickedNames.forEach((name, idx) => {
        const chip = document.createElement('span');
        chip.className = 'picked-chip';
        chip.style.background = CAPSULE_DEFS[idx % CAPSULE_DEFS.length].tint;
        chip.innerHTML = `<span class="chip-idx">${idx + 1}</span><span></span>`;
        chip.lastChild.textContent = name;
        els.pickedList.appendChild(chip);
      });
    }

    const m = window.clawAudio.muted;
    els.muteIcon.textContent = m ? '🔇' : '🔊';
    els.muteLabel.textContent = m ? '已静音' : '音效开';
  }

  function openSettingsModal() {
    els.historyPopover.hidden = true;
    els.modalToggleNoRepeat.checked = noRepeat;
    if (yuboStore) {
      els.yuboRosterWrap.hidden = false;
      els.manualRosterWrap.hidden = true;
      els.btnSaveSettings.textContent = '完成';
      if (yuboPanel && typeof yuboPanel.refresh === 'function') {
        yuboPanel.refresh();
      } else {
        yuboPanel = window.YuboRollcallRoster.renderChecklistPanel(els.yuboChecklistContainer, {
          store: yuboStore,
          theme: 'cream',
          maxHeight: '280px',
          onChange: (selectedNames) => {
            students = selectedNames.slice();
            pickedNames = pickedNames.filter((n) => students.includes(n));
            spawnBalls();
            updateCountsAndUI();
            syncEmptyRosterOverlay();
            setStatus(students.length > 0 ? '自由瞄准中' : '请先勾选学生');
          }
        });
      }
    } else {
      els.yuboRosterWrap.hidden = true;
      els.manualRosterWrap.hidden = false;
      els.btnSaveSettings.textContent = '保存名单';
      els.rosterTextarea.value = students.join('\n');
      els.draftCount.textContent = String(students.length);
    }
    els.settingsModal.hidden = false;
  }

  function closeSettingsModal() {
    els.settingsModal.hidden = true;
  }

  function saveSettings() {
    if (!yuboStore) {
      students = parseStudentList(els.rosterTextarea.value);
      saveStudents();
      pickedNames = pickedNames.filter((n) => students.includes(n));
      savePicked();
    }
    noRepeat = els.modalToggleNoRepeat.checked;
    fakeoutEnabled = false;
    localStorage.setItem(STORAGE_KEY_NO_REPEAT, noRepeat ? '1' : '0');
    spawnBalls();
    updateCountsAndUI();
    syncEmptyRosterOverlay();
    closeSettingsModal();
    setStatus(students.length > 0 ? '自由瞄准中' : '请先勾选学生');
  }

  function resetRound() {
    pickedNames = [];
    savePicked();
    spawnBalls();
    updateCountsAndUI();
    window.clawAudio.playTick(720, 0.06);
    setStatus('已重置本轮！');
  }

  let confettiParticles = [];
  let confettiAnimId = null;

  function launchConfetti() {
    const canvas = els.confettiCanvas;
    const c = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    canvas.width = window.innerWidth * dpr;
    canvas.height = window.innerHeight * dpr;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);

    const colors = ['#ff5d64', '#ffd454', '#65cbf0', '#58d69c', '#9198ff', '#ff9b54'];
    const cx = window.innerWidth / 2;
    const cy = window.innerHeight * 0.42;

    confettiParticles = Array.from({ length: 130 }, () => {
      const a = rand(0, Math.PI * 2);
      const sp = rand(5, 16);
      return {
        x: cx + rand(-40, 40),
        y: cy + rand(-20, 20),
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - rand(4, 9),
        size: rand(7, 13),
        color: pickRandom(colors),
        rot: rand(0, Math.PI * 2),
        vRot: rand(-0.2, 0.2),
        alpha: 1,
        g: rand(0.24, 0.36)
      };
    });

    if (confettiAnimId) cancelAnimationFrame(confettiAnimId);
    function step() {
      c.clearRect(0, 0, window.innerWidth, window.innerHeight);
      let alive = 0;
      for (const p of confettiParticles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += p.g;
        p.rot += p.vRot;
        p.alpha -= 0.0085;
        if (p.alpha <= 0) continue;
        alive++;
        c.save();
        c.globalAlpha = p.alpha;
        c.translate(p.x, p.y);
        c.rotate(p.rot);
        c.fillStyle = p.color;
        c.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.65);
        c.restore();
      }
      if (alive > 0) confettiAnimId = requestAnimationFrame(step);
      else confettiAnimId = null;
    }
    step();
  }

  function bindEvents() {
    window.addEventListener('resize', resizeCanvas);

    let joyOriginX = 0;
    const onJoyMove = (clientX) => {
      const delta = clamp(clientX - joyOriginX, -42, 42);
      joystickAxis = delta / 42;
      els.joystickImg.style.transform = `rotate(${joystickAxis * 26}deg)`;
    };
    els.joystickZone.addEventListener('pointerdown', (e) => {
      joystickDragging = true;
      joyOriginX = e.clientX;
      els.joystickZone.setPointerCapture(e.pointerId);
      onJoyMove(e.clientX);
      window.clawAudio.ensureContext();
    });
    els.joystickZone.addEventListener('pointermove', (e) => {
      if (!joystickDragging) return;
      onJoyMove(e.clientX);
    });
    const endJoy = () => {
      joystickDragging = false;
      joystickAxis = 0;
      els.joystickImg.style.transform = 'rotate(0deg)';
    };
    els.joystickZone.addEventListener('pointerup', endJoy);
    els.joystickZone.addEventListener('pointercancel', endJoy);

    const bindDirBtn = (btn, dir) => {
      const start = (e) => {
        e.preventDefault();
        btnHoldDir = dir;
        btn.classList.add('active');
        window.clawAudio.ensureContext();
      };
      const stop = () => {
        if (btnHoldDir === dir) btnHoldDir = 0;
        btn.classList.remove('active');
      };
      btn.addEventListener('pointerdown', start);
      btn.addEventListener('pointerup', stop);
      btn.addEventListener('pointerleave', stop);
      btn.addEventListener('pointercancel', stop);
    };
    bindDirBtn(els.btnLeft, -1);
    bindDirBtn(els.btnRight, 1);

    els.canvas.addEventListener('pointerdown', (e) => {
      if (mode !== 'aiming') return;
      const rect = els.canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      clawTargetX = clamp(x, ballRadius + 16, cabW - chuteWidth - ballRadius - 14);
      window.clawAudio.ensureContext();
    });

    els.btnShuffle.addEventListener('click', triggerShuffle);
    els.btnGrab.addEventListener('click', startGrabAction);

    window.addEventListener('keydown', (e) => {
      const tag = (document.activeElement && document.activeElement.tagName) || '';
      if (tag === 'TEXTAREA' || tag === 'INPUT' || !els.settingsModal.hidden) return;
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        keys.left = true;
        e.preventDefault();
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        keys.right = true;
        e.preventDefault();
      } else if (e.code === 'Space' || e.code === 'ArrowDown' || e.code === 'KeyS' || e.code === 'Enter') {
        if (!els.revealModal.hidden) return;
        e.preventDefault();
        startGrabAction();
      } else if (e.code === 'Escape') {
        els.historyPopover.hidden = true;
        if (!els.settingsModal.hidden) closeSettingsModal();
      }
    });
    window.addEventListener('keyup', (e) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = false;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = false;
    });

    els.btnHistoryToggle.addEventListener('click', (e) => {
      e.stopPropagation();
      els.historyPopover.hidden = !els.historyPopover.hidden;
    });
    document.addEventListener('click', (e) => {
      if (!els.historyPopover.hidden && !els.historyPopover.contains(e.target) && !els.btnHistoryToggle.contains(e.target)) {
        els.historyPopover.hidden = true;
      }
    });

    els.btnMute.addEventListener('click', () => {
      window.clawAudio.toggleMute();
      updateCountsAndUI();
    });
    els.btnOpenSettings.addEventListener('click', openSettingsModal);
    if (els.btnEmptyOpenRoster) els.btnEmptyOpenRoster.addEventListener('click', openSettingsModal);
    els.btnCloseSettings.addEventListener('click', closeSettingsModal);
    els.settingsModal.addEventListener('click', (e) => {
      if (e.target === els.settingsModal) closeSettingsModal();
    });
    els.rosterTextarea.addEventListener('input', () => {
      els.draftCount.textContent = String(parseStudentList(els.rosterTextarea.value).length);
    });
    els.btnFillSample.addEventListener('click', () => {
      els.rosterTextarea.value = DEFAULT_STUDENTS.join('\n');
      els.draftCount.textContent = String(DEFAULT_STUDENTS.length);
    });
    els.btnSaveSettings.addEventListener('click', saveSettings);
    els.btnResetRound.addEventListener('click', resetRound);
    els.btnModalResetRound.addEventListener('click', resetRound);

    els.btnPutBack.addEventListener('click', () => {
      window.clawAudio.playTick(540, 0.05);
      finishReveal(false);
    });
    els.btnConfirmPicked.addEventListener('click', () => {
      window.clawAudio.playTick(820, 0.06);
      finishReveal(true);
    });

    window.addEventListener('storage', (e) => {
      if (e.key === STORAGE_KEY_STUDENTS) {
        loadStorage();
        spawnBalls();
        updateCountsAndUI();
      }
    });
  }

  loadStorage();
  resizeCanvas();
  spawnBalls();
  updateCountsAndUI();
  syncEmptyRosterOverlay();
  if (yuboStore) setStatus('请先勾选学生');
  bindEvents();
  requestAnimationFrame(loop);
})();
