import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import {
  createBarrelWoodTextures,
  createIronHoopTexture,
  createDeckWoodTexture,
  createStripedShirtTexture,
  createHatBadgeTexture,
  createSkyGradientTexture,
  createSlotBadgeTexture,
} from "./textures.js";

// 桶高与曲线半径函数（确保插口、铁箍严丝合缝贴合木桶）
const BARREL_HEIGHT = 2.65;
function barrelRadiusAtY(y) {
  const t = Math.max(0, Math.min(1, y / BARREL_HEIGHT));
  return 1.04 + Math.sin(t * Math.PI) * 0.34;
}
function barrelSlopeAtY(y) {
  const eps = 0.01;
  const r1 = barrelRadiusAtY(y - eps);
  const r2 = barrelRadiusAtY(y + eps);
  return (r2 - r1) / (2 * eps);
}

// 玩具短剑配色板（高饱和糖果/航海色，投影清晰）
export const SWORD_PALETTE = [
  "#e63946", // 红宝石
  "#f4a261", // 琥珀橙
  "#f9c74f", // 阳光黄
  "#43aa8b", // 翠海绿
  "#2a9d8f", // 孔雀青
  "#277da1", // 深海蓝
  "#4895ef", // 天空蓝
  "#7b2cbf", // 神秘紫
  "#f15bb5", // 珊瑚粉
  "#90be6d", // 嫩草绿
  "#ff6b6b", // 西瓜红
  "#577590", // 钢蓝
];

export class PirateBarrelScene {
  constructor(container, callbacks = {}) {
    this.container = container;
    this.cb = callbacks;

    this.scene = new THREE.Scene();
    this.scene.background = createSkyGradientTexture();
    this.scene.fog = new THREE.FogExp2("#d9edf8", 0.028);

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;

    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 100);
    this.defaultCamPos = new THREE.Vector3(0, 3.8, 7.6);
    this.defaultTarget = new THREE.Vector3(0, 1.48, 0);
    this.camera.position.copy(this.defaultCamPos);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.copy(this.defaultTarget);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.enablePan = false;
    this.controls.minDistance = 4.6;
    this.controls.maxDistance = 12.0;
    this.controls.minPolarAngle = 0.35;
    this.controls.maxPolarAngle = Math.PI * 0.49;
    this.controls.autoRotate = false;
    this.controls.autoRotateSpeed = 0.55;
    this.controls.update();

    this.clock = new THREE.Clock();
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2(-99, -99);
    this.pointerClient = { x: 0, y: 0 };

    // 状态
    this.holeCount = 16;
    this.slots = []; // { index, mesh, hitMesh, ringMesh, occupied, sword, studentName, dir, anchorPos }
    this.swordHitMeshes = [];
    this.hoveredSlot = null;
    this.hoveredSword = null;
    this.showSwordTooltip = true;
    this.interactionLocked = false;
    this.isPopped = false;
    this.autoRotateEnabled = false;

    // 动画状态
    this.shakeTime = 0;
    this.shakePower = 0;
    this.piratePosY = 0;
    this.pirateVelY = 0;
    this.pirateBaseY = 2.02; // 藏在桶口露出帽子和眼睛
    this.pirateTargetPopY = 3.72;
    this.pirateSpin = 0;
    this.cameraTween = null;
    this.particles = [];
    this.activeSwordAnims = [];
    this.clouds = [];

    // 绑定场景对象
    this.rootGroup = new THREE.Group();
    this.scene.add(this.rootGroup);
    this.barrelGroup = new THREE.Group();
    this.rootGroup.add(this.barrelGroup);
    this.slotsGroup = new THREE.Group();
    this.barrelGroup.add(this.slotsGroup);
    this.swordsGroup = new THREE.Group();
    this.barrelGroup.add(this.swordsGroup);

    this.setupLights();
    this.setupEnvironment();
    this.setupBarrel();
    this.setupPirate();
    this.rebuildSlots(this.holeCount);

    // 监听事件
    this.bindEvents();
    this.animate = this.animate.bind(this);
    this.rafId = requestAnimationFrame(this.animate);
  }

  setupLights() {
    const hemi = new THREE.HemisphereLight("#e8f6ff", "#a97748", 0.95);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight("#fff6df", 2.0);
    sun.position.set(5.5, 9.5, 6.2);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 26;
    const d = 5.5;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight("#7ec8f2", 0.72);
    rim.position.set(-5.5, 4.5, -5.0);
    this.scene.add(rim);

    const bounce = new THREE.PointLight("#ffd699", 0.55, 14);
    bounce.position.set(0, 1.2, 4.5);
    this.scene.add(bounce);
  }

  setupEnvironment() {
    // 温暖阳光甲板圆形舞台
    const deckTex = createDeckWoodTexture();
    const deckGeo = new THREE.CylinderGeometry(8.5, 8.8, 0.5, 64);
    const deckMat = new THREE.MeshStandardMaterial({
      map: deckTex,
      roughness: 0.72,
      metalness: 0.05,
    });
    const deck = new THREE.Mesh(deckGeo, deckMat);
    deck.position.y = -0.25;
    deck.receiveShadow = true;
    this.scene.add(deck);

    // 桶底金色罗盘地毯环
    const ringGeo = new THREE.RingGeometry(1.42, 1.88, 64);
    const ringMat = new THREE.MeshStandardMaterial({
      color: "#f5b935",
      roughness: 0.48,
      metalness: 0.35,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.006;
    ring.receiveShadow = true;
    this.scene.add(ring);

    // 内圈红绒布垫
    const matGeo = new THREE.CylinderGeometry(1.44, 1.44, 0.015, 48);
    const matMat = new THREE.MeshStandardMaterial({
      color: "#b02635",
      roughness: 0.9,
      metalness: 0.0,
    });
    const felt = new THREE.Mesh(matGeo, matMat);
    felt.position.y = 0.004;
    felt.receiveShadow = true;
    this.scene.add(felt);

    // 远景大海圆盘
    const seaGeo = new THREE.RingGeometry(8.6, 56, 48);
    const seaMat = new THREE.MeshStandardMaterial({
      color: "#2b9cd8",
      roughness: 0.25,
      metalness: 0.15,
      transparent: true,
      opacity: 0.92,
    });
    const sea = new THREE.Mesh(seaGeo, seaMat);
    sea.rotation.x = -Math.PI / 2;
    sea.position.y = -0.65;
    this.scene.add(sea);

    // 几朵轻柔漂浮的卡通白云
    const cloudMat = new THREE.MeshStandardMaterial({
      color: "#ffffff",
      roughness: 0.95,
      metalness: 0,
    });
    const cloudSpecs = [
      { x: -11, y: 7.2, z: -13, s: 1.2 },
      { x: 9.5, y: 8.5, z: -16, s: 1.45 },
      { x: 1.5, y: 9.2, z: -20, s: 1.1 },
      { x: -16, y: 6.8, z: -5, s: 0.95 },
    ];
    cloudSpecs.forEach((sp) => {
      const g = new THREE.Group();
      const puffs = [
        [0, 0, 0, 1.1],
        [-0.95, -0.18, 0.1, 0.78],
        [1.0, -0.2, -0.05, 0.85],
        [0.35, 0.45, -0.1, 0.72],
      ];
      puffs.forEach(([px, py, pz, pr]) => {
        const m = new THREE.Mesh(new THREE.SphereGeometry(pr, 16, 12), cloudMat);
        m.position.set(px, py, pz);
        m.scale.y = 0.72;
        g.add(m);
      });
      g.position.set(sp.x, sp.y, sp.z);
      g.scale.setScalar(sp.s);
      g.userData = { baseX: sp.x, speed: 0.12 + Math.random() * 0.12, phase: Math.random() * Math.PI * 2 };
      this.scene.add(g);
      this.clouds.push(g);
    });

    // 装饰：旁边堆几枚闪亮的玩具金币增加海盗氛围
    const coinGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.045, 20);
    const coinMat = new THREE.MeshStandardMaterial({
      color: "#ffd147",
      metalness: 0.72,
      roughness: 0.25,
    });
    const coinPositions = [
      [1.92, 0.024, 0.72, 0],
      [2.12, 0.024, 0.56, 0],
      [2.02, 0.069, 0.65, 0.1],
      [-1.95, 0.024, 0.85, 0],
      [-1.78, 0.024, 1.04, 0],
      [-2.14, 0.024, -0.45, 0],
    ];
    coinPositions.forEach(([cx, cy, cz, rz]) => {
      const coin = new THREE.Mesh(coinGeo, coinMat);
      coin.position.set(cx, cy, cz);
      coin.rotation.z = rz;
      coin.castShadow = true;
      coin.receiveShadow = true;
      this.scene.add(coin);
    });
  }

  setupBarrel() {
    const { map, bumpMap } = createBarrelWoodTextures();
    const woodMat = new THREE.MeshStandardMaterial({
      map,
      bumpMap,
      bumpScale: 0.045,
      roughness: 0.62,
      metalness: 0.04,
    });

    // 桶身外壁 Lathe
    const pts = [];
    const segs = 28;
    for (let i = 0; i <= segs; i++) {
      const y = (i / segs) * BARREL_HEIGHT;
      pts.push(new THREE.Vector2(barrelRadiusAtY(y), y));
    }
    const bodyGeo = new THREE.LatheGeometry(pts, 48);
    const bodyMesh = new THREE.Mesh(bodyGeo, woodMat);
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    this.barrelGroup.add(bodyMesh);

    // 桶内壁（深色空腔）
    const innerGeo = new THREE.CylinderGeometry(0.96, 0.94, 0.85, 36, 1, true);
    const innerMat = new THREE.MeshStandardMaterial({
      color: "#221208",
      roughness: 0.95,
      side: THREE.BackSide,
    });
    const inner = new THREE.Mesh(innerGeo, innerMat);
    inner.position.y = BARREL_HEIGHT - 0.42;
    this.barrelGroup.add(inner);

    // 桶顶深色底面
    const wellGeo = new THREE.CircleGeometry(0.95, 36);
    const wellMat = new THREE.MeshStandardMaterial({ color: "#150a04", roughness: 1 });
    const well = new THREE.Mesh(wellGeo, wellMat);
    well.rotation.x = -Math.PI / 2;
    well.position.y = BARREL_HEIGHT - 0.82;
    this.barrelGroup.add(well);

    // 桶顶厚实圆木边缘环
    const rimGeo = new THREE.TorusGeometry(1.01, 0.085, 16, 48);
    const rimMat = new THREE.MeshStandardMaterial({
      color: "#8f5125",
      roughness: 0.52,
      metalness: 0.05,
    });
    const topRim = new THREE.Mesh(rimGeo, rimMat);
    topRim.rotation.x = Math.PI / 2;
    topRim.position.y = BARREL_HEIGHT - 0.01;
    topRim.castShadow = true;
    topRim.receiveShadow = true;
    this.barrelGroup.add(topRim);

    // 桶底闭合
    const baseGeo = new THREE.CylinderGeometry(1.05, 1.02, 0.08, 40);
    const baseMesh = new THREE.Mesh(baseGeo, rimMat);
    baseMesh.position.y = 0.04;
    baseMesh.receiveShadow = true;
    this.barrelGroup.add(baseMesh);

    // 上下三道铆钉铁箍
    const hoopTex = createIronHoopTexture();
    const hoopMat = new THREE.MeshStandardMaterial({
      map: hoopTex,
      roughness: 0.36,
      metalness: 0.72,
    });
    const hoopHeights = [0.36, 1.38, 2.34];
    hoopHeights.forEach((hy, idx) => {
      const r = barrelRadiusAtY(hy) + 0.025;
      const h = idx === 1 ? 0.14 : 0.18;
      const geo = new THREE.CylinderGeometry(
        barrelRadiusAtY(hy + h * 0.5) + 0.026,
        barrelRadiusAtY(hy - h * 0.5) + 0.026,
        h,
        48,
        1,
        true
      );
      const hoop = new THREE.Mesh(geo, hoopMat);
      hoop.position.y = hy;
      hoop.material.side = THREE.DoubleSide;
      hoop.castShadow = true;
      hoop.receiveShadow = true;
      this.barrelGroup.add(hoop);

      // 铁箍轻微立体倒角环
      const bandTop = new THREE.Mesh(new THREE.TorusGeometry(r, 0.018, 8, 48), hoopMat);
      bandTop.rotation.x = Math.PI / 2;
      bandTop.position.y = hy + h * 0.48;
      this.barrelGroup.add(bandTop);
      const bandBot = new THREE.Mesh(new THREE.TorusGeometry(r, 0.018, 8, 48), hoopMat);
      bandBot.rotation.x = Math.PI / 2;
      bandBot.position.y = hy - h * 0.48;
      this.barrelGroup.add(bandBot);
    });
  }

  // 构建 3D 螺旋金属弹簧 + 可爱海盗船长玩偶
  setupPirate() {
    // 弹簧组件
    class HelixCurve extends THREE.Curve {
      constructor() { super(); }
      getPoint(t) {
        const turns = 6;
        const angle = t * turns * Math.PI * 2;
        const radius = 0.24;
        return new THREE.Vector3(Math.cos(angle) * radius, t, Math.sin(angle) * radius);
      }
    }
    const springGeo = new THREE.TubeGeometry(new HelixCurve(), 96, 0.032, 10, false);
    const springMat = new THREE.MeshStandardMaterial({
      color: "#d9dfe8",
      metalness: 0.88,
      roughness: 0.2,
    });
    this.springMesh = new THREE.Mesh(springGeo, springMat);
    this.springMesh.position.y = BARREL_HEIGHT - 0.85;
    this.springMesh.scale.y = 0.5;
    this.barrelGroup.add(this.springMesh);

    // 海盗玩偶根组
    this.pirateGroup = new THREE.Group();
    this.piratePosY = this.pirateBaseY;
    this.pirateGroup.position.y = this.pirateBaseY;
    this.barrelGroup.add(this.pirateGroup);

    // 红白条纹身体
    const shirtTex = createStripedShirtTexture();
    const torsoMat = new THREE.MeshStandardMaterial({ map: shirtTex, roughness: 0.65 });
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.86, 28), torsoMat);
    torso.position.y = 0.12;
    torso.castShadow = true;
    this.pirateGroup.add(torso);

    // 黑色腰带 + 金扣
    const belt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.48, 0.5, 0.14, 28),
      new THREE.MeshStandardMaterial({ color: "#23252f", roughness: 0.55 })
    );
    belt.position.y = -0.14;
    this.pirateGroup.add(belt);
    const buckle = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.16, 0.06),
      new THREE.MeshStandardMaterial({ color: "#f5b935", metalness: 0.72, roughness: 0.25 })
    );
    buckle.position.set(0, -0.14, 0.48);
    this.pirateGroup.add(buckle);

    // 蓝绿色海盗领巾
    const scarf = new THREE.Mesh(
      new THREE.TorusGeometry(0.36, 0.07, 12, 28),
      new THREE.MeshStandardMaterial({ color: "#0f8b8d", roughness: 0.7 })
    );
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = 0.54;
    this.pirateGroup.add(scarf);

    // 左右小手臂（弹出时举起欢呼）
    const skinMat = new THREE.MeshStandardMaterial({ color: "#ffcca3", roughness: 0.55 });
    this.leftArm = new THREE.Group();
    this.leftArm.position.set(-0.48, 0.42, 0);
    const lSleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.28, 6, 12), torsoMat);
    lSleeve.position.set(-0.14, -0.12, 0);
    lSleeve.rotation.z = -0.65;
    const lHand = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 12), skinMat);
    lHand.position.set(-0.28, -0.26, 0);
    this.leftArm.add(lSleeve, lHand);
    this.pirateGroup.add(this.leftArm);

    this.rightArm = new THREE.Group();
    this.rightArm.position.set(0.48, 0.42, 0);
    const rSleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.28, 6, 12), torsoMat);
    rSleeve.position.set(0.14, -0.12, 0);
    rSleeve.rotation.z = 0.65;
    const rHand = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 12), skinMat);
    rHand.position.set(0.28, -0.26, 0);
    this.rightArm.add(rSleeve, rHand);
    this.pirateGroup.add(this.rightArm);

    // 头部组
    this.headGroup = new THREE.Group();
    this.headGroup.position.y = 0.94;
    this.pirateGroup.add(this.headGroup);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.46, 32, 24), skinMat);
    head.castShadow = true;
    this.headGroup.add(head);

    // 可爱红鼻子
    const nose = new THREE.Mesh(
      new THREE.SphereGeometry(0.085, 16, 12),
      new THREE.MeshStandardMaterial({ color: "#e88b76", roughness: 0.45 })
    );
    nose.position.set(0, -0.02, 0.45);
    this.headGroup.add(nose);

    // 腮红
    const blushMat = new THREE.MeshStandardMaterial({
      color: "#ff8c94",
      roughness: 0.8,
      transparent: true,
      opacity: 0.55,
    });
    const lBlush = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), blushMat);
    lBlush.scale.set(1.2, 0.7, 0.5);
    lBlush.position.set(-0.26, -0.06, 0.36);
    const rBlush = lBlush.clone();
    rBlush.position.x = 0.26;
    this.headGroup.add(lBlush, rBlush);

    // 右眼（亮晶晶大眼睛）
    const eyeWhiteMat = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.15 });
    const pupilMat = new THREE.MeshStandardMaterial({ color: "#1a1c24", roughness: 0.1 });
    this.rightEye = new THREE.Group();
    this.rightEye.position.set(0.16, 0.1, 0.38);
    const rWhite = new THREE.Mesh(new THREE.SphereGeometry(0.095, 16, 12), eyeWhiteMat);
    const rPupil = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 10), pupilMat);
    rPupil.position.z = 0.062;
    const rSpark = new THREE.Mesh(
      new THREE.SphereGeometry(0.02, 8, 8),
      new THREE.MeshBasicMaterial({ color: "#ffffff" })
    );
    rSpark.position.set(0.02, 0.026, 0.105);
    this.rightEye.add(rWhite, rPupil, rSpark);
    this.headGroup.add(this.rightEye);

    // 左眼罩 + 绑带
    const patchMat = new THREE.MeshStandardMaterial({ color: "#1d1f28", roughness: 0.45 });
    const patch = new THREE.Mesh(new THREE.SphereGeometry(0.105, 16, 12), patchMat);
    patch.scale.set(1.15, 0.92, 0.45);
    patch.position.set(-0.16, 0.1, 0.41);
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.465, 0.024, 8, 36), patchMat);
    strap.rotation.set(Math.PI / 2 - 0.18, 0.22, 0);
    strap.position.y = 0.12;
    this.headGroup.add(patch, strap);

    // 翘八字大胡子
    const beardMat = new THREE.MeshStandardMaterial({ color: "#3d2616", roughness: 0.85 });
    const stacheGeo = new THREE.CapsuleGeometry(0.055, 0.18, 6, 10);
    const stacheL = new THREE.Mesh(stacheGeo, beardMat);
    stacheL.position.set(-0.13, -0.14, 0.4);
    stacheL.rotation.z = 1.25;
    stacheL.rotation.y = -0.3;
    const stacheR = new THREE.Mesh(stacheGeo, beardMat);
    stacheR.position.set(0.13, -0.14, 0.4);
    stacheR.rotation.z = -1.25;
    stacheR.rotation.y = 0.3;
    this.headGroup.add(stacheL, stacheR);

    // 微笑 / 惊喜张大嘴
    this.smileMouth = new THREE.Mesh(
      new THREE.TorusGeometry(0.11, 0.024, 8, 20, Math.PI),
      new THREE.MeshStandardMaterial({ color: "#7a1f28", roughness: 0.6 })
    );
    this.smileMouth.rotation.z = Math.PI;
    this.smileMouth.position.set(0, -0.17, 0.41);
    this.headGroup.add(this.smileMouth);

    this.shockMouth = new THREE.Mesh(
      new THREE.SphereGeometry(0.115, 16, 12),
      new THREE.MeshStandardMaterial({ color: "#6e1320", roughness: 0.7 })
    );
    this.shockMouth.scale.set(1.15, 1.3, 0.5);
    this.shockMouth.position.set(0, -0.22, 0.41);
    this.shockMouth.visible = false;
    this.headGroup.add(this.shockMouth);

    // 海盗船长帽
    this.hatGroup = new THREE.Group();
    this.hatGroup.position.set(0, 0.3, 0);
    this.hatGroup.rotation.x = -0.1;
    this.headGroup.add(this.hatGroup);

    const hatMat = new THREE.MeshStandardMaterial({ color: "#202433", roughness: 0.55 });
    const hatGoldMat = new THREE.MeshStandardMaterial({ color: "#f5b935", metalness: 0.68, roughness: 0.28 });

    // 帽檐
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.72, 0.09, 32), hatMat);
    brim.scale.set(1.06, 1, 0.88);
    brim.castShadow = true;
    this.hatGroup.add(brim);

    // 帽檐金边
    const brimTrim = new THREE.Mesh(new THREE.TorusGeometry(0.73, 0.028, 10, 36), hatGoldMat);
    brimTrim.rotation.x = Math.PI / 2;
    brimTrim.scale.set(1.06, 0.88, 1);
    brimTrim.position.y = 0.02;
    this.hatGroup.add(brimTrim);

    // 帽冠（经典双折船长帽）
    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.47, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.58), hatMat);
    crown.scale.set(1.08, 1.0, 0.84);
    crown.position.y = 0.03;
    crown.castShadow = true;
    this.hatGroup.add(crown);

    // 正面金色徽章
    const badgeTex = createHatBadgeTexture();
    const badge = new THREE.Mesh(
      new THREE.CircleGeometry(0.21, 24),
      new THREE.MeshBasicMaterial({ map: badgeTex, transparent: true })
    );
    badge.position.set(0, 0.22, 0.42);
    badge.rotation.x = -0.18;
    this.hatGroup.add(badge);

    // 鲜红羽毛
    const feather = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.055, 0.36, 6, 10),
      new THREE.MeshStandardMaterial({ color: "#e63946", roughness: 0.65 })
    );
    feather.position.set(0.44, 0.36, -0.05);
    feather.rotation.z = -0.58;
    feather.rotation.x = -0.2;
    this.hatGroup.add(feather);
  }

  // 构建可切换孔数的插口（12 / 16 / 20 / 24 孔，双层错位环形）
  rebuildSlots(holeCount) {
    this.holeCount = holeCount;
    // 清空旧插口与旧短剑
    while (this.slotsGroup.children.length > 0) {
      this.slotsGroup.remove(this.slotsGroup.children[0]);
    }
    while (this.swordsGroup.children.length > 0) {
      this.swordsGroup.remove(this.swordsGroup.children[0]);
    }
    this.slots = [];
    this.swordHitMeshes = [];
    this.hoveredSlot = null;
    this.hoveredSword = null;
    this.activeSwordAnims = [];

    const topCount = Math.ceil(holeCount / 2);
    const botCount = holeCount - topCount;
    const rows = [
      { count: topCount, y: 1.82, angleOffset: 0 },
      { count: botCount, y: 0.94, angleOffset: Math.PI / Math.max(botCount, 1) },
    ];

    const slotInnerMat = new THREE.MeshStandardMaterial({
      color: "#160a05",
      roughness: 1,
    });
    const ringBaseMat = new THREE.MeshStandardMaterial({
      color: "#3e2212",
      roughness: 0.52,
      metalness: 0.25,
    });
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });

    let idx = 0;
    rows.forEach((row) => {
      const r = barrelRadiusAtY(row.y);
      const slope = barrelSlopeAtY(row.y);
      for (let i = 0; i < row.count; i++) {
        const angle = (i / row.count) * Math.PI * 2 + row.angleOffset;
        const x = Math.sin(angle) * r;
        const z = Math.cos(angle) * r;

        // 桶壁外法线（使用显式正交基确保背面插口与号码牌永远正立不倒反）
        const normal = new THREE.Vector3(Math.sin(angle), -slope, Math.cos(angle)).normalize();
        const right = new THREE.Vector3(Math.cos(angle), 0, -Math.sin(angle)).normalize();
        const up = new THREE.Vector3().crossVectors(normal, right).normalize();
        const basisMat = new THREE.Matrix4().makeBasis(right, up, normal);

        const slotGroup = new THREE.Group();
        slotGroup.position.set(x, row.y, z);
        const quat = new THREE.Quaternion().setFromRotationMatrix(basisMat);
        slotGroup.quaternion.copy(quat);

        const slotColor = SWORD_PALETTE[idx % SWORD_PALETTE.length];

        // 竖向长条插口框（贴合真实海盗桶插槽，彩色边框区分）
        const frameGeo = new THREE.BoxGeometry(0.16, 0.275, 0.052);
        const frameMat = new THREE.MeshStandardMaterial({
          color: slotColor,
          roughness: 0.35,
          metalness: 0.15,
        });
        const frameMesh = new THREE.Mesh(frameGeo, frameMat);
        frameMesh.position.z = 0.009;
        slotGroup.add(frameMesh);

        // 高亮光圈边框（悬停发光）
        const glowGeo = new THREE.BoxGeometry(0.205, 0.32, 0.025);
        const glowMat = new THREE.MeshBasicMaterial({
          color: "#ffd966",
          transparent: true,
          opacity: 0,
        });
        const glowMesh = new THREE.Mesh(glowGeo, glowMat);
        glowMesh.position.z = 0.024;
        slotGroup.add(glowMesh);

        // 黑色内槽
        const holeGeo = new THREE.BoxGeometry(0.085, 0.2, 0.058);
        const holeMesh = new THREE.Mesh(holeGeo, slotInnerMat);
        holeMesh.position.z = 0.013;
        slotGroup.add(holeMesh);

        // 插口上方彩色号码牌 (1, 2, 3...)
        const badgeTex = createSlotBadgeTexture(idx + 1, slotColor);
        const badgeMat = new THREE.MeshBasicMaterial({
          map: badgeTex,
          transparent: true,
          depthWrite: false,
        });
        const badgeMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.21, 0.21), badgeMat);
        badgeMesh.position.set(0, 0.24, 0.036);
        slotGroup.add(badgeMesh);

        // 更大的点击命中体，方便课堂触控白板 / 鼠标点选
        const hitMesh = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.5, 0.16), hitMat);
        hitMesh.position.set(0, 0.06, 0.06);
        hitMesh.userData = { slotIndex: idx };
        slotGroup.add(hitMesh);

        this.slotsGroup.add(slotGroup);

        this.slots.push({
          index: idx,
          colorHex: slotColor,
          group: slotGroup,
          frameMesh,
          glowMesh,
          badgeMesh,
          hitMesh,
          occupied: false,
          sword: null,
          studentName: "",
          anchorPos: new THREE.Vector3(x, row.y, z),
          normal,
          quat,
        });
        idx++;
      }
    });
  }

  // 创建一把可爱厚实的 3D 塑料海盗短剑
  createSwordMesh(colorHex, slotIndex, studentName) {
    const g = new THREE.Group();
    const handleMat = new THREE.MeshStandardMaterial({
      color: colorHex,
      roughness: 0.28,
      metalness: 0.12,
    });
    const guardMat = new THREE.MeshStandardMaterial({
      color: "#f5b935",
      metalness: 0.65,
      roughness: 0.26,
    });
    const bladeMat = new THREE.MeshStandardMaterial({
      color: "#e6eef5",
      metalness: 0.68,
      roughness: 0.22,
    });

    // 剑刃（部分插入桶内，局部坐标 +Z 指向桶外）
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.15, 0.62), bladeMat);
    blade.position.z = -0.18;
    blade.castShadow = true;
    g.add(blade);

    // 护手
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.34, 0.08), guardMat);
    guard.position.z = 0.16;
    guard.castShadow = true;
    g.add(guard);

    // 彩柄
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.058, 0.38, 16), handleMat);
    grip.rotation.x = Math.PI / 2;
    grip.position.z = 0.38;
    grip.castShadow = true;
    g.add(grip);

    // 圆润剑首
    const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.105, 16, 12), handleMat);
    pommel.position.z = 0.59;
    pommel.castShadow = true;
    g.add(pommel);

    // 小金顶珠
    const stud = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), guardMat);
    stud.position.z = 0.675;
    g.add(stud);

    // 标记供悬停显示学生姓名
    g.traverse((obj) => {
      if (obj.isMesh) {
        obj.userData = { isSword: true, slotIndex, studentName, colorHex };
      }
    });

    return g;
  }

  insertSword(slotIndex, { colorHex, studentName, isTrap, onComplete }) {
    const slot = this.slots[slotIndex];
    if (!slot || slot.occupied) return;

    slot.occupied = true;
    slot.studentName = studentName;
    slot.glowMesh.material.opacity = 0;
    if (slot.badgeMesh) {
      slot.badgeMesh.material.opacity = 0.42;
      slot.badgeMesh.scale.setScalar(0.86);
    }

    const sword = this.createSwordMesh(colorHex, slotIndex, studentName);
    sword.position.copy(slot.anchorPos);
    sword.quaternion.copy(slot.quat);

    // 从外侧飞入的起始偏移
    const startOffset = slot.normal.clone().multiplyScalar(1.35);
    sword.position.add(startOffset);
    this.swordsGroup.add(sword);
    slot.sword = sword;
    this.swordHitMeshes.push(...sword.children);

    // 若是随机插签（背对镜头），平滑旋转视角到这把剑附近
    this.tweenCameraToAngle(Math.atan2(slot.anchorPos.x, slot.anchorPos.z), 0.38);

    const anim = {
      sword,
      from: sword.position.clone(),
      to: slot.anchorPos.clone().add(slot.normal.clone().multiplyScalar(0.02)),
      elapsed: 0,
      duration: 0.24,
      done: false,
      onFinish: () => {
        // 撞击火花/木屑
        this.spawnBurst(
          slot.anchorPos.clone().add(slot.normal.clone().multiplyScalar(0.12)),
          slot.normal,
          isTrap ? "#ff5964" : colorHex,
          isTrap ? 22 : 10
        );

        if (isTrap) {
          this.triggerPiratePop();
        } else {
          // 安全插剑：桶身轻微抖动 + 海盗小紧张晃动
          this.shakeTime = 0.24;
          this.shakePower = 0.09;
          this.pirateVelY = 1.65;
        }
        if (onComplete) onComplete();
      },
    };
    this.activeSwordAnims.push(anim);
  }

  triggerPiratePop() {
    this.isPopped = true;
    this.shakeTime = 0.55;
    this.shakePower = 0.24;
    this.pirateVelY = 11.2;
    this.pirateSpin = 14.0;
    this.smileMouth.visible = false;
    this.shockMouth.visible = true;

    // 桶口喷出卡通烟圈与彩星
    this.spawnBurst(new THREE.Vector3(0, BARREL_HEIGHT + 0.15, 0), new THREE.Vector3(0, 1, 0), "#ffffff", 24, 3.8);
    this.spawnBurst(new THREE.Vector3(0, BARREL_HEIGHT + 0.35, 0), new THREE.Vector3(0, 1, 0), "#ffd966", 18, 4.6);

    // 镜头略微拉远并抬高，完整欣赏海盗弹出
    this.cameraTween = {
      fromPos: this.camera.position.clone(),
      toPos: this.camera.position.clone().normalize().multiplyScalar(8.4).setY(4.3),
      fromTarget: this.controls.target.clone(),
      toTarget: new THREE.Vector3(0, 2.05, 0),
      elapsed: 0,
      duration: 0.6,
    };
  }

  resetRound(newHoleCount = this.holeCount) {
    this.isPopped = false;
    this.piratePosY = this.pirateBaseY;
    this.pirateVelY = 0;
    this.pirateSpin = 0;
    this.pirateGroup.position.y = this.pirateBaseY;
    this.pirateGroup.rotation.set(0, 0, 0);
    this.leftArm.rotation.z = 0;
    this.rightArm.rotation.z = 0;
    this.smileMouth.visible = true;
    this.shockMouth.visible = false;
    this.springMesh.scale.y = 0.5;
    this.barrelGroup.position.set(0, 0, 0);
    this.barrelGroup.rotation.set(0, 0, 0);

    this.rebuildSlots(newHoleCount);
    this.resetView();
  }

  resetView() {
    this.cameraTween = {
      fromPos: this.camera.position.clone(),
      toPos: this.defaultCamPos.clone(),
      fromTarget: this.controls.target.clone(),
      toTarget: this.defaultTarget.clone(),
      elapsed: 0,
      duration: 0.55,
    };
  }

  tweenCameraToAngle(azimuthRad, duration = 0.45) {
    const dist = Math.max(6.2, Math.min(8.6, this.camera.position.length()));
    const elevY = Math.max(3.1, Math.min(4.6, this.camera.position.y));
    const horiz = Math.sqrt(Math.max(dist * dist - elevY * elevY, 12));
    // 略偏 0.25 弧度让海盗筒更有立体感
    const targetAz = azimuthRad + 0.18;
    const toPos = new THREE.Vector3(Math.sin(targetAz) * horiz, elevY, Math.cos(targetAz) * horiz);

    // 只有距离角度差异较大时才转动镜头，避免手动点正面洞口时晃动
    const curAz = Math.atan2(this.camera.position.x, this.camera.position.z);
    let diff = Math.abs(targetAz - curAz);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    if (diff < 0.65) return;

    this.cameraTween = {
      fromPos: this.camera.position.clone(),
      toPos,
      fromTarget: this.controls.target.clone(),
      toTarget: this.defaultTarget.clone(),
      elapsed: 0,
      duration,
    };
  }

  spawnBurst(origin, dir, colorHex, count = 14, speedScale = 2.6) {
    const geo = new THREE.SphereGeometry(0.065, 8, 6);
    const mat = new THREE.MeshBasicMaterial({ color: colorHex });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(geo, mat.clone());
      m.position.copy(origin);
      const spread = new THREE.Vector3(
        (Math.random() - 0.5) * 2.0,
        (Math.random() - 0.2) * 2.0,
        (Math.random() - 0.5) * 2.0
      ).normalize();
      const vel = dir.clone().multiplyScalar(0.8).add(spread).normalize().multiplyScalar(speedScale * (0.5 + Math.random() * 0.9));
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vel,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.35,
      });
    }
  }

  getAvailableSlotIndices() {
    return this.slots.filter((s) => !s.occupied).map((s) => s.index);
  }

  setAutoRotate(enabled) {
    this.autoRotateEnabled = Boolean(enabled);
    this.controls.autoRotate = this.autoRotateEnabled && !this.hoveredSlot && !this.isPopped;
  }

  setShowSwordTooltip(enabled) {
    this.showSwordTooltip = Boolean(enabled);
    if (!enabled && this.cb.onHoverSword) this.cb.onHoverSword(null, 0, 0);
  }

  setInteractionLocked(locked) {
    this.interactionLocked = Boolean(locked);
  }

  bindEvents() {
    this.onResize = () => {
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    };
    window.addEventListener("resize", this.onResize);

    const dom = this.renderer.domElement;
    this.downPos = { x: 0, y: 0 };

    this.onPointerDown = (e) => {
      this.downPos.x = e.clientX;
      this.downPos.y = e.clientY;
      // 玩家手动拖动时取消镜头补间
      this.cameraTween = null;
    };

    this.onPointerMove = (e) => {
      const rect = dom.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.pointerClient.x = e.clientX;
      this.pointerClient.y = e.clientY;
    };

    this.onPointerUp = (e) => {
      const dist = Math.hypot(e.clientX - this.downPos.x, e.clientY - this.downPos.y);
      if (dist > 6) return; // 拖动视角不触发点击插签
      if (this.interactionLocked || this.isPopped) return;

      const rect = dom.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hitMeshes = this.slots.filter((s) => !s.occupied).map((s) => s.hitMesh);
      const hits = this.raycaster.intersectObjects(hitMeshes, false);
      if (hits.length > 0 && this.cb.onSlotClick) {
        const idx = hits[0].object.userData.slotIndex;
        this.cb.onSlotClick(idx);
      }
    };

    dom.addEventListener("pointerdown", this.onPointerDown);
    dom.addEventListener("pointermove", this.onPointerMove);
    dom.addEventListener("pointerup", this.onPointerUp);
  }

  updateRaycast() {
    this.raycaster.setFromCamera(this.pointer, this.camera);

    // 悬停空插口高亮
    let nextHovered = null;
    if (!this.interactionLocked && !this.isPopped) {
      const avail = this.slots.filter((s) => !s.occupied).map((s) => s.hitMesh);
      const hits = this.raycaster.intersectObjects(avail, false);
      if (hits.length > 0) {
        nextHovered = this.slots[hits[0].object.userData.slotIndex];
      }
    }

    if (nextHovered !== this.hoveredSlot) {
      if (this.hoveredSlot) {
        this.hoveredSlot.glowMesh.material.opacity = 0;
        this.hoveredSlot.frameMesh.scale.setScalar(1);
      }
      this.hoveredSlot = nextHovered;
      if (this.hoveredSlot) {
        this.hoveredSlot.glowMesh.material.opacity = 0.85;
        this.hoveredSlot.frameMesh.scale.setScalar(1.12);
        this.container.classList.add("pointer-slot");
        if (this.cb.onSlotHover) this.cb.onSlotHover(this.hoveredSlot.index);
      } else {
        this.container.classList.remove("pointer-slot");
      }
    }

    this.controls.autoRotate = this.autoRotateEnabled && !this.hoveredSlot && !this.isPopped;

    // 悬停已插短剑显示学生姓名
    if (this.showSwordTooltip && this.swordHitMeshes.length > 0) {
      const sHits = this.raycaster.intersectObjects(this.swordHitMeshes, false);
      if (sHits.length > 0 && !this.hoveredSlot) {
        const d = sHits[0].object.userData;
        if (d && d.isSword && this.cb.onHoverSword) {
          this.cb.onHoverSword(d, this.pointerClient.x, this.pointerClient.y);
          this.hoveredSword = d;
          return;
        }
      }
    }
    if (this.hoveredSword) {
      this.hoveredSword = null;
      if (this.cb.onHoverSword) this.cb.onHoverSword(null, 0, 0);
    }
  }

  animate() {
    this.rafId = requestAnimationFrame(this.animate);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.elapsedTime;

    // 镜头补间
    if (this.cameraTween) {
      this.cameraTween.elapsed += dt;
      const p = Math.min(1, this.cameraTween.elapsed / this.cameraTween.duration);
      const ease = 1 - Math.pow(1 - p, 3);
      this.camera.position.lerpVectors(this.cameraTween.fromPos, this.cameraTween.toPos, ease);
      this.controls.target.lerpVectors(this.cameraTween.fromTarget, this.cameraTween.toTarget, ease);
      if (p >= 1) this.cameraTween = null;
    }

    this.controls.update();
    this.updateRaycast();

    // 浮云缓慢漂移
    this.clouds.forEach((c) => {
      c.position.x = c.userData.baseX + Math.sin(elapsed * c.userData.speed + c.userData.phase) * 1.4;
    });

    // 短剑飞入动画
    for (let i = this.activeSwordAnims.length - 1; i >= 0; i--) {
      const a = this.activeSwordAnims[i];
      a.elapsed += dt;
      const p = Math.min(1, a.elapsed / a.duration);
      // 缓入疾刺，带轻微回弹感
      const ease = p < 0.78 ? (p / 0.78) * (p / 0.78) * 1.04 : 1.04 - ((p - 0.78) / 0.22) * 0.04;
      a.sword.position.lerpVectors(a.from, a.to, ease);
      if (p >= 1 && !a.done) {
        a.done = true;
        a.onFinish();
        this.activeSwordAnims.splice(i, 1);
      }
    }

    // 木桶抖动反馈
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      const decay = this.shakeTime * 3.2;
      const mag = this.shakePower * Math.min(1, decay);
      this.barrelGroup.position.x = (Math.random() - 0.5) * mag;
      this.barrelGroup.position.z = (Math.random() - 0.5) * mag;
      this.barrelGroup.rotation.z = (Math.random() - 0.5) * mag * 0.45;
      this.barrelGroup.rotation.x = (Math.random() - 0.5) * mag * 0.45;
    } else {
      this.barrelGroup.position.lerp(new THREE.Vector3(0, 0, 0), 0.2);
      this.barrelGroup.rotation.x *= 0.8;
      this.barrelGroup.rotation.z *= 0.8;
    }

    // 海盗玩偶与弹簧物理动画
    if (this.isPopped) {
      const k = 42;
      const damping = 5.4;
      const force = (this.pirateTargetPopY - this.piratePosY) * k - this.pirateVelY * damping;
      this.pirateVelY += force * dt;
      this.piratePosY += this.pirateVelY * dt;
      this.pirateGroup.position.y = this.piratePosY + Math.sin(elapsed * 5.2) * 0.05;

      // 弹出旋转与举手欢呼
      this.pirateSpin *= Math.pow(0.18, dt);
      this.pirateGroup.rotation.y += this.pirateSpin * dt;
      this.leftArm.rotation.z = -2.2 + Math.sin(elapsed * 14) * 0.28;
      this.rightArm.rotation.z = 2.2 - Math.sin(elapsed * 14) * 0.28;
      this.hatGroup.rotation.z = Math.sin(elapsed * 9) * 0.08;
    } else {
      // 安全插剑时的小弹跳 & 呼吸待机
      const target = this.pirateBaseY + Math.sin(elapsed * 2.3) * 0.04;
      const force = (target - this.piratePosY) * 65 - this.pirateVelY * 8;
      this.pirateVelY += force * dt;
      this.piratePosY += this.pirateVelY * dt;
      this.pirateGroup.position.y = this.piratePosY;
      this.hatGroup.rotation.z = Math.sin(elapsed * 1.9) * 0.03;
      this.leftArm.rotation.z = Math.sin(elapsed * 2.3) * 0.06;
      this.rightArm.rotation.z = -Math.sin(elapsed * 2.3) * 0.06;
    }

    // 弹簧高度跟随海盗底部
    const springBase = BARREL_HEIGHT - 0.85;
    const springHeight = Math.max(0.25, this.pirateGroup.position.y - springBase - 0.16);
    this.springMesh.scale.y = springHeight;

    // 粒子更新
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.scene.remove(p.mesh);
        p.mesh.material.dispose();
        this.particles.splice(i, 1);
        continue;
      }
      p.vel.y -= 9.2 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      const ratio = 1 - p.life / p.maxLife;
      p.mesh.scale.setScalar(ratio);
      p.mesh.material.opacity = ratio;
      p.mesh.material.transparent = true;
    }

    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener("resize", this.onResize);
    this.renderer.dispose();
  }
}
