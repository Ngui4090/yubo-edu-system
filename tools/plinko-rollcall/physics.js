// Plinko / Pachinko physics engine in logical board coordinates (900 x 720)
// Fixed sub-stepping guarantees balls never tunnel through pegs, contraptions, or dividers.

const BOARD = {
  width: 900,
  height: 720,
  padLeft: 56,
  padRight: 56,
  topZoneY: 82,
  dropX: 450,          // Fixed center drop chute!
  pegStartY: 162,
  pegEndY: 536,
  slotTopY: 568,
  slotBottomY: 690,
  pegRadius: 9.0,
  ballRadius: 14.0,
  gravity: 1120,
  airDrag: 0.9992,
  restitutionPeg: 0.64,
  restitutionWall: 0.62,
  restitutionBumper: 1.06,
  restitutionBall: 0.72,
  maxSpeed: 880,
  substeps: 6
};

// 20 wildly distinct handcrafted contraption maps — ramps, portals, boosters, spinners, bumpers & oscillators!
const CONTRAPTION_LAYOUTS = [
  {
    name: '经典嘉年华',
    bumpers: [{ x: 450, y: 204, r: 25, kickSpeed: 290 }, { x: 196, y: 388, r: 24, kickSpeed: 265 }, { x: 704, y: 388, r: 24, kickSpeed: 265 }],
    spinners: [{ x: 296, y: 292, bladeLen: 52, speed: 1.9 }, { x: 604, y: 292, bladeLen: 52, speed: -1.9 }],
    ramps: [],
    portals: [],
    boosters: [],
    oscillator: { centerX: 450, y: 446, w: 76, h: 22, amplitude: 118, speed: 1.65 }
  },
  {
    name: '左倾大滑梯',
    bumpers: [{ x: 210, y: 410, r: 25, kickSpeed: 295 }, { x: 685, y: 230, r: 23, kickSpeed: 265 }],
    spinners: [{ x: 520, y: 392, bladeLen: 54, speed: -2.3 }],
    ramps: [
      { x1: 220, y1: 195, x2: 590, y2: 285 },
      { x1: 680, y1: 315, x2: 330, y2: 410 }
    ],
    portals: [],
    boosters: [{ x: 165, y: 472, w: 86, dirX: 260, vy: -460 }],
    oscillator: null
  },
  {
    name: '右倾大滑梯',
    bumpers: [{ x: 690, y: 410, r: 25, kickSpeed: 295 }, { x: 215, y: 230, r: 23, kickSpeed: 265 }],
    spinners: [{ x: 380, y: 392, bladeLen: 54, speed: 2.3 }],
    ramps: [
      { x1: 680, y1: 195, x2: 310, y2: 285 },
      { x1: 220, y1: 315, x2: 570, y2: 410 }
    ],
    portals: [],
    boosters: [{ x: 735, y: 472, w: 86, dirX: -260, vy: -460 }],
    oscillator: null
  },
  {
    name: '时空传送阵',
    bumpers: [{ x: 450, y: 220, r: 26, kickSpeed: 295 }],
    spinners: [{ x: 450, y: 375, bladeLen: 58, speed: 2.2 }],
    ramps: [
      { x1: 110, y1: 265, x2: 310, y2: 315 },
      { x1: 790, y1: 265, x2: 590, y2: 315 }
    ],
    portals: [
      { ax: 200, ay: 375, bx: 700, by: 205, r: 28, color: '#38bdf8' },
      { ax: 700, ay: 375, bx: 200, by: 205, r: 28, color: '#c084fc' }
    ],
    boosters: [],
    oscillator: { centerX: 450, y: 472, w: 84, h: 22, amplitude: 140, speed: 1.8 }
  },
  {
    name: '蹦床嘉年华',
    bumpers: [{ x: 300, y: 215, r: 24, kickSpeed: 280 }, { x: 600, y: 215, r: 24, kickSpeed: 280 }],
    spinners: [{ x: 450, y: 295, bladeLen: 52, speed: -2.4 }],
    ramps: [],
    portals: [],
    boosters: [
      { x: 205, y: 448, w: 92, dirX: 190, vy: -520 },
      { x: 450, y: 468, w: 98, dirX: 0, vy: -510 },
      { x: 695, y: 448, w: 92, dirX: -190, vy: -520 }
    ],
    oscillator: null
  },
  {
    name: '巨型漏斗',
    bumpers: [{ x: 450, y: 418, r: 28, kickSpeed: 315 }],
    spinners: [{ x: 450, y: 210, bladeLen: 48, speed: 2.3 }],
    ramps: [
      { x1: 120, y1: 210, x2: 370, y2: 335 },
      { x1: 780, y1: 210, x2: 530, y2: 335 }
    ],
    portals: [],
    boosters: [],
    oscillator: { centerX: 450, y: 476, w: 86, h: 22, amplitude: 165, speed: 2.05 }
  },
  {
    name: 'S 型折返道',
    bumpers: [{ x: 185, y: 315, r: 23, kickSpeed: 280 }, { x: 715, y: 215, r: 23, kickSpeed: 280 }],
    spinners: [{ x: 590, y: 205, bladeLen: 44, speed: 2.4 }],
    ramps: [
      { x1: 185, y1: 190, x2: 435, y2: 268 },
      { x1: 715, y1: 300, x2: 465, y2: 378 }
    ],
    portals: [],
    boosters: [{ x: 310, y: 464, w: 86, dirX: 200, vy: -410 }],
    oscillator: null
  },
  {
    name: '双虫洞穿越',
    bumpers: [{ x: 300, y: 350, r: 24, kickSpeed: 275 }, { x: 600, y: 350, r: 24, kickSpeed: 275 }],
    spinners: [],
    ramps: [],
    portals: [
      { ax: 450, ay: 208, bx: 180, by: 365, r: 30, color: '#22d3ee' },
      { ax: 720, ay: 235, bx: 450, by: 410, r: 30, color: '#f472b6' }
    ],
    boosters: [{ x: 450, y: 482, w: 88, dirX: 160, vy: -460 }],
    oscillator: null
  },
  {
    name: '中央大风车',
    bumpers: [{ x: 195, y: 220, r: 25, kickSpeed: 280 }, { x: 705, y: 220, r: 25, kickSpeed: 280 }, { x: 195, y: 415, r: 25, kickSpeed: 280 }, { x: 705, y: 415, r: 25, kickSpeed: 280 }],
    spinners: [{ x: 450, y: 310, bladeLen: 82, speed: 2.35 }],
    ramps: [],
    portals: [],
    boosters: [],
    oscillator: { centerX: 450, y: 468, w: 82, h: 22, amplitude: 145, speed: 1.8 }
  },
  {
    name: 'V 字弹射峡',
    bumpers: [{ x: 450, y: 205, r: 25, kickSpeed: 295 }],
    spinners: [{ x: 210, y: 295, bladeLen: 48, speed: -2.2 }, { x: 690, y: 295, bladeLen: 48, speed: 2.2 }],
    ramps: [
      { x1: 160, y1: 368, x2: 355, y2: 458 },
      { x1: 740, y1: 368, x2: 545, y2: 458 }
    ],
    portals: [],
    boosters: [{ x: 450, y: 454, w: 86, dirX: 0, vy: -420 }],
    oscillator: null
  },
  {
    name: '四轮风暴',
    bumpers: [{ x: 450, y: 195, r: 22, kickSpeed: 285 }],
    spinners: [
      { x: 235, y: 255, bladeLen: 52, speed: 2.6 },
      { x: 665, y: 255, bladeLen: 52, speed: -2.6 },
      { x: 325, y: 405, bladeLen: 52, speed: -2.6 },
      { x: 575, y: 405, bladeLen: 52, speed: 2.6 }
    ],
    ramps: [],
    portals: [],
    boosters: [],
    oscillator: null
  },
  {
    name: '倒金字塔',
    bumpers: [
      { x: 185, y: 205, r: 24, kickSpeed: 275 },
      { x: 360, y: 205, r: 24, kickSpeed: 275 },
      { x: 540, y: 205, r: 24, kickSpeed: 275 },
      { x: 715, y: 205, r: 24, kickSpeed: 275 },
      { x: 275, y: 315, r: 24, kickSpeed: 285 },
      { x: 450, y: 315, r: 24, kickSpeed: 285 },
      { x: 625, y: 315, r: 24, kickSpeed: 285 },
      { x: 450, y: 425, r: 26, kickSpeed: 300 }
    ],
    spinners: [],
    ramps: [],
    portals: [],
    boosters: [],
    oscillator: { centerX: 450, y: 482, w: 92, h: 22, amplitude: 165, speed: 1.9 }
  },
  {
    name: '双翼斜跳板',
    bumpers: [{ x: 450, y: 245, r: 26, kickSpeed: 300 }],
    spinners: [{ x: 450, y: 392, bladeLen: 50, speed: -2.1 }],
    ramps: [
      { x1: 160, y1: 220, x2: 340, y2: 292 },
      { x1: 740, y1: 220, x2: 560, y2: 292 }
    ],
    portals: [],
    boosters: [
      { x: 245, y: 438, w: 82, dirX: 250, vy: -390 },
      { x: 655, y: 438, w: 82, dirX: -250, vy: -390 }
    ],
    oscillator: null
  },
  {
    name: '交叉 X 通道',
    bumpers: [{ x: 450, y: 200, r: 23, kickSpeed: 290 }, { x: 450, y: 432, r: 25, kickSpeed: 295 }],
    spinners: [{ x: 220, y: 318, bladeLen: 44, speed: 2.1 }, { x: 680, y: 318, bladeLen: 44, speed: -2.1 }],
    ramps: [
      { x1: 185, y1: 215, x2: 365, y2: 295 },
      { x1: 715, y1: 215, x2: 535, y2: 295 },
      { x1: 365, y1: 350, x2: 185, y2: 430 },
      { x1: 535, y1: 350, x2: 715, y2: 430 }
    ],
    portals: [],
    boosters: [],
    oscillator: null
  },
  {
    name: '星门弹跳场',
    bumpers: [{ x: 245, y: 225, r: 24, kickSpeed: 280 }, { x: 655, y: 225, r: 24, kickSpeed: 280 }],
    spinners: [],
    ramps: [],
    portals: [{ ax: 450, ay: 300, bx: 720, by: 200, r: 32, color: '#fbbf24' }],
    boosters: [
      { x: 250, y: 455, w: 96, dirX: 220, vy: -500 },
      { x: 650, y: 455, w: 96, dirX: -220, vy: -500 }
    ],
    oscillator: { centerX: 450, y: 448, w: 80, h: 22, amplitude: 120, speed: 1.9 }
  },
  {
    name: '三层梯田坡',
    bumpers: [{ x: 690, y: 235, r: 22, kickSpeed: 270 }, { x: 210, y: 365, r: 22, kickSpeed: 270 }],
    spinners: [{ x: 660, y: 425, bladeLen: 44, speed: -2.4 }],
    ramps: [
      { x1: 175, y1: 195, x2: 415, y2: 272 },
      { x1: 725, y1: 282, x2: 485, y2: 360 },
      { x1: 295, y1: 392, x2: 535, y2: 468 }
    ],
    portals: [],
    boosters: [],
    oscillator: null
  },
  {
    name: '高低双风车',
    bumpers: [{ x: 210, y: 395, r: 24, kickSpeed: 285 }, { x: 690, y: 215, r: 24, kickSpeed: 285 }],
    spinners: [
      { x: 335, y: 245, bladeLen: 66, speed: 2.35 },
      { x: 565, y: 395, bladeLen: 66, speed: -2.35 }
    ],
    ramps: [],
    portals: [{ ax: 715, ay: 395, bx: 185, by: 215, r: 27, color: '#34d399' }],
    boosters: [],
    oscillator: null
  },
  {
    name: '极速宽挡板',
    bumpers: [{ x: 250, y: 210, r: 25, kickSpeed: 285 }, { x: 650, y: 210, r: 25, kickSpeed: 285 }],
    spinners: [],
    ramps: [
      { x1: 115, y1: 295, x2: 335, y2: 365 },
      { x1: 785, y1: 295, x2: 565, y2: 365 }
    ],
    portals: [],
    boosters: [{ x: 450, y: 482, w: 94, dirX: 0, vy: -510 }],
    oscillator: { centerX: 450, y: 340, w: 136, h: 24, amplitude: 175, speed: 2.25 }
  },
  {
    name: '梅花蹦跳阵',
    bumpers: [
      { x: 450, y: 205, r: 25, kickSpeed: 295 },
      { x: 255, y: 295, r: 25, kickSpeed: 285 },
      { x: 645, y: 295, r: 25, kickSpeed: 285 },
      { x: 345, y: 395, r: 24, kickSpeed: 285 },
      { x: 555, y: 395, r: 24, kickSpeed: 285 }
    ],
    spinners: [],
    ramps: [],
    portals: [],
    boosters: [
      { x: 185, y: 458, w: 86, dirX: 250, vy: -490 },
      { x: 715, y: 458, w: 86, dirX: -250, vy: -490 }
    ],
    oscillator: null
  },
  {
    name: '终极狂欢岛',
    bumpers: [{ x: 450, y: 192, r: 24, kickSpeed: 300 }],
    spinners: [{ x: 285, y: 270, bladeLen: 50, speed: -2.4 }, { x: 615, y: 270, bladeLen: 50, speed: 2.4 }],
    ramps: [
      { x1: 165, y1: 340, x2: 345, y2: 408 },
      { x1: 735, y1: 340, x2: 555, y2: 408 }
    ],
    portals: [{ ax: 450, ay: 345, bx: 190, by: 200, r: 26, color: '#a78bfa' }],
    boosters: [{ x: 450, y: 482, w: 96, dirX: 0, vy: -480 }],
    oscillator: { centerX: 450, y: 432, w: 82, h: 22, amplitude: 120, speed: 2.1 }
  }
];

class PlinkoBoard {
  constructor(slotCount = 8, layoutIndex = 0) {
    this.slotCount = Math.max(6, Math.min(15, slotCount));
    this.layoutIndex = ((layoutIndex % CONTRAPTION_LAYOUTS.length) + CONTRAPTION_LAYOUTS.length) % CONTRAPTION_LAYOUTS.length;
    this.layoutName = CONTRAPTION_LAYOUTS[this.layoutIndex].name;
    this.pegs = [];
    this.bumpers = [];
    this.spinners = [];
    this.ramps = [];
    this.portals = [];
    this.boosters = [];
    this.oscillator = null;
    this.dividers = [];
    this.balls = [];
    this.slotWidth = 0;
    this.ballRadius = BOARD.ballRadius;
    this.simTime = 0;
    this.rng = Math.random;
    this.buildGeometry(this.slotCount, this.layoutIndex);
  }

  buildGeometry(slotCount, layoutIndex = this.layoutIndex) {
    this.slotCount = Math.max(6, Math.min(15, slotCount));
    this.layoutIndex = ((layoutIndex % CONTRAPTION_LAYOUTS.length) + CONTRAPTION_LAYOUTS.length) % CONTRAPTION_LAYOUTS.length;
    const layout = CONTRAPTION_LAYOUTS[this.layoutIndex];
    this.layoutName = layout.name;
    const innerWidth = BOARD.width - BOARD.padLeft - BOARD.padRight;
    this.slotWidth = innerWidth / this.slotCount;
    // Scale ball radius down slightly for 12-15 narrow slots so marbles never wedge
    this.ballRadius = this.slotCount >= 12 ? 12.2 : this.slotCount >= 10 ? 13.0 : BOARD.ballRadius;

    // 1. Elastic Mushroom Bumpers from active layout
    this.bumpers = layout.bumpers.map((b, i) => ({
      id: `b-${i}`,
      x: b.x,
      y: b.y,
      r: b.r,
      flash: 0,
      squash: 0,
      kickSpeed: b.kickSpeed
    }));

    // 2. Spinning 4-blade brass pinwheels from active layout
    this.spinners = layout.spinners.map((s, i) => ({
      id: `sp-${i}`,
      x: s.x,
      y: s.y,
      bladeLen: s.bladeLen,
      bladeR: 6.5,
      angle: 0.3 + i * 0.5,
      speed: s.speed,
      flash: 0
    }));

    // 3. Slanted wooden & brass ramps
    this.ramps = (layout.ramps || []).map((rm, i) => ({
      id: `rm-${i}`, x1: rm.x1, y1: rm.y1, x2: rm.x2, y2: rm.y2, r: 8, flash: 0
    }));

    // 4. Paired glowing arcane portals
    this.portals = (layout.portals || []).map((pt, i) => ({
      id: `pt-${i}`, ax: pt.ax, ay: pt.ay, bx: pt.bx, by: pt.by, r: pt.r || 28, color: pt.color || '#38bdf8', flash: 0
    }));

    // 5. Golden trampoline launch boosters
    this.boosters = (layout.boosters || []).map((bo, i) => ({
      id: `bo-${i}`, x: bo.x, y: bo.y, w: bo.w || 88, h: 16, dirX: bo.dirX || 0, vy: bo.vy || -490, flash: 0
    }));

    // 6. Oscillating lower deflector paddle from active layout (optional)
    this.oscillator = layout.oscillator
      ? {
          centerX: layout.oscillator.centerX,
          x: layout.oscillator.centerX,
          y: layout.oscillator.y,
          w: layout.oscillator.w,
          h: layout.oscillator.h,
          amplitude: layout.oscillator.amplitude,
          speed: layout.oscillator.speed,
          phase: 0,
          vx: 0,
          flash: 0
        }
      : null;

    // 4. Staggered brass pegs (skip any peg too close to a contraption so nothing ever wedges!)
    this.pegs = [];
    const rows = 9;
    const rowGap = (BOARD.pegEndY - BOARD.pegStartY) / (rows - 1);
    const colsEven = 10;
    const usableW = innerWidth - 88;
    const colGap = usableW / (colsEven - 1);
    const startX = BOARD.padLeft + 44;

    const clearsContraptions = (px, py) => {
      for (const bmp of this.bumpers) {
        if (Math.hypot(px - bmp.x, py - bmp.y) < bmp.r + BOARD.ballRadius * 2 + 22) {
          return false;
        }
      }
      for (const sp of this.spinners) {
        if (Math.hypot(px - sp.x, py - sp.y) < sp.bladeLen + BOARD.ballRadius + 16) {
          return false;
        }
      }
      if (this.oscillator) {
        const osc = this.oscillator;
        if (Math.abs(py - osc.y) < osc.h + 26 && Math.abs(px - osc.centerX) < osc.amplitude + osc.w * 0.5 + 16) {
          return false;
        }
      }
      for (const rm of this.ramps) {
        const abx = rm.x2 - rm.x1;
        const aby = rm.y2 - rm.y1;
        const t = Math.max(0, Math.min(1, ((px - rm.x1) * abx + (py - rm.y1) * aby) / (abx * abx + aby * aby)));
        if (Math.hypot(px - (rm.x1 + abx * t), py - (rm.y1 + aby * t)) < rm.r + 24) return false;
      }
      for (const pt of this.portals) {
        if (Math.hypot(px - pt.ax, py - pt.ay) < pt.r + 22) return false;
        if (Math.hypot(px - pt.bx, py - pt.by) < pt.r + 22) return false;
      }
      for (const bo of this.boosters) {
        if (Math.abs(px - bo.x) < bo.w * 0.5 + 20 && Math.abs(py - bo.y) < 30) return false;
      }
      return true;
    };

    for (let r = 0; r < rows; r++) {
      const isOffset = r % 2 === 1;
      const count = isOffset ? colsEven - 1 : colsEven;
      const offsetX = isOffset ? colGap * 0.5 : 0;
      const y = BOARD.pegStartY + r * rowGap;

      for (let c = 0; c < count; c++) {
        const x = startX + offsetX + c * colGap;
        if (r === 0 && Math.abs(x - BOARD.dropX) < 62) continue;
        if (!clearsContraptions(x, y)) continue;
        this.pegs.push({
          id: `${r}-${c}`,
          x,
          y,
          r: BOARD.pegRadius,
          flash: 0,
          squash: 0,
          isSideBumper: false
        });
      }
    }

    // Wall deflector bumpers to prevent balls riding side walls straight down
    for (let r = 1; r < rows; r += 2) {
      const y = BOARD.pegStartY + r * rowGap;
      this.pegs.push({
        id: `side-l-${r}`,
        x: BOARD.padLeft + 1,
        y,
        r: 9,
        flash: 0,
        squash: 0,
        isSideBumper: true
      });
      this.pegs.push({
        id: `side-r-${r}`,
        x: BOARD.width - BOARD.padRight - 1,
        y,
        r: 9,
        flash: 0,
        squash: 0,
        isSideBumper: true
      });
    }

    // 5. Slot dividers at the bottom (slimmer at 11-15 slots for clean ball clearance)
    this.dividers = [];
    const divHalfW = this.slotCount >= 12 ? 3.2 : this.slotCount >= 10 ? 4.0 : 5.2;
    for (let i = 1; i < this.slotCount; i++) {
      this.dividers.push({
        x: BOARD.padLeft + i * this.slotWidth,
        topY: BOARD.slotTopY,
        bottomY: BOARD.slotBottomY,
        halfW: divHalfW
      });
    }
  }

  spawnBall({ x = BOARD.dropX, colorIndex = 0, label = '' } = {}) {
    const minX = BOARD.padLeft + this.ballRadius + 16;
    const maxX = BOARD.width - BOARD.padRight - this.ballRadius - 16;
    const clampedX = Math.max(minX, Math.min(maxX, x));
    const vx = (this.rng() - 0.5) * 145;
    const ball = {
      id: `${this.balls.length}-${Math.floor(this.rng() * 1e6)}`,
      x: clampedX + (this.rng() - 0.5) * 5,
      y: BOARD.topZoneY - 12,
      vx,
      vy: 65 + this.rng() * 45,
      r: this.ballRadius,
      angle: this.rng() * Math.PI * 2,
      spin: (this.rng() - 0.5) * 5,
      colorIndex,
      label,
      combo: 0,
      trail: [],
      inSlotZone: false,
      slotIndex: -1,
      settled: false,
      settleTimer: 0,
      stuckTimer: 0,
      age: 0,
      squashX: 1,
      squashY: 1,
      isWinner: false,
      hitCooldowns: {}
    };
    this.balls.push(ball);
    return ball;
  }

  // Simple fast deterministic PRNG (Mulberry32) so pre-checked natural trajectories replay identically!
  static createRng(seed) {
    let a = seed >>> 0;
    return () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  setRngSeed(seed) {
    this.rng = PlinkoBoard.createRng(seed);
  }

  getSpawnPositions(count) {
    if (count <= 1) return [BOARD.dropX];
    const minX = BOARD.padLeft + 74;
    const maxX = BOARD.width - BOARD.padRight - 74;
    const span = maxX - minX;
    const out = [];
    for (let i = 0; i < count; i++) {
      const base = minX + (span * i) / (count - 1);
      // Small natural variation per lane while keeping balls well separated
      const jitter = (this.rng() - 0.5) * Math.min(44, span / (count * 2.2));
      out.push(Math.max(minX, Math.min(maxX, base + jitter)));
    }
    return out;
  }

  // Silently test pure-physics seeds until all N balls naturally bounce into DISTINCT slots!
  // ZERO fake forces or invisible barriers at the bottom pockets.
  findUniqueNaturalPlan(count, startOscPhase = 0) {
    const maxAttempts = 64;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const seed = (Math.floor(Math.random() * 0xffffffff) ^ (attempt * 2654435761)) >>> 0;
      const sim = new PlinkoBoard(this.slotCount, this.layoutIndex);
      sim.setRngSeed(seed);
      if (sim.oscillator) sim.oscillator.phase = startOscPhase;
      const spawns = sim.getSpawnPositions(count);
      // Reset RNG right after picking spawn lanes so live replay matches 100% bit-for-bit!
      sim.setRngSeed(seed);
      const stagger = 0.14;
      let spawned = 0;
      let t = 0;
      let ok = true;

      while (t < 11.5) {
        if (spawned < count && t >= spawned * stagger) {
          sim.spawnBall({ x: spawns[spawned], colorIndex: spawned % 3 });
          spawned++;
        }
        sim.update(1 / 60);
        t += 1 / 60;
        if (spawned === count && sim.balls.every((b) => b.settled)) break;
      }

      if (sim.balls.length !== count || !sim.balls.every((b) => b.settled)) {
        ok = false;
      } else {
        const used = new Set(sim.balls.map((b) => b.slotIndex));
        if (used.size !== count) ok = false;
      }

      if (ok) {
        return { seed, spawns, startOscPhase, stagger };
      }
    }

    // Ultra-rare fallback: use default fresh random seed with spread spawns
    const fallbackSeed = Math.floor(Math.random() * 0xffffffff) >>> 0;
    this.setRngSeed(fallbackSeed);
    return { seed: fallbackSeed, spawns: this.getSpawnPositions(count), startOscPhase, stagger: 0.14 };
  }

  clearBalls() {
    this.balls = [];
  }

  getSlotIndexAtX(x) {
    const raw = Math.floor((x - BOARD.padLeft) / this.slotWidth);
    return Math.max(0, Math.min(this.slotCount - 1, raw));
  }

  update(dt, callbacks = {}) {
    this.simTime += dt;
    const stepDt = dt / BOARD.substeps;
    const minX = BOARD.padLeft + this.ballRadius;
    const maxX = BOARD.width - BOARD.padRight - this.ballRadius;
    const floorY = BOARD.slotBottomY - this.ballRadius;

    // Decay hit visual pulses
    for (const peg of this.pegs) {
      if (peg.flash > 0) peg.flash = Math.max(0, peg.flash - dt * 4.5);
      if (peg.squash > 0) peg.squash = Math.max(0, peg.squash - dt * 7.5);
    }
    for (const bmp of this.bumpers) {
      if (bmp.flash > 0) bmp.flash = Math.max(0, bmp.flash - dt * 4.0);
      if (bmp.squash > 0) bmp.squash = Math.max(0, bmp.squash - dt * 6.5);
    }
    for (const sp of this.spinners) {
      if (sp.flash > 0) sp.flash = Math.max(0, sp.flash - dt * 4.0);
    }
    for (const rm of this.ramps) {
      if (rm.flash > 0) rm.flash = Math.max(0, rm.flash - dt * 4.5);
    }
    for (const pt of this.portals) {
      if (pt.flash > 0) pt.flash = Math.max(0, pt.flash - dt * 3.5);
    }
    for (const bo of this.boosters) {
      if (bo.flash > 0) bo.flash = Math.max(0, bo.flash - dt * 4.2);
    }
    if (this.oscillator && this.oscillator.flash > 0) {
      this.oscillator.flash = Math.max(0, this.oscillator.flash - dt * 4.5);
    }

    for (const b of this.balls) {
      if (b.settled) continue;
      b.age += dt;
      b.squashX += (1 - b.squashX) * Math.min(1, dt * 16);
      b.squashY += (1 - b.squashY) * Math.min(1, dt * 16);
      b.trail.push({ x: b.x, y: b.y });
      if (b.trail.length > 15) b.trail.shift();
      for (const k of Object.keys(b.hitCooldowns)) {
        b.hitCooldowns[k] -= dt;
        if (b.hitCooldowns[k] <= 0) delete b.hitCooldowns[k];
      }
    }

    for (let s = 0; s < BOARD.substeps; s++) {
      // Advance spinning pinwheels
      for (const sp of this.spinners) {
        sp.angle += sp.speed * stepDt;
      }

      // Advance oscillating center deflector
      if (this.oscillator) {
        const osc = this.oscillator;
        const prevX = osc.x;
        osc.phase += osc.speed * stepDt;
        osc.x = osc.centerX + Math.sin(osc.phase) * osc.amplitude;
        osc.vx = (osc.x - prevX) / stepDt;
      }

      // Ball-vs-ball collisions
      for (let i = 0; i < this.balls.length; i++) {
        const a = this.balls[i];
        if (a.settled) continue;
        for (let j = i + 1; j < this.balls.length; j++) {
          const b = this.balls[j];
          if (b.settled) continue;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const distSq = dx * dx + dy * dy;
          const minDist = a.r + b.r;
          if (distSq > 0.0001 && distSq < minDist * minDist) {
            const dist = Math.sqrt(distSq);
            const nx = dx / dist;
            const ny = dy / dist;
            const overlap = (minDist - dist) * 0.5;
            a.x -= nx * overlap;
            a.y -= ny * overlap;
            b.x += nx * overlap;
            b.y += ny * overlap;

            const rvx = b.vx - a.vx;
            const rvy = b.vy - a.vy;
            const vn = rvx * nx + rvy * ny;
            if (vn < 0) {
              const imp = -(1 + BOARD.restitutionBall) * vn * 0.5;
              a.vx -= imp * nx;
              a.vy -= imp * ny;
              b.vx += imp * nx;
              b.vy += imp * ny;
            }
          }
        }
      }

      for (const b of this.balls) {
        if (b.settled) continue;

        b.vy += BOARD.gravity * stepDt;
        b.vx *= Math.pow(BOARD.airDrag, stepDt * 60);
        b.vy *= Math.pow(BOARD.airDrag, stepDt * 60);
        b.x += b.vx * stepDt;
        b.y += b.vy * stepDt;
        b.angle += b.spin * stepDt;

        // Side walls
        if (b.x < minX) {
          b.x = minX;
          const speed = Math.abs(b.vx);
          b.vx = Math.abs(b.vx) * BOARD.restitutionWall;
          if (speed > 80 && s === 0) {
            b.squashX = 0.82; b.squashY = 1.18;
            callbacks.onWallHit?.(b, Math.min(1, speed / 420));
          }
        } else if (b.x > maxX) {
          b.x = maxX;
          const speed = Math.abs(b.vx);
          b.vx = -Math.abs(b.vx) * BOARD.restitutionWall;
          if (speed > 80 && s === 0) {
            b.squashX = 0.82; b.squashY = 1.18;
            callbacks.onWallHit?.(b, Math.min(1, speed / 420));
          }
        }

        // Elastic Mushroom Bumpers
        for (const bmp of this.bumpers) {
          const dx = b.x - bmp.x;
          const dy = b.y - bmp.y;
          const minDist = b.r + bmp.r;
          const distSq = dx * dx + dy * dy;
          if (distSq < minDist * minDist && distSq > 0.0001) {
            const dist = Math.sqrt(distSq);
            const nx = dx / dist;
            const ny = dy / dist;
            b.x += nx * (minDist - dist);
            b.y += ny * (minDist - dist);

            const vn = b.vx * nx + b.vy * ny;
            if (vn < 0) {
              b.vx -= (1 + BOARD.restitutionBumper) * vn * nx;
              b.vy -= (1 + BOARD.restitutionBumper) * vn * ny;
              // Add lively radial bumper kick & random horizontal twist on top splitter
              b.vx += nx * bmp.kickSpeed;
              b.vy += ny * bmp.kickSpeed * 0.5;
              if (Math.abs(nx) < 0.25 && ny < -0.7) {
                b.vx += (this.rng() < 0.5 ? -1 : 1) * (150 + this.rng() * 140);
              }
              b.spin = Math.max(-18, Math.min(18, b.vx * 0.05));
              if (!b.hitCooldowns[bmp.id]) {
                b.hitCooldowns[bmp.id] = 0.09;
                bmp.flash = 1.0;
                bmp.squash = 1.0;
                b.combo += 1;
                b.squashX = 1.28; b.squashY = 0.76;
                callbacks.onBumperHit?.(b, bmp);
              }
            }
          }
        }

        // Spinning 4-blade pinwheels (capsule collision for each blade)
        for (const sp of this.spinners) {
          const hubDx = b.x - sp.x;
          const hubDy = b.y - sp.y;
          if (hubDx * hubDx + hubDy * hubDy > Math.pow(sp.bladeLen + b.r + sp.bladeR + 4, 2)) {
            continue;
          }
          for (let k = 0; k < 2; k++) {
            const a = sp.angle + k * Math.PI * 0.5;
            const cos = Math.cos(a);
            const sin = Math.sin(a);
            const ax = sp.x - cos * sp.bladeLen;
            const ay = sp.y - sin * sp.bladeLen;
            const bx2 = sp.x + cos * sp.bladeLen;
            const by2 = sp.y + sin * sp.bladeLen;

            // Closest point on blade segment to ball
            const abx = bx2 - ax;
            const aby = by2 - ay;
            const t = Math.max(0, Math.min(1, ((b.x - ax) * abx + (b.y - ay) * aby) / (abx * abx + aby * aby)));
            const cx = ax + abx * t;
            const cy = ay + aby * t;
            const dx = b.x - cx;
            const dy = b.y - cy;
            const minDist = b.r + sp.bladeR;
            const distSq = dx * dx + dy * dy;

            if (distSq < minDist * minDist && distSq > 0.0001) {
              const dist = Math.sqrt(distSq);
              const nx = dx / dist;
              const ny = dy / dist;
              b.x += nx * (minDist - dist);
              b.y += ny * (minDist - dist);

              // Blade surface velocity from rotation: v = omega x r
              const rx = cx - sp.x;
              const ry = cy - sp.y;
              const svx = -sp.speed * ry * 1.45;
              const svy = sp.speed * rx * 1.45;

              const rvx = b.vx - svx;
              const rvy = b.vy - svy;
              const vn = rvx * nx + rvy * ny;
              if (vn < 0) {
                b.vx -= (1 + 0.72) * vn * nx;
                b.vy -= (1 + 0.72) * vn * ny;
                // Extra paddle flick impulse
                b.vx += svx * 0.35 + (this.rng() - 0.5) * 45;
                b.vy += svy * 0.25;
                b.spin = Math.max(-16, Math.min(16, sp.speed * 5.2));
                if (!b.hitCooldowns[sp.id]) {
                  b.hitCooldowns[sp.id] = 0.08;
                  sp.flash = 1.0;
                  b.combo += 1;
                  b.squashX = 1.2; b.squashY = 0.82;
                  callbacks.onSpinnerHit?.(b, sp);
                }
              }
            }
          }
        }

        // Oscillating lower deflector paddle (rounded box)
        if (this.oscillator) {
          const osc = this.oscillator;
          const halfW = osc.w * 0.5;
          const halfH = osc.h * 0.5;
          const closestX = Math.max(osc.x - halfW, Math.min(osc.x + halfW, b.x));
          const closestY = Math.max(osc.y - halfH, Math.min(osc.y + halfH, b.y));
          const dx = b.x - closestX;
          const dy = b.y - closestY;
          const distSq = dx * dx + dy * dy;
          if (distSq < b.r * b.r && distSq > 0.0001) {
            const dist = Math.sqrt(distSq);
            const nx = dx / dist;
            const ny = dy / dist;
            b.x += nx * (b.r - dist);
            b.y += ny * (b.r - dist);
            const rvx = b.vx - osc.vx * 0.8;
            const rvy = b.vy;
            const vn = rvx * nx + rvy * ny;
            if (vn < 0) {
              b.vx -= (1 + 0.78) * vn * nx;
              b.vy -= (1 + 0.78) * vn * ny;
              b.vx += osc.vx * 0.45 + (this.rng() - 0.5) * 65;
              if (!b.hitCooldowns['osc']) {
                b.hitCooldowns['osc'] = 0.08;
                osc.flash = 1.0;
                b.combo += 1;
                callbacks.onBumperHit?.(b, osc);
              }
            }
          }
        }

        // Slanted wooden & brass ramps
        for (const rm of this.ramps) {
          const abx = rm.x2 - rm.x1;
          const aby = rm.y2 - rm.y1;
          const lenSq = abx * abx + aby * aby;
          const t = Math.max(0, Math.min(1, ((b.x - rm.x1) * abx + (b.y - rm.y1) * aby) / lenSq));
          const cx = rm.x1 + abx * t;
          const cy = rm.y1 + aby * t;
          const dx = b.x - cx;
          const dy = b.y - cy;
          const minDist = b.r + rm.r;
          const distSq = dx * dx + dy * dy;
          if (distSq < minDist * minDist && distSq > 0.0001) {
            const dist = Math.sqrt(distSq);
            const nx = dx / dist;
            const ny = dy / dist;
            b.x += nx * (minDist - dist);
            b.y += ny * (minDist - dist);
            const vn = b.vx * nx + b.vy * ny;
            if (vn < 0) {
              b.vx -= (1 + 0.42) * vn * nx;
              b.vy -= (1 + 0.42) * vn * ny;
              // Gentle downhill slide boost so balls visibly zip along the ramp!
              const len = Math.sqrt(lenSq) || 1;
              const tx = abx / len;
              const ty = aby / len;
              const downSign = ty >= 0 ? 1 : -1;
              b.vx += tx * downSign * 440 * stepDt;
              b.vy += ty * downSign * 240 * stepDt;
              if (!b.hitCooldowns[rm.id]) {
                b.hitCooldowns[rm.id] = 0.09;
                rm.flash = 0.85;
                b.combo += 1;
                callbacks.onWallHit?.(b, 0.48);
              }
            }
          }
        }

        // Paired glowing arcane portals (warp from entry A to exit B!)
        for (const pt of this.portals) {
          if (b.hitCooldowns[pt.id]) continue;
          const dA = Math.hypot(b.x - pt.ax, b.y - pt.ay);
          if (dA < pt.r + b.r * 0.45) {
            b.hitCooldowns[pt.id] = 0.85;
            pt.flash = 1.0;
            b.x = pt.bx;
            b.y = pt.by;
            b.trail = [];
            b.vx = (this.rng() - 0.5) * 240;
            b.vy = Math.max(120, Math.abs(b.vy) * 0.85);
            b.combo += 1;
            callbacks.onPortalWarp?.(b, pt);
          }
        }

        // Golden trampoline launch boosters
        for (const bo of this.boosters) {
          const halfW = bo.w * 0.5;
          const halfH = bo.h * 0.5;
          if (
            Math.abs(b.x - bo.x) < halfW + b.r * 0.6 &&
            b.y + b.r > bo.y - halfH &&
            b.y - b.r < bo.y + halfH
          ) {
            if (!b.hitCooldowns[bo.id]) {
              // Each ball only springs off a given booster once every 1.6s so it never loops!
              b.hitCooldowns[bo.id] = 1.6;
              bo.flash = 1.0;
              b.y = bo.y - halfH - b.r - 1;
              b.vy = bo.vy;
              b.vx = bo.dirX + (this.rng() - 0.5) * 180;
              b.squashX = 0.78; b.squashY = 1.28;
              b.combo += 1;
              callbacks.onBoosterHit?.(b, bo);
            }
          }
        }

        // Standard brass peg collisions
        for (const peg of this.pegs) {
          const dx = b.x - peg.x;
          const dy = b.y - peg.y;
          const minDist = b.r + peg.r;
          const distSq = dx * dx + dy * dy;
          if (distSq < minDist * minDist && distSq > 0.0001) {
            const dist = Math.sqrt(distSq);
            const nx = dx / dist;
            const ny = dy / dist;
            b.x += nx * (minDist - dist);
            b.y += ny * (minDist - dist);

            const vn = b.vx * nx + b.vy * ny;
            if (vn < 0) {
              const e = peg.isSideBumper ? 0.78 : BOARD.restitutionPeg;
              b.vx -= (1 + e) * vn * nx;
              b.vy -= (1 + e) * vn * ny;

              if (!peg.isSideBumper) {
                b.vx += (this.rng() - 0.5) * 52;
                if (Math.abs(nx) < 0.16 && ny < -0.78) {
                  b.vx += (this.rng() < 0.5 ? -1 : 1) * 92;
                }
              } else {
                b.vx += peg.x < BOARD.width * 0.5 ? 78 : -78;
              }

              b.spin = Math.max(-14, Math.min(14, b.vx * 0.045));
              const impact = Math.min(1, Math.abs(vn) / 460);
              if (impact > 0.12) {
                peg.flash = Math.max(peg.flash, 0.55 + impact * 0.45);
                peg.squash = Math.max(peg.squash, 0.5 + impact * 0.5);
                b.combo += 1;
                b.squashX = 1.18; b.squashY = 0.84;
                callbacks.onPegHit?.(b, peg, impact);
              }
            }
          }
        }

        // Clamp max speed so bumper chains feel lively but controlled
        const spd = Math.hypot(b.vx, b.vy);
        if (spd > BOARD.maxSpeed) {
          const scale = BOARD.maxSpeed / spd;
          b.vx *= scale;
          b.vy *= scale;
        }
        // Soft gravity nudge if a ball has been pinballing > 6.5s so every round finishes briskly
        if (b.age > 6.5 && b.y < BOARD.slotTopY && b.vy < 140) {
          b.vy += 420 * stepDt;
        }

        // Bottom divider caps & vertical divider walls
        for (const div of this.dividers) {
          const capDx = b.x - div.x;
          const capDy = b.y - div.topY;
          const capR = div.halfW + 1;
          const capMin = b.r + capR;
          if (b.y < div.topY + 4 && capDx * capDx + capDy * capDy < capMin * capMin) {
            const dist = Math.sqrt(capDx * capDx + capDy * capDy) || 0.001;
            const nx = capDx / dist;
            const ny = capDy / dist;
            b.x += nx * (capMin - dist);
            b.y += ny * (capMin - dist);
            const vn = b.vx * nx + b.vy * ny;
            if (vn < 0) {
              b.vx -= (1 + 0.58) * vn * nx;
              b.vy -= (1 + 0.58) * vn * ny;
              if (Math.abs(nx) < 0.2) {
                b.vx += (this.rng() < 0.5 ? -1 : 1) * 58;
              }
              callbacks.onWallHit?.(b, 0.45);
            }
          } else if (b.y >= div.topY && b.y <= div.bottomY) {
            const distX = b.x - div.x;
            const minXDiv = b.r + div.halfW;
            if (Math.abs(distX) < minXDiv) {
              const push = distX >= 0 ? 1 : -1;
              b.x = div.x + push * minXDiv;
              if (b.vx * push < 0) {
                b.vx = -b.vx * 0.48;
                callbacks.onWallHit?.(b, 0.3);
              }
            }
          }
        }

        // Slot zone trigger (pure natural physics — zero fake bouncing!)
        if (!b.inSlotZone && b.y >= BOARD.slotTopY - 24) {
          b.inSlotZone = true;
          b.slotIndex = this.getSlotIndexAtX(b.x);
          callbacks.onSlotZoneEnter?.(b);
        }

        // Floor collision inside slot
        if (b.y > floorY) {
          b.y = floorY;
          const speed = Math.abs(b.vy);
          if (speed > 70) {
            b.vy = -b.vy * 0.34;
            b.vx *= 0.78;
            b.squashX = 1.2; b.squashY = 0.8;
            callbacks.onWallHit?.(b, Math.min(0.8, speed / 380));
          } else {
            b.vy = 0;
            b.vx *= 0.82;
          }
        }
      }
    }

    // Check anti-stuck & slot settle state
    for (const b of this.balls) {
      if (b.settled) continue;
      const speed = Math.hypot(b.vx, b.vy);
      if (b.y < BOARD.slotTopY && (speed < 58 || (b.vy < 18 && b.age > 3.5))) {
        b.stuckTimer += dt;
        if (b.stuckTimer > 0.22) {
          // Push inward away from nearest wall so corner pockets can never trap a ball
          let dir = this.rng() < 0.5 ? -1 : 1;
          if (b.x < BOARD.padLeft + 75) dir = 1;
          else if (b.x > BOARD.width - BOARD.padRight - 75) dir = -1;
          b.vx = dir * 185;
          b.vy = Math.max(b.vy, 145);
          b.stuckTimer = 0;
        }
      } else {
        b.stuckTimer = 0;
      }

      if (b.y >= BOARD.slotBottomY - b.r - 12 && speed < 64) {
        b.settleTimer += dt;
        if (b.settleTimer > 0.26) {
          b.settled = true;
          b.vx = 0;
          b.vy = 0;
          b.slotIndex = this.getSlotIndexAtX(b.x);
          callbacks.onBallSettled?.(b);
        }
      } else {
        b.settleTimer = 0;
      }
    }
  }
}

window.PlinkoBoard = PlinkoBoard;
window.PLINKO_BOARD_CONFIG = BOARD;
window.CONTRAPTION_LAYOUTS = CONTRAPTION_LAYOUTS;
