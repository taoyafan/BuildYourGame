import * as THREE from '../node_modules/three/build/three.module.min.js';
import { buildBattleRoute, createSandTable } from './frontier.js';
import { loadExpedition, saveExpedition, settleExpedition, claimArmory, recordBattleTime, ITEM_NAMES, ITEM_RARITY, saveRunCheckpoint, loadRunCheckpoint, clearRunCheckpoint, canClaimFollowGift, canClaimDailyNoteGift, setDevSandbox, isDevSandbox, makeDevPreset } from './expedition.js';
import { createCanvasUI } from './ui-canvas.js';
import { setupDevTools } from './dev-tools.js';
import { openShareModal, openFollowGuide, openBonusTenPullModal } from './share-follow.js';
import { routePanel, rewardInfo, rewardGroup, paintReward, paintCoinBadge, insignia } from './route-panel.js';
import { createProceduralWolf } from './wolf.js';
import { buildSnowOutpostScene, OUTPOST_SLOTS } from './scene.js';
import {
  createSpearMesh,
  igniteSpearMesh,
  createChargeEffect,
  createAimConeGuide,
  getEffectiveSpread,
  createSpearTrail,
  SPEAR_GRAVITY,
} from './spear.js';
import {
  UPGRADE_CARDS,
  pickUpgradeCards,
  createSupportAlly, createFrostHunterVisual,
  createFrostSpearMesh,
  createTorchThrowerVisual,
  createTorchMesh,
  createFlameGateVisual,
  FLAME_GATE_CONFIG,
  createSpikeBarricadeVisual,
  BARRICADE_CONFIG,
  createSnareTrapsVisual,
  SNARE_CONFIG,
  createFlameShockwave,
} from './roguelike.js';
import {
  OUTPOSTS, CHALLENGE_STAGE_COUNT, CHALLENGE_MODIFIERS, createChallengeStages, getDailyChallengeMod,
  ENEMY_STATS,
  NIGHT_SALARY,
  INTEREST_STEP,
  INTEREST_PER_STEP,
  INTEREST_MAX,
  HEADSHOT_BONUS,
  AIR_KILL_BONUS,
  BOSS_SUMMON_COUNT,
  BOSS_CRYSTAL_COUNT,
  BOSS_CRYSTAL_BONUS,
  SHOP_OFFER_COUNT,
  SHOP_REFRESH_BASE,
  SHOP_REFRESH_STEP,
  HEAL_ITEM,
  getCardPrice,
  getHealPrice,
  rollCrystalValue,
  rollChallengeCrystalValue,
} from './campaign.js';
import { createLootSystem } from './loot.js';
import { sound } from './audio.js';
import {
  applySafeAreaLayout,
  getFollowUiMode,
  getFollowAnchor,
  setKeepScreenOn,
  triggerHaptic,
  setHapticsEnabled,
  isHapticsEnabled,
  loadContainerData,
  saveContainerData,
  submitRankScore as rawSubmitRankScore,
  fetchRankBoard,
} from './xhs-bridge.js';

function submitRankScore(boardId, score) {
  if (isDevSandbox()) return;
  return rawSubmitRankScore(boardId, score);
}
import {
  RANK_BOARDS,
  initProfile,
  getProfileSnapshot,
  setAchievementUnlockListener,
  unlockAchievement,
  recordWaveCleared,
} from './achievements.js';

function updateFollowTipText(mode) {
  const tipEl = document.getElementById('follow-tip');
  if (tipEl) {
    tipEl.textContent =
      mode === 'capsule'
        ? '点右上角「···」关注作者，第一时间获取新据点与更新！'
        : '点右上角人物图标关注作者，第一时间获取新据点与更新！';
  }
  syncAtlasFollowHint();
}

function syncAtlasFollowHint() {
  const hint = document.getElementById('atlas-follow-hint');
  if (!hint) return;
  const canGift = profile ? canClaimFollowGift(profile) : false;
  if (!canGift) {
    hint.hidden = true;
    return;
  }
  const anchor = getFollowAnchor();
  if (anchor.rect && anchor.rect.width > 0) {
    const rightGap = Math.max(8, window.innerWidth - anchor.rect.left + 8);
    hint.style.right = `${Math.ceil(rightGap)}px`;
    hint.style.top = `${Math.max(8, Math.round(anchor.rect.top + (anchor.rect.height - 26) / 2))}px`;
  } else {
    hint.style.right = '14px';
    hint.style.top = '10px';
  }
  hint.textContent = '🎁 关注领 10 连抽 ↗';
  hint.classList.remove('dimmed');
  hint.hidden = false;
}

function launchBonusTenPull(mode, onClosed) {
  openBonusTenPullModal(profile, mode, insignia, () => {
    syncAtlasFollowHint();
    if (panel && !document.getElementById('route-panel').hidden) panel.render();
    if (typeof onClosed === 'function') onClosed();
  });
}

applySafeAreaLayout().then(updateFollowTipText);
window.addEventListener('resize', syncAtlasFollowHint);
const historyReady = initProfile();

// 固定抛物线速度（自然明显弧线，瞄多久弹道都不飘）
const FIXED_SPEAR_SPEED = 28.0;
const FIXED_SPEAR_LOFT = 0.26;
// 普通怪统一从「抬满准星刚好能打中」的最远距离出场（玩家眼前约 32 米），不再 48 米外空等
const NORMAL_SPAWN_Z = -25.8;
const BASE_CHARGE_DURATION = 0.90;
const MAX_FENCE_HP = 3;
const BASE_THROW_COOLDOWN = 0.6;
const SWIFT_THROW_COOLDOWN = 0.35;
const BASE_QUIVER_MAX = 3;
const QUIVER_REGEN_TIME = 1.2;

// 3D 弧形光锥规格（物理散布角与光锥张角 100% 绑定，末端落地或被物体截断）
const BASE_AIM_SPEC = {
  maxGroundFrac: 1.0,
  startRadius: 0.004,
  spreadAngle: 0.015,
};
const AIM_GUIDE_SPEC = Object.assign({}, BASE_AIM_SPEC);

const TOUCH_SENSITIVITY = 1.38;
const IS_TOUCH_DEVICE =
  (typeof window !== 'undefined' && 'ontouchstart' in window) ||
  (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0);

function getBaseFov() {
  return window.innerHeight > window.innerWidth ? 76 : 54;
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
// 2. 大关「雪原前哨」10 个小关（定义见 campaign.js）
// ==========================================
let activePost=OUTPOSTS[0];
let WAVES=activePost.nights;
let daily=false;
let endlessMod=null;
let profile;
let returnFrom=0;
let nextFocus=0;
let freshBeacon=false;
const supports=new Map();
let icePool=null;
let rubbleTime=0;
let drumTime=0;
let drumBuff=0;
let bowTime=0;
let crowTime=0;
let runBattleSec=0;
let nightPickedCrystals=0;
let healBuys=0;
let lastCampBreakdown=null;
let showInterestTip=false;
let rewardTargetGroup='all';
let autoCollectTriggered=false;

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
  renderer = new THREE.WebGLRenderer({
    canvas: globalThis.__WX_MAIN_CANVAS__ || undefined,
    antialias: true,
    powerPreference: 'high-performance',
  });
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

// 统一 Canvas 2D UI 渲染与交互层（战斗 HUD / 飘字 / 高血怪血条 / 波次横幅 / 营地篝火商店）
const uiCanvas = createCanvasUI(renderer);
uiCanvas.resize(window.innerWidth, window.innerHeight, computeSafePixelRatio());

const scene = new THREE.Scene();
const { updateEnvironment } = buildSnowOutpostScene(scene);

const setBattleRoute=buildBattleRoute(scene);
let panel;
let table;
const camera = new THREE.PerspectiveCamera(getBaseFov(), window.innerWidth / window.innerHeight, 0.1, 130);
const camBasePos = OUTPOST_SLOTS.playerEye.clone();
camera.position.copy(camBasePos);
camera.lookAt(0, 0.9, -18);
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

// 教学期专用：光锥末端高亮圈（打中狼＝亮白锁定，没打中＝贴地金环），让玩家知道「要看光的末端」
const tutorialEndRing = new THREE.Mesh(
  new THREE.RingGeometry(0.78, 1.0, 40),
  new THREE.MeshBasicMaterial({
    color: 0xffc860,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: false,
  })
);
tutorialEndRing.frustumCulled = false;
tutorialEndRing.renderOrder = 20;
tutorialEndRing.visible = false;
scene.add(tutorialEndRing);
const tmpMark = new THREE.Vector3();

// ==========================================
// 4. DOM UI 引用
// ==========================================
const elWave = document.getElementById('hud-wave');
const elKills = document.getElementById('hud-kills');
const elHearts = document.getElementById('hud-hearts');
const elEmber = document.getElementById('hud-ember');
const elBossBar = document.getElementById('boss-bar');
const elBossFill = document.getElementById('boss-fill');
const elShopOverlay = document.getElementById('shop-overlay');
const elShopTitle = document.getElementById('shop-title');
const elShopSub = document.getElementById('shop-sub');
const elShopItems = document.getElementById('shop-items');
const elShopRefresh = document.getElementById('shop-refresh');
const elShopGo = document.getElementById('shop-go');
const elQuiver = document.getElementById('hud-quiver');
const elBuilds = document.getElementById('hud-builds');
const elBanner = document.getElementById('wave-banner');
const elBannerTitle = document.getElementById('banner-title');
const elBannerSub = document.getElementById('banner-sub');
const elDamageFlash = document.getElementById('damage-flash');
const elPopupLayer = document.getElementById('popup-layer');
const elUpgradeOverlay = document.getElementById('upgrade-overlay');
const elUpgradeTitle = document.getElementById('upgrade-title');
const elUpgradeCards = document.getElementById('upgrade-cards');
const elOverlay = document.getElementById('overlay');
const elOverlayTitle = document.getElementById('overlay-title');
const elOverlayDesc = document.getElementById('overlay-desc');
const elOverlayStats = document.getElementById('overlay-stats');
const elFollowTip = document.getElementById('follow-tip');
const elTutorialTip = document.getElementById('tutorial-tip');
const elCrystalMark = document.getElementById('crystal-mark');
const elStartBtn = document.getElementById('start-btn');
const elRankBtn = document.getElementById('rank-btn');
const elMuteBtn = document.getElementById('mute-btn');
const elAchToast = document.getElementById('ach-toast');
const elRankModal = document.getElementById('rank-modal');
const elRankClose = document.getElementById('rank-close');
const elTabRank = document.getElementById('tab-rank');
const elTabAch = document.getElementById('tab-ach');
const elRankView = document.getElementById('rank-view');
const elAchView = document.getElementById('ach-view');
const elPeriodRow = document.getElementById('period-row');
const elBoardRow = document.getElementById('board-row');
const elMyRankBar = document.getElementById('my-rank-bar');
const elRankList = document.getElementById('rank-list');
const elAchSummary = document.getElementById('ach-summary');
const elAchList = document.getElementById('ach-list');

// 成就解锁金色 Toast 队列
let achToastTimer = null;
setAchievementUnlockListener((meta) => {
  // 新成就解锁瞬间即上报榜 2，便于观测首杀后中途退出等新手漏斗
  const snap = getProfileSnapshot();
  if (snap.unlockedCount > 0) submitRankScore(2, snap.unlockedCount);
  if (!elAchToast) return;
  elAchToast.textContent = `🏅 成就解锁：${meta.icon} ${meta.name}`;
  elAchToast.classList.add('show');
  if (achToastTimer) clearTimeout(achToastTimer);
  achToastTimer = setTimeout(() => elAchToast.classList.remove('show'), 2600);
});

// 排行榜与成就弹窗交互
let activeRankPeriod = 'all';
let activeRankBoard = 1;

function renderAchView() {
  const snap = getProfileSnapshot();
  elAchSummary.innerHTML = `<span>已达成成就</span><span>${snap.unlockedCount} / ${snap.totalCount}</span>`;
  elAchList.innerHTML = '';
  for (const a of snap.visibleAchievements) {
    const done = !!snap.unlocked[a.id];
    const row = document.createElement('div');
    row.className = done ? 'ach-row done' : 'ach-row';
    row.innerHTML = `
      <div class="ach-icon">${a.icon}</div>
      <div class="ach-info">
        <div class="ach-title">${a.name}</div>
        <div class="ach-desc">${a.desc}</div>
      </div>
      <div class="ach-badge">${done ? '已解锁' : '未解锁'}</div>
    `;
    elAchList.appendChild(row);
  }
}

function formatRankVal(score, boardMeta) {
  if (boardMeta.id === 1) {
    let night = Number(score);
    for (const post of OUTPOSTS) {
      if (night >= 1 && night <= post.nights.length) return `${post.id}-${night} · ${post.name}`;
      night -= post.nights.length;
    }
  }
  if (boardMeta.id === 3 && Number(score) > CHALLENGE_STAGE_COUNT) return `${score} 夜（旧版）`;
  if (boardMeta.format === 'duration') {
    const s = Math.max(0, Math.floor(Number(score) || 0));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return m > 0 ? `${m}分${rem}秒` : `${rem}秒`;
  }
  return `${score} ${boardMeta.unit}`;
}

async function renderRankView() {
  const board = activeRankBoard;
  const period = activeRankPeriod;
  const boardMeta = RANK_BOARDS.find((b) => b.id === board) || RANK_BOARDS[0];
  elRankList.innerHTML = '<div class="empty-msg">正在读取榜单…</div>';
  elMyRankBar.innerHTML = '<span>我的排名：--</span><span>最好成绩：--</span>';

  const res = await fetchRankBoard(board, period);
  if (board !== activeRankBoard || period !== activeRankPeriod) return;
  if (res.status !== 'ok') {
    elRankList.innerHTML = `<div class="empty-msg">${res.message}</div>`;
    return;
  }

  const mine = res.mine || {};
  let myRankText = '未上榜';
  let myScoreText = '--';
  if (mine.status === 'EXACT') {
    myRankText = `第 ${mine.rank} 名`;
    myScoreText = formatRankVal(mine.score, boardMeta);
  } else if (mine.status === 'OVER_LIMIT') {
    myRankText = '500+ 名';
  }
  elMyRankBar.innerHTML = `<span>我的排名：${myRankText}</span><span>最好成绩：${myScoreText}</span>`;

  if (!res.list || res.list.length === 0) {
    elRankList.innerHTML = '<div class="empty-msg">本期还没有守夜人上榜，打一局抢占榜首吧！</div>';
    return;
  }

  elRankList.innerHTML = '';
  for (const item of res.list) {
    const row = document.createElement('div');
    row.className = 'rank-row';
    const nick = item.nickname || '神秘守夜人';
    const numSpan = document.createElement('span');
    numSpan.className = 'rank-num';
    numSpan.textContent = `#${item.rank}`;
    const nameSpan = document.createElement('span');
    nameSpan.className = 'rank-name';
    nameSpan.textContent = nick;
    const valSpan = document.createElement('span');
    valSpan.className = 'rank-val';
    valSpan.textContent = formatRankVal(item.score, boardMeta);
    row.appendChild(numSpan);
    row.appendChild(nameSpan);
    row.appendChild(valSpan);
    elRankList.appendChild(row);
  }
}

function openRankModal(tab = 'rank') {
  elRankModal.classList.remove('hidden');
  const isRank = tab === 'rank';
  elTabRank.classList.toggle('active', isRank);
  elTabAch.classList.toggle('active', !isRank);
  elRankView.classList.toggle('hidden', !isRank);
  elAchView.classList.toggle('hidden', isRank);
  if (isRank) {
    renderRankView();
  } else {
    renderAchView();
  }
}

elRankBtn.addEventListener('click', () => openRankModal('rank'));
elRankClose.addEventListener('click', () => elRankModal.classList.add('hidden'));
elTabRank.addEventListener('click', () => openRankModal('rank'));
elTabAch.addEventListener('click', () => openRankModal('ach'));

elPeriodRow.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-period]');
  if (!btn) return;
  activeRankPeriod = btn.dataset.period;
  elPeriodRow.querySelectorAll('button').forEach((b) => b.classList.remove('active'));
  btn.classList.add('active');
  renderRankView();
});

elBoardRow.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-board]');
  if (!btn) return;
  activeRankBoard = Number(btn.dataset.board) || 1;
  elBoardRow.querySelectorAll('button').forEach((b) => b.classList.remove('active'));
  btn.classList.add('active');
  renderRankView();
});

const elRankShareBtn = document.getElementById('rank-share-btn');
if (elRankShareBtn) {
  elRankShareBtn.addEventListener('click', () => {
    const totalStars = profile && Array.isArray(profile.stars) ? profile.stars.reduce((s, n) => s + (n || 0), 0) : 0;
    const cleared = (profile && profile.cleared) || 0;
    const bestCh = (profile && profile.bestEndlessNight) || 0;
    openShareModal({
      modalTitle: '分享榜单 · 邀好友冲榜',
      badge: '烽火全服榜',
      headline: `主线 ${cleared}/10 · ★${totalStars}`,
      subline: bestCh > 0 ? `挑战模式最高第 ${bestCh} 关` : '正在冲刺全服排行',
      stats: [
        { label: '主线据点', value: `${cleared}/10` },
        { label: '主线总星', value: `★${totalStars}` },
        { label: '挑战最高', value: `第${bestCh}关` },
      ],
      tagline: '抛物线投矛守雪夜，敢来榜上比一比吗？',
      noteTitle: `微光守望已过${cleared}关·${totalStars}星`,
      noteContent: `我在微光守望已经点亮 ${cleared}/10 座据点、拿到 ${totalStars} 星（挑战最高第 ${bestCh} 关）！欢迎来排行榜切磋～ #微光守望`,
      commentText: `我在微光守望主线 ${cleared}/10、总星 ★${totalStars}，挑战最高第 ${bestCh} 关，谁来超越我！`,
    }, {
      profile,
      onNoteReward: () => launchBonusTenPull('note10'),
    });
  });
}

const elAchShareBtn = document.getElementById('ach-share-btn');
if (elAchShareBtn) {
  elAchShareBtn.addEventListener('click', () => {
    const snap = getProfileSnapshot();
    const totalStars = profile && Array.isArray(profile.stars) ? profile.stars.reduce((s, n) => s + (n || 0), 0) : 0;
    openShareModal({
      modalTitle: '炫耀守夜成就',
      badge: '守夜人勋章',
      headline: `已达成 ${snap.unlockedCount} / ${snap.totalCount} 成就`,
      subline: totalStars > 0 ? `累计主线 ★ ${totalStars} 星` : '雪原前线荣耀记录',
      stats: [
        { label: '成就解锁', value: `${snap.unlockedCount}/${snap.totalCount}` },
        { label: '点亮据点', value: `${(profile && profile.cleared) || 0}/10` },
        { label: '累计星数', value: `★${totalStars}` },
      ],
      tagline: '你能解锁微光守望的全部守夜成就吗？',
      noteTitle: `微光守望解锁${snap.unlockedCount}项成就`,
      noteContent: `刚在微光守望解锁了 ${snap.unlockedCount}/${snap.totalCount} 项成就！抛物线投矛塔防超上头～ #微光守望`,
      commentText: `我在微光守望已经解锁 ${snap.unlockedCount}/${snap.totalCount} 项成就啦！`,
    }, {
      profile,
      onNoteReward: () => launchBonusTenPull('note10'),
    });
  });
}

const elAtlasFollowHint = document.getElementById('atlas-follow-hint');
if (elAtlasFollowHint) {
  elAtlasFollowHint.addEventListener('click', () => {
    if (profile && !profile.followHintDismissed) {
      profile.followHintDismissed = true;
      saveExpedition(profile);
    }
    syncAtlasFollowHint();
    openFollowGuide({
      profile,
      onClaimGift: () => {
        launchBonusTenPull('follow10');
        syncAtlasFollowHint();
      },
    });
  });
}

// ==========================================
// 5. 游戏状态 & 局内肉鸽构筑
// ==========================================
let gameState = 'title'; // 'title' | 'playing' | 'upgrade' | 'victory' | 'gameover'
let waveIndex = 0;
let waveTimer = 0;
let waveSpawnCursor = 0;
let waveClearDelay = 0;
let fenceHp = MAX_FENCE_HP;
let kills = 0;
let headshots = 0;
let airKills = 0;
let spearsThrown = 0;
let spearsHit = 0;
let runsPlayed = 0;

// 第一关教学：1 = 投矛教学未毕业，2 = 已毕业（钩爪 + 正常战斗），0 = 非教学关
let tutorialStage = 0;
let piercingLesson = null;
let tutorialTipTimer = 0;
let tutorialTipShown = false;
// 首只教学狼的死亡位置：毕业晶石就掉在它倒下的地方，避免狼在左、晶石在中间
let tutorialKillPos = null;
// 钩爪教学：毕业时掉一颗必现的教学晶石；没抓到会再补，最多 3 颗
let hookTutorialLeft = 0;
let hookTutorialTimer = 0;
let hookTutorialDone = false;
// 钩爪教学是否已放行（抓到了，或补完 3 颗都没抓）：放行后才出第 2 只狼
let hookTutorialCleared = false;

let ownedUpgrades = {};
let runMods = {
  chargeDuration: BASE_CHARGE_DURATION,
  chargedPierce: 2,
  tripleVolley: false,
  throwCooldown: BASE_THROW_COOLDOWN,
  quiverMax: BASE_QUIVER_MAX,
  hasFrostHunter: false,
  hasFlameGate: false,
  hasBarricade: false,
  hasTorchThrower: false,
  hasSnares: false,
};
let quiver = BASE_QUIVER_MAX;
let quiverRegen = 0;
let embers = 0;
let embersEarned = 0;
let crystalsHooked = 0;
let shopOffers = [];
const offeredBlueprints = new Set();
let shopRefreshCost = SHOP_REFRESH_BASE;

let torchThrower = null;
let torchCooldown = 1.6;
let snareTraps = null;
const loot = createLootSystem(scene);

// 钩爪教学晶石：放大 + 竖直光柱 + 14 秒寿命，屏幕上有点击标记
function spawnTutorialCrystal() {
  const px = tutorialKillPos ? tutorialKillPos.x : 0;
  const pz = tutorialKillPos ? tutorialKillPos.z : -6.5;
  loot.spawnCrystal(px, pz, 8, { scale: 1.8, beam: true, life: 14, tutorial: true });
}
// 教学晶石自然过期（没被抓）：1.6 秒后再补一颗；补完 3 颗都没抓就放行，不再卡住出怪
loot.setOnExpire(() => {
  if (hookTutorialDone || gameState !== 'playing') return;
  if (hookTutorialLeft > 0) {
    hookTutorialLeft -= 1;
    hookTutorialTimer = 1.6;
  } else {
    hookTutorialCleared = true;
  }
});

let frostHunter = null;
let frostCooldown = 1.4;
let flameGate = null;
let spikeBarricade = null;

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
const dyingWolves = [];
const activeSpears = [];
const allyBolts = [];
const stuckSpears = [];
const bursts = [];
const shardDebris = [];
const shockwaves = [];

const sharedShardGeo = new THREE.OctahedronGeometry(0.14, 0);
const sharedShadowShardMat = new THREE.MeshStandardMaterial({
  color: 0x263246,
  emissive: 0x3b86c6,
  emissiveIntensity: 0.55,
  roughness: 0.55,
  flatShading: true,
});
const sharedGoldShardMat = new THREE.MeshStandardMaterial({
  color: 0xffd57c,
  emissive: 0xff9a2e,
  emissiveIntensity: 0.85,
  roughness: 0.35,
  flatShading: true,
});
const MAX_SHARD_DEBRIS = 40;
let fovPulse = 0;
let killCombo = 0;
let killComboTimer = 0;

function spawnShards(pos, dirVec, isGold = false, count = 7) {
  const mat = isGold ? sharedGoldShardMat : sharedShadowShardMat;
  const dx = dirVec ? dirVec.x : 0;
  const dz = dirVec ? dirVec.z : -1;
  const len = Math.hypot(dx, dz) || 1;
  const nx = dx / len;
  const nz = dz / len;
  for (let i = 0; i < count; i++) {
    if (shardDebris.length >= MAX_SHARD_DEBRIS) {
      const old = shardDebris.shift();
      scene.remove(old.mesh);
    }
    const mesh = new THREE.Mesh(sharedShardGeo, mat);
    mesh.position.set(
      pos.x + (Math.random() - 0.5) * 0.45,
      Math.max(0.35, pos.y + (Math.random() - 0.3) * 0.4),
      pos.z + (Math.random() - 0.5) * 0.45
    );
    const scale = 0.7 + Math.random() * 0.9;
    mesh.scale.setScalar(scale);
    scene.add(mesh);
    const spread = 2.6 + Math.random() * 3.8;
    shardDebris.push({
      mesh,
      vx: nx * spread + (Math.random() - 0.5) * 3.2,
      vy: 2.2 + Math.random() * 3.4,
      vz: nz * spread + (Math.random() - 0.5) * 3.2,
      rx: (Math.random() - 0.5) * 14,
      ry: (Math.random() - 0.5) * 14,
      age: 0,
      maxAge: 0.38 + Math.random() * 0.24,
      baseScale: scale,
    });
  }
}

function disposeWolfHpBar(w) {
  if (w && w.hpBarEl) {
    w.hpBarEl.remove();
    w.hpBarEl = null;
    w.hpFillEl = null;
  }
}

function syncEnemyHpBars() {
  for (const w of activeWolves) {
    if (w.maxHp < 3 || w.type === 'boss') continue;
    if (w.hp >= w.maxHp) {
      if (w.hpBarEl) w.hpBarEl.style.display = 'none';
      continue;
    }
    if (!w.hpBarEl) {
      const bar = document.createElement('div');
      bar.className = 'enemy-hp-bar';
      const fill = document.createElement('div');
      fill.className = 'enemy-hp-fill';
      bar.appendChild(fill);
      elPopupLayer.appendChild(bar);
      w.hpBarEl = bar;
      w.hpFillEl = fill;
    }
    tmpProj.set(w.x, 1.65 * w.hitScale, w.z).project(camera);
    if (tmpProj.z > 1 || tmpProj.z < -1) {
      w.hpBarEl.style.display = 'none';
      continue;
    }
    const px = (tmpProj.x * 0.5 + 0.5) * window.innerWidth;
    const py = (-tmpProj.y * 0.5 + 0.5) * window.innerHeight;
    w.hpBarEl.style.display = '';
    w.hpBarEl.style.left = `${px.toFixed(1)}px`;
    w.hpBarEl.style.top = `${py.toFixed(1)}px`;
    w.hpFillEl.style.width = `${Math.max(0, Math.min(100, (w.hp / w.maxHp) * 100)).toFixed(1)}%`;
  }
}

// 统一伤害公式：攻击端声明 { rawDmg, isAoe, pierceArmor, isHeadshot, isArbalest }，受击端统一结算
function computeDamage(w, { rawDmg, isAoe = false, pierceArmor = false, isHeadshot = false, isArbalest = false }) {
  if (w.type === 'armor') {
    if (isArbalest) return { dmg: 2, hitArmorFront: false, hitWeakFlank: false, usedHeadshot: false };
    if (w.state !== 'exposed') {
      if (pierceArmor) return { dmg: rawDmg, hitArmorFront: false, hitWeakFlank: false, usedHeadshot: false };
      return { dmg: rawDmg * 0.5, hitArmorFront: true, hitWeakFlank: false, usedHeadshot: false };
    }
    if (isAoe) return { dmg: rawDmg, hitArmorFront: false, hitWeakFlank: false, usedHeadshot: false };
    return { dmg: rawDmg * 1.5, hitArmorFront: false, hitWeakFlank: true, usedHeadshot: false };
  }
  const usedHeadshot = !isAoe && Boolean(isHeadshot);
  const headBonus = usedHeadshot ? (w.type === 'boss' ? 2 : 1) : 0;
  return { dmg: rawDmg + headBonus, hitArmorFront: false, hitWeakFlank: false, usedHeadshot };
}

function startWolfDeath(w, knockDir, isGold = false) {
  disposeWolfHpBar(w);
  const dx = knockDir ? knockDir.x : 0;
  const dz = knockDir ? knockDir.z : -1;
  const len = Math.hypot(dx, dz) || 1;
  w.visual.setFlash(1.0);
  dyingWolves.push({
    visual: w.visual,
    vx: (dx / len) * (w.isElite ? 4.8 : 6.4),
    vy: w.isElite ? 1.5 : 2.1,
    vz: (dz / len) * (w.isElite ? 4.8 : 6.4),
    age: 0,
    duration: 0.2,
    baseScale: w.visual.root.scale.x,
    isGold,
  });
}

function registerKillCombo() {
  if (killComboTimer > 0) killCombo++;
  else killCombo = 1;
  killComboTimer = 2.5;
  return killCombo;
}

const raycaster = new THREE.Raycaster();
const tmpHead = new THREE.Vector3();
const tmpBody = new THREE.Vector3();
const tmpClosest = new THREE.Vector3();
const tmpProj = new THREE.Vector3();
const tmpDir = new THREE.Vector3();
const hookHandWorld = new THREE.Vector3();

// ==========================================
// 光锥求交：每只狼的视觉体表胶囊链（躯干 + 头颈），对象池复用避免每帧 GC
// ==========================================
const GUIDE_BLOCKERS = [];
const gbHip = new THREE.Vector3();
const gbChest = new THREE.Vector3();
const gbNeck = new THREE.Vector3();
const gbHeadC = new THREE.Vector3();

function ensureGuideBlocker(index) {
  let b = GUIDE_BLOCKERS[index];
  if (!b) {
    b = {
      a: new THREE.Vector3(),
      b: new THREE.Vector3(),
      r: 0.25,
      minX: 0,
      maxX: 0,
      minY: 0,
      maxY: 0,
      minZ: 0,
      maxZ: 0,
    };
    GUIDE_BLOCKERS[index] = b;
  }
  return b;
}

function writeGuideBlocker(b, from, to, r) {
  b.a.copy(from);
  b.b.copy(to);
  b.r = r;
  b.minX = Math.min(from.x, to.x) - r;
  b.maxX = Math.max(from.x, to.x) + r;
  b.minY = Math.min(from.y, to.y) - r;
  b.maxY = Math.max(from.y, to.y) + r;
  b.minZ = Math.min(from.z, to.z) - r;
  b.maxZ = Math.max(from.z, to.z) + r;
}

// 只在瞄准时调用：把弹道走廊内的狼整理成胶囊列表，供光锥做末端截断
function buildGuideBlockers(origin, piercedTarget) {
  let n = 0;
  for (let i = 0; i < activeWolves.length; i++) {
    const w = activeWolves[i];
    if (w === piercedTarget) continue;
    const dx = w.x - origin.x;
    const dz = w.z - origin.z;
    if (dz > 3) continue;
    if (dx * dx + dz * dz > 44 * 44) continue;
    w.visual.getBodyChain(gbHip, gbChest, gbNeck, gbHeadC);
    const sc = w.visual.scaleFactor * w.hitScale;
    writeGuideBlocker(ensureGuideBlocker(n++), gbHip, gbChest, 0.26 * sc);
    writeGuideBlocker(ensureGuideBlocker(n++), gbNeck, gbHeadC, 0.2 * sc);
  }
  if (n === 0) return null;
  return GUIDE_BLOCKERS.slice(0, n);
}

function disposeObject3D(obj) {
  if (!obj) return;
  try {
    obj.traverse((child) => {
      if (child.geometry && typeof child.geometry.dispose === 'function') child.geometry.dispose();
      const mat = child.material;
      if (Array.isArray(mat)) mat.forEach((m) => m && typeof m.dispose === 'function' && m.dispose());
      else if (mat && typeof mat.dispose === 'function') mat.dispose();
    });
  } catch {}
}

function removeAndDispose(obj) {
  if (!obj) return;
  scene.remove(obj);
  disposeObject3D(obj);
}

function clearStuckSpears() {
  for (const s of stuckSpears) removeAndDispose(s);
  stuckSpears.length = 0;
}

// ==========================================
// 6. 视觉反馈：碎光粒子、飘字、横幅
// ==========================================
function spawnBurst(pos, colorHex, count = 24) {
  // 限制同时存在的粒子批次，防止无尽模式峰值爆内存
  while (bursts.length >= 24) {
    const old = bursts.shift();
    scene.remove(old.pts);
    old.geo.dispose();
    old.mat.dispose();
  }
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
  uiCanvas.addPopup(x, y, text, kind);
}

let bannerTimeout = null;
const enemyIntel = document.getElementById('enemy-intel');
let lastIntel = '';
function updateEnemyIntel() {
  let hint = '';
  if (gameState === 'playing' && piercingLesson) {
    hint = chargeReady ? (piercingLesson.aligned ? '对准了，松手！' : '让光线穿过两只狼')
      : isCharging ? '继续按住，矛尖发亮即蓄满' : piercingLesson.hint;
  } else if (gameState === 'playing') {
    for (const w of activeWolves) {
      if (w.state === 'howl') { hint = '满蓄命中打断嚎叫！'; break; }
      if (w.state === 'exposed') { hint = '横穿露侧腹，快投！'; break; }
      if (w.type === 'breaker' && w.state === 'blocked' && w.blockSource === 'barricade') {
        hint = '拒马被啃，先打啃障狼'; break;
      }
      if (hint) continue;
      if (w.type === 'armor' && w.crossPlan && w.crossPlan.length > 0) hint = '等披甲兽横穿露侧腹';
      else if (w.type === 'howler' && !w.specialUsed) hint = '蓝鬃狼仰头时满蓄打断';
      else if (w.type === 'boss' && !w.summoned) hint = '瞄准狼王头部';
    }
  }
  if (hint === lastIntel) return;
  lastIntel = hint;
  enemyIntel.textContent = hint;
  enemyIntel.hidden = !hint;
}
function showWaveBanner(title, sub) {
  uiCanvas.showBanner(title, sub || '');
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

function styleWeapon(mesh,id) {
  const tip=mesh.children[2];
  tip.scale.set(id==='blast'?1.9:1,id==='blast'?1.9:1,id==='lance'?1.7:1);
}
function spawnSingleSpear(origin, velocity, isCharged) {
  const mesh = createSpearMesh({ charged: isCharged });
  styleWeapon(mesh, piercingLesson ? 'spear' : profile.weapon);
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
    vel: velocity.clone(),
    isCharged,
    isFlaming: !piercingLesson && profile.weapon==='blast',
    pierceLeft: isCharged ? runMods.chargedPierce : 1,
    hitWolves: new Set(),
    age: 0,
  });
}

function updateQuiverHud() {
  if (!elQuiver) return;
  let html = '';
  for (let i = 0; i < runMods.quiverMax; i++) {
    html += `<span class="q-spear${i < quiver ? '' : ' empty'}"></span>`;
  }
  elQuiver.innerHTML = html;
}

function throwSpear() {
  if (gameState !== 'playing' || reloadTimer > 0 || quiver <= 0) return;

  const isCharged = chargeReady;
  const { origin, velocity } = computeLaunch(true, chargeVal, isCharged);

  if (isCharged && runMods.tripleVolley) {
    const yawAxis = new THREE.Vector3(0, 1, 0);
    const fanAngles = [-0.095, 0, 0.095];
    for (const ang of fanAngles) {
      const v = velocity.clone().applyAxisAngle(yawAxis, ang);
      spawnSingleSpear(origin, v, true);
    }
  } else {
    spawnSingleSpear(origin, velocity, isCharged);
  }

  spearsThrown++;
  quiver--;
  updateQuiverHud();
  reloadTimer = runMods.throwCooldown;
  throwKick = isCharged ? 1.35 : 1.0;
  if (isCharged) shakeIntensity = Math.max(shakeIntensity, 0.055);
  sound.playThrow(isCharged);
}

// ==========================================
// 8. 肉鸽强化系统（同伴 / 烈焰门 / 拒马 / 光锥 / 贯穿 / 齐射）
// ==========================================
function renderBuildChips() {
  if (!elBuilds) return;
  elBuilds.innerHTML = '';
  for (const card of UPGRADE_CARDS) {
    const lv = ownedUpgrades[card.id] || 0;
    if (lv <= 0) continue;
    const chip = document.createElement('div');
    chip.className = 'build-chip';
    insignia(chip, card.id);
    const label = document.createElement('span');
    label.textContent = lv > 1 ? `${card.name} Lv.${lv}` : card.name;
    chip.appendChild(label);
    elBuilds.appendChild(chip);
  }
}

function companionPosition(id) {
  const slot=profile.party.indexOf(id);
  return OUTPOST_SLOTS.allies[[1,0,2,3][Math.max(0,slot)]];
}
function applyUpgradeCard(cardId, silent = false) {
  const nextLv = (ownedUpgrades[cardId] || 0) + 1;
  ownedUpgrades[cardId] = nextLv;

  if (cardId === 'frost_hunter') {
    runMods.hasFrostHunter = true;
    if (!frostHunter) {
      frostHunter = createFrostHunterVisual();
      frostHunter.root.position.copy(companionPosition(cardId));
      scene.add(frostHunter.root);
      frostCooldown = 1.0;
    }
  } else if (cardId === 'flame_gate') {
    runMods.hasFlameGate = true;
    if (!flameGate) {
      flameGate = createFlameGateVisual();
      scene.add(flameGate.root);
    }
  } else if (cardId === 'spike_barricade') {
    runMods.hasBarricade = true;
    rubbleTime = 0;
    if (spikeBarricade) {
      removeAndDispose(spikeBarricade.root);
      spikeBarricade = null;
    }
    spikeBarricade = createSpikeBarricadeVisual();
    scene.add(spikeBarricade.root);
  } else if (cardId === 'rapid_pierce') {
    runMods.chargeDuration = 0.55;
    runMods.chargedPierce = 4;
  } else if (cardId === 'triple_volley') {
    runMods.tripleVolley = true;
  } else if (cardId === 'swift_throw') {
    runMods.throwCooldown = SWIFT_THROW_COOLDOWN;
  } else if (cardId === 'spear_pouch') {
    runMods.quiverMax++;
    quiver = Math.min(runMods.quiverMax, quiver + 1);
    updateQuiverHud();
  } else if (cardId === 'torch_thrower') {
    runMods.hasTorchThrower = true;
    if (!torchThrower) {
      torchThrower = createTorchThrowerVisual();
      torchThrower.root.position.copy(companionPosition(cardId));
      scene.add(torchThrower.root);
      torchCooldown = 1.2;
    }
  } else if (['arbalest','collector','drummer','crow_scout'].includes(cardId)) {
    const ally=createSupportAlly(cardId);
    ally.root.position.copy(companionPosition(cardId));
    supports.set(cardId,ally); scene.add(ally.root);
    if (cardId === 'crow_scout') crowTime = 1.6;
  } else if(cardId==='frost_pool') {
    icePool=new THREE.Mesh(new THREE.CircleGeometry(1,24),new THREE.MeshBasicMaterial({color:0x78d7f7,transparent:true,opacity:0.45,depthWrite:false}));
    icePool.position.set(0,0.09,-12); icePool.rotation.x=-Math.PI/2; icePool.scale.set(3.5,3.1,1); scene.add(icePool);
  } else if (cardId === 'snare_traps') {
    runMods.hasSnares = true;
    if (!snareTraps) {
      snareTraps = createSnareTrapsVisual();
      scene.add(snareTraps.root);
    }
  }

  renderBuildChips();
  if (!silent) {
    sound.playUpgradePick();
    triggerHaptic('medium');
  }
}

function openUpgradeModal() {
  const choices = pickUpgradeCards(ownedUpgrades, 3);
  if (choices.length === 0) {
    openShop();
    return;
  }

  gameState = 'upgrade';
  resetAimGesture();
  aimGuide.update(camera.position, tmpDir, false, 0, false);

  elUpgradeTitle.textContent = `第 ${waveIndex + 1} 关精英奖励 · 免费三选一`;
  elUpgradeCards.innerHTML = '';

  for (const card of choices) {
    const curLv = ownedUpgrades[card.id] || 0;
    const btn = document.createElement('button');
    btn.className = 'u-card';
    btn.type = 'button';
    const lvlBadge = card.maxStacks > 1 ? ` Lv.${curLv + 1}` : '';
    btn.innerHTML = `
      <div class="u-icon">${card.icon}</div>
      <div class="u-body">
        <div class="u-head">
          <span class="u-name">${card.name}${lvlBadge}</span>
          <span class="u-tag">${card.tag}</span>
        </div>
        <div class="u-desc">${card.desc(curLv)}</div>
      </div>
    `;
    btn.addEventListener('click', () => {
      elUpgradeOverlay.classList.add('hidden');
      applyUpgradeCard(card.id);
      openShop();
    });
    elUpgradeCards.appendChild(btn);
  }

  elUpgradeOverlay.classList.remove('hidden');
}

function hideTutorialTip() {
  if (!elTutorialTip) return;
  elTutorialTip.classList.add('done');
  window.setTimeout(() => {
    if (!elTutorialTip || !elTutorialTip.classList.contains('done')) return;
    elTutorialTip.classList.add('hidden');
    elTutorialTip.classList.remove('done');
  }, 420);
}

function advanceToNextWave() {
  waveIndex++;
  waveTimer = 0;
  waveSpawnCursor = 0;
  waveClearDelay = 0;
  nightPickedCrystals = 0;
  autoCollectTriggered = false;
  tutorialStage = 0;
  tutorialKillPos = null;
  hookTutorialLeft = 0;
  hookTutorialTimer = 0;
  hookTutorialDone = true;
  hookTutorialCleared = true;
  hideTutorialTip();
  if (waveIndex >= WAVES.length) {
    endRun(true);
    return;
  }
  gameState = 'playing';
  quiver = runMods.quiverMax;
  quiverRegen = 0;
  updateQuiverHud();
  updateHud();
  const night = WAVES[waveIndex];
  if (night.piercingPair) {
    const formation = piercingFormation(night.piercingPair);
    if (!daily && activePost.id === 1) {
      // 和第一夜一致：重进雪原哨站时保留一穿二教学，先见狼再弹暂停卡
      piercingLesson = {formation, targets:formation.map(spawnWolf), retryDelay:0, aligned:false,
        cardDelay:1.1, hint:'长按蓄力，可一穿二'};
      styleWeapon(heldSpearMesh,'spear');
    } else {
      for (const wolf of formation) spawnWolf({...wolf, hoverLeap:false, speed:5.5, startZ:NORMAL_SPAWN_Z});
    }
  }
  showWaveBanner(night.name, '');
  sound.playWaveHorn();
}

// ==========================================
// 营地篝火商店：小关间隙用余烬购买强化
// ==========================================
let shopOpenedAt = 0;

function getCampCandidateIds() {
  const deployed = (id) => ownedUpgrades[id] || 0;
  const eligible = (ids) => ids.filter((id) => {
    const card = UPGRADE_CARDS.find((c) => c.id === id);
    return card && deployed(id) < card.maxStacks;
  });
  const base = [
    ...eligible(['swift_throw', 'rapid_pierce', 'spear_pouch']),
    ...eligible(profile.party),
    ...(deployed('torch_thrower') ? eligible(['torch_radius', 'torch_haste']) : []),
    ...eligible(profile.blueprints),
  ];
  const unique = [...new Set(base)];
  if ((daily && unique.length < 3) || (!daily && activePost.id >= 4 && unique.length < 2)) {
    for (const fb of ['sharp_spear', 'war_rally']) {
      if (!unique.includes(fb)) unique.push(fb);
    }
  }
  return unique;
}

function rollShopOffers(prevIds = []) {
  const deployed = (id) => ownedUpgrades[id] || 0;
  const eligible = (ids) => ids.filter((id) => {
    const card = UPGRADE_CARDS.find((c) => c.id === id);
    return card && deployed(id) < card.maxStacks;
  });
  const pick = (ids, exclude = []) => {
    const clean = ids.filter((id) => !exclude.includes(id));
    const fresh = prevIds.length ? clean.filter((id) => !prevIds.includes(id)) : clean;
    const src = fresh.length ? fresh : clean;
    return src.length ? src[Math.floor(Math.random() * src.length)] : null;
  };
  const weaponPool = eligible(['swift_throw', 'rapid_pierce', 'spear_pouch']);
  const first = waveIndex === 0 && !daily;
  const weapon = pick(weaponPool);
  let offers;
  if (activePost.id === 1 && !daily) {
    offers = first ? ['swift_throw', 'spear_pouch'] : ['rapid_pierce', pick(eligible(['swift_throw', 'spear_pouch']))];
  } else if (activePost.id === 2 && !daily && deployed('torch_thrower')) {
    offers = [weapon, pick(eligible(['torch_radius', 'torch_haste']))];
  } else {
    const companions = eligible(profile.party);
    const supportPool = [...companions];
    if (deployed('torch_thrower')) supportPool.push(...eligible(['torch_radius', 'torch_haste']));
    const plans = eligible(profile.blueprints);
    const freshPlans = plans.filter((id) => !offeredBlueprints.has(id));
    const blueprint = pick(freshPlans.length ? freshPlans : plans);
    if (activePost.id === 3 && !daily) {
      offers = [weapon, first && plans.includes('spike_barricade') ? 'spike_barricade' : pick([...plans, ...supportPool])];
    } else {
      if (blueprint) offeredBlueprints.add(blueprint);
      const ally = (first && activePost.id === 5 ? companions[0] : null) || pick(supportPool);
      offers = [weapon, ally, blueprint];
      if (profile.party.length === 4 && activePost.id >= 8) {
        offers.push(pick(companions, [ally].filter(Boolean)));
      }
    }
  }
  const uniqueOffers = [...new Set(offers.filter(Boolean))];
  const targetCount = (activePost.id <= 3 && !daily) ? 2 : 3;
  const allCandidates = getCampCandidateIds();
  while (uniqueOffers.length < targetCount) {
    const extra = pick(allCandidates, uniqueOffers);
    if (!extra) break;
    uniqueOffers.push(extra);
  }
  // 刷新时若还有其他候选且整组与上轮完全相同，尝试替换其中一张
  if (prevIds.length && uniqueOffers.length && uniqueOffers.every((id) => prevIds.includes(id))) {
    const alt = allCandidates.find((id) => !uniqueOffers.includes(id));
    if (alt) uniqueOffers[uniqueOffers.length - 1] = alt;
  }
  shopOffers = uniqueOffers.map((id) => {
    const card = UPGRADE_CARDS.find((c) => c.id === id);
    return { card, price: getCardPrice(card, ownedUpgrades), level: ownedUpgrades[id] || 0, sold: false };
  });
}

function canRefreshShop() {
  const shown = shopOffers.map((o) => o.card.id);
  const all = getCampCandidateIds();
  if (all.some((id) => !shown.includes(id))) return true;
  // 后期兜底卡等可叠加卡买完后也允许刷新补货，避免有晶石花不出去
  return shopOffers.some((o) => o.sold && (ownedUpgrades[o.card.id] || 0) < o.card.maxStacks);
}

function persistRunCheckpoint() {
  if (!activePost) return;
  saveRunCheckpoint({
    postId: activePost.id,
    daily,
    endlessModId: endlessMod ? endlessMod.id : '',
    waveIndex,
    fenceHp,
    embers,
    embersEarned,
    healBuys,
    lastCampBreakdown,
    kills,
    headshots,
    airKills,
    spearsThrown,
    spearsHit,
    ownedUpgrades: { ...ownedUpgrades },
    offeredBlueprints: [...offeredBlueprints],
    runBattleSec: Math.floor(runBattleSec),
  });
}

function openShop(fromResume = false) {
  gameState = 'shop';
  resetAimGesture();
  clearStuckSpears();
  loot.clear();
  aimGuide.update(camera.position, tmpDir, false, 0, false);
  showInterestTip = false;
  if (!fromResume) {
    const interest = Math.min(INTEREST_MAX, Math.floor(embers / INTEREST_STEP) * INTEREST_PER_STEP);
    const salary = NIGHT_SALARY;
    const collectorBonus = ownedUpgrades.collector ? 8 : 0;
    const bonusTotal = salary + interest + collectorBonus;
    embers += bonusTotal;
    embersEarned += bonusTotal;
    if (interest > 0 && !profile.interestSeen) {
      showInterestTip = true;
      profile.interestSeen = true;
      saveExpedition(profile);
    }
    lastCampBreakdown = {
      picked: nightPickedCrystals,
      salary,
      interest,
      collector: collectorBonus,
    };
  }
  shopRefreshCost = SHOP_REFRESH_BASE;
  rollShopOffers();
  elShopTitle.textContent = '营地';
  elShopGo.textContent = `迎战第 ${waveIndex + 2} ${daily ? '关' : '夜'}`;
  const shopProg = document.getElementById('shop-progress');
  if (shopProg) {
    if (daily) {
      shopProg.innerHTML = '';
    } else {
      let nodes = '';
      for (let i = 0; i < WAVES.length; i++) {
        const kind = WAVES[i].kind;
        const cls = ['lv-node'];
        if (kind === 'elite' || kind === 'boss') cls.push(kind);
        if (i <= waveIndex) cls.push('done');
        else if (i === waveIndex + 1) cls.push('cur');
        nodes += `<span class="${cls.join(' ')}"></span>`;
      }
      shopProg.innerHTML = `<span>${activePost.name} ${waveIndex + 1}/${WAVES.length}</span>${nodes}`;
    }
  }
  document.getElementById('withdraw').hidden = !canAbandon();
  shopOpenedAt = performance.now();
  renderShop();
  elShopOverlay.classList.add('hidden');
  persistRunCheckpoint();
}

function makeShopRow(cardId, name, tag, desc, cost, sold) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'u-card' + (sold ? ' sold' : embers < cost ? ' poor' : '');
  btn.disabled = sold || embers < cost;
  btn.innerHTML = `
    <div class="u-icon"></div>
    <div class="u-body">
      <div class="u-head">
        <span class="u-name">${name}</span>
        <span class="u-tag">${tag}</span>
      </div>
      <div class="u-desc">${desc}</div>
    </div>
    <div class="u-price">${sold ? '已购' : `${cost} 💎`}</div>
  `;
  insignia(btn.querySelector('.u-icon'), cardId);
  return btn;
}

function renderShop() {
  elShopSub.textContent = `💎 ${embers}`;
  const incomeEl = document.getElementById('shop-income');
  if (incomeEl) {
    if (lastCampBreakdown) {
      const parts = [];
      if (lastCampBreakdown.picked > 0) parts.push(`拾取 +${lastCampBreakdown.picked}`);
      if (lastCampBreakdown.salary > 0) parts.push(`固定 +${lastCampBreakdown.salary}`);
      if (lastCampBreakdown.interest > 0) parts.push(`利息 +${lastCampBreakdown.interest}`);
      if (lastCampBreakdown.collector > 0) parts.push(`采集员 +${lastCampBreakdown.collector}`);
      incomeEl.textContent = parts.join(' · ');
    } else {
      incomeEl.textContent = '';
    }
  }
  const campHint = document.getElementById('camp-hint');
  campHint.textContent = showInterestTip ? '每存 10 晶石过夜 +2 利息（上限 +6）' : '';
  campHint.hidden = !campHint.textContent;
  elShopItems.innerHTML = '';
  for (const offer of shopOffers) {
    const card = offer.card;
    const curLv = offer.level;
    const lvlBadge = card.maxStacks > 1 ? ' Lv.' + (curLv + 1) : '';
    const price = offer.price;
    const btn = makeShopRow(card.id, card.name + lvlBadge, card.tag, card.desc(curLv), price, offer.sold);
    btn.addEventListener('click', () => {
      if (performance.now() - shopOpenedAt < 500) return;
      if (offer.sold || embers < price) return;
      embers -= price;
      offer.sold = true;
      applyUpgradeCard(card.id);
      updateHud();
      renderShop();
      persistRunCheckpoint();
    });
    elShopItems.appendChild(btn);
  }
  if (fenceHp < MAX_FENCE_HP) {
    const healCost = getHealPrice(healBuys);
    const healBtn = makeShopRow(HEAL_ITEM.id, HEAL_ITEM.name, HEAL_ITEM.tag, HEAL_ITEM.desc, healCost, false);
    healBtn.addEventListener('click', () => {
      if (performance.now() - shopOpenedAt < 500) return;
      if (embers < healCost || fenceHp >= MAX_FENCE_HP) return;
      embers -= healCost;
      healBuys++;
      fenceHp++;
      sound.playUpgradePick();
      updateHud();
      renderShop();
      persistRunCheckpoint();
    });
    elShopItems.appendChild(healBtn);
  }
  elShopRefresh.hidden=activePost.id<=2 && !daily;
  const refreshable = canRefreshShop();
  elShopRefresh.textContent = refreshable ? `刷新 · ${shopRefreshCost} 💎` : '已无更多可刷';
  elShopRefresh.disabled = !refreshable || embers < shopRefreshCost;
  elShopRefresh.style.opacity = elShopRefresh.disabled ? '0.45' : '1';
}

elShopRefresh.addEventListener('click', () => {
  if (performance.now() - shopOpenedAt < 500) return;
  if (gameState !== 'shop' || !canRefreshShop() || embers < shopRefreshCost) return;
  const prevIds = shopOffers.map((o) => o.card.id);
  embers -= shopRefreshCost;
  shopRefreshCost += SHOP_REFRESH_STEP;
  rollShopOffers(prevIds);
  updateHud();
  renderShop();
  persistRunCheckpoint();
});

elShopGo.addEventListener('click', () => {
  if (gameState !== 'shop') return;
  elShopOverlay.classList.add('hidden');
  advanceToNextWave();
});

function fireFrostBolt(targetWolf, shooter=frostHunter, kind='frost') {
  if (!shooter) return;
  shooter.triggerThrow();

  const origin = shooter.root.position.clone().add(new THREE.Vector3(0.32, 1.25, -0.35));
  const distZ = Math.abs(targetWolf.z - origin.z);
  const flightTime = Math.max(0.38, Math.min(1.1, distZ / 22));
  const predZ = Math.min(-2.5, targetWolf.z + targetWolf.speed * 0.55 * flightTime);
  const targetPos = new THREE.Vector3(targetWolf.x, 0.9, predZ);

  const vel = new THREE.Vector3(
    (targetPos.x - origin.x) / flightTime,
    (targetPos.y - origin.y - 0.5 * SPEAR_GRAVITY * flightTime * flightTime) / flightTime,
    (targetPos.z - origin.z) / flightTime
  );

  const mesh = createFrostSpearMesh();
  if(kind==='arbalest') mesh.scale.set(1.4,1.4,1.6);
  mesh.position.copy(origin);
  mesh.lookAt(origin.clone().add(vel));
  scene.add(mesh);

  allyBolts.push({
    kind,
    mesh,
    pos: origin.clone(),
    prevPos: origin.clone(),
    vel,
    age: 0,
  });
}

function fireTorch(targetWolf) {
  if (!torchThrower) return;
  torchThrower.triggerThrow();

  const origin = torchThrower.root.position.clone().add(new THREE.Vector3(0.32, 1.25, -0.35));
  const flightTime = Math.max(0.45, Math.min(1.2, Math.abs(targetWolf.z - origin.z) / 20));
  const predZ = Math.min(-2.5, targetWolf.z + targetWolf.speed * 0.55 * flightTime);
  const targetPos = new THREE.Vector3(targetWolf.x, 0.3, predZ);
  const vel = new THREE.Vector3(
    (targetPos.x - origin.x) / flightTime,
    (targetPos.y - origin.y - 0.5 * SPEAR_GRAVITY * flightTime * flightTime) / flightTime,
    (targetPos.z - origin.z) / flightTime
  );

  const mesh = createTorchMesh();
  mesh.position.copy(origin);
  scene.add(mesh);
  allyBolts.push({ kind: 'torch', mesh, pos: origin.clone(), prevPos: origin.clone(), vel, age: 0 });
}

// 统一结算击杀：直接击杀不给晶石，战场晶石 100% 通过地面随机晶石拾取飘字获得
function rewardKill(w, isHeadshot = false, isAir = false) {
  unlockAchievement('first_kill');
  if (w.isReinforcement) return;
  const stats = ENEMY_STATS[w.type] || ENEMY_STATS.straight;
  // 教学期不掉随机晶石：记下首只狼倒下的位置，毕业晶石就掉在这里
  if (tutorialStage === 1) {
    tutorialKillPos = { x: w.x, z: w.z };
  } else if (w.type === 'boss') {
    // 暗影狼王击杀固定爆出 3 颗大晶石
    for (let i = 0; i < BOSS_CRYSTAL_COUNT; i++) {
      const offset = i - (BOSS_CRYSTAL_COUNT - 1) / 2;
      const val = rollCrystalValue(BOSS_CRYSTAL_BONUS);
      loot.spawnCrystal(w.x + offset * 0.9, w.z - Math.abs(offset) * 0.5, val, { beam: true, scale: 1.25 });
    }
  } else {
    const drop = WAVES[waveIndex]?.crystalDrop || null;
    const precision = isHeadshot || isAir;
    const chance = Math.min(1, drop
      ? stats.crystalChance * drop.chanceScale * (precision ? 1.2 : 1)
      : stats.crystalChance + (precision ? 0.2 : 0));
    if (Math.random() < chance) {
      const bonus = (isHeadshot ? HEADSHOT_BONUS : 0) + (isAir ? AIR_KILL_BONUS : 0);
      const val = drop ? rollChallengeCrystalValue(drop.meanValue) : rollCrystalValue(bonus);
      loot.spawnCrystal(w.x, w.z, val, { beam: true });
    }
  }
  if (w.type === 'boss') {
    unlockAchievement('boss_kill');
    elBossBar.classList.add('hidden');
  }
}

function triggerFlameExplosion(centerPos, radius = 3.85, dmg = 2, fromTorch = false, maxTargets = Infinity, canInterruptHowl = false) {
  shockwaves.push(createFlameShockwave(scene, centerPos, radius));
  spawnBurst(centerPos, 0xff7724, fromTorch ? 20 : 34);
  sound.playFlameBoom();
  shakeIntensity = Math.max(shakeIntensity, fromTorch ? 0.06 : 0.16);
  if (!fromTorch) triggerHaptic('heavy');

  const hitList = [];
  for (let j = 0; j < activeWolves.length; j++) {
    const w = activeWolves[j];
    const dx = w.x - centerPos.x;
    const dz = w.z - centerPos.z;
    const d2 = dx * dx + dz * dz;
    if (d2 <= radius * radius) hitList.push({ w, d2 });
  }
  if (Number.isFinite(maxTargets) && hitList.length > maxTargets) {
    hitList.sort((a, b) => a.d2 - b.d2);
    hitList.length = maxTargets;
  }

  let boomKills = 0;
  let clanged = false;
  for (const item of hitList) {
    const w = item.w;
    const idx = activeWolves.indexOf(w);
    if (idx < 0) continue;
    const res = computeDamage(w, { rawDmg: dmg, isAoe: true, pierceArmor: false, isHeadshot: false });
    w.hp -= res.dmg;
    if (canInterruptHowl && w.state === 'howl') {
      w.state = 'run';
      w.visual.root.rotation.x = 0;
      showPopup(new THREE.Vector3(w.x, 1.3, w.z), '呼援已打断', 'headshot');
    }
    w.flashTimer = 1.0;
    if (res.hitArmorFront) {
      const p = new THREE.Vector3(w.x, 1.05, w.z);
      spawnBurst(p, 0xd8e8ff, 10);
      if (!clanged) {
        clanged = true;
        sound.playArmorClang();
      }
      showPopup(p, '甲板减伤', 'clang');
    }
    if (w.hp <= 0) {
      kills++;
      boomKills++;
      rewardKill(w);
      const diePos = new THREE.Vector3(w.x, 0.95, w.z);
      const away = new THREE.Vector3(w.x - centerPos.x, 0, w.z - centerPos.z - 0.6);
      spawnBurst(diePos, 0xff9b42, 18);
      spawnShards(diePos, away, !fromTorch, 6);
      startWolfDeath(w, away, !fromTorch);
      activeWolves.splice(idx, 1);
    } else {
      onWolfHurt(w);
    }
  }
  if (boomKills > 0) {
    if (!fromTorch) unlockAchievement('flame_boom');
    showPopup(centerPos, boomKills >= 2 ? `烈焰连爆 ×${boomKills}!` : '烈焰爆燃!', 'headshot');
  }
  updateHud();
}

// 未死亡的受伤：更新狼王血条，半血召唤狼群
function onWolfHurt(w) {
  if (w.type !== 'boss') return;
  elBossFill.style.width = `${Math.max(0, (w.hp / w.maxHp) * 100)}%`;
  if (!w.summoned && w.hp <= w.maxHp / 2) {
    w.summoned = true;
    showWaveBanner('狼王召唤狼群！', '');
    for (let k = 0; k < BOSS_SUMMON_COUNT; k++) {
      spawnWolf({ x: k % 2 === 0 ? -3.0 + k * 0.4 : 3.0 - k * 0.4, type: 'straight', speed: 8.6 + k * 0.3, isReinforcement: true });
    }
  }
}

function damageFence(wolfIndex) {
  const w = activeWolves[wolfIndex];

  if (w && w.type === 'boss') {
    // 狼王落地后可持续被攻击，短退蓄势再扑。
    spawnBurst(new THREE.Vector3(0, 2.2, 3.8), 0xff5a45, 30);
    w.state = 'recover';
    w.actionTime = 3;
    w.pounceZ = -3.8;
    w.pounceProgress = 0;
    w.pounceSoundPlayed = false;
    w.visual.root.rotation.y = 0;
  } else if (w) {
    spawnBurst(new THREE.Vector3(w.x, 2.0, 3.8), 0xff5a45, 22);
    disposeWolfHpBar(w);
    removeAndDispose(w.visual.root);
    activeWolves.splice(wolfIndex, 1);
  }
  fenceHp = Math.max(0, fenceHp - 1);
  damageFlash = 0.88;
  shakeIntensity = 0.34;
  sound.playFenceHit();
  triggerHaptic('heavy');
  updateHud();
  if (elHearts) {
    elHearts.classList.remove('hit');
    void elHearts.offsetWidth;
    elHearts.classList.add('hit');
  }

  if (fenceHp <= 0) {
    endRun(false);
  } else {
    showWaveBanner('被扑中！剩余 '+fenceHp+' 颗心', '');
  }
}

// ==========================================
// 9. 生成暗影影狼 & 清理关卡
// ==========================================
function addEnemyTraits(visual, type) {
  if (!['breaker', 'howler', 'armor'].includes(type)) return;
  if (type === 'howler') {
    const material = new THREE.MeshStandardMaterial({ color: 0x6898b6, flatShading: true, roughness: 0.55 });
    for (let i = 0; i < 7; i++) {
      const plate = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.42, 5), material);
      const angle = (i * Math.PI * 2) / 7;
      plate.position.set(Math.sin(angle) * 0.26, 0.15 + Math.cos(angle) * 0.18, 0.17);
      plate.rotation.z = -angle;
      visual.attachNode.add(plate);
    }
    return;
  }
  if (type === 'armor') {
    // 披甲兽：冷银锻钢肩/前甲（高金属度反光），侧腹与背部裸露以呼应横穿露侧腹机制
    const material = new THREE.MeshStandardMaterial({
      color: 0xb6c7d2,
      emissive: 0x1a2634,
      emissiveIntensity: 0.25,
      metalness: 0.72,
      roughness: 0.28,
      flatShading: true,
    });
    for (let i = 0; i < 3; i++) {
      const plate = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), material);
      const angle = (i * Math.PI * 2) / 3;
      plate.position.set(Math.sin(angle) * 0.26, 0.15 + Math.cos(angle) * 0.18, 0.17);
      plate.scale.set(1.25, 0.85, 0.75);
      visual.attachNode.add(plate);
    }
    return;
  }
  // 啃障兽：大幅加粗的前突巨型攻城双角 + 赤橙粗壮肩刺，远景轮廓极具破坏感
  const hornMat = new THREE.MeshStandardMaterial({
    color: 0xf4d8a8,
    emissive: 0x3b2612,
    emissiveIntensity: 0.35,
    roughness: 0.45,
    flatShading: true,
  });
  const crestMat = new THREE.MeshStandardMaterial({
    color: 0xd85830,
    emissive: 0x3a1208,
    emissiveIntensity: 0.35,
    roughness: 0.62,
    flatShading: true,
  });
  for (const side of [-1, 1]) {
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.19, 1.25, 5), hornMat);
    horn.position.set(side * 0.34, 0.28, 0.72);
    horn.rotation.x = Math.PI / 2.25;
    horn.rotation.z = side * -0.26;
    visual.attachNode.add(horn);

    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.68, 5), crestMat);
    spike.position.set(side * 0.42, 0.46, 0.02);
    spike.rotation.z = side * -0.42;
    visual.attachNode.add(spike);
  }
  const dorsalCrest = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.72, 5), crestMat);
  dorsalCrest.position.set(0, 0.58, -0.18);
  dorsalCrest.rotation.x = -0.35;
  visual.attachNode.add(dorsalCrest);
  const jawBand = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.24, 0.32), crestMat);
  jawBand.position.set(0, 0.08, 0.42);
  visual.attachNode.add(jawBand);
}
function spawnWolf(cfg) {
  const stats = ENEMY_STATS[cfg.type] || ENEMY_STATS.straight;
  const isElite = cfg.type !== 'straight' && cfg.type !== 'strafe';
  const visual = createEnemyVisual(isElite ? 'elite' : 'normal');
  addEnemyTraits(visual,cfg.type);
  visual.root.scale.setScalar(stats.hitScale);
  const startZ = typeof cfg.startZ === 'number' ? cfg.startZ : NORMAL_SPAWN_Z;
  visual.root.position.set(cfg.x, 0, startZ);
  // 32 米处也可能在雾里，给一团暗影提示，避免凭空出现
  spawnBurst(new THREE.Vector3(cfg.x, 0.9, startZ), cfg.summonedByHowler ? 0x52e0ff : 0x6f9fd8, cfg.summonedByHowler ? 22 : 14);
  if (cfg.summonedByHowler) {
    const crestMat = new THREE.MeshBasicMaterial({ color: 0x5aefff, transparent: true, opacity: 0.85 });
    const mark = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), crestMat);
    mark.position.set(0, 0.45, 0.05);
    visual.attachNode.add(mark);
  }
  scene.add(visual.root);

  const laneX = cfg.fixedX ?? (cfg.type === 'boss' ? 0 : Math.max(-2.4, Math.min(2.4, cfg.x * 0.7)));
  const health = cfg.type === 'boss' ? (cfg.hp ?? stats.hp) : stats.hp;
  const armorCrosses = cfg.type === 'armor'
    ? (typeof cfg.crosses === 'number' ? cfg.crosses : 1)
    : 0;
  const crossPlan = armorCrosses >= 2 ? [-21, -11] : armorCrosses === 1 ? [-15] : [];
  const wolf = {
    visual,
    type: cfg.type,
    isElite,
    isReinforcement: Boolean(cfg.isReinforcement),
    hp: health,
    maxHp: health,
    hitScale: stats.hitScale,
    feintsLeft: cfg.type === 'alpha' ? 1 : 0,
    feintTimer: 0,
    specialUsed:false, actionTime:0, bypass:0,
    crossPlan,
    crossStartX: laneX,
    crossTargetX: laneX,
    crossDuration: 2.1,
    crossProgress: 0,
    hpBarEl: null,
    hpFillEl: null,
    summoned: false,
    snared: false,
    blockSource: '',
    baseX: laneX,
    x: laneX,
    z: startZ,
    speed: cfg.speed,
    strafePhase: Math.random() * Math.PI * 2,
    strafeAmp: cfg.type === 'strafe' ? 1.4 + Math.random() * 0.5 : 0,
    state: cfg.hoverLeap ? 'hover' : 'run', // 'run' | 'blocked' | 'feint' | 'pounce' | 'hover'
    hoverProgress: 0,
    blockTimer: 0,
    passedBarricade: false,
    pounceProgress: 0,
    pounceStartX: laneX,
    pounceTargetX: laneX,
    slowTimer: 0,
    flashTimer: 0,
    pounceSoundPlayed: false,
    // 教学狼把起跳点后移，给新手更长的瞄准时间
    pounceZ: typeof cfg.pounceZ === 'number' ? cfg.pounceZ : -4.6,
  };
  activeWolves.push(wolf);
  if (cfg.type === 'boss') {
    elBossFill.style.width = '100%';
    elBossBar.classList.remove('hidden');
  }
  return wolf;
}

function piercingFormation({frontX, frontZ, backZ, backSpread=0}) {
  // 前狼跃起悬停在空中，后狼沿矛尖射线共线站在后方地面；前高后低顺着抛物线下坠，画面上也自然分开。
  const tip = handTipAnchor.getWorldPosition(new THREE.Vector3());
  const backX = tip.x + (frontX - tip.x) * (backZ - tip.z) / (frontZ - tip.z) - backSpread;
  return [[frontX,frontZ,true],[backX,backZ,false]].map(([x,z,hoverLeap])=>({
    type:'straight', speed:0, x, fixedX:x, startZ:z, hoverLeap,
  }));
}

const headHitRadius = 0.58;
const bodyHitRadius = 0.86;
function aimsThroughPair(origin, velocity) {
  // 在命中球所在的深度取抛物线高度，留出散布、逐帧积分和呼吸动作的余量。
  function crosses(center, radius) {
    const t=(center.z-origin.z)/velocity.z;
    if (t<=0) return false;
    const dx=origin.x+velocity.x*t-center.x;
    const dy=origin.y+velocity.y*t+0.5*SPEAR_GRAVITY*t*t-center.y;
    return dx*dx+dy*dy < (radius-0.24)**2;
  }
  return piercingLesson.targets.every(w=>{
    if (w.hp<=0) return false;
    w.visual.getHitCenters(tmpHead,tmpBody);
    return crosses(tmpHead,headHitRadius) || crosses(tmpBody,bodyHitRadius);
  });
}

function updatePiercingLesson(dt) {
  const lesson = piercingLesson;
  if (lesson.cardDelay > 0) {
    lesson.cardDelay -= dt;
    if (lesson.cardDelay <= 0) fieldCard('一穿二', '长按蓄满，一矛能穿透两只狼。', '开打');
    return;
  }
  if (!lesson.targets.some(w => w.hp <= 0)) return;
  // 让已经击中第一只狼的矛先飞过后狼，再补回缺失的目标。
  const backZ = Math.min(...lesson.targets.map(w => w.z));
  if (activeSpears.some(s => s.isCharged && s.hitWolves.size && s.pos.z > backZ - 2)) return;
  lesson.retryDelay += dt;
  if (lesson.retryDelay < 0.45) return;
  const pair = lesson.formation;
  lesson.targets = lesson.targets.map((w,i) => w.hp > 0 ? w : spawnWolf(pair[i]));
  lesson.retryDelay = 0;
  lesson.hint = '再试一次：蓄满后一穿二';
}

function finishPiercingLesson() {
  for (const wolf of piercingLesson.targets) {
    kills++;
    rewardKill(wolf);
  }
  piercingLesson = null;
  profile.seen.push('piercing-pair');
  saveExpedition(profile);
  styleWeapon(heldSpearMesh,profile.weapon);
  unlockAchievement('multi_pierce');
  showWaveBanner('一矛穿双狼！','');
}

function clearEntities() {
  for(const ally of supports.values()) removeAndDispose(ally.root);
  supports.clear();
  if(icePool) { scene.remove(icePool); icePool.geometry.dispose(); icePool.material.dispose(); icePool=null; }
  rubbleTime=0; drumTime=0; drumBuff=0; bowTime=0;
  uiCanvas.clearPopups();
  for (const w of activeWolves) {
    disposeWolfHpBar(w);
    removeAndDispose(w.visual.root);
  }
  activeWolves.length = 0;

  for (const dw of dyingWolves) removeAndDispose(dw.visual.root);
  dyingWolves.length = 0;

  for (const sd of shardDebris) scene.remove(sd.mesh);
  shardDebris.length = 0;
  fovPulse = 0;
  killCombo = 0;
  killComboTimer = 0;

  for (const s of activeSpears) {
    removeAndDispose(s.mesh);
    s.trail.dispose();
  }
  activeSpears.length = 0;

  for (const b of allyBolts) removeAndDispose(b.mesh);
  allyBolts.length = 0;

  clearStuckSpears();

  for (const b of bursts) {
    scene.remove(b.pts);
    b.geo.dispose();
    b.mat.dispose();
  }
  bursts.length = 0;

  // 冲击环的网格直接挂在 scene 上：必须显式移除，否则重开后永久留在雪地上
  for (const sw of shockwaves) sw.dispose();
  shockwaves.length = 0;

  tutorialEndRing.visible = false;

  if (frostHunter) {
    scene.remove(frostHunter.root);
    frostHunter = null;
  }
  if (flameGate) {
    scene.remove(flameGate.root);
    flameGate = null;
  }
  if (spikeBarricade) {
    scene.remove(spikeBarricade.root);
    spikeBarricade = null;
  }
  if (torchThrower) {
    scene.remove(torchThrower.root);
    torchThrower = null;
  }
  if (snareTraps) {
    scene.remove(snareTraps.root);
    snareTraps = null;
  }
  loot.clear();
  elBossBar.classList.add('hidden');
}

function updateHud() {
  let nodes = '';
  for (let i = 0; i < WAVES.length; i++) {
    const kind = WAVES[i].kind;
    const cls = ['lv-node'];
    if (kind === 'elite' || kind === 'boss') cls.push(kind);
    if (i < waveIndex) cls.push('done');
    else if (i === waveIndex) cls.push('cur');
    nodes += `<span class="${cls.join(' ')}"></span>`;
  }
  if (daily) {
    elWave.textContent = `挑战 · 第 ${waveIndex + 1} 关 / 共 ${WAVES.length} 关`;
  } else {
    elWave.innerHTML = `${activePost.name} ${Math.min(waveIndex + 1, WAVES.length)}/${WAVES.length} ${nodes}`;
  }
  elKills.textContent = `击退 ${kills}`;
  if (elEmber) elEmber.textContent = `💎 ${embers}`;
  if (elHearts) {
    let hearts = '';
    for (let i = 0; i < MAX_FENCE_HP; i++) {
      hearts += `<span class="heart${i < fenceHp ? '' : ' lost'}">❤</span>`;
    }
    elHearts.innerHTML = hearts;
  }
}

function startRun(startWaveIdx = 0) {
  sound.unlock();
  clearEntities();
  piercingLesson=null;
  queuedCrystal=null;
  offeredBlueprints.clear();

  Object.assign(AIM_GUIDE_SPEC, BASE_AIM_SPEC);
  aimGuide.setSpec(AIM_GUIDE_SPEC);
  ownedUpgrades = {};
  runMods = {
    chargeDuration: BASE_CHARGE_DURATION,
    chargedPierce: 2,
    tripleVolley: false,
    throwCooldown: BASE_THROW_COOLDOWN,
    quiverMax: BASE_QUIVER_MAX,
    hasFrostHunter: false,
    hasFlameGate: false,
    hasBarricade: false,
    hasTorchThrower: false,
    hasSnares: false,
  };
  quiver = BASE_QUIVER_MAX;
  quiverRegen = 0;
  embers = 0;
  embersEarned = 0;
  crystalsHooked = 0;
  torchCooldown = 1.6;
  crowTime = 1.8;
  runBattleSec = 0;
  nightPickedCrystals = 0;
  healBuys = 0;
  lastCampBreakdown = null;
  showInterestTip = false;
  autoCollectTriggered = false;
  updateQuiverHud();
  renderBuildChips();

  gameState = 'playing';
  waveIndex = Math.max(0, Math.min(WAVES.length - 1, startWaveIdx));
  waveTimer = 0;
  waveSpawnCursor = 0;
  waveClearDelay = 0;
  fenceHp = MAX_FENCE_HP;
  kills = 0;
  headshots = 0;
  airKills = 0;
  spearsThrown = 0;
  spearsHit = 0;
  runsPlayed++;

  // 第一关从教学段开始：投矛未毕业前不扣心、不刷随机晶石
  tutorialStage = activePost.id===1 && !daily && waveIndex===0 ? 1 : 0;
  tutorialTipTimer = 0;
  tutorialTipShown = false;
  tutorialKillPos = null;
  hookTutorialLeft = 0;
  hookTutorialTimer = 0;
  hookTutorialDone = false;
  hookTutorialCleared = false;
  if (elCrystalMark) elCrystalMark.classList.add('hidden');
  if (elTutorialTip) {
    elTutorialTip.classList.add('hidden');
    elTutorialTip.classList.remove('done');
  }

  resetAimGesture();
  reloadTimer = 0;
  hitstopTimer = 0;
  shakeIntensity = 0;
  damageFlash = 0;
  elDamageFlash.style.opacity = '0';

  elOverlay.classList.add('hidden');
  if (elFollowTip) elFollowTip.classList.add('hidden');
  elUpgradeOverlay.classList.add('hidden');
  elShopOverlay.classList.add('hidden');
  resetAimCenter();
  document.getElementById('pause-btn').hidden=false;
  updateHud();
  styleWeapon(heldSpearMesh,profile.weapon);
  if(!tutorialStage && profile.party[0]) applyUpgradeCard(profile.party[0]);
  showWaveBanner(WAVES[waveIndex].name, '');
  sound.playWaveHorn();
  setKeepScreenOn(true);
}

function endRun(won, withdrawn=false) {
  if(gameState!=='playing' && !(withdrawn && gameState==='shop')) return;
  clearRunCheckpoint();
  const cleared=won?WAVES.length:waveIndex+Number(withdrawn && gameState==='shop');
  const {income,first,endlessBonus,earnedStars,firstPerfect,perfectBonus}=settleExpedition(profile,activePost.id,won,kills,cleared,daily,fenceHp);
  const totalBattleSec = recordBattleTime(profile, runBattleSec);
  if (daily) {
    nextFocus = Math.min(9, profile.cleared);
    returnFrom = nextFocus;
    freshBeacon = false;
  } else {
    returnFrom = activePost.id - 1;
    nextFocus = first ? Math.min(9, activePost.id) : returnFrom;
    freshBeacon = first;
  }
  gameState = won ? 'victory' : 'gameover';
  tutorialStage = 0;
  tutorialKillPos = null;
  hookTutorialLeft = 0;
  hookTutorialTimer = 0;
  hookTutorialDone = true;
  hookTutorialCleared = true;
  tutorialEndRing.visible = false;
  hideTutorialTip();
  setKeepScreenOn(false);
  resetAimGesture();
  aimGuide.update(camera.position, tmpDir, false, 0, false);
  elUpgradeOverlay.classList.add('hidden');
  elShopOverlay.classList.add('hidden');
  elBossBar.classList.add('hidden');

  const headline = withdrawn ? '放弃驻守' : won ? (daily ? '挑战通关' : '烽火已点亮') : (daily ? '挑战结束' : '守夜结束');
  document.getElementById('reward-headline').textContent = headline;
  const starsEl = document.getElementById('reward-stars');
  if (starsEl) {
    starsEl.textContent = won && !daily && earnedStars > 0
      ? `剩 ${fenceHp} 颗心 · ${'★'.repeat(earnedStars)}${'☆'.repeat(3 - earnedStars)}`
      : '';
  }
  const rewardStats = document.getElementById('reward-stats');
  rewardStats.textContent = '';
  const waveStatLabel = `${cleared} / ${WAVES.length}`;
  for (const [name, value] of [[daily ? '守住关数' : '守住夜数', waveStatLabel], ['击退影狼', kills]]) {
    const cell = document.createElement('div');
    const label = document.createElement('span'), count = document.createElement('b');
    label.textContent = name; count.textContent = value; cell.appendChild(label); cell.appendChild(count);
    rewardStats.appendChild(cell);
  }

  const needArmoryPick = first && activePost.id === 7 && !profile.armory.length;
  rewardTargetGroup = first ? rewardGroup(activePost.id) : 'all';
  const medalEl = document.querySelector('.reward-medal');
  medalEl.hidden = needArmoryPick;
  if (!needArmoryPick) paintReward(medalEl, first ? activePost.id : 0);
  const info = first ? rewardInfo(activePost.id) : { tag: '', unlocks: [], desc: '', where: '' };
  document.getElementById('reward-tag').textContent = info.tag;
  document.getElementById('reward-caption').textContent = '';
  document.getElementById('unlock-title').textContent = '';
  const unlockList = document.getElementById('unlock-list');
  unlockList.textContent = '';
  if (first && info.unlocks.length) {
    for (const line of info.unlocks) {
      const div = document.createElement('div');
      div.className = 'unlock-line';
      div.textContent = line;
      unlockList.appendChild(div);
    }
  }
  document.getElementById('unlock-guide').textContent = info.desc;
  document.getElementById('unlock-where').textContent = info.where;

  const choiceBox = document.getElementById('reward-choice');
  choiceBox.textContent = '';
  const packBtn = document.getElementById('reward-pack');
  const nextBtn = document.getElementById('reward-next');
  packBtn.hidden = !first;
  packBtn.disabled = needArmoryPick;
  nextBtn.disabled = needArmoryPick;
  nextBtn.classList.toggle('secondary', first);
  if (needArmoryPick) {
    nextBtn.textContent = '请先选择一件军备';
    const pickDesc = {
      lance: '贯穿正面甲板，直伤披甲兽',
      arbalest: '自动发射重弩，优先射击披甲兽',
    };
    for (const id of ['lance', 'arbalest']) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'reward-pick-btn';
      insignia(btn, id);
      const copy = document.createElement('span');
      copy.className = 'rp-copy';
      const strong = document.createElement('strong');
      strong.textContent = ITEM_NAMES[id];
      const small = document.createElement('small');
      small.textContent = pickDesc[id];
      copy.appendChild(strong);
      copy.appendChild(small);
      btn.appendChild(copy);
      btn.onclick = () => {
        if (!claimArmory(profile, id, 0)) return;
        const other = id === 'lance' ? 'arbalest' : 'lance';
        rewardTargetGroup = id === 'lance' ? 'weapons' : 'allies';
        choiceBox.textContent = '';
        unlockList.textContent = '';
        const chosen = document.createElement('div');
        chosen.className = 'unlock-line';
        chosen.textContent = '已收入配队 · ' + ITEM_NAMES[id];
        unlockList.appendChild(chosen);
        document.getElementById('unlock-where').textContent = ITEM_NAMES[other] + '已上架补给 → 军需';
        medalEl.hidden = false;
        medalEl.textContent = '';
        insignia(medalEl, id);
        packBtn.disabled = false;
        nextBtn.disabled = false;
        const socialEl = document.getElementById('reward-social');
        if (socialEl) socialEl.hidden = false;
        nextBtn.textContent = '返回沙盘';
      };
      choiceBox.appendChild(btn);
    }
  } else {
    nextBtn.textContent = '返回沙盘';
  }

  const goldEl = document.getElementById('reward-gold');
  goldEl.textContent = '';
  paintCoinBadge(goldEl, 18);
  const goldSpan = document.createElement('span');
  const extraTag = endlessBonus > 0
    ? `（含首战 +${endlessBonus}）`
    : firstPerfect
      ? `（含首次满星 +${perfectBonus}）`
      : '';
  goldSpan.textContent = `金币 +${income}${extraTag}`;
  goldEl.appendChild(goldSpan);

  const elRewardSocial = document.getElementById('reward-social');
  if (elRewardSocial) elRewardSocial.hidden = needArmoryPick;
  const elRewardShare = document.getElementById('reward-share');
  const elRewardFollow = document.getElementById('reward-follow');
  // 送礼文案等招募教程走过之后再显示（第 5 关起），第四关结算与前三关一致
  const rewardGiftReady = Boolean(profile && profile.cleared >= 5);
  if (elRewardShare) {
    const hasNoteGift = rewardGiftReady && canClaimDailyNoteGift(profile);
    elRewardShare.classList.toggle('has-gift', hasNoteGift);
    elRewardShare.textContent = won || daily
      ? (hasNoteGift ? '📤 分享战绩 · 发笔记领 10 连抽' : '📤 分享战绩')
      : (hasNoteGift ? '📤 邀好友来守 · 发笔记领 10 连抽' : '📤 邀好友来守');
    elRewardShare.onclick = () => {
      const totalStars = profile.stars.reduce((s, n) => s + (n || 0), 0);
      const starText = won && !daily && earnedStars > 0 ? '★'.repeat(earnedStars) + '☆'.repeat(3 - earnedStars) : '';
      const shareHeadline = daily
        ? (won ? `挑战 ${CHALLENGE_STAGE_COUNT} 关全通！` : `挑战守至第 ${cleared} 关`)
        : (won ? `点亮「${activePost.name}」` : `止步「${activePost.name}」第 ${cleared} 夜`);
      openShareModal({
        modalTitle: won || daily ? '分享守夜战绩' : '邀请好友一起守夜',
        accent: (won && (daily || earnedStars === 3)) ? 'legendary' : 'normal',
        badge: daily ? '挑战模式' : (won ? '据点告捷' : '雪夜求援'),
        headline: shareHeadline,
        subline: starText ? `${starText} · 剩 ${fenceHp} 颗心` : `击退 ${kills} 只暗影影狼`,
        stats: [
          { label: daily ? '守住关数' : '守住夜数', value: `${cleared}/${WAVES.length}` },
          { label: '击退影狼', value: kills },
          { label: '主线总星', value: `★${totalStars}` },
        ],
        tagline: won ? '抛物线投矛守雪夜，你能打几星？' : '这波狼群太猛了，快来帮我守一局！',
        noteTitle: daily ? `微光守望挑战守住${cleared}关！` : `微光守望${won ? '通关' : '激战'}${activePost.name}`,
        noteContent: daily
          ? `刚在微光守望挑战模式守住 ${cleared}/${WAVES.length} 关、击退 ${kills} 只影狼！你能撑几关？ #微光守望`
          : `我在微光守望${won ? '守住了' : '激战'}「${activePost.name}」${starText ? '（' + starText + '）' : ''}，击退 ${kills} 只影狼！ #微光守望`,
        commentText: daily
          ? `我在微光守望挑战模式守住 ${cleared}/${WAVES.length} 关，击退 ${kills} 只影狼，来 PK！`
          : `微光守望「${activePost.name}」${won ? '已点亮' : '差一点'}，击退 ${kills} 只影狼！`,
      }, {
        profile,
        onNoteReward: () => launchBonusTenPull('note10', () => {
          elRewardShare.classList.remove('has-gift');
          elRewardShare.textContent = won || daily ? '📤 分享战绩' : '📤 邀好友来守';
        }),
      });
    };
  }
  if (elRewardFollow) {
    const hasFollowGift = rewardGiftReady && canClaimFollowGift(profile);
    elRewardFollow.hidden = Boolean(profile.followGiftClaimed);
    elRewardFollow.classList.toggle('weak', !won && !hasFollowGift);
    elRewardFollow.textContent = hasFollowGift ? '🎁 关注作者 · 领 10 连抽' : '关注作者 · 获取新据点与更新';
    elRewardFollow.onclick = () => {
      openFollowGuide({
        profile,
        onClaimGift: () => {
          launchBonusTenPull('follow10', () => {
            elRewardFollow.hidden = true;
          });
        },
      });
    };
  }

  document.getElementById('reward-screen').hidden=false;
  document.getElementById('pause-btn').hidden=true;
  elOverlay.classList.add('hidden');

  if (daily) {
    if (cleared >= 5) unlockAchievement('endless_5');
    if (cleared >= 10) unlockAchievement('endless_10');
  }
  if (won) {
    if(!daily) recordWaveCleared(progressNight(WAVES.length));
    if (fenceHp >= MAX_FENCE_HP) unlockAchievement('perfect_fence');
    sound.playVictory();
  } else if (!withdrawn) {
    damageFlash = 1.0;
    shakeIntensity = 0.42;
    sound.playGameOver();
  }

  // 主线进度沿用累计夜数，挑战只上报当前关数上限以内的成绩。
  const clearedWaves = cleared;
  const snap = getProfileSnapshot();
  if (!daily && clearedWaves > 0) {
    submitRankScore(1, progressNight(clearedWaves));
    if (won) submitMainlineStars();
  }
  if (snap.unlockedCount > 0) {
    submitRankScore(2, snap.unlockedCount);
  }
  if (daily && clearedWaves > 0) {
    const best = profile.bestEndlessNight;
    submitRankScore(3, best <= CHALLENGE_STAGE_COUNT ? best : clearedWaves);
  }
  if (totalBattleSec > 0) {
    submitRankScore(4, totalBattleSec);
  }
}

function submitMainlineStars() {
  const stars = profile.stars.reduce((total, best) => total + best, 0);
  if (stars > 0) submitRankScore(5, stars);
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
let aimPointerId = null;
let pressedCrystal = null, queuedCrystal = null;
function resetAimGesture() {
  const id = aimPointerId;
  aimPointerId = null;
  pressedCrystal = null;
  isCharging = false;
  chargeVal = 0;
  chargeReady = false;
  const canvas = renderer.domElement;
  if (id !== null && canvas.hasPointerCapture && canvas.hasPointerCapture(id)) {
    try { canvas.releasePointerCapture(id); } catch {}
  }
}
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

// 快速轻点判定：按下到抬起不超过 0.22 秒且几乎不移动
const TAP_MAX_MS = 220;
const TAP_MAX_MOVE = 12;
let tapStartTime = 0;
let tapStartX = 0;
let tapStartY = 0;
let tapMoved = false;

function progressNight(night) {
  return OUTPOSTS.slice(0,activePost.id-1).reduce((sum,post)=>sum+post.nights.length,night);
}
const tapRaycaster = new THREE.Raycaster();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const tmpTapWorld = new THREE.Vector3();

function tapToGround(clientX, clientY) {
  if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) return null;
  const ndc = new THREE.Vector2(
    (clientX / window.innerWidth) * 2 - 1,
    -(clientY / window.innerHeight) * 2 + 1
  );
  tapRaycaster.setFromCamera(ndc, camera);
  return tapRaycaster.ray.intersectPlane(groundPlane, tmpTapWorld) ? tmpTapWorld.clone() : null;
}

function tryHook(target, clientX, clientY) {
  if (gameState !== 'playing') return false;
  if(profile.tool==='magnet' && !loot.tutorialCrystal()) {
    if(reloadTimer>0) {queuedCrystal=target; return Boolean(target);}
    const center = target ? target.mesh.position.clone() : tapToGround(clientX, clientY);
    const count = loot.magnet(center);
    if (count) {
      if (center) spawnBurst(center, 0x8ef2ff, 12);
      reloadTimer = runMods.throwCooldown;
      sound.playThrow(false);
    }
    return count > 0 || Boolean(target);
  }
  if (!target) return false;
  // 教学晶石不占投矛冷却，避免「刚投完矛点不动」
  if (!loot.available(target)) return true;
  if (!target.tutorial && (reloadTimer > 0 || loot.hookBusy())) {
    queuedCrystal = target;
    loot.preserveCrystal(target, 0.8);
    return true;
  }
  if (!loot.startHook(target, hookHandWorld)) return true;
  if (target.tutorial) {
    // 钩爪教学完成：不再补晶石，放行第 2 只狼
    hookTutorialDone = true;
    hookTutorialCleared = true;
    hookTutorialLeft = 0;
    hookTutorialTimer = 0;
  }
  reloadTimer = runMods.throwCooldown;
  sound.playThrow(false);
  return true;
}

renderer.domElement.addEventListener('pointerdown', (e) => {
  if (e.isPrimary === false || e.button !== 0) return;
  if (uiCanvas.handlePointerDown(e.clientX, e.clientY)) return;
  if (gameState !== 'playing') return;
  resetAimGesture();
  aimPointerId = e.pointerId;
  pressedCrystal=loot.findTapTarget(camera,e.clientX,e.clientY,IS_TOUCH_DEVICE ? 40 : 24,true);
  if (pressedCrystal) loot.preserveCrystal(pressedCrystal, 0.8);
  sound.unlock();

  if (e.pointerType === 'touch') {
    lastTouchX = e.clientX;
    lastTouchY = e.clientY;
  } else {
    setAimScreen(e.clientX, e.clientY);
  }
  tapStartTime = performance.now();
  tapStartX = e.clientX;
  tapStartY = e.clientY;
  tapMoved = false;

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
  if (uiCanvas.handlePointerMove(e.clientX, e.clientY)) return;
  if (gameState !== 'playing' || (isCharging && e.pointerId !== aimPointerId)) return;
  if (isCharging && Math.abs(e.clientX - tapStartX) + Math.abs(e.clientY - tapStartY) > TAP_MAX_MOVE) {
    tapMoved = true;
  }
  if (e.pointerType === 'touch') {
    if (!isCharging) return;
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
  if (uiCanvas.handlePointerUp(e.clientX, e.clientY)) return;
  if (!isCharging || e.pointerId !== aimPointerId || gameState !== 'playing') return;
  aimPointerId = null;
  isCharging = false;

  const target = pressedCrystal || loot.findTapTarget(camera,e.clientX,e.clientY,IS_TOUCH_DEVICE ? 40 : 24,true);
  const tap = !tapMoved && performance.now()-tapStartTime <= (target ? 450 : TAP_MAX_MS);
  if (!((tap || (target && target.tutorial && !tapMoved)) && tryHook(target, e.clientX, e.clientY))) throwSpear();
  pressedCrystal=null;
  chargeVal = 0;
  chargeReady = false;
});

function cancelAim(e) {
  if (e.pointerId === aimPointerId) resetAimGesture();
}
window.addEventListener('pointercancel', cancelAim);
renderer.domElement.addEventListener('lostpointercapture', cancelAim);
window.addEventListener('blur', resetAimGesture);

const fieldOverlay = document.getElementById('field-overlay');
let fieldOrigin='playing';
function fieldCard(title, body, action, accept, backLabel='', backAction=null) {
  fieldOrigin=gameState;
  gameState='reading';
  resetAimGesture();
  fieldOverlay.hidden=false;
  document.getElementById('field-title').textContent=title;
  document.getElementById('field-body').textContent=body;
  const close=()=>{
    fieldOverlay.hidden=true;
    gameState=fieldOrigin;
  };
  const ok=document.getElementById('field-ok');
  ok.textContent=action;
  ok.onclick=()=>{ close(); if(accept) accept(); };
  const back=document.getElementById('field-back');
  back.hidden=!backLabel; back.textContent=backLabel;
  back.onclick=()=>{ close(); if(backAction) backAction(); };
}
// 新玩家在第一个据点还不知道沙盘存在，不提供放弃，避免误触；已通关过第一关或处于 Dev 沙盒时允许随时放弃
const canAbandon=()=>daily || activePost.id>1 || (profile && profile.cleared>=1) || isDevSandbox();
function confirmAbandon() {
  // 高亮主按钮默认继续留守，暗色次按钮才是放弃，防止误触
  fieldCard('放弃驻守？','已守住的夜数和金币照常结算，下次从第一夜开始。',gameState==='shop'?'留在营地':'继续留守',null,'放弃驻守',()=>endRun(false,true));
}
document.getElementById('pause-btn').onclick=()=>{
  if (gameState==='playing') fieldCard('守夜暂停','狼群与晶石均已暂停。','继续守夜',null,canAbandon()?'放弃驻守':'',confirmAbandon);
};
document.getElementById('withdraw').onclick=()=>{
  if (gameState==='shop') confirmAbandon();
};
document.getElementById('reward-pack').onclick=()=>{
  document.getElementById('reward-screen').hidden=true;
  openMap('pack', rewardTargetGroup);
};
document.getElementById('reward-next').onclick=()=>{
  document.getElementById('reward-screen').hidden=true;
  openMap('map');
};
const bestiary={
  elite:['赤眸狼','能扛普通一矛，爆头或蓄满可一击击破。'],
  breaker:['啃障狼','会啃拒马，第三口就拆毁。'],
  howler:['蓝鬃嚎叫狼','远距离仰头呼援，需玩家满蓄命中或震退才能打断。'],
  armor:['披甲兽','正面甲板减伤且不吃爆头，趁它横穿场地时瞄准侧腹，或用贯甲矛/重弩破甲。'],
  boss:['暗影狼王','半血召唤狼群。'],
};
function readEncounter() {
  const wolf=activeWolves.find(w=>bestiary[w.type] && !profile.seen.includes(w.type));
  if (!wolf) return;
  const [title,body]=bestiary[wolf.type];
  fieldCard(title,body,'迎战',()=>{profile.seen.push(wolf.type); saveExpedition(profile);});
}
function resumeFromCheckpoint(cp) {
  const post = OUTPOSTS.find((o) => o.id === cp.postId) || OUTPOSTS[0];
  activePost = post;
  daily = Boolean(cp.daily);
  if (daily) {
    activePost = OUTPOSTS[2];
    endlessMod = CHALLENGE_MODIFIERS.find((m) => m.id === cp.endlessModId) || getDailyChallengeMod(new Date(cp.savedAt || Date.now()));
    WAVES = createChallengeStages(endlessMod);
  } else {
    endlessMod = null;
    WAVES = activePost.nights;
  }
  document.body.classList.remove('view-map');
  setBattleRoute(activePost.id);
  clearEntities();
  piercingLesson = null;
  queuedCrystal = null;
  offeredBlueprints.clear();
  if (Array.isArray(cp.offeredBlueprints)) cp.offeredBlueprints.forEach((id) => offeredBlueprints.add(id));

  Object.assign(AIM_GUIDE_SPEC, BASE_AIM_SPEC);
  aimGuide.setSpec(AIM_GUIDE_SPEC);
  ownedUpgrades = {};
  runMods = {
    chargeDuration: BASE_CHARGE_DURATION,
    chargedPierce: 2,
    tripleVolley: false,
    throwCooldown: BASE_THROW_COOLDOWN,
    quiverMax: BASE_QUIVER_MAX,
    hasFrostHunter: false,
    hasFlameGate: false,
    hasBarricade: false,
    hasTorchThrower: false,
    hasSnares: false,
  };
  quiver = BASE_QUIVER_MAX;
  quiverRegen = 0;
  waveIndex = Math.max(0, Math.min(WAVES.length - 1, cp.waveIndex));
  waveTimer = 0;
  waveSpawnCursor = 0;
  waveClearDelay = 0;
  fenceHp = Math.max(1, Math.min(MAX_FENCE_HP, Number(cp.fenceHp) || MAX_FENCE_HP));
  embers = Math.max(0, Math.floor(Number(cp.embers) || 0));
  embersEarned = Math.max(embers, Math.floor(Number(cp.embersEarned) || embers));
  healBuys = Math.max(0, Math.floor(Number(cp.healBuys) || 0));
  nightPickedCrystals = 0;
  lastCampBreakdown = cp.lastCampBreakdown && typeof cp.lastCampBreakdown === 'object' ? cp.lastCampBreakdown : null;
  kills = Math.max(0, Math.floor(Number(cp.kills) || 0));
  headshots = Math.max(0, Math.floor(Number(cp.headshots) || 0));
  airKills = Math.max(0, Math.floor(Number(cp.airKills) || 0));
  spearsThrown = Math.max(0, Math.floor(Number(cp.spearsThrown) || 0));
  spearsHit = Math.max(0, Math.floor(Number(cp.spearsHit) || 0));
  runBattleSec = Math.max(0, Math.floor(Number(cp.runBattleSec) || 0));
  tutorialStage = 0;
  hookTutorialDone = true;
  hookTutorialCleared = true;
  elOverlay.classList.add('hidden');
  elUpgradeOverlay.classList.add('hidden');
  document.getElementById('pause-btn').hidden = false;
  resetAimCenter();
  styleWeapon(heldSpearMesh, profile.weapon);
  if (cp.ownedUpgrades && typeof cp.ownedUpgrades === 'object') {
    for (const [cardId, stacks] of Object.entries(cp.ownedUpgrades)) {
      const maxStacks = cardId === 'torch_radius' ? UPGRADE_CARDS.find((card) => card.id === cardId).maxStacks : Infinity;
      const count = Math.max(0, Math.min(maxStacks, Math.floor(Number(stacks) || 0)));
      for (let i = 0; i < count; i++) applyUpgradeCard(cardId, true);
    }
  }
  quiver = runMods.quiverMax;
  updateQuiverHud();
  updateHud();
  if (daily && waveIndex === WAVES.length - 1) {
    gameState = 'playing';
    endRun(true);
    return;
  }
  setKeepScreenOn(true);
  openShop(true);
}

const ready=Promise.all([loadExpedition(), historyReady]).then(([data])=>{
  profile=data;
  submitMainlineStars();
  panel=routePanel(profile,index=>table.select(index),(index,isDaily)=>{
    activePost=OUTPOSTS[index];
    daily=isDaily;
    if (daily) {
      activePost = OUTPOSTS[2];
      endlessMod = getDailyChallengeMod();
      WAVES = createChallengeStages(endlessMod);
    } else {
      endlessMod = null;
      WAVES = activePost.nights;
    }
    table.depart(()=>{
      document.body.classList.remove('view-map');
      setBattleRoute(activePost.id);
      startRun();
    });
  });
  nextFocus=Math.min(9,profile.cleared);
  const cp = loadRunCheckpoint();
  if (!profile.cleared) {
    if (cp && !cp.daily && cp.postId === OUTPOSTS[0].id && cp.waveIndex < OUTPOSTS[0].nights.length - 1) {
      resumeFromCheckpoint(cp);
    } else {
      if (!profile.updated) saveExpedition(profile);
      setBattleRoute(activePost.id);
      startRun();
    }
  } else if (cp) {
    const cpPost = OUTPOSTS.find((o) => o.id === cp.postId) || OUTPOSTS[0];
    const cpName = cp.daily ? '挑战模式' : cpPost.name;
    const cpCleared = Math.min(cp.waveIndex + 1, cp.daily ? CHALLENGE_STAGE_COUNT : cpPost.nights.length);
    fieldCard(
      '继续上次战斗？',
      `上次进度：${cpName} · 已守住 ${cpCleared} ${cp.daily ? '关' : '夜'}（生命 ${cp.fenceHp}/3 · 晶石 ${cp.embers}）`,
      cp.daily && cpCleared === CHALLENGE_STAGE_COUNT ? '完成结算' : '继续守夜',
      () => resumeFromCheckpoint(cp),
      '放弃并结算',
      () => {
        activePost = cpPost;
        daily = Boolean(cp.daily);
        endlessMod = daily
          ? (CHALLENGE_MODIFIERS.find((m) => m.id === cp.endlessModId) || getDailyChallengeMod())
          : null;
        WAVES = daily ? createChallengeStages(endlessMod) : activePost.nights;
        waveIndex = Math.max(0, cpCleared - 1);
        fenceHp = Math.max(1, Math.min(MAX_FENCE_HP, cp.fenceHp || MAX_FENCE_HP));
        kills = Math.max(0, cp.kills || 0);
        runBattleSec = Math.max(0, cp.runBattleSec || 0);
        gameState = 'shop';
        endRun(false, true);
      }
    );
  } else {
    openMap();
  }
});
async function openMap(initialPage = 'map', initialGroup = 'all') {
  await ready;
  if(table?.active || gameState==='playing' || !document.getElementById('reward-screen').hidden) return;
  gameState='map';
  resetAimGesture();
  syncAtlasFollowHint();
  damageFlash=0;
  shakeIntensity=0;
  elDamageFlash.style.opacity='0';
  elOverlay.classList.add('hidden');
  document.body.classList.add('view-map');
  if (!table) table=createSandTable(renderer,OUTPOSTS,index=>panel.render(index));
  table.show(nextFocus,profile.cleared,freshBeacon?returnFrom:nextFocus,profile.stars);
  panel.show(initialPage, initialGroup);
  submitMainlineStars();
  freshBeacon=false;
}
elStartBtn.addEventListener('click', () => openMap());
document.getElementById('atlas-rank-btn').addEventListener('click', () => openRankModal('rank'));
const SETTINGS_STORAGE_KEY = 'ember_watch_settings_1';
const ICON_SOUND_ON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.8 5.5a9.2 9.2 0 0 1 0 13"/></svg>';
const ICON_SOUND_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="22" y1="9" x2="16" y2="15"/><line x1="16" y1="9" x2="22" y2="15"/></svg>';
const ICON_HAPTIC_ON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="7.5" y="4" width="9" height="16" rx="2"/><line x1="11" y1="17" x2="13" y2="17"/><path d="M4.2 8.5c-.9 2-.9 5 0 7"/><path d="M19.8 8.5c.9 2 .9 5 0 7"/></svg>';
const ICON_HAPTIC_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="7.5" y="4" width="9" height="16" rx="2"/><line x1="3" y1="3" x2="21" y2="21"/></svg>';

function saveUserSettings() {
  const payload = { muted: Boolean(sound.muted), haptics: isHapticsEnabled() };
  try { localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(payload)); } catch (_) {}
  saveContainerData(SETTINGS_STORAGE_KEY, payload);
}

async function initUserSettings() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(SETTINGS_STORAGE_KEY)); } catch (_) {}
  const remote = await loadContainerData(SETTINGS_STORAGE_KEY);
  if (remote && remote.data && typeof remote.data === 'object') saved = remote.data;
  if (saved) {
    if (typeof saved.muted === 'boolean') sound.muted = saved.muted;
    if (typeof saved.haptics === 'boolean') setHapticsEnabled(saved.haptics);
  }
  syncSettingsPanel();
}

function syncMuteButtons() {
  const on = !sound.muted;
  const soundToggle = document.getElementById('settings-sound');
  const soundRow = document.getElementById('settings-sound-row');
  const soundIcon = document.getElementById('settings-sound-icon');
  const soundState = document.getElementById('settings-sound-state');
  if (soundToggle) {
    soundToggle.classList.toggle('on', on);
    soundToggle.setAttribute('aria-checked', String(on));
  }
  if (soundRow) soundRow.classList.toggle('off', !on);
  if (soundIcon) soundIcon.innerHTML = on ? ICON_SOUND_ON : ICON_SOUND_OFF;
  if (soundState) soundState.textContent = on ? '已开启' : '已关闭';
}
const elSettingsModal = document.getElementById('settings-modal');
let settingsOrigin = null;
function syncSettingsPanel() {
  syncMuteButtons();
  const on = isHapticsEnabled();
  const hapticToggle = document.getElementById('settings-haptic');
  const hapticRow = document.getElementById('settings-haptic-row');
  const hapticIcon = document.getElementById('settings-haptic-icon');
  const hapticState = document.getElementById('settings-haptic-state');
  if (hapticToggle) {
    hapticToggle.classList.toggle('on', on);
    hapticToggle.setAttribute('aria-checked', String(on));
  }
  if (hapticRow) hapticRow.classList.toggle('off', !on);
  if (hapticIcon) hapticIcon.innerHTML = on ? ICON_HAPTIC_ON : ICON_HAPTIC_OFF;
  if (hapticState) hapticState.textContent = on ? '已开启' : '已关闭';
}
function openSettings() {
  if (!elSettingsModal.classList.contains('hidden')) return;
  if (gameState === 'playing') {
    settingsOrigin = gameState;
    gameState = 'reading';
    resetAimGesture();
  } else {
    settingsOrigin = null;
  }
  syncSettingsPanel();
  elSettingsModal.classList.remove('hidden');
}
function closeSettings() {
  if (elSettingsModal.classList.contains('hidden')) return;
  elSettingsModal.classList.add('hidden');
  if (settingsOrigin && gameState === 'reading') {
    gameState = settingsOrigin;
  }
  settingsOrigin = null;
}
function toggleSoundSetting() {
  sound.muted = !sound.muted;
  syncMuteButtons();
  saveUserSettings();
  if (!sound.muted) { sound.unlock(); sound.playUpgradePick(); }
}
function toggleHapticSetting() {
  const next = !isHapticsEnabled();
  setHapticsEnabled(next);
  syncSettingsPanel();
  saveUserSettings();
  if (next) triggerHaptic('light');
}
document.getElementById('atlas-settings-btn').addEventListener('click', openSettings);
document.getElementById('settings-close').addEventListener('click', closeSettings);
elSettingsModal.addEventListener('click', (e) => {
  if (e.target === elSettingsModal) closeSettings();
});
document.getElementById('settings-sound-row').addEventListener('click', toggleSoundSetting);
document.getElementById('settings-haptic-row').addEventListener('click', toggleHapticSetting);

if (globalThis.__EMBER_DEV__ !== false) {
  let realProfileBackup = null;
  setupDevTools({
    outposts: OUTPOSTS,
    challengeModifiers: CHALLENGE_MODIFIERS,
    challengeCount: CHALLENGE_STAGE_COUNT,
    getProfile: () => profile,
    onEnterSandbox: () => {
      if (!realProfileBackup && profile) {
        realProfileBackup = JSON.parse(JSON.stringify(profile));
      }
      setDevSandbox(true);
    },
    onApplyPreset: (kind) => {
      if (!profile) return;
      const next = makeDevPreset(kind);
      Object.assign(profile, next);
      nextFocus = Math.min(9, profile.cleared);
      if (table && table.active) {
        table.show(nextFocus, profile.cleared, nextFocus, profile.stars);
      }
      if (panel) panel.render();
    },
    onExitSandbox: () => {
      if (realProfileBackup && profile) {
        Object.assign(profile, realProfileBackup);
        realProfileBackup = null;
      }
      setDevSandbox(false);
      nextFocus = Math.min(9, profile.cleared);
      document.getElementById('reward-screen').hidden = true;
      elShopOverlay.classList.add('hidden');
      if (gameState !== 'map') {
        clearEntities();
        gameState = 'gameover';
      }
      if (table) table.hide?.();
      openMap();
    },
    onJumpStage: ({ daily: isDaily, postIndex, waveIdx, modId, extraEmbers = 0, preBuy = [] }) => {
      document.getElementById('reward-screen').hidden = true;
      elShopOverlay.classList.add('hidden');
      if (table) table.hide?.();
      if (panel) panel.hide?.();
      document.body.classList.remove('view-map');
      daily = Boolean(isDaily);
      if (daily) {
        activePost = OUTPOSTS[2];
        endlessMod = CHALLENGE_MODIFIERS.find((m) => m.id === modId) || CHALLENGE_MODIFIERS[0];
        WAVES = createChallengeStages(endlessMod);
      } else {
        activePost = OUTPOSTS[postIndex] || OUTPOSTS[0];
        endlessMod = null;
        WAVES = activePost.nights;
      }
      setBattleRoute(activePost.id);
      startRun(waveIdx);
      if (extraEmbers > 0) {
        embers += extraEmbers;
        embersEarned += extraEmbers;
      }
      if (Array.isArray(preBuy)) {
        for (const cardId of preBuy) applyUpgradeCard(cardId, true);
      }
      updateHud();
    },
    onBackToMap: () => {
      document.getElementById('reward-screen').hidden = true;
      elShopOverlay.classList.add('hidden');
      clearEntities();
      gameState = 'gameover';
      if (table) table.hide?.();
      openMap();
    },
    onAddEmbers: (amount) => {
      embers += amount;
      embersEarned += amount;
      updateHud();
      if (gameState === 'shop') renderShopCards?.();
    },
    onClearWave: () => {
      if (gameState !== 'playing') return;
      for (const w of activeWolves) {
        disposeWolfHpBar(w);
        removeAndDispose(w.visual.root);
      }
      activeWolves.length = 0;
      const night = WAVES[waveIndex];
      if (night) waveSpawnCursor = night.spawns.length;
      waveClearDelay = 0.2;
      updateHud();
    },
    onFullHeal: () => {
      fenceHp = MAX_FENCE_HP;
      updateHud();
    },
    onSpawnEnemy: (type) => {
      if (gameState !== 'playing') return;
      const cfg = type === 'boss'
        ? { type: 'boss', x: 0, speed: 3.4, hp: 38, startZ: -32 }
        : type === 'armor'
          ? { type: 'armor', x: -1.8, speed: 4.5, startZ: -30, crosses: 2 }
          : type === 'howler'
            ? { type: 'howler', x: 1.8, speed: 4.4, startZ: -30 }
            : { type: 'breaker', x: 0, speed: 4.8, startZ: -30 };
      spawnWolf(cfg);
      updateHud();
    },
    onCloseSettings: closeSettings,
  });
}
initUserSettings();
window.addEventListener('keydown', (e) => {
  if (!document.getElementById('reward-screen').hidden || !elRankModal.classList.contains('hidden') || !elSettingsModal.classList.contains('hidden')) return;
  if ((e.code === 'Space' || e.code === 'KeyR') && (gameState === 'gameover' || gameState === 'victory' || gameState === 'title')) {
    e.preventDefault();
    openMap();
  }
});

elMuteBtn.addEventListener('click', openSettings);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  const pr = computeSafePixelRatio();
  renderer.setPixelRatio(pr);
  renderer.setSize(window.innerWidth, window.innerHeight);
  uiCanvas.resize(window.innerWidth, window.innerHeight, pr);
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
    resetAimGesture();
    stopLoop();
  } else {
    isPaused = false;
    startLoop();
  }
});

renderer.domElement.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  resetAimGesture();
  isPaused = true;
  stopLoop();
});

renderer.domElement.addEventListener('webglcontextrestored', () => {
  isPaused = false;
  startLoop();
});

let runtimeErrorShown = false;
function showRuntimeError(err) {
  if (runtimeErrorShown) return;
  runtimeErrorShown = true;
  const bar = document.getElementById('error-banner');
  const msg = document.getElementById('error-banner-msg');
  if (!bar || !msg) return;
  const text = (err && (err.message || String(err))) || '未知异常';
  msg.textContent = `画面遇到异常（${text.slice(0, 60)}），已保护存档，可返回沙盘继续。`;
  bar.hidden = false;
}
document.getElementById('error-banner-back')?.addEventListener('click', () => {
  runtimeErrorShown = false;
  const bar = document.getElementById('error-banner');
  if (bar) bar.hidden = true;
  gameState = 'gameover';
  elShopOverlay.classList.add('hidden');
  elUpgradeOverlay.classList.add('hidden');
  document.getElementById('reward-screen').hidden = true;
  openMap('map');
});
window.addEventListener('error', (e) => {
  showRuntimeError(e.error || e.message);
});
window.addEventListener('unhandledrejection', (e) => {
  showRuntimeError(e.reason);
});

function animate(now) {
  if (isPaused) {
    rafId = null;
    return;
  }
  rafId = requestAnimationFrame(animate);
  try {
    animateFrame(now);
  } catch (err) {
    showRuntimeError(err);
  }
}

function animateFrame(now) {
  const rawDt = Math.min(0.05, (now - prevTime) / 1000);
  prevTime = now;
  const elapsed = now * 0.001;
  if (gameState==='playing') readEncounter();
  if (gameState==='reading') return;
  updateEnemyIntel();
  if(table?.active) { table.render(rawDt); uiCanvas.render(rawDt, { mode: 'idle' }); return; }
  if (gameState==='victory' || gameState==='gameover') return;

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
  if (queuedCrystal && gameState === 'playing' && reloadTimer <= 0 && !loot.hookBusy()) {
    const target=queuedCrystal;
    queuedCrystal=null;
    if (loot.available(target)) tryHook(target);
  }
  if (reloadTimer > 0) reloadTimer = Math.max(0, reloadTimer - dt);
  if (throwKick > 0) throwKick = Math.max(0, throwKick - rawDt * 5.2);

  if (gameState === 'playing' && quiver < runMods.quiverMax) {
    const regenTime = QUIVER_REGEN_TIME / (1 + 0.15 * (ownedUpgrades.spear_pouch || 0));
    quiverRegen += dt;
    if (quiverRegen >= regenTime) {
      quiverRegen = 0;
      // 空手时补到的矛也走一遍取矛动作
      if (quiver === 0) reloadTimer = Math.max(reloadTimer, runMods.throwCooldown);
      quiver++;
      updateQuiverHud();
    }
  } else {
    quiverRegen = 0;
  }

  if (killComboTimer > 0) {
    killComboTimer = Math.max(0, killComboTimer - dt);
    if (killComboTimer <= 0) killCombo = 0;
  }
  if (fovPulse > 0) fovPulse = Math.max(0, fovPulse - rawDt * 12);

  const activeAiming = gameState === 'playing' && isCharging && reloadTimer <= 0 && quiver > 0;
  if (activeAiming) {
    chargeVal = Math.min(1, chargeVal + rawDt / runMods.chargeDuration);
    if (!chargeReady && chargeVal >= 1) {
      chargeReady = true;
      chargeFx.triggerReadyBurst();
      sound.playChargeReady();
      triggerHaptic('light');
    }
  }

  // 相机轻微 FOV 拉伸 + 击杀脉冲 + 瞄准微倾 + 震动（竖屏自动加宽基础 FOV）
  const baseFov = getBaseFov();
  const targetFov = (isCharging ? baseFov - chargeVal * 4.5 : baseFov) + fovPulse;
  camera.fov += (targetFov - camera.fov) * Math.min(1, rawDt * 12);
  camera.updateProjectionMatrix();

  const sx = (Math.random() - 0.5) * shakeIntensity;
  const sy = (Math.random() - 0.5) * shakeIntensity;
  camera.position.set(camBasePos.x + sx, camBasePos.y + sy, camBasePos.z);
  camera.lookAt(pointerNDC.x * 3.0, 0.9 + pointerNDC.y * 0.65, -18);

  // 第一人称右手标枪姿态（竖屏略微内收，确保手机上清晰可见矛尖与弧形光锥起点）
  // 冷却期间播放右手向肩后取矛再举起的动作；箭袋空时手中无矛
  const visibleHeld = gameState === 'playing' && quiver > 0;
  heldSpearPivot.visible = visibleHeld;
  if (visibleHeld) {
    const isPortrait = window.innerHeight > window.innerWidth;
    const baseHandX = isPortrait ? 0.30 : 0.44;
    const baseHandY = isPortrait ? -0.36 : -0.34;
    const pull = isCharging && reloadTimer <= 0 ? chargeVal : 0;
    const bob = Math.sin(elapsed * 3.2) * 0.012;
    const jitter = chargeReady ? (Math.random() - 0.5) * 0.008 : pull * (Math.random() - 0.5) * 0.003;
    const drawP = reloadTimer > 0 ? 1 - reloadTimer / runMods.throwCooldown : 1;
    const reach = Math.sin(Math.min(1, Math.max(0, drawP)) * Math.PI);
    heldSpearPivot.position.set(
      baseHandX + pull * 0.05 + jitter + reach * 0.14,
      baseHandY + pull * 0.11 + bob + jitter + reach * 0.22,
      -0.78 + pull * 0.18 - throwKick * 0.35 + reach * 0.42
    );
    heldSpearPivot.rotation.set(
      0.14 + pointerNDC.y * 0.18 + pull * 0.16 - throwKick * 0.3 - reach * 1.1,
      0.14 - pointerNDC.x * 0.24 - pull * 0.06,
      -0.08 - pull * 0.08 - reach * 0.6
    );
  }
  chargeFx.update(rawDt, chargeVal, visibleHeld && isCharging, chargeReady, elapsed);

  // 在右手姿态更新完毕后再刷新 3D 弧形光锥，使光锥尖端严丝合缝从右手矛尖延展
  if (activeAiming) {
    const { origin, velocity } = computeLaunch(false, chargeVal, chargeReady);
    if (piercingLesson) piercingLesson.aligned = chargeReady && aimsThroughPair(origin,velocity);
    const piercedTarget = piercingLesson && chargeReady ? piercingLesson.targets[0] : null;
    aimGuide.update(origin, velocity, true, chargeVal, chargeReady, buildGuideBlockers(origin,piercedTarget));
  } else {
    aimGuide.update(camera.position, tmpDir, false, 0, false);
  }

  // 教学期：光锥末端高亮圈 + 钩爪晶石屏幕标记
  const spec = aimGuide.spec;
  if (gameState === 'playing' && (tutorialStage === 1 || piercingLesson) && activeAiming && spec.endRadius > 0) {
    const pulse = 1 + 0.18 * Math.sin(elapsed * 9);
    const baseR = Math.max(0.55, spec.endRadius * 2.4);
    tutorialEndRing.visible = true;
    tutorialEndRing.position.copy(spec.endPoint);
    tutorialEndRing.scale.setScalar(baseR * (spec.endBlocked ? pulse * 0.82 : pulse));
    if (spec.endBlocked) {
      // 打在狼身上：面向玩家、亮白，表示「松手就中」
      tutorialEndRing.quaternion.copy(camera.quaternion);
      tutorialEndRing.material.color.setHex(piercingLesson && chargeReady && !piercingLesson.aligned ? 0xffc860 : 0xffffff);
      tutorialEndRing.material.opacity = 0.95;
    } else {
      // 落在地面：贴地金环，表示「光会落在这里」
      tutorialEndRing.rotation.set(-Math.PI / 2, 0, 0);
      tutorialEndRing.material.color.setHex(0xffc860);
      tutorialEndRing.material.opacity = 0.6;
    }
  } else {
    tutorialEndRing.visible = false;
  }

  const tutCrystal = gameState === 'playing' ? loot.tutorialCrystal() : null;
  if (tutCrystal && elCrystalMark) {
    tmpMark.copy(tutCrystal.mesh.position).project(camera);
    if (tmpMark.z < 1) {
      const px = (tmpMark.x * 0.5 + 0.5) * window.innerWidth;
      const py = (-tmpMark.y * 0.5 + 0.5) * window.innerHeight;
      elCrystalMark.style.transform = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px)`;
      elCrystalMark.classList.remove('hidden');
    } else {
      elCrystalMark.classList.add('hidden');
    }
  } else if (elCrystalMark) {
    elCrystalMark.classList.add('hidden');
  }

  // 更新 3D 肉鸽实体（烈焰门、尖刺拒马、霜晶猎手）
  if (flameGate) flameGate.update(elapsed);
  if (spikeBarricade) spikeBarricade.update(dt);
  if (frostHunter) {
    frostHunter.update(dt, elapsed);
    if (gameState === 'playing' && activeWolves.length > 0) {
      frostCooldown -= dt;
      if (frostCooldown <= 0) {
        // 优先锁定最靠前且当前未减速的敌人，全员已减速时再打最前
        let frontUnslowed = null;
        let frontAny = null;
        for (const w of activeWolves) {
          if (w.z <= -42) continue;
          if (!frontAny || w.z > frontAny.z) frontAny = w;
          if (w.slowTimer <= 0.15 && (!frontUnslowed || w.z > frontUnslowed.z)) {
            frontUnslowed = w;
          }
        }
        const targetWolf = frontUnslowed || frontAny;
        if (targetWolf) {
          fireFrostBolt(targetWolf);
          const rallyMul = 1 + 0.1 * (ownedUpgrades.war_rally || 0);
          frostCooldown = (drumBuff ? 1.25 : 2.0) / rallyMul;
        }
      }
    }
  }
  if (snareTraps) snareTraps.update(dt);
  if(gameState==='playing') {
    runBattleSec += dt;
    drumBuff=Math.max(0,drumBuff-dt);
    for(const ally of supports.values()) ally.update(dt,elapsed);
    if(supports.has('drummer') && (drumTime-=dt)<=0) {
      const drummer=supports.get('drummer'); drummer.triggerThrow();
      spawnBurst(drummer.root.position,0xf8b85a,14); drumBuff=2.8; drumTime=5;
    }
    const rallyMul = 1 + 0.1 * (ownedUpgrades.war_rally || 0);
    if(supports.has('arbalest') && activeWolves.length && (bowTime-=dt)<=0) {
      const target=activeWolves.find(w=>w.type==='armor') || activeWolves.reduce((a,b)=>a.z>b.z?a:b);
      fireFrostBolt(target,supports.get('arbalest'),'arbalest'); bowTime=(drumBuff?1.3:2.0)/rallyMul;
    }
    if(supports.has('crow_scout') && (crowTime-=dt)<=0) {
      const crow = supports.get('crow_scout');
      const pickedPos = loot.pickOneCrystal((value, pos) => {
        embers += value;
        embersEarned += value;
        nightPickedCrystals += value;
        crystalsHooked++;
        spawnBurst(pos, 0x7ff5e0, 14);
        showPopup(pos, `+${value} 晶石`, 'headshot');
        sound.playUpgradePick();
        updateHud();
      });
      if (pickedPos) {
        crow.triggerThrow();
        // 顺带啄伤晶石附近一只小怪
        let near = null, nearD = 36;
        for (const w of activeWolves) {
          const d = (w.x - pickedPos.x) ** 2 + (w.z - pickedPos.z) ** 2;
          if (d < nearD) { nearD = d; near = w; }
        }
        if (near) {
          const crowRes = computeDamage(near, { rawDmg: 1, isAoe: false, pierceArmor: false, isHeadshot: false });
          near.hp -= crowRes.dmg;
          near.flashTimer = 1.0;
          const hitPos = new THREE.Vector3(near.x, 1.0, near.z);
          spawnBurst(hitPos, 0x7ff5e0, 12);
          if (near.hp <= 0) {
            kills++;
            rewardKill(near);
            disposeWolfHpBar(near);
            removeAndDispose(near.visual.root);
            const idx = activeWolves.indexOf(near);
            if (idx >= 0) activeWolves.splice(idx, 1);
            showPopup(hitPos, '拾晶鸦啄杀!', 'normal');
            updateHud();
          } else {
            onWolfHurt(near);
            showPopup(hitPos, crowRes.hitArmorFront ? '甲板减伤' : '啄伤!', crowRes.hitArmorFront ? 'clang' : 'normal');
          }
        }
        crowTime = (drumBuff ? 2.1 : 3.2) / rallyMul;
      } else {
        crowTime = 0.6;
      }
    }
    if(rubbleTime>0 && (rubbleTime-=dt)<=0 && spikeBarricade) {
      removeAndDispose(spikeBarricade.root); spikeBarricade=null;
    }
  }
  if (torchThrower) {
    torchThrower.update(dt, elapsed);
    if (gameState === 'playing' && activeWolves.length > 0) {
      torchCooldown -= dt;
      if (torchCooldown <= 0) {
        let target = null;
        for (const w of activeWolves) {
          if (w.z > -36 && w.z < -3 && (!target || w.z > target.z)) target = w;
        }
        if (target) {
          fireTorch(target);
          const rallyMul = 1 + 0.1 * (ownedUpgrades.war_rally || 0);
          torchCooldown = (drumBuff?2:3)/((1+0.32*(ownedUpgrades.torch_haste || 0)) * rallyMul);
        }
      }
    }
  }

  camera.updateMatrixWorld(true);
  camera.localToWorld(hookHandWorld.set(0.28, -0.32, -0.7));
  loot.update(dt, elapsed, hookHandWorld, (value, pos) => {
    embers += value;
    embersEarned += value;
    nightPickedCrystals += value;
    crystalsHooked++;
    showPopup(pos, `+${value} 晶石`, 'headshot');
    sound.playUpgradePick();
    triggerHaptic('light');
    updateHud();
  });

  // ==========================================
  // 第一关教学：手势提示、击杀首只即毕业
  // ==========================================
  if (gameState === 'playing' && tutorialStage === 1) {
    tutorialTipTimer += dt;
    if (!tutorialTipShown && tutorialTipTimer >= 0.7) {
      tutorialTipShown = true;
      if (elTutorialTip) elTutorialTip.classList.remove('hidden');
    }
    if (kills > 0) {
      tutorialStage = 2;
      // 从毕业这一刻重新计时；第 2 只狼延迟为 0，钩爪教学一完成立刻刷出
      waveTimer = 0;
      hideTutorialTip();
      // 毕业礼物：一颗必定出现、带光柱的教学晶石，教钩爪
      spawnTutorialCrystal();
      hookTutorialLeft = 2;
      hookTutorialDone = false;
      showWaveBanner('干得漂亮！', '轻点光柱，钩回晶石');
    }
  }

  // 钩爪教学晶石：过期没抓到就再补一颗，保证一定学得会
  if (gameState === 'playing' && hookTutorialTimer > 0) {
    hookTutorialTimer -= dt;
    if (hookTutorialTimer <= 0 && !hookTutorialDone && !loot.tutorialCrystal()) {
      spawnTutorialCrystal();
    }
  }

  // ==========================================
  // 波次刷怪与波次结束三选一
  // ==========================================
  if (gameState === 'playing') {
    const curWave = WAVES[waveIndex];
    if (piercingLesson) {
      updatePiercingLesson(dt);
    } else if (curWave) {
      waveTimer += dt;
      while (waveSpawnCursor < curWave.spawns.length && waveTimer >= curWave.spawns[waveSpawnCursor].delay) {
        const next = curWave.spawns[waveSpawnCursor];
        // 教学关串行：按累计击杀数放行，且一次只放一只
        if (typeof next.needKills === 'number' && kills < next.needKills) break;
        // 钩爪教学没完成前不出第 2 只狼，别让狼打断教学
        if (next.needHook && !hookTutorialCleared) break;
        // 第 3 只等前一只离场（打死或扑空都算），别用累计击杀数卡住
        if (next.needClear && activeWolves.length > 0) break;
        spawnWolf(next);
        waveSpawnCursor++;
        if (typeof next.needKills === 'number') break;
      }

      // 清怪 2 秒后收取仍在场的普通晶石；等晶石飞回再进营地或结算。
      if (waveSpawnCursor >= curWave.spawns.length && activeWolves.length === 0 && !loot.tutorialCrystal()) {
        if (loot.count() > 0) {
          waveClearDelay += dt;
          if (!autoCollectTriggered && waveClearDelay >= 2) {
            autoCollectTriggered = true;
            loot.startAutoCollect();
            waveClearDelay = 0;
          }
        } else {
          waveClearDelay += dt;
          if (waveClearDelay >= 0.95) {
            if (!daily) recordWaveCleared(progressNight(waveIndex + 1));
            if (daily && waveIndex + 1 === 5) unlockAchievement('endless_5');
            if (waveIndex >= WAVES.length - 1) {
              endRun(true);
            } else if (!daily && curWave.kind === 'elite') {
              openUpgradeModal();
            } else {
              openShop();
            }
          }
        }
      }
    }
  }

  // ==========================================
  // 更新暗影影狼（多路宽幅冲锋 / 拒马拦停 / 各自侧位快速扑击，不再聚中）
  // ==========================================
  const POUNCE_TRIGGER_Z = -4.6;
  const POUNCE_HIT_Z = 4.2;

  for (let i = activeWolves.length - 1; i >= 0; i--) {
    const w = activeWolves[i];

    if (w.flashTimer > 0) {
      w.flashTimer = Math.max(0, w.flashTimer - rawDt * 4.5);
      w.visual.setFlash(w.flashTimer);
    }

    const onIce=icePool && Math.abs(w.x)<3.5 && Math.abs(w.z+12)<3.1;
    const slowMul = w.slowTimer > 0 || onIce ? 0.48 : 1.0;
    if (w.slowTimer > 0) w.slowTimer = Math.max(0, w.slowTimer - dt);

    if (w.state === 'hover') {
      w.hoverProgress = Math.min(0.62, w.hoverProgress + dt * 0.95);
      const bob = w.hoverProgress >= 0.62 ? Math.sin(elapsed * 2.4) * 0.02 : 0;
      w.visual.root.position.set(w.x, 0, w.z);
      w.visual.update(dt, 'pounce', { progress: w.hoverProgress + bob });
      continue;
    }
    if (w.state === 'recover') {
      w.actionTime=Math.max(0,w.actionTime-dt);
      const t=Math.min(1,(3-w.actionTime)/1.15);
      w.z=THREE.MathUtils.lerp(POUNCE_HIT_Z,w.pounceZ,t);
      w.visual.root.position.set(w.x,Math.sin(t*Math.PI)*.6,w.z);
      w.visual.update(dt,'idle');
      if (w.actionTime===0) w.state='run';
      continue;
    }
    if (w.state === 'howl') {
      w.actionTime -= dt;
      w.visual.root.rotation.x = -0.27;
      w.visual.root.rotation.y = 0;
      w.visual.update(dt, 'idle');
      if (w.actionTime <= 0) {
        spawnWolf({ type: 'straight', x: -2.8, speed: 7, isReinforcement: true, summonedByHowler: true });
        spawnWolf({ type: 'straight', x: 2.8, speed: 7, isReinforcement: true, summonedByHowler: true });
        showPopup(w.visual.root.position, '援军抵达', 'elite');
        w.state = 'run';
        w.visual.root.rotation.set(0, 0, 0);
      }
      continue;
    }
    if (w.state === 'exposed') {
      // 披甲兽斜向横穿场地，自然露出侧腹；受减速影响拉长窗口
      const prevX = w.x;
      const prevZ = w.z;
      w.crossProgress += (dt * slowMul) / w.crossDuration;
      const p = Math.min(1, w.crossProgress);
      w.x = THREE.MathUtils.lerp(w.crossStartX, w.crossTargetX, p);
      w.z += dt * w.speed * 0.24 * slowMul;
      const dx = w.x - prevX;
      const dz = Math.max(0.001, w.z - prevZ);
      w.visual.root.position.set(w.x, 0, w.z);
      w.visual.root.rotation.x = 0;
      w.visual.root.rotation.y = Math.atan2(dx, dz);
      w.visual.update(dt, 'run', { speed: 10 + w.speed * slowMul * 0.55 });
      if (p >= 1 || w.z >= w.pounceZ) {
        w.baseX = w.x;
        w.state = 'run';
        w.visual.root.rotation.set(0, 0, 0);
      }
      continue;
    }
    if (w.state === 'run') {
      const moveSpeed = w.speed * slowMul;
      w.z += dt * moveSpeed;

      // 保持各自左右路线冲向宽防线（不再向中心 x=0 收拢）
      let targetX = w.baseX;
      if (w.strafeAmp > 0) {
        const taper = Math.max(0.35, Math.min(1, (-w.z - 2) / 26));
        targetX = Math.max(-2.5, Math.min(2.5, w.baseX + Math.sin(elapsed * 2.5 + w.strafePhase) * w.strafeAmp * taper));
      }
      if(w.bypass>0) {w.bypass-=dt; targetX=w.baseX<0?-2.65:2.65;}
      const dx = targetX - w.x;
      w.x += dx * Math.min(1, dt * 4.2);

      w.visual.root.position.set(w.x, 0, w.z);
      w.visual.root.rotation.y = Math.atan2(dx, moveSpeed * 0.45) * 0.45;
      w.visual.update(dt, 'run', { speed: 10 + moveSpeed * 0.55 });

      // 尖刺拒马拦停聚怪
      if(w.type==='howler' && !w.specialUsed && w.z>=-18.5) {
        w.specialUsed=true; w.state='howl'; w.actionTime=3.5;
        shockwaves.push(createFlameShockwave(scene,w.visual.root.position.clone(),3.4));
        sound.playWolfHowl();
        showPopup(w.visual.root.position,'正在呼援!','elite');
      } else if(w.type==='armor' && w.crossPlan && w.crossPlan.length > 0 && w.z >= w.crossPlan[0]) {
        w.crossPlan.shift();
        w.state = 'exposed';
        w.crossStartX = w.x;
        w.crossTargetX = w.x <= 0 ? 2.2 : -2.2;
        w.crossDuration = 2.1;
        w.crossProgress = 0;
      } else if (runMods.hasBarricade && !w.passedBarricade && Math.abs(w.x)<1.95 && w.z>=BARRICADE_CONFIG.z-0.85 && w.z<BARRICADE_CONFIG.z+0.5) {
        w.state = 'blocked';
        w.blockSource = 'barricade';
        w.blockTimer = w.type==='breaker'?1.55:BARRICADE_CONFIG.holdDuration;
        w.z = BARRICADE_CONFIG.z - 0.85;
        if (spikeBarricade) spikeBarricade.triggerRattle();
      } else if (snareTraps && !w.snared && Math.abs(w.z - SNARE_CONFIG.z) < 0.6 && snareTraps.tryTrigger(w.x)) {
        w.snared = true;
        w.state = 'blocked';
        w.blockSource = 'snare';
        w.blockTimer = SNARE_CONFIG.holdDuration;
        showPopup(new THREE.Vector3(w.x, 1.2, w.z), '被夹住!', 'normal');
      } else if (w.z >= w.pounceZ && w.feintsLeft > 0) {
        // 头狼佯扑：伏低蓄势后跳回远处
        w.feintsLeft--;
        w.state = 'feint';
        w.feintTimer = 0;
      } else if (w.z >= w.pounceZ) {
        w.state = 'pounce';
        w.pounceProgress = 0;
        w.pounceStartX = w.x;
        // 奔跑阶段保持各自路线；起跳后直扑玩家面门
        w.pounceTargetX = 0;
        if (!w.pounceSoundPlayed) {
          w.pounceSoundPlayed = true;
          sound.playWolfLeap();
        }
      }
    } else if (w.state === 'blocked') {
      w.blockTimer -= dt;
      w.visual.root.position.set(w.x + Math.sin(elapsed * 18 + i) * 0.05, 0, w.z);
      w.visual.update(dt, 'idle');
      if(w.blockSource==='barricade' && w.type==='breaker') {
        w.visual.root.rotation.x=0.3*(1-Math.max(0,w.blockTimer)/1.55);
        if(w.blockTimer<=0 && spikeBarricade && runMods.hasBarricade) {
          const bites=spikeBarricade.bite();
          spawnBurst(w.visual.root.position,0xb08c59,12);
          showPopup(w.visual.root.position,['木桩开裂','拒马倾斜','拒马断裂'][bites-1],'elite');
          w.blockTimer=1.55;
          if(bites===3) {
            runMods.hasBarricade=false;
            ownedUpgrades.spike_barricade = 0;
            rubbleTime=1;
            for(const other of activeWolves) if(other.state==='blocked' && other.blockSource==='barricade') {
              other.state='run'; other.passedBarricade=true; other.visual.root.rotation.x=0;
            }
          }
        }
      } else if (w.blockTimer <= 0) {
        if(w.blockSource==='barricade') w.bypass=0.8;
        if (w.blockSource !== 'snare') w.passedBarricade = true;
        w.state = 'run';
        if (spikeBarricade && w.blockSource !== 'snare') spikeBarricade.triggerRattle();
      }
    } else if (w.state === 'feint') {
      w.feintTimer += dt * slowMul;
      if (w.feintTimer < 0.5) {
        w.visual.update(dt, 'pounce', { progress: Math.min(0.28, w.feintTimer * 0.6) });
      } else {
        const k = Math.min(1, (w.feintTimer - 0.5) / 0.55);
        w.z = POUNCE_TRIGGER_Z - k * 4.4;
        w.visual.root.position.set(w.x, Math.sin(k * Math.PI) * 0.9, w.z);
        w.visual.update(dt, 'idle');
        if (k >= 1) w.state = 'run';
      }
    } else if (w.state === 'pounce') {
      // 加快侧位扑击节奏，避免玩家故意等起跳无脑拦截
      const pounceSpeed = w.pounceProgress < 0.28 ? 0.92 : 1.48;
      w.pounceProgress += dt * pounceSpeed * slowMul;
      const t = Math.min(1, w.pounceProgress);

      w.z = THREE.MathUtils.lerp(w.pounceZ, POUNCE_HIT_Z, t);
      w.x = THREE.MathUtils.lerp(w.pounceStartX, w.pounceTargetX, t);
      const faceLift = t > 0.52 ? THREE.MathUtils.smoothstep(t, 0.52, 1) * 1.4 : 0;
      w.visual.root.position.set(w.x, faceLift, w.z);
      w.visual.root.rotation.y = Math.atan2(w.pounceTargetX - w.pounceStartX, POUNCE_HIT_Z - w.pounceZ);
      w.visual.update(dt, 'pounce', { progress: t });

      if (t >= 1 && gameState === 'playing') {
        damageFence(i);
        if (gameState !== 'playing') break;
      }
    }
  }

  // ==========================================
  // 更新同伴霜晶猎手抛出的冰矛
  // ==========================================
  for (let i = allyBolts.length - 1; i >= 0; i--) {
    const b = allyBolts[i];
    b.prevPos.copy(b.pos);
    b.vel.y += SPEAR_GRAVITY * dt;
    b.pos.addScaledVector(b.vel, dt);
    b.age += dt;
    b.mesh.position.copy(b.pos);
    b.mesh.lookAt(b.pos.clone().add(b.vel));

    let hitBolt = false;
    for (let j = activeWolves.length - 1; j >= 0; j--) {
      const w = activeWolves[j];
      w.visual.getHitCenters(tmpHead, tmpBody);
      const r = 1.05 * w.visual.scaleFactor * w.hitScale;
      if (distPointToSegmentSq(tmpBody, b.prevPos, b.pos) <= r * r) {
        hitBolt = true;
        if (b.kind === 'torch') break;
        if (b.kind === 'frost') {
          w.slowTimer = Math.max(w.slowTimer, 3.6);
          // 落点 1.6m 内最多再溅射减速 2 只周围敌人（含主目标最多 3 只）
          let splashed = 0;
          for (const near of activeWolves) {
            if (near === w || splashed >= 2) continue;
            if (Math.hypot(near.x - w.x, near.z - w.z) <= 1.6) {
              near.slowTimer = Math.max(near.slowTimer, 3.0);
              splashed++;
            }
          }
        }
        w.flashTimer = 0.85;
        const isArb = b.kind === 'arbalest';
        const res = computeDamage(w, {
          rawDmg: 1,
          isAoe: false,
          pierceArmor: isArb,
          isHeadshot: false,
          isArbalest: isArb,
        });
        w.hp -= res.dmg;
        spawnBurst(tmpBody, res.hitArmorFront ? 0xd8e8ff : 0x7ef2ff, 14);
        if (res.hitArmorFront) sound.playArmorClang();
        if (w.hp <= 0) {
          kills++;
          rewardKill(w);
          spawnShards(tmpBody, b.vel, false, 6);
          startWolfDeath(w, b.vel, false);
          activeWolves.splice(j, 1);
          showPopup(tmpBody, isArb ? '重弩击杀' : '冰霜击碎', 'normal');
          updateHud();
        } else {
          onWolfHurt(w);
          const popText = res.hitArmorFront
            ? '甲板减伤'
            : isArb
              ? (w.type === 'armor' ? '重弩破甲' : '重弩命中')
              : (res.hitWeakFlank ? '侧腹破防!' : '冰冻减速');
          showPopup(tmpBody, popText, res.hitArmorFront ? 'clang' : (res.hitWeakFlank ? 'weakspot' : 'normal'));
        }
        break;
      }
    }

    if (hitBolt || b.pos.y <= 0.12 || b.age > 3.5) {
      if (b.kind === 'torch' && b.age <= 3.5) {
        const torchLv = ownedUpgrades.torch_radius || 0;
        triggerFlameExplosion(new THREE.Vector3(b.pos.x, 0.3, b.pos.z), 2.1 + 0.8 * torchLv, 1, true, 3 + torchLv);
      }
      removeAndDispose(b.mesh);
      allyBolts.splice(i, 1);
    }
  }

  // ==========================================
  // 更新飞行标枪（含附魔烈焰门穿门点燃与命中判定）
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

    // 物理联动：标枪穿过「附魔烈焰门」瞬间点燃成烈焰矛！
    if (
      runMods.hasFlameGate &&
      !s.isFlaming &&
      s.prevPos.z >= FLAME_GATE_CONFIG.z &&
      s.pos.z <= FLAME_GATE_CONFIG.z
    ) {
      const ratio = (FLAME_GATE_CONFIG.z - s.prevPos.z) / Math.min(-1e-5, s.pos.z - s.prevPos.z);
      const crossX = THREE.MathUtils.lerp(s.prevPos.x, s.pos.x, ratio);
      const crossY = THREE.MathUtils.lerp(s.prevPos.y, s.pos.y, ratio);
      if (
        Math.abs(crossX) <= FLAME_GATE_CONFIG.halfWidth &&
        crossY >= 0.15 &&
        crossY <= FLAME_GATE_CONFIG.height
      ) {
        s.isFlaming = true;
        igniteSpearMesh(s.mesh);
        s.trail.setFlaming();
        spawnBurst(new THREE.Vector3(crossX, crossY, FLAME_GATE_CONFIG.z), 0xff8c38, 16);
        sound.playIgnite();
        showPopup(new THREE.Vector3(crossX, crossY + 0.5, FLAME_GATE_CONFIG.z), '烈焰附魔!', 'air');
      }
    }

    let spearConsumed = false;

    // 检测是否命中暗影影狼（满蓄力微光贯穿矛可连穿多只）
    for (let j = activeWolves.length - 1; j >= 0; j--) {
      const w = activeWolves[j];
      if (s.hitWolves.has(w)) continue;

      w.visual.getHitCenters(tmpHead, tmpBody);
      const sc = w.visual.scaleFactor * w.hitScale;

      const headR = headHitRadius * sc;
      const bodyR = bodyHitRadius * sc;

      const dHeadSq = distPointToSegmentSq(tmpHead, s.prevPos, s.pos);
      const dBodySq = distPointToSegmentSq(tmpBody, s.prevPos, s.pos);

      if (dHeadSq <= headR * headR || dBodySq <= bodyR * bodyR) {
        s.hitWolves.add(w);
        if (s.hitWolves.size === 1) spearsHit++;

        if (w.state === 'howl' && s.isCharged) {
          w.state = 'run';
          w.visual.root.rotation.x = 0;
          showPopup(tmpBody, '呼援已打断', 'headshot');
        }
        if(ownedUpgrades.knockback && s.isCharged) {
          let interrupted = false;
          for(const other of activeWolves) {
            if (other.type === 'boss') continue;
            if (Math.hypot(other.x - w.x, other.z - w.z) < 4.5) {
              if (other.state === 'blocked' && other.type === 'breaker') {
                other.state = 'run';
                other.blockTimer = 0;
                other.z -= 3.2;
                interrupted = true;
              } else if (other.state === 'howl') {
                other.state = 'run';
                other.visual.root.rotation.x = 0;
                other.z -= 2.8;
                interrupted = true;
              } else if (other.state === 'run') {
                other.z -= other.isElite ? 2.4 : 3.8;
              }
            }
          }
          if (interrupted) showPopup(tmpBody, '震退打断!', 'headshot');
        }
        if (s.isFlaming) {
          const sharpLv = ownedUpgrades.sharp_spear || 0;
          const isBlast = profile.weapon === 'blast';
          const boomRadius = isBlast ? (s.isCharged ? 2.8 : 2.4) : 3.85;
          const boomDmg = (isBlast ? (s.isCharged ? 1.5 : 1) : 2) + 0.5 * sharpLv;
          const boomMax = isBlast ? (s.isCharged ? 5 : 4) : 5;
          triggerFlameExplosion(tmpBody.clone(), boomRadius, boomDmg, false, boomMax, s.isCharged);
          removeAndDispose(s.mesh);
          s.trail.dispose();
          activeSpears.splice(i, 1);
          spearConsumed = true;
          break;
        }

        const rawHeadshot = dHeadSq <= headR * headR;
        const isAir = w.state === 'pounce' && w.pounceProgress > 0.35;
        const sharpBonus = ownedUpgrades.sharp_spear || 0;
        const rawDmg = (s.isCharged ? 2 : 1) + sharpBonus;
        const dmgRes = computeDamage(w, {
          rawDmg,
          isAoe: false,
          pierceArmor: profile.weapon === 'lance',
          isHeadshot: rawHeadshot,
        });
        const isHeadshot = dmgRes.usedHeadshot;
        w.hp -= dmgRes.dmg;

        if (w.hp <= 0) {
          const practice = piercingLesson && piercingLesson.targets.includes(w);
          if (practice) {
            if (s.isCharged && piercingLesson.targets.every(target=>s.hitWolves.has(target))) finishPiercingLesson();
          } else {
            kills++;
            rewardKill(w, isHeadshot, isAir);
          }
          if (isHeadshot && !practice) {
            headshots++;
            if (headshots >= 5) unlockAchievement('headshot_5');
          }
          if (isAir) {
            airKills++;
            unlockAchievement('air_kill');
          }
          if (s.hitWolves.size >= 2) {
            unlockAchievement('multi_pierce');
          }

          const combo = registerKillCombo();
          const isBigKill = isHeadshot || isAir || s.isCharged || dmgRes.hitWeakFlank || s.hitWolves.size >= 2;
          const hitPos = isHeadshot ? tmpHead : tmpBody;
          const burstColor = dmgRes.hitWeakFlank ? 0xffae42 : (s.isCharged ? 0xfff0b5 : (isHeadshot ? 0xffd275 : 0x5aefff));
          spawnBurst(hitPos, burstColor, isBigKill ? 34 : 22);
          spawnShards(hitPos, s.vel, isBigKill, isBigKill ? 9 : 6);
          shockwaves.push(createFlameShockwave(scene, new THREE.Vector3(w.x, 0.45, w.z), isBigKill ? 2.1 : 1.35));
          startWolfDeath(w, s.vel, isBigKill);
          activeWolves.splice(j, 1);

          hitstopTimer = dmgRes.hitWeakFlank ? 0.072 : (isBigKill ? 0.068 : 0.036);
          shakeIntensity = Math.max(shakeIntensity, isBigKill ? 0.14 : 0.08);
          if (isBigKill) fovPulse = Math.max(fovPulse, dmgRes.hitWeakFlank ? 2.0 : 1.6);
          if (dmgRes.hitWeakFlank) sound.playWeakspotBreak();
          else sound.playHit(isHeadshot || s.isCharged, true, combo);
          triggerHaptic(isBigKill ? 'heavy' : 'medium');

          if (s.hitWolves.size >= 2) {
            showPopup(tmpHead, `一矛${s.hitWolves.size}杀!`, 'headshot');
          } else if (dmgRes.hitWeakFlank) {
            showPopup(tmpBody, '侧腹破防!', 'weakspot');
          } else if (isAir) {
            showPopup(tmpHead, '空中绝杀!', 'air');
          } else if (s.isCharged && isHeadshot) {
            showPopup(tmpHead, '满蓄爆头!', 'headshot');
          } else if (s.isCharged) {
            showPopup(tmpHead, '微光贯穿!', 'headshot');
          } else if (isHeadshot) {
            showPopup(tmpHead, combo >= 2 ? `精准爆头 · ×${combo}` : '精准爆头!', 'headshot');
          } else {
            showPopup(tmpBody, combo >= 2 ? `连杀 ×${combo}` : '击碎', combo >= 3 ? 'headshot' : 'normal');
          }
          updateHud();
        } else {
          // 精英狼未死：按是否打铁/破防分化视听反馈
          onWolfHurt(w);
          w.flashTimer = 1.0;
          if (dmgRes.hitArmorFront) {
            // 正面打铁：清脆“铛！”声 + 银白火星弹开（标枪不插进甲板）
            spawnBurst(tmpBody, 0xd8e8ff, 16);
            hitstopTimer = 0.024;
            shakeIntensity = Math.max(shakeIntensity, 0.05);
            sound.playArmorClang();
            showPopup(tmpBody, '甲板减伤', 'clang');
          } else if (dmgRes.hitWeakFlank) {
            // 侧腹破防：重顿帧 + FOV 微脉冲 + 金橙碎甲光粒 + 明显踉跄
            w.slowTimer = Math.max(w.slowTimer, 1.8);
            w.z -= 1.4;
            spawnBurst(tmpBody, 0xffae42, 26);
            spawnShards(tmpBody, s.vel, true, 6);
            shockwaves.push(createFlameShockwave(scene, new THREE.Vector3(w.x, 0.55, w.z), 1.65));
            hitstopTimer = 0.07;
            shakeIntensity = Math.max(shakeIntensity, 0.14);
            fovPulse = Math.max(fovPulse, 1.8);
            sound.playWeakspotBreak();
            triggerHaptic('heavy');
            showPopup(tmpBody, '侧腹破防!', 'weakspot');
            const embedded = createSpearMesh();
            embedded.position.set(0, 0.12, 0.08);
            embedded.rotation.set(0.45, Math.PI, 0.15);
            embedded.scale.setScalar(0.85);
            w.visual.attachNode.add(embedded);
          } else {
            w.slowTimer = 1.6;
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
        }

        s.pierceLeft--;
        if (s.pierceLeft <= 0) {
          removeAndDispose(s.mesh);
          s.trail.dispose();
          activeSpears.splice(i, 1);
          spearConsumed = true;
          break;
        }
      }
    }

    if (spearConsumed) continue;

    // 落雪插地残留（烈焰矛落地同样触发范围火海爆炸！）
    if (s.pos.y <= 0.12 || s.age > 4.2) {
      s.trail.dispose();
      activeSpears.splice(i, 1);
      if (s.pos.y <= 0.12) {
        s.mesh.position.y = 0.12;
        if (s.isFlaming) {
          const sharpLv = ownedUpgrades.sharp_spear || 0;
          const isBlast = profile.weapon === 'blast';
          const boomRadius = isBlast ? (s.isCharged ? 2.8 : 2.4) : 3.85;
          const boomDmg = (isBlast ? (s.isCharged ? 1.5 : 1) : 2) + 0.5 * sharpLv;
          const boomMax = isBlast ? (s.isCharged ? 5 : 4) : 5;
          triggerFlameExplosion(s.mesh.position.clone(), boomRadius, boomDmg, false, boomMax, s.isCharged);
          removeAndDispose(s.mesh);
        } else {
          stuckSpears.push(s.mesh);
          spawnBurst(s.mesh.position, 0xd8ecff, 8);
          sound.playSnowStick();
          if (stuckSpears.length > 14) {
            const old = stuckSpears.shift();
            removeAndDispose(old);
          }
        }
      } else {
        removeAndDispose(s.mesh);
      }
    }
  }

  // ==========================================
  // 更新死亡受击动画、多面体碎块、烈焰冲击环与碎光粒子
  // ==========================================
  for (let i = dyingWolves.length - 1; i >= 0; i--) {
    const dw = dyingWolves[i];
    dw.age += rawDt;
    const k = Math.min(1, dw.age / dw.duration);
    dw.visual.root.position.x += dw.vx * rawDt * (1 - k * 0.6);
    dw.visual.root.position.z += dw.vz * rawDt * (1 - k * 0.6);
    dw.visual.root.position.y = Math.max(0, dw.visual.root.position.y + dw.vy * rawDt - 14 * rawDt * k);
    dw.visual.root.rotation.x -= rawDt * 4.5;
    dw.visual.root.scale.setScalar(dw.baseScale * Math.max(0.05, 1 - k * k * 0.92));
    dw.visual.setFlash(Math.max(0, 1 - k * 1.4));
    if (dw.age >= dw.duration) {
      removeAndDispose(dw.visual.root);
      dyingWolves.splice(i, 1);
    }
  }

  for (let i = shardDebris.length - 1; i >= 0; i--) {
    const sd = shardDebris[i];
    sd.age += rawDt;
    if (sd.age >= sd.maxAge) {
      scene.remove(sd.mesh);
      shardDebris.splice(i, 1);
      continue;
    }
    sd.vy -= 14.5 * rawDt;
    sd.mesh.position.x += sd.vx * rawDt;
    sd.mesh.position.y = Math.max(0.08, sd.mesh.position.y + sd.vy * rawDt);
    sd.mesh.position.z += sd.vz * rawDt;
    sd.mesh.rotation.x += sd.rx * rawDt;
    sd.mesh.rotation.y += sd.ry * rawDt;
    sd.mesh.scale.setScalar(sd.baseScale * (1 - sd.age / sd.maxAge));
  }

  for (let i = shockwaves.length - 1; i >= 0; i--) {
    if (!shockwaves[i].update(rawDt)) {
      shockwaves.splice(i, 1);
    }
  }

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

function buildUiSnapshot() {
  const mode = gameState === 'playing' ? 'playing' : gameState === 'shop' ? 'shop' : 'idle';
  if (mode === 'playing') {
    const enemyBars = [];
    let bossRatio = null;
    for (const w of activeWolves) {
      if (w.type === 'boss') {
        bossRatio = Math.max(0, w.hp / w.maxHp);
        continue;
      }
      if (w.maxHp >= 3 && w.hp < w.maxHp) {
        tmpProj.set(w.x, 1.65 * w.hitScale, w.z).project(camera);
        if (tmpProj.z >= -1 && tmpProj.z <= 1) {
          enemyBars.push({
            x: (tmpProj.x * 0.5 + 0.5) * window.innerWidth,
            y: (-tmpProj.y * 0.5 + 0.5) * window.innerHeight,
            ratio: Math.max(0, w.hp / w.maxHp),
          });
        }
      }
    }
    let crystalMark = null;
    const tutCrystal = tutorialStage === 0 && !hookTutorialDone ? loot.tutorialCrystal() : null;
    if (tutCrystal) {
      tmpMark.copy(tutCrystal.mesh.position).project(camera);
      if (tmpMark.z < 1) {
        crystalMark = {
          x: (tmpMark.x * 0.5 + 0.5) * window.innerWidth,
          y: (-tmpMark.y * 0.5 + 0.5) * window.innerHeight,
        };
      }
    }
    const chips = Object.keys(ownedUpgrades).filter((id) => ownedUpgrades[id] > 0);
    const waveLabel = WAVES[waveIndex] ? WAVES[waveIndex].name : '';
    const tutorialTip = elTutorialTip && !elTutorialTip.classList.contains('hidden') ? elTutorialTip.textContent : '';
    return {
      mode: 'playing',
      battle: {
        fenceHp,
        maxHp: MAX_FENCE_HP,
        embers,
        waveLabel,
        muted: sound.muted,
        showPause: true,
        bossRatio,
        intelHint: lastIntel || '',
        enemyBars,
        crystalMark,
        quiver,
        quiverMax: runMods.quiverMax,
        weapon: profile ? profile.weapon : 'spear',
        chargeVal: isCharging ? chargeVal : 0,
        chargeReady,
        chips,
        tutorialTip,
        onOpenSettings: openSettings,
        onPause: () => {
          if (gameState === 'playing') {
            fieldCard('守夜暂停', '狼群与晶石均已暂停。', '继续守夜', null, canAbandon() ? '放弃驻守' : '', confirmAbandon);
          }
        },
      },
    };
  }
  if (mode === 'shop') {
    const parts = [];
    if (lastCampBreakdown) {
      if (lastCampBreakdown.picked > 0) parts.push(`拾取 +${lastCampBreakdown.picked}`);
      if (lastCampBreakdown.salary > 0) parts.push(`固定 +${lastCampBreakdown.salary}`);
      if (lastCampBreakdown.interest > 0) parts.push(`利息 +${lastCampBreakdown.interest}`);
      if (lastCampBreakdown.collector > 0) parts.push(`采集员 +${lastCampBreakdown.collector}`);
    }
    const healPrice = getHealPrice(healBuys);
    return {
      mode: 'shop',
      shop: {
        embers,
        waveTitle: daily ? `挑战 · 第 ${waveIndex + 1}/${WAVES.length} 关营地` : `${activePost.name} · 第 ${waveIndex + 1}/${WAVES.length} 夜`,
        breakdownText: parts.join(' · ') + (showInterestTip ? '（每存10晶石+2利息）' : ''),
        offers: shopOffers.map((o) => ({ ...o, rarity: ITEM_RARITY[o.card.id] || 'common' })),
        refreshCost: shopRefreshCost,
        canRefresh: (daily || activePost.id > 2) && canRefreshShop(),
        canHeal: fenceHp < MAX_FENCE_HP,
        healPrice,
        canAbandon: canAbandon(),
        onBuy: (offer) => {
          if (performance.now() - shopOpenedAt < 350) return;
          const target = shopOffers.find((item) => item.card.id === offer.card.id && !item.sold);
          if (!target || embers < target.price) return;
          embers -= target.price;
          target.sold = true;
          applyUpgradeCard(target.card.id);
          updateHud();
          persistRunCheckpoint();
        },
        onRefresh: () => {
          if (performance.now() - shopOpenedAt < 350) return;
          if (!canRefreshShop() || embers < shopRefreshCost) return;
          const prevIds = shopOffers.map((o) => o.card.id);
          embers -= shopRefreshCost;
          shopRefreshCost += SHOP_REFRESH_STEP;
          rollShopOffers(prevIds);
          updateHud();
          persistRunCheckpoint();
        },
        onHeal: () => {
          if (performance.now() - shopOpenedAt < 350) return;
          if (fenceHp >= MAX_FENCE_HP || embers < healPrice) return;
          embers -= healPrice;
          healBuys++;
          fenceHp++;
          sound.playUpgradePick();
          updateHud();
          persistRunCheckpoint();
        },
        onAbandon: confirmAbandon,
        onNext: () => advanceToNextWave(),
      },
    };
  }
  return { mode: 'idle' };
}

  renderer.render(scene, camera);
  uiCanvas.render(rawDt, buildUiSnapshot());
}

startLoop();
