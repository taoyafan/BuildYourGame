import * as THREE from '../node_modules/three/build/three.module.min.js';
import { createProceduralWolf } from './wolf.js';
import { buildSnowOutpostScene, OUTPOST_SLOTS } from './scene.js';
import {
  createSpearMesh,
  createChargeEffect,
  createAimConeGuide,
  getEffectiveSpread,
  createSpearTrail,
  SPEAR_GRAVITY,
} from './spear.js';
import { sound } from './audio.js';
import { applySafeAreaLayout, setKeepScreenOn, triggerHaptic } from './xhs-bridge.js';

applySafeAreaLayout();

// 固定抛物线速度（自然明显弧线，瞄多久弹道都不飘） + 长按 1.25s 蓄满触发「微光贯穿矛」
const FIXED_SPEAR_SPEED = 25.0;
const FIXED_SPEAR_LOFT = 0.26;
const CHARGE_DURATION = 1.25;

// 可升级 3D 弧形光锥规格（物理散布角与光锥张角 100% 绑定，过顶前不暗、过顶后平滑淡出）
const AIM_GUIDE_SPEC = {
  minDuration: 0.62,
  pastApexTime: 0.38, // 始终越过抛物线最高点并向下弯折 0.38 秒，清晰预判落点
  maxGroundFrac: 0.90,
  startRadius: 0.004,
  spreadAngle: 0.028, // 约 ±1.6° 散布半角（满蓄力收束至 35%）
};

const TOUCH_SENSITIVITY = 1.38;
const IS_TOUCH_DEVICE =
  (typeof window !== 'undefined' && 'ontouchstart' in window) ||
  (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0);

function getBaseFov() {
  return window.innerHeight > window.innerWidth ? 66 : 54;
}

// ==========================================
// 1. 未来外部模型(.glb)可插拔视觉工厂
// ==========================================
function createEnemyVisual(type) {
  if (type === 'elite') {
    return createProceduralWolf({ style: 'shadow', variant: 'elite', enableEyeLight: false });
  }
  return createProceduralWolf({ style: 'shadow', variant: 'normal', enableEyeLight: false });
}

// ==========================================
// 2. 3 波次编排（共 13 只暗影影狼，节奏由松到紧）
// ==========================================
const WAVES = [
  {
    name: '第 1 波 · 远雾异动',
    subtitle: '长按蓄力，预判提前量松手甩矛',
    spawns: [
      { delay: 0.8, x: 0.0, type: 'straight', speed: 6.2 },
      { delay: 3.8, x: -3.2, type: 'straight', speed: 6.8 },
      { delay: 6.6, x: 3.1, type: 'straight', speed: 7.2 },
    ],
  },
  {
    name: '第 2 波 · 绕行猎群',
    subtitle: '注意 S 形绕行影狼，别等贴脸再蓄力',
    spawns: [
      { delay: 0.9, x: -2.6, type: 'strafe', speed: 7.3 },
      { delay: 3.1, x: 2.8, type: 'straight', speed: 7.8 },
      { delay: 5.5, x: 0.5, type: 'strafe', speed: 7.6 },
      { delay: 7.2, x: -3.5, type: 'straight', speed: 8.1 },
    ],
  },
  {
    name: '第 3 波 · 暗影狂潮',
    subtitle: '赤眸精英狼需 2 矛，爆头可一发秒杀！',
    spawns: [
      { delay: 0.8, x: -3.2, type: 'straight', speed: 8.2 },
      { delay: 2.2, x: 3.2, type: 'strafe', speed: 8.0 },
      { delay: 4.0, x: 0.0, type: 'elite', speed: 7.1 },
      { delay: 6.2, x: -2.4, type: 'strafe', speed: 8.4 },
      { delay: 7.5, x: 2.8, type: 'straight', speed: 8.7 },
      { delay: 9.2, x: -0.6, type: 'elite', speed: 7.6 },
    ],
  },
];

// ==========================================
// 3. 渲染器、场景与相机（含像素预算与 WebGL 兜底）
// ==========================================
let qualityTier = 'default'; // 'default' | 'low'

function computeSafePixelRatio() {
  const w = Math.max(1, window.innerWidth);
  const h = Math.max(1, window.innerHeight);
  const maxPixels = qualityTier === 'low' ? 1000000 : 2000000;
  const maxDpr = qualityTier === 'low' ? 1.0 : 1.5;
  return Math.max(0.75, Math.min(window.devicePixelRatio || 1, maxDpr, Math.sqrt(maxPixels / (w * h))));
}

function showFatalFallback(msg) {
  const titleEl = document.getElementById('overlay-title');
  const descEl = document.getElementById('overlay-desc');
  const btnEl = document.getElementById('start-btn');
  const ovEl = document.getElementById('overlay');
  if (titleEl) titleEl.textContent = '3D 渲染暂不可用';
  if (descEl) descEl.textContent = msg;
  if (btnEl) btnEl.style.display = 'none';
  if (ovEl) ovEl.classList.remove('hidden');
}

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
} catch (err) {
  showFatalFallback('当前设备暂不支持 WebGL 3D 渲染，请在较新版本的小红书 App 或浏览器中打开。');
  throw err;
}

renderer.setPixelRatio(computeSafePixelRatio());
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
document.getElementById('stage').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const { updateEnvironment } = buildSnowOutpostScene(scene);

const camera = new THREE.PerspectiveCamera(getBaseFov(), window.innerWidth / window.innerHeight, 0.1, 130);
const camBasePos = OUTPOST_SLOTS.playerEye.clone();
camera.position.copy(camBasePos);
camera.lookAt(0, 1.0, -18);
scene.add(camera);

// 第一人称右手持矛模型（挂在相机上）
const heldSpearPivot = new THREE.Group();
heldSpearPivot.position.set(0.46, -0.34, -0.78);
heldSpearPivot.rotation.set(0.14, 0.16, -0.08);
const heldSpearMesh = createSpearMesh();
heldSpearMesh.rotation.y = Math.PI; // 矛尖朝向 -Z（画面前方）
heldSpearMesh.scale.setScalar(0.58);
heldSpearPivot.add(heldSpearMesh);
camera.add(heldSpearPivot);

// 挂在右手矛尖上的锚点：让 3D 弧形光锥与投掷起点严丝合缝从右侧手部延展出去
const handTipAnchor = new THREE.Object3D();
handTipAnchor.position.set(0, 0, 0.96);
heldSpearMesh.add(handTipAnchor);

const chargeFx = createChargeEffect(heldSpearMesh);
const aimGuide = createAimConeGuide(scene, AIM_GUIDE_SPEC);

// ==========================================
// 4. DOM UI 引用
// ==========================================
const elWave = document.getElementById('hud-wave');
const elKills = document.getElementById('hud-kills');
const elBanner = document.getElementById('wave-banner');
const elBannerTitle = document.getElementById('banner-title');
const elBannerSub = document.getElementById('banner-sub');
const elDamageFlash = document.getElementById('damage-flash');
const elPopupLayer = document.getElementById('popup-layer');
const elOverlay = document.getElementById('overlay');
const elOverlayTitle = document.getElementById('overlay-title');
const elOverlayDesc = document.getElementById('overlay-desc');
const elOverlayStats = document.getElementById('overlay-stats');
const elStartBtn = document.getElementById('start-btn');
const elMuteBtn = document.getElementById('mute-btn');

// ==========================================
// 5. 游戏状态
// ==========================================
let gameState = 'title'; // 'title' | 'playing' | 'victory' | 'gameover'
let waveIndex = 0;
let waveTimer = 0;
let waveSpawnCursor = 0;
let waveClearDelay = 0;
let kills = 0;
let headshots = 0;
let airKills = 0;
let spearsThrown = 0;
let spearsHit = 0;
let runsPlayed = 0;

let hitstopTimer = 0;
let shakeIntensity = 0;
let damageFlash = 0;
let reloadTimer = 0;
let throwKick = 0;

// 蓄力与瞄准状态
let isCharging = false;
let chargeReady = false;
let chargeVal = 0;
let pointerNDC = new THREE.Vector2(0, 0.08);
let pointerScreen = { x: window.innerWidth / 2, y: window.innerHeight * 0.46 };

const activeWolves = [];
const activeSpears = [];
const stuckSpears = [];
const bursts = [];

const raycaster = new THREE.Raycaster();
const tmpHead = new THREE.Vector3();
const tmpBody = new THREE.Vector3();
const tmpClosest = new THREE.Vector3();
const tmpProj = new THREE.Vector3();
const tmpDir = new THREE.Vector3();

// ==========================================
// 6. 视觉反馈：碎光粒子、飘字、横幅
// ==========================================
function spawnBurst(pos, colorHex, count = 24) {
  const geo = new THREE.BufferGeometry();
  const positions = new Float32Array(count * 3);
  const velocities = [];
  for (let i = 0; i < count; i++) {
    positions[i * 3] = pos.x;
    positions[i * 3 + 1] = pos.y;
    positions[i * 3 + 2] = pos.z;
    const vx = (Math.random() - 0.5) * 7.5;
    const vy = Math.random() * 5.2 + 1.2;
    const vz = (Math.random() - 0.5) * 7.5;
    velocities.push(new THREE.Vector3(vx, vy, vz));
  }
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color: colorHex,
    size: 0.16,
    transparent: true,
    opacity: 1,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const pts = new THREE.Points(geo, mat);
  scene.add(pts);
  bursts.push({ pts, geo, mat, velocities, life: 0.65, maxLife: 0.65 });
}

function showPopup(worldPos, text, kind = 'normal') {
  tmpProj.copy(worldPos).project(camera);
  if (tmpProj.z > 1) return;
  const x = (tmpProj.x * 0.5 + 0.5) * window.innerWidth;
  const y = (-tmpProj.y * 0.5 + 0.5) * window.innerHeight;

  const div = document.createElement('div');
  div.className = `popup ${kind}`;
  div.textContent = text;
  div.style.left = `${x}px`;
  div.style.top = `${y}px`;
  elPopupLayer.appendChild(div);
  setTimeout(() => div.remove(), 750);
}

let bannerTimeout = null;
function showWaveBanner(title, sub) {
  elBannerTitle.textContent = title;
  elBannerSub.textContent = sub;
  elBanner.classList.add('show');
  if (bannerTimeout) clearTimeout(bannerTimeout);
  bannerTimeout = setTimeout(() => elBanner.classList.remove('show'), 2200);
}

// ==========================================
// 7. 固定抛物线发射参数计算（起点对齐右手矛尖；随机散布严格限制在可见光锥内部）
// ==========================================
const spreadUpRef = new THREE.Vector3(0, 1, 0);
const spreadAltRef = new THREE.Vector3(1, 0, 0);
const spreadRight = new THREE.Vector3();
const spreadUp = new THREE.Vector3();

function computeLaunch(applySpread = false, chargeProgress = 0, isCharged = false) {
  camera.updateMatrixWorld(true);
  const origin = new THREE.Vector3();
  handTipAnchor.getWorldPosition(origin);

  raycaster.setFromCamera(pointerNDC, camera);
  tmpDir.copy(raycaster.ray.direction).normalize();
  tmpDir.y += FIXED_SPEAR_LOFT;
  tmpDir.normalize();

  if (applySpread && AIM_GUIDE_SPEC.spreadAngle > 0) {
    const effSpread = getEffectiveSpread(AIM_GUIDE_SPEC.spreadAngle, chargeProgress, isCharged);
    const ref = Math.abs(tmpDir.y) > 0.95 ? spreadAltRef : spreadUpRef;
    spreadRight.crossVectors(tmpDir, ref).normalize();
    spreadUp.crossVectors(spreadRight, tmpDir).normalize();

    // 在圆锥截面内做均匀圆盘采样，100% 保证标枪落在玩家可见的光锥范围内
    const theta = Math.random() * Math.PI * 2;
    const radial = Math.sqrt(Math.random()) * Math.tan(effSpread);
    tmpDir
      .addScaledVector(spreadRight, Math.cos(theta) * radial)
      .addScaledVector(spreadUp, Math.sin(theta) * radial)
      .normalize();
  }

  const velocity = tmpDir.clone().multiplyScalar(FIXED_SPEAR_SPEED);
  return { origin, velocity };
}

function throwSpear() {
  if (gameState !== 'playing' || reloadTimer > 0) return;

  const isCharged = chargeReady;
  const { origin, velocity } = computeLaunch(true, chargeVal, isCharged);

  const mesh = createSpearMesh({ charged: isCharged });
  mesh.position.copy(origin);
  const lookTarget = origin.clone().add(velocity);
  mesh.lookAt(lookTarget);
  scene.add(mesh);

  const trail = createSpearTrail(scene, isCharged);
  trail.push(origin);

  activeSpears.push({
    mesh,
    trail,
    pos: origin.clone(),
    prevPos: origin.clone(),
    vel: velocity,
    isCharged,
    pierceLeft: isCharged ? 2 : 1,
    hitWolves: new Set(),
    age: 0,
  });

  spearsThrown++;
  reloadTimer = 0.22;
  throwKick = isCharged ? 1.35 : 1.0;
  if (isCharged) shakeIntensity = Math.max(shakeIntensity, 0.05);
  sound.playThrow(isCharged);
}

// ==========================================
// 8. 生成暗影影狼 & 清理关卡
// ==========================================
function spawnWolf(cfg) {
  const isElite = cfg.type === 'elite';
  const visual = createEnemyVisual(isElite ? 'elite' : 'normal');
  const startZ = -48 - Math.random() * 5;
  visual.root.position.set(cfg.x, 0, startZ);
  scene.add(visual.root);

  activeWolves.push({
    visual,
    type: cfg.type,
    isElite,
    hp: isElite ? 2 : 1,
    baseX: cfg.x,
    x: cfg.x,
    z: startZ,
    speed: cfg.speed,
    strafePhase: Math.random() * Math.PI * 2,
    strafeAmp: cfg.type === 'strafe' ? 2.6 + Math.random() * 0.9 : 0,
    state: 'run', // 'run' | 'pounce'
    pounceProgress: 0,
    slowTimer: 0,
    flashTimer: 0,
    pounceSoundPlayed: false,
  });
}

function clearEntities() {
  for (const w of activeWolves) scene.remove(w.visual.root);
  activeWolves.length = 0;

  for (const s of activeSpears) {
    scene.remove(s.mesh);
    s.trail.dispose();
  }
  activeSpears.length = 0;

  for (const s of stuckSpears) scene.remove(s);
  stuckSpears.length = 0;

  for (const b of bursts) {
    scene.remove(b.pts);
    b.geo.dispose();
    b.mat.dispose();
  }
  bursts.length = 0;
}

function updateHud() {
  const totalInWave = WAVES[waveIndex] ? WAVES[waveIndex].spawns.length : 0;
  const totalAll = WAVES.reduce((acc, w) => acc + w.spawns.length, 0);
  elWave.textContent = `第 ${Math.min(waveIndex + 1, WAVES.length)} / ${WAVES.length} 波`;
  elKills.textContent = `击退 ${kills} / ${totalAll}`;
}

function startRun() {
  sound.unlock();
  clearEntities();

  gameState = 'playing';
  waveIndex = 0;
  waveTimer = 0;
  waveSpawnCursor = 0;
  waveClearDelay = 0;
  kills = 0;
  headshots = 0;
  airKills = 0;
  spearsThrown = 0;
  spearsHit = 0;
  runsPlayed++;

  isCharging = false;
  chargeReady = false;
  chargeVal = 0;
  reloadTimer = 0;
  hitstopTimer = 0;
  shakeIntensity = 0;
  damageFlash = 0;

  elOverlay.classList.add('hidden');
  resetAimCenter();
  updateHud();
  showWaveBanner(WAVES[0].name, WAVES[0].subtitle);
  sound.playWaveHorn();
  setKeepScreenOn(true);
}

function endRun(won) {
  gameState = won ? 'victory' : 'gameover';
  setKeepScreenOn(false);
  isCharging = false;
  chargeVal = 0;
  chargeReady = false;
  activeTouchId = null;
  aimGuide.update(camera.position, tmpDir, false, 0, false);

  const acc = spearsThrown > 0 ? Math.round((spearsHit / spearsThrown) * 100) : 0;
  elOverlayTitle.textContent = won ? '守住微光哨站！' : '防线被突破';
  elOverlayDesc.textContent = won
    ? '三波暗影狼群已尽数击退！你觉得蓄力手感与压迫感如何？'
    : '暗影影狼扑上了哨台——趁手感还在，立刻再来一局！';
  elOverlayStats.innerHTML = `
    <div><span>击退影狼</span><b>${kills}</b></div>
    <div><span>精准爆头</span><b>${headshots}</b></div>
    <div><span>空中绝杀</span><b>${airKills}</b></div>
    <div><span>命中率</span><b>${acc}%</b></div>
  `;
  elOverlayStats.classList.remove('hidden');
  elStartBtn.textContent = won ? '再守一局 (Space)' : '1 秒重开 (Space)';
  elOverlay.classList.remove('hidden');

  if (won) {
    sound.playVictory();
  } else {
    damageFlash = 1.0;
    shakeIntensity = 0.42;
    sound.playGameOver();
  }
}

// ==========================================
// 9. 线段-球体碰撞检测（防高速穿模）
// ==========================================
function distPointToSegmentSq(p, a, b) {
  const ab = b.clone().sub(a);
  const ap = p.clone().sub(a);
  const lenSq = ab.lengthSq();
  if (lenSq < 1e-6) return ap.lengthSq();
  const t = Math.max(0, Math.min(1, ap.dot(ab) / lenSq));
  tmpClosest.copy(a).addScaledVector(ab, t);
  return tmpClosest.distanceToSquared(p);
}

// ==========================================
// 10. 输入控制（桌面鼠标指哪打哪；手机触屏用底部相对滑动，100% 不挡弹道）
// ==========================================
let activeTouchId = null;
let lastTouchX = 0;
let lastTouchY = 0;

function setAimScreen(x, y) {
  const minX = window.innerWidth * 0.05;
  const maxX = window.innerWidth * 0.95;
  const minY = window.innerHeight * 0.12;
  const maxY = window.innerHeight * (IS_TOUCH_DEVICE ? 0.68 : 0.92);

  pointerScreen.x = Math.max(minX, Math.min(maxX, x));
  pointerScreen.y = Math.max(minY, Math.min(maxY, y));
  pointerNDC.x = (pointerScreen.x / window.innerWidth) * 2 - 1;
  pointerNDC.y = -(pointerScreen.y / window.innerHeight) * 2 + 1;
}

function resetAimCenter() {
  setAimScreen(window.innerWidth * 0.5, window.innerHeight * 0.44);
}

renderer.domElement.addEventListener('pointerdown', (e) => {
  if (gameState !== 'playing') return;
  sound.unlock();

  if (e.pointerType === 'touch') {
    if (activeTouchId !== null) return;
    activeTouchId = e.pointerId;
    lastTouchX = e.clientX;
    lastTouchY = e.clientY;
  } else {
    setAimScreen(e.clientX, e.clientY);
  }

  isCharging = true;
  chargeVal = 0;
  chargeReady = false;
  if (renderer.domElement.setPointerCapture) {
    try {
      renderer.domElement.setPointerCapture(e.pointerId);
    } catch (_) {}
  }
});

window.addEventListener('pointermove', (e) => {
  if (gameState !== 'playing') return;
  if (e.pointerType === 'touch') {
    if (!isCharging || e.pointerId !== activeTouchId) return;
    const dx = e.clientX - lastTouchX;
    const dy = e.clientY - lastTouchY;
    lastTouchX = e.clientX;
    lastTouchY = e.clientY;
    setAimScreen(
      pointerScreen.x + dx * TOUCH_SENSITIVITY,
      pointerScreen.y + dy * TOUCH_SENSITIVITY
    );
  } else {
    setAimScreen(e.clientX, e.clientY);
  }
});

window.addEventListener('pointerup', (e) => {
  if (!isCharging) return;
  if (e.pointerType === 'touch' && e.pointerId !== activeTouchId) return;
  activeTouchId = null;
  isCharging = false;
  throwSpear();
  chargeVal = 0;
  chargeReady = false;
});

window.addEventListener('pointercancel', (e) => {
  if (e.pointerType === 'touch' && e.pointerId !== activeTouchId) return;
  activeTouchId = null;
  isCharging = false;
  chargeVal = 0;
  chargeReady = false;
});

elStartBtn.addEventListener('click', startRun);
window.addEventListener('keydown', (e) => {
  if ((e.code === 'Space' || e.code === 'KeyR') && (gameState === 'gameover' || gameState === 'victory' || gameState === 'title')) {
    e.preventDefault();
    startRun();
  }
});

elMuteBtn.addEventListener('click', () => {
  sound.muted = !sound.muted;
  elMuteBtn.textContent = sound.muted ? '🔇 静音' : '🔊 音效';
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(computeSafePixelRatio());
  renderer.setSize(window.innerWidth, window.innerHeight);
  applySafeAreaLayout();
});

// ==========================================
// 11. 主循环（含前后台暂停、上下文丢失处理与自动降档）
// ==========================================
let prevTime = performance.now();
let rafId = null;
let isPaused = false;
let slowFrames = 0;

function stopLoop() {
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
}

function startLoop() {
  if (isPaused || rafId !== null) return;
  prevTime = performance.now();
  rafId = requestAnimationFrame(animate);
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    isPaused = true;
    isCharging = false;
    activeTouchId = null;
    chargeVal = 0;
    chargeReady = false;
    stopLoop();
  } else {
    isPaused = false;
    startLoop();
  }
});

renderer.domElement.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  isPaused = true;
  stopLoop();
});

renderer.domElement.addEventListener('webglcontextrestored', () => {
  isPaused = false;
  startLoop();
});

function animate(now) {
  if (isPaused) {
    rafId = null;
    return;
  }
  rafId = requestAnimationFrame(animate);
  const rawDt = Math.min(0.05, (now - prevTime) / 1000);
  prevTime = now;
  const elapsed = now * 0.001;

  // 连续掉帧时自动降档（关闭阴影 + 限制像素预算），保障移动端流畅交互
  if (qualityTier === 'default' && rawDt > 0.042) {
    slowFrames++;
    if (slowFrames >= 30) {
      qualityTier = 'low';
      renderer.shadowMap.enabled = false;
      renderer.setPixelRatio(computeSafePixelRatio());
      renderer.setSize(window.innerWidth, window.innerHeight);
    }
  } else if (slowFrames > 0) {
    slowFrames = Math.max(0, slowFrames - 1);
  }

  // 顿帧期间减慢逻辑时间，保留震撼打击感
  let dt = rawDt;
  if (hitstopTimer > 0) {
    hitstopTimer -= rawDt;
    dt = rawDt * 0.08;
  }

  updateEnvironment(dt, elapsed);

  // 受伤红闪衰减
  if (damageFlash > 0) {
    damageFlash = Math.max(0, damageFlash - rawDt * 1.8);
    elDamageFlash.style.opacity = String(damageFlash);
  }

  // 镜头微震衰减
  if (shakeIntensity > 0) {
    shakeIntensity = Math.max(0, shakeIntensity - rawDt * 1.4);
  }

  // 蓄力与装填计时
  if (reloadTimer > 0) reloadTimer = Math.max(0, reloadTimer - dt);
  if (throwKick > 0) throwKick = Math.max(0, throwKick - rawDt * 5.2);

  const activeAiming = gameState === 'playing' && isCharging && reloadTimer <= 0;
  if (activeAiming) {
    chargeVal = Math.min(1, chargeVal + rawDt / CHARGE_DURATION);
    if (!chargeReady && chargeVal >= 1) {
      chargeReady = true;
      chargeFx.triggerReadyBurst();
      sound.playChargeReady();
      triggerHaptic('light');
    }
  }

  // 相机轻微 FOV 拉伸 + 瞄准微倾 + 震动（竖屏自动加宽基础 FOV）
  const baseFov = getBaseFov();
  const targetFov = isCharging ? baseFov - chargeVal * 4.5 : baseFov;
  camera.fov += (targetFov - camera.fov) * Math.min(1, rawDt * 10);
  camera.updateProjectionMatrix();

  const sx = (Math.random() - 0.5) * shakeIntensity;
  const sy = (Math.random() - 0.5) * shakeIntensity;
  camera.position.set(camBasePos.x + sx, camBasePos.y + sy, camBasePos.z);
  camera.lookAt(pointerNDC.x * 1.2, 1.0 + pointerNDC.y * 0.65, -18);

  // 第一人称右手标枪姿态（竖屏略微内收，确保手机上清晰可见矛尖与弧形光锥起点）
  const visibleHeld = gameState === 'playing' && reloadTimer < 0.1;
  heldSpearPivot.visible = visibleHeld;
  if (visibleHeld) {
    const isPortrait = window.innerHeight > window.innerWidth;
    const baseHandX = isPortrait ? 0.30 : 0.44;
    const baseHandY = isPortrait ? -0.36 : -0.34;
    const pull = isCharging ? chargeVal : 0;
    const bob = Math.sin(elapsed * 3.2) * 0.012;
    const jitter = chargeReady ? (Math.random() - 0.5) * 0.008 : pull * (Math.random() - 0.5) * 0.003;
    heldSpearPivot.position.set(
      baseHandX + pull * 0.05 + jitter,
      baseHandY + pull * 0.11 + bob + jitter - reloadTimer * 1.2,
      -0.78 + pull * 0.18 - throwKick * 0.35
    );
    heldSpearPivot.rotation.set(
      0.14 + pointerNDC.y * 0.18 + pull * 0.16 - throwKick * 0.3,
      0.14 - pointerNDC.x * 0.24 - pull * 0.06,
      -0.08 - pull * 0.08
    );
  }
  chargeFx.update(rawDt, chargeVal, visibleHeld && isCharging, chargeReady, elapsed);

  // 在右手姿态更新完毕后再刷新 3D 弧形光锥，使光锥尖端严丝合缝从右手矛尖延展
  if (activeAiming) {
    const { origin, velocity } = computeLaunch(false, chargeReady);
    aimGuide.update(origin, velocity, true, chargeVal, chargeReady);
  } else {
    aimGuide.update(camera.position, tmpDir, false, 0, false);
  }

  // ==========================================
  // 波次刷怪逻辑
  // ==========================================
  if (gameState === 'playing') {
    const curWave = WAVES[waveIndex];
    if (curWave) {
      waveTimer += dt;
      while (waveSpawnCursor < curWave.spawns.length && waveTimer >= curWave.spawns[waveSpawnCursor].delay) {
        spawnWolf(curWave.spawns[waveSpawnCursor]);
        waveSpawnCursor++;
      }

      if (waveSpawnCursor >= curWave.spawns.length && activeWolves.length === 0) {
        waveClearDelay += dt;
        if (waveClearDelay >= 1.25) {
          waveIndex++;
          waveTimer = 0;
          waveSpawnCursor = 0;
          waveClearDelay = 0;
          if (waveIndex >= WAVES.length) {
            endRun(true);
          } else {
            updateHud();
            showWaveBanner(WAVES[waveIndex].name, WAVES[waveIndex].subtitle);
            sound.playWaveHorn();
          }
        }
      }
    }
  }

  // ==========================================
  // 更新暗影影狼（奔跑 / 绕行 / 三段式扑击）
  // ==========================================
  const POUNCE_TRIGGER_Z = -4.6;
  const POUNCE_HIT_Z = 3.2;

  for (let i = activeWolves.length - 1; i >= 0; i--) {
    const w = activeWolves[i];

    if (w.flashTimer > 0) {
      w.flashTimer = Math.max(0, w.flashTimer - rawDt * 4.5);
      w.visual.setFlash(w.flashTimer);
    }

    const slowMul = w.slowTimer > 0 ? 0.52 : 1.0;
    if (w.slowTimer > 0) w.slowTimer = Math.max(0, w.slowTimer - dt);

    if (w.state === 'run') {
      const moveSpeed = w.speed * slowMul;
      w.z += dt * moveSpeed;

      // S 形绕行影狼随着逼近逐渐向玩家中心收敛
      let targetX = w.baseX * Math.max(0, Math.min(1, -w.z / 32));
      if (w.strafeAmp > 0) {
        const taper = Math.max(0, Math.min(1, (-w.z - 5) / 28));
        targetX += Math.sin(elapsed * 2.4 + w.strafePhase) * w.strafeAmp * taper;
      }
      const dx = targetX - w.x;
      w.x += dx * Math.min(1, dt * 3.8);

      w.visual.root.position.set(w.x, 0, w.z);
      w.visual.root.rotation.y = Math.atan2(dx, moveSpeed * 0.45) * 0.45;
      w.visual.update(dt, 'run', { speed: 10 + moveSpeed * 0.55 });

      if (w.z >= POUNCE_TRIGGER_Z) {
        w.state = 'pounce';
        w.pounceProgress = 0;
        if (!w.pounceSoundPlayed) {
          w.pounceSoundPlayed = true;
          sound.playWolfLeap();
        }
      }
    } else if (w.state === 'pounce') {
      // 阶段 1 略微蓄力压低，随后加速腾空扑向哨台
      const pounceSpeed = w.pounceProgress < 0.3 ? 0.72 : 1.18;
      w.pounceProgress += dt * pounceSpeed * slowMul;
      const t = Math.min(1, w.pounceProgress);

      w.z = THREE.MathUtils.lerp(POUNCE_TRIGGER_Z, POUNCE_HIT_Z, t);
      w.x = THREE.MathUtils.lerp(w.x, 0, Math.min(1, dt * 4.5));
      w.visual.root.position.set(w.x, 0, w.z);
      w.visual.root.rotation.y = Math.atan2(-w.x, 4.5) * 0.5;
      w.visual.update(dt, 'pounce', { progress: t });

      if (t >= 1 && gameState === 'playing') {
        endRun(false);
        break;
      }
    }
  }

  // ==========================================
  // 更新飞行标枪与命中判定
  // ==========================================
  for (let i = activeSpears.length - 1; i >= 0; i--) {
    const s = activeSpears[i];
    s.prevPos.copy(s.pos);
    s.vel.y += SPEAR_GRAVITY * dt;
    s.pos.addScaledVector(s.vel, dt);
    s.age += dt;

    s.mesh.position.copy(s.pos);
    s.mesh.lookAt(s.pos.clone().add(s.vel));
    s.trail.push(s.pos);

    let spearConsumed = false;

    // 检测是否命中暗影影狼（满蓄力微光贯穿矛可连穿 2 只）
    for (let j = activeWolves.length - 1; j >= 0; j--) {
      const w = activeWolves[j];
      if (s.hitWolves.has(w)) continue;

      w.visual.getHitCenters(tmpHead, tmpBody);
      const sc = w.visual.scaleFactor;

      const headR = 0.58 * sc;
      const bodyR = 0.86 * sc;

      const dHeadSq = distPointToSegmentSq(tmpHead, s.prevPos, s.pos);
      const dBodySq = distPointToSegmentSq(tmpBody, s.prevPos, s.pos);

      if (dHeadSq <= headR * headR || dBodySq <= bodyR * bodyR) {
        s.hitWolves.add(w);
        if (s.hitWolves.size === 1) spearsHit++;

        const isHeadshot = dHeadSq <= headR * headR;
        const isAir = w.state === 'pounce' && w.pounceProgress > 0.35;
        const dmg = (isHeadshot || s.isCharged) ? 2 : 1;
        w.hp -= dmg;

        if (w.hp <= 0) {
          kills++;
          if (isHeadshot) headshots++;
          if (isAir) airKills++;

          const burstColor = s.isCharged ? 0xfff0b5 : (isHeadshot ? 0xffd275 : 0x5aefff);
          spawnBurst(isHeadshot ? tmpHead : tmpBody, burstColor, (isHeadshot || s.isCharged) ? 36 : 24);
          scene.remove(w.visual.root);
          activeWolves.splice(j, 1);

          hitstopTimer = (isHeadshot || isAir || s.isCharged) ? 0.068 : 0.036;
          shakeIntensity = Math.max(shakeIntensity, (isHeadshot || s.isCharged) ? 0.14 : 0.08);
          sound.playHit(isHeadshot || s.isCharged, true);
          triggerHaptic((isHeadshot || isAir || s.isCharged) ? 'heavy' : 'medium');

          if (s.hitWolves.size >= 2) {
            showPopup(tmpHead, '一矛双杀!', 'headshot');
          } else if (isAir) {
            showPopup(tmpHead, '空中绝杀!', 'air');
          } else if (s.isCharged) {
            showPopup(tmpHead, '微光贯穿!', 'headshot');
          } else if (isHeadshot) {
            showPopup(tmpHead, '精准爆头!', 'headshot');
          } else {
            showPopup(tmpBody, '击碎', 'normal');
          }
          updateHud();
        } else {
          // 精英狼未死：减速趔趄 + 标枪直接插在它胸口继续冲锋！
          w.slowTimer = 1.6;
          w.flashTimer = 1.0;
          w.z -= 1.2;
          spawnBurst(tmpBody, 0xff8a4d, 14);
          hitstopTimer = 0.035;
          shakeIntensity = Math.max(shakeIntensity, 0.09);
          sound.playHit(false, false);
          showPopup(tmpBody, '重创!', 'elite');

          const embedded = createSpearMesh();
          embedded.position.set(0, 0.12, 0.08);
          embedded.rotation.set(0.45, Math.PI, 0.15);
          embedded.scale.setScalar(0.85);
          w.visual.attachNode.add(embedded);
        }

        s.pierceLeft--;
        if (s.pierceLeft <= 0) {
          scene.remove(s.mesh);
          s.trail.dispose();
          activeSpears.splice(i, 1);
          spearConsumed = true;
          break;
        }
      }
    }

    if (spearConsumed) continue;

    // 落雪插地残留（帮玩家建立抛物线距离参照，最多保留 14 根）
    if (s.pos.y <= 0.12 || s.age > 4.2) {
      s.trail.dispose();
      activeSpears.splice(i, 1);
      if (s.pos.y <= 0.12) {
        s.mesh.position.y = 0.12;
        stuckSpears.push(s.mesh);
        spawnBurst(s.mesh.position, 0xd8ecff, 8);
        sound.playSnowStick();
        if (stuckSpears.length > 14) {
          const old = stuckSpears.shift();
          scene.remove(old);
        }
      } else {
        scene.remove(s.mesh);
      }
    }
  }

  // ==========================================
  // 更新碎光粒子
  // ==========================================
  for (let i = bursts.length - 1; i >= 0; i--) {
    const b = bursts[i];
    b.life -= rawDt;
    if (b.life <= 0) {
      scene.remove(b.pts);
      b.geo.dispose();
      b.mat.dispose();
      bursts.splice(i, 1);
      continue;
    }
    const arr = b.geo.attributes.position.array;
    for (let k = 0; k < b.velocities.length; k++) {
      const v = b.velocities[k];
      v.y -= 11 * rawDt;
      arr[k * 3] += v.x * rawDt;
      arr[k * 3 + 1] = Math.max(0.05, arr[k * 3 + 1] + v.y * rawDt);
      arr[k * 3 + 2] += v.z * rawDt;
    }
    b.geo.attributes.position.needsUpdate = true;
    b.mat.opacity = b.life / b.maxLife;
  }

  renderer.render(scene, camera);
}

startLoop();
