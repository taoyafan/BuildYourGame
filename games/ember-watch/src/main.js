import {devSaveCase,devSaveKey,installDevSaveBar,startDevSaveCase,showDevSaveResult} from './dev-save-case.js';
import { diagnosticsEnabled, setDiagnosticsEnabled, noteDiagnostic, readDiagnostics } from './diagnostics.js';
import { captureFinisher, frameFinisher } from './finisher-camera.js';
import { stationWatcher } from './watchers.js';
import { interceptAllyShot, isFastWolf, POUNCE_HIT_Z, pounceRate, wolfLaneX } from './ally-aim.js';
import { createCompositor } from './composite.js';
import { createUnlockShowcase, showcaseDetail } from './unlock-showcase.js';
import { createAllyAura, createEmberPatch, createEvolutionImpact, createFrostMist, createIceShell, createInstantChargeVisual } from './evolution-vfx.js';
import { bindMenuPanels } from './canvas-menus.js';
import { createGameUI } from './game-ui.js';
import { webHost } from './web-panels.js';
import * as THREE from '../node_modules/three/build/three.module.min.js';
import { createSandTable } from './frontier.js';
import { beijingDay, hasConfirmedTapProfile, getCurrentCloudSnapshot, canRestoreCloudToEmpty, restoreCloudToEmpty, chooseCloudProgress, loadExpedition, ExpeditionReadError, saveExpedition, settleExpedition, claimArmory, recordBattleTime, syncAchievementTickets, ITEM_NAMES, saveRunCheckpoint, loadRunCheckpoint, clearRunCheckpoint, canClaimFollowGift, setDevSandbox, isDevSandbox, makeDevPreset } from './expedition.js';
import { setupDevTools } from './dev-tools.js';
import { openSharePoster, openFollowGuide, openBonusTenPullModal } from './share-follow.js';
import { createShareActions } from './share-actions.js';
import { battleStory } from './share-content.js';
import { trainingLevel, trainingDamageMul, trainingTempoMul } from './item-training.js';
import { routePanel, rewardInfo, rewardGroup, rewardIcon, insignia } from './route-panel.js';
import { addArmorVisual, createProceduralWolf } from './wolf.js';
import { buildSnowOutpostScene, buildBattleRoute, OUTPOST_SLOTS } from './scene.js';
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
  BUILD, CAMP_CARDS, SPEAR_BASICS, ALLY_IDS, DEFENSE_IDS, SYNERGIES, campCandidates, rollCampCards, buildCharge, getBuildInfo,
  createSupportAlly, createFrostHunterVisual, createFrostPoolVisual,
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
  OUTPOSTS, CHALLENGE_STAGE_COUNT, CHALLENGE_MAX_TIER, CHALLENGE_MAX_SCORE, CHALLENGE_MODIFIERS,
  createChallengeStages, getDailyChallengeMod, getChallengeTier, challengeRankScore, formatChallengeRank,
  ENEMY_STATS,
  NIGHT_SALARY,
  campIncomeText, nextWaveThreats,
  campInterestRule,
  campInterestForBalance,
  HEADSHOT_BONUS,
  AIR_KILL_BONUS,
  BOSS_SUMMON_COUNT,
  BOSS_CRYSTAL_COUNT,
  BOSS_CRYSTAL_BONUS,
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
  PLATFORM_ID,
  applySafeAreaLayout,
  setKeepScreenOn,
  triggerHaptic,
  setHapticsEnabled,
  isHapticsEnabled,
  supportsHaptics,
  loadContainerData,
  saveContainerData,
  submitRankScore as rawSubmitRankScore,
  fetchRankBoard,
  hasFollowFeature,
  hasRankFeature,
  createPlatformServices,
} from './platform.js';

function submitRankScore(boardId, score) {
  if (isDevSandbox()) return;
  return rawSubmitRankScore(boardId, score);
}
import {
  RANK_BOARDS,
  initProfile,
  setDevAchievements,
  getProfileSnapshot,
  setAchievementUnlockListener,
  unlockAchievement,
  recordWaveCleared,
} from './achievements.js';

function syncAtlasFollowHint() {
  const hint = document.getElementById('atlas-follow-hint');
  if (!hint) return;
  const canGift = hasFollowFeature() && profile ? canClaimFollowGift(profile) : false;
  if (!canGift) {
    hint.hidden = true;
    return;
  }
  hint.hidden = false;
}

function launchBonusTenPull(mode, onClosed) {
  return openBonusTenPullModal(profile, mode, insignia, () => {
    syncAtlasFollowHint();
    if (panel && !document.getElementById('route-panel').hidden) panel.render();
    if (typeof onClosed === 'function') onClosed();
  });
}

applySafeAreaLayout();
window.addEventListener('resize', syncAtlasFollowHint);
window.addEventListener('ember:upgrade-sfx', () => {
  sound.playUpgradePick();
  triggerHaptic('light');
});
// 成就和断点都会被读档流程视为历史进度，首次落盘前先确认主档。
function ensureMainSave() {
  return globalThis.__EMBER_TAPTAP__!==true || isDevSandbox() || hasConfirmedTapProfile() ||
    (!!profile && saveExpedition(profile)===true);
}
const historyReady = initProfile(ensureMainSave);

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
  const variant = type === 'straight' || type === 'strafe' ? 'normal' : type === 'boss' ? 'boss' : 'elite';
  return createProceduralWolf({ style: 'shadow', variant, enableEyeLight: false });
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
let freshBeacon=false, freshIslandTier=0;
const supports=new Map();
let icePool=null;
let rubbleTime=0;
let drumTime=0;
let drumBuff=0;
let bowTime=0;
let crowTime=0, peckTime=0, feathers=0, magnetPrompt=0;
let runBattleSec=0;
let nightPickedCrystals=0, nightInterestPrincipal=0;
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
  // WeChat composites the HUD into the screen framebuffer. Keep that surface
  // at the UI ratio even when the low tier switches off scene shadows.
  if (window.emberHost) return window.devicePixelRatio || 1;
  const w = Math.max(1, window.innerWidth);
  const h = Math.max(1, window.innerHeight);
  const maxPixels = qualityTier === 'low' ? 1000000 : 2000000;
  const maxDpr = qualityTier === 'low' ? 1.0 : 1.5;
  return Math.max(0.75, Math.min(window.devicePixelRatio || 1, maxDpr, Math.sqrt(maxPixels / (w * h))));
}

function showFatalFallback(msg) {
  if (window.emberHost) return window.emberHost.report(msg);
  const titleEl = document.getElementById('overlay-title');
  const descEl = document.getElementById('overlay-desc');
  const ovEl = document.getElementById('overlay');
  if (titleEl) titleEl.textContent = '3D 渲染暂不可用';
  if (descEl) descEl.textContent = msg;
  if (ovEl) ovEl.classList.remove('hidden');
}

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas: window.emberHost?.screenCanvas, antialias: true, powerPreference: 'high-performance' });
} catch (err) {
  showFatalFallback('当前设备暂不支持 WebGL 3D 渲染，请更新客户端或更换设备后再试。');
  throw err;
}

renderer.setPixelRatio(computeSafePixelRatio());
renderer.setSize(window.innerWidth, window.innerHeight, !window.emberHost);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
if (!window.emberHost) document.getElementById('stage').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const { updateEnvironment } = buildSnowOutpostScene(scene);

const setBattleRoute=buildBattleRoute(scene);
function openBattleTerrain(){
  const src=daily?[2,6,9][Math.min(2,Math.max(0,(endlessMod?.tier||profile.selectedChallengeTier||1)-1))]:activePost.id;
  setBattleRoute(src);
  if(globalThis.__EMBER_DEV__===true&&window.__emberDevIslandTrace)window.__emberDevBattleTerrain=src;
}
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
const instantPulse=createInstantChargeVisual(heldSpearMesh);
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
// 4. 共用 Canvas 界面与菜单控制器
// ==========================================
const { tapTap, tapRanks, shareAdapter, dailyRecruitBonus, cloudSync } = createPlatformServices({
  isShareBlocked: () => false,
  openPoster: openSharePoster,
});
const panels = createGameUI(window.emberHost || webHost());
const sharing = createShareActions(shareAdapter,
  message => panels.effects.toast(typeof message === 'string' ? message : '暂时无法打开分享'));
bindMenuPanels(panels, { tapTapRanks:Boolean(tapRanks) });
const composite = window.emberHost ? createCompositor(renderer, window.emberHost.layers) : null;
let bossHealth = null;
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
const elRankShareBtn = document.getElementById('rank-share-btn');
const elAchShareBtn = document.getElementById('ach-share-btn');

// 成就解锁金色 Toast 队列
function rewardAchievementMilestones() {
  const snapshot=getProfileSnapshot();
  return syncAchievementTickets(profile,snapshot.visibleAchievements.filter(item=>!item.legacy&&snapshot.unlocked[item.id]).length);
}
setAchievementUnlockListener((meta) => {
  // 新成就解锁瞬间即上报榜 2，便于观测首杀后中途退出等新手漏斗
  const snap = getProfileSnapshot();
  if (snap.unlockedCount > 0) submitRankScore(2, snap.unlockedCount);
  const tickets=rewardAchievementMilestones();
  panels.effects.toast('成就解锁 · ' + meta.name + (tickets?' · 招募券 +'+tickets:''));
  if (!isDevSandbox()) {
    tapTap?.syncAchievements(snap.unlocked);
    tapRanks?.submitScores({ achievements:snap.unlockedCount });
  }
});

// 排行榜与成就弹窗交互
let activeRankPeriod = 'all';
let activeRankBoard = 1;
let shareableRank = null;
let rankRequest = 0;

function syncTapTapRankFilters() {
  if (!tapRanks) return;
  const available = RANK_BOARDS.map(board => board.id).filter(id => tapRanks.periodsForBoard(id).length);
  if (!available.includes(activeRankBoard)) activeRankBoard = available[0];
  const periods = tapRanks.periodsForBoard(activeRankBoard);
  if (!periods.includes(activeRankPeriod)) activeRankPeriod = periods[0];
  for (const btn of elBoardRow.querySelectorAll('button[data-board]')) {
    const id = Number(btn.dataset.board);
    btn.hidden = !available.includes(id);
    btn.classList.toggle('active', id === activeRankBoard);
  }
  for (const btn of elPeriodRow.querySelectorAll('button[data-period]')) {
    btn.hidden = !periods.includes(btn.dataset.period);
    btn.classList.toggle('active', btn.dataset.period === activeRankPeriod);
  }
}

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
  if (boardMeta.id === 3) return formatChallengeRank(score);
  if (boardMeta.format === 'duration') {
    const s = Math.max(0, Math.floor(Number(score) || 0));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return m > 0 ? `${m}分${rem}秒` : `${rem}秒`;
  }
  return `${score} ${boardMeta.unit}`;
}

function rankMessage(message) {
  const label = document.createElement('div');
  label.className = 'empty-msg';
  label.textContent = message;
  elRankList.textContent = '';
  elRankList.appendChild(label);
}

function myRankSummary(rank, score) {
  elMyRankBar.textContent = '';
  for (const text of ['我的排名：' + rank, '最好成绩：' + score]) {
    const label = document.createElement('span');
    label.textContent = text;
    elMyRankBar.appendChild(label);
  }
}

async function renderRankView() {
  shareableRank = null;
  syncRankShareActions();
  const request = ++rankRequest;
  const board = activeRankBoard;
  const period = activeRankPeriod;
  const boardMeta = RANK_BOARDS.find((b) => b.id === board) || RANK_BOARDS[0];
  rankMessage('正在读取榜单…');
  myRankSummary('--', '--');

  const res = await (tapRanks ? tapRanks.fetchBoard(board, period) : fetchRankBoard(board, period));
  if (request !== rankRequest) return;
  if (res.status !== 'ok') {
    rankMessage(res.message);
    return;
  }

  const mine = res.mine || {};
  let myRankText = '未上榜';
  let myScoreText = '--';
  if (mine.status === 'EXACT') {
    myRankText = '第 ' + mine.rank + ' 名';
    if (mine.score != null) myScoreText = formatRankVal(mine.score, boardMeta);
    if (mine.rank > 0) {
      shareableRank = { board: boardMeta.name, period, position: mine.rank, score: myScoreText };
    }
  } else if (mine.status === 'OVER_LIMIT') {
    myRankText = (tapRanks ? mine.rankDisplay : '500+') + ' 名';
    if (tapRanks && mine.score != null) myScoreText = formatRankVal(mine.score, boardMeta);
  } else if (mine.status === 'UNAVAILABLE') {
    myRankText = '暂不可用';
  }
  myRankSummary(myRankText, myScoreText);
  syncRankShareActions();

  if (!res.list || res.list.length === 0) {
    rankMessage('本期还没有守夜人上榜，打一局抢占榜首吧！');
    return;
  }

  elRankList.innerHTML = '';
  for (const item of res.list) {
    const row = document.createElement('div');
    row.className = 'rank-row';
    const nick = item.nickname || '神秘守夜人';
    const numSpan = document.createElement('span');
    numSpan.className = 'rank-num';
    numSpan.textContent = '#' + (tapRanks ? item.rankDisplay : item.rank);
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
    syncTapTapRankFilters();
    renderRankView();
  } else {
    rankRequest++;
    renderAchView();
    syncRankShareActions();
  }
}

function closeRankModal(){
  rankRequest++;
  elRankModal.classList.add('hidden');
}
elRankClose.addEventListener('click', closeRankModal);
elTabRank.addEventListener('click', () => openRankModal('rank'));
elTabAch.addEventListener('click', () => openRankModal('ach'));

elPeriodRow.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-period]');
  if (!btn || btn.hidden) return;
  activeRankPeriod = btn.dataset.period;
  elPeriodRow.querySelectorAll('button').forEach((b) => b.classList.remove('active'));
  btn.classList.add('active');
  renderRankView();
});

elBoardRow.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-board]');
  if (!btn || btn.hidden) return;
  activeRankBoard = Number(btn.dataset.board) || 1;
  syncTapTapRankFilters();
  elBoardRow.querySelectorAll('button').forEach((b) => b.classList.remove('active'));
  btn.classList.add('active');
  renderRankView();
});

function setShareButton(button, action) {
  button.hidden = !action;
  button.onclick = action ? () => action.run() : null;
  if (action && button.textContent !== action.title) button.textContent = action.title;
}

function syncRankShareActions() {
  const context = { profile, onReward: mode => launchBonusTenPull(mode) };
  const ranking = profile && ((!shareableRank && sharing.action('progress', context,
    { title: '分享榜单', modalTitle: '分享榜单' })) ||
    sharing.action('ranking', { ...context, rank: shareableRank }));
  setShareButton(elRankShareBtn, ranking);
  setShareButton(elAchShareBtn, profile && sharing.action('achievement', { ...context, result: getProfileSnapshot() }));
}

// Older hosts may expose their build version asynchronously. This need not delay game start.
shareAdapter?.discover?.().then(changed => {
  if (!changed) return;
  syncRankShareActions();
  panel?.refreshShareAvailability();
});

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
let resultMusic=null;
let gameState = 'title'; // 'title' | 'playing' | 'upgrade' | 'victory' | 'gameover'
let waveIndex = 0;
let waveTimer = 0;
let waveSpawnCursor = 0;
let waveClearDelay = 0, lootSettledDelay = 0;
let fenceHp = MAX_FENCE_HP;
let kills = 0;
let headshots = 0;
let airKills = 0;
let spearsThrown = 0;
let spearsHit = 0;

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
const freshRunMods = () => ({
  chargeDuration: BASE_CHARGE_DURATION, chargedPierce: 2, tripleVolley: false,
  throwCooldown: BASE_THROW_COOLDOWN, quiverMax: BASE_QUIVER_MAX,
  hasFrostHunter:false, hasFlameGate:false, hasBarricade:false, hasTorchThrower:false, hasSnares:false,
});
let runMods = freshRunMods();
let runEvolutions = {};
const evolution = (unit, branch) => runEvolutions[unit] === branch;
const training = unit => ownedUpgrades[unit+'_training'] || 0;
const permanentLevel=unit=>trainingLevel(profile,unit==='spear'?profile?.weapon:unit);
const mastery=unit=>permanentLevel(unit)>=5;
const terminal=unit=>permanentLevel(unit)>=20;
const freshBuildWave = () => ({sniper:0,sniperLock:0,icefire:0,assist:0,assistIndex:0,
  freeze:0,ravenBuff:0,ravenPickups:0,mineDrops:0,mineKills:0,burnZones:[],
  spearShots:0,torchShots:0,frostShots:0,arbShots:0,barPushCd:0,iceSlipCd:0});
let buildWave=freshBuildWave(), damageBySource={};
let frostMistFx=null;
const allyAuraFx=new WeakMap();
let quiver = BASE_QUIVER_MAX;
let quiverRegen = 0;
let embers = 0;
let embersEarned = 0;
let shopOffers = [];
let runPlan='', raising=null;
function carriedPlans() {
  return runPlan==='spike_barricade' && !ownedUpgrades[runPlan]
    ? [runPlan,...profile.blueprints] : profile.blueprints;
}
let shopLocked = false, shopVisit = 0, offerSerial = 0;
let shopRefreshCost = SHOP_REFRESH_BASE;

let torchThrower = null;
let torchCooldown = 1.6;
let snareTraps = null;
const loot = createLootSystem(scene);

// 钩爪教学晶石：放大 + 竖直光柱 + 14 秒寿命，屏幕上有点击标记
function spawnTutorialCrystal() {
  const px = tutorialKillPos ? tutorialKillPos.x : 0;
  const pz = tutorialKillPos ? tutorialKillPos.z : -6.5;
  loot.spawnCrystal(px, pz, 10, { scale: 1.8, beam: true, life: 14, tutorial: true });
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
let finaleSlowTimer = 0, finaleLens=null;
// One impact envelope per release, shared by the entire volley.
function impact(shot,duration) {
  if(duration<=shot.hold) return;
  hitstopTimer=Math.max(hitstopTimer,duration-shot.hold);
  shot.hold=duration;
  if(!shot.buzzed) triggerHaptic(duration>=.07?'heavy':'light');
  shot.buzzed=true;
}
const hitMark = document.createElement('div');
hitMark.style.cssText='position:fixed;pointer-events:none;z-index:5;width:28px;height:28px;display:none;transform:translate(-50%,-50%)';
hitMark.setAttribute('aria-hidden','true');
hitMark.innerHTML='<svg width="28" height="28" viewBox="0 0 28 28"><path d="M5 5l5 5m8 8l5 5m0-18l-5 5m-8 8l-5 5" fill="none" stroke="#2a1724" stroke-width="5" stroke-linecap="round"/><path d="M5 5l5 5m8 8l5 5m0-18l-5 5m-8 8l-5 5" fill="none" stroke="#ffad44" stroke-width="2.5" stroke-linecap="round"/></svg>';
document.body.append(hitMark);
const hitMarkPoint=new THREE.Vector3(), hitMarkScreen=new THREE.Vector3();
let hitMarkUntil=0;
function markSpearHit(shot,point) {
  if(!shot||shot.marked)return;
  shot.marked=true;
  hitMarkPoint.copy(point);
  hitMarkUntil=performance.now()+160;
}
function paintHitMark(now) {
  const remaining=hitMarkUntil-now;
  if(remaining<=0||gameState!=='playing'){hitMark.style.display='none';return;}
  const p=hitMarkScreen.copy(hitMarkPoint).project(camera);
  if(p.z>1||Math.abs(p.x)>1||Math.abs(p.y)>1){hitMark.style.display='none';return;}
  const bounds=renderer.domElement.getBoundingClientRect();
  hitMark.style.left=(bounds.left+(1+p.x)*bounds.width/2)+'px';
  hitMark.style.top=(bounds.top+(1-p.y)*bounds.height/2)+'px';
  hitMark.style.opacity=String(Math.min(1,remaining/55));
  hitMark.style.display='block';
}
function breakAction(w) {
  const howl=w.state==='howl';
  const bite=w.type==='breaker' && w.state==='blocked' && w.blockSource==='barricade';
  if(!howl && !bite && w.state!=='pounce') return '';
  if(howl) {
    w.stopHowl?.(); w.stopHowl=null;
    w.visual.circle.visible=false;
    spawnShards(w.visual.root.position.clone().add(new THREE.Vector3(0,1,0)),null,false,7);
  }
  sound.playInterrupt();
  w.state='run';
  w.blockTimer=0;
  w.visual.root.rotation.x=0;
  w.recoil=.32;
  w.pounceSoundPlayed=false;
  return howl?'呼援打断':bite?'啃咬打断':'凌空震退';
}
function repel(center,shot) {
  if(!ownedUpgrades.knockback || !shot) return '';
  let interrupted='';
  let wave=false;
  for(const w of activeWolves){
    if(w.type==='boss'||shot.pushed.has(w)||Math.hypot(center.x-w.x,center.z-w.z)>5) continue;
    if(!['howl','pounce','blocked','run','exposed'].includes(w.state)) continue;
    wave=true;
    shot.pushed.add(w);
    interrupted=breakAction(w)||interrupted;
    w.stagger=w.isElite ? .3:.6;
    w.impulse=w.isElite?2.4:3.8;
    // Do not snap a late leaper back to its original launch point on recovery.
    if(w.z>w.pounceZ) w.impulse+=w.z-w.pounceZ;
  }
  if(wave) shockwaves.push(createFlameShockwave(scene,center,5,0xffdb73));
  return interrupted;
}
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
const evolutionImpactLimits=new Map();
function evolutionImpact(point,kind,radius,stage=0,heading=0){
  if(shockwaves.length>=35)return;
  const now=motionClock;
  if((evolutionImpactLimits.get(kind)??-Infinity)>now)return;
  const interval=({wealth:.80,resonance:.66,brittle:.25,tar:.11})[kind];
  if(interval)evolutionImpactLimits.set(kind,now+interval);
  shockwaves.push(createEvolutionImpact(scene,point,kind,radius,stage,heading));
}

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

function enemyBars() {
  const bars = [];
  for (const w of activeWolves) {
    if (w.maxHp < 3 || w.type === 'boss' || w.hp >= w.maxHp) continue;
    tmpProj.set(w.x, 1.65 * w.hitScale, w.z).project(camera);
    if (Math.abs(tmpProj.z) > 1) continue;
    bars.push({ x: (tmpProj.x * .5 + .5) * window.innerWidth,
      y: (.5 - tmpProj.y * .5) * window.innerHeight,
      ratio: Math.max(0, Math.min(1, w.hp / w.maxHp)) });
  }
  return bars;
}

// 统一伤害公式：攻击端声明 { rawDmg, isAoe, pierceArmor, isHeadshot, isArbalest }，受击端统一结算
function computeDamage(w, { rawDmg, isAoe = false, pierceArmor = false, isHeadshot = false, isArbalest = false }) {
  if (w.type === 'armor') {
    if (isArbalest) return { dmg: 2 + BUILD.arbalest.armorPerLevel * training('arbalest') + (permanentLevel('arbalest')>=10?.28:0), hitArmorFront: false, hitWeakFlank: false, usedHeadshot: false };
    if (w.armorCracked>0) return { dmg:rawDmg + (pierceArmor && !isAoe ? 1 : 0),hitArmorFront:false,hitWeakFlank:false,usedHeadshot:false };
    if (w.state !== 'exposed') {
      if (pierceArmor) return { dmg: rawDmg + (isAoe ? 0 : 1), hitArmorFront: false, hitWeakFlank: false, usedHeadshot: false };
      return { dmg: rawDmg * 0.5, hitArmorFront: true, hitWeakFlank: false, usedHeadshot: false };
    }
    if (isAoe) return { dmg: rawDmg, hitArmorFront: false, hitWeakFlank: false, usedHeadshot: false };
    return { dmg: (rawDmg + (pierceArmor ? 1 : 0)) * 1.5, hitArmorFront: false, hitWeakFlank: true, usedHeadshot: false };
  }
  if (w.type === 'boss') {
    if (isArbalest) return { dmg: 2 + BUILD.arbalest.armorPerLevel * training('arbalest') + (permanentLevel('arbalest')>=10?.28:0), hitArmorFront: false, hitWeakFlank: false, usedHeadshot: false };
    const usedHeadshot = !isAoe && Boolean(isHeadshot);
    const heavyBonus = pierceArmor && !isAoe ? 1 : 0;
    return { dmg: rawDmg + heavyBonus + (usedHeadshot ? 2 : 0), hitArmorFront: false, hitWeakFlank: false, usedHeadshot };
  }
  const usedHeadshot = !isAoe && Boolean(isHeadshot);
  const headBonus = usedHeadshot ? 1 : 0;
  return { dmg: rawDmg + headBonus, hitArmorFront: false, hitWeakFlank: false, usedHeadshot };
}

function iceContains(x,z) {
  return Boolean(icePool && Math.abs(x)<3.5 && Math.abs(z+12)<3.1);
}
function standingInIce(w) { return iceContains(w.x,w.z); }
function iceMoveMultiplier() {
  const lv=permanentLevel('frost_pool');
  return Math.max(.22,.48-.008*lv-(lv>=5?.04:0)-(lv>=10?.035:0));
}
function isSlowed(w) { return w.slowTimer>0 || w.frozen>0 || standingInIce(w); }
function formationHas(cardId) { return ownedUpgrades[cardId]>0; }
function defenseControls(w) { return w.state==='blocked' || standingInIce(w) || w.gateHeat>0; }

function subtractWolfHp(w, raw, source, hit) {
  if (raw<=0 || w.hp<=0) return 0;
  const level=permanentLevel(source);
  const specialization=mastery(source) && ['torch_thrower','frost_hunter','arbalest','flame_gate'].includes(source) ? .08 : 0;
  const gateTempo=source==='flame_gate' && level>=10 ? .08 : 0;
  const extraRegular = (['flame_gate','spike_barricade','frost_pool'].includes(source) ? 0.01 : source==='crow_scout' ? 0.005 : 0) * level;
  const lv20Dmg = level>=20 ? (
    source==='torch_thrower' || source==='flame_gate' ? .15
    : (source==='arbalest' && (w.type==='armor' || w.type==='boss')) ? .20
    : (source==='spike_barricade' || source==='frost_pool') ? .25
    : 0
  ) : 0;
  const warmth=buildWave.ravenBuff>0?BUILD.crow_scout.resonance:0;
  const drumLv=permanentLevel('drummer');
  const rally=drumBuff>0 ? (evolution('drummer','fury')?BUILD.drummer.damage:0) + drumLv*0.006 : 0;
  const wealth=formationHas('crystal_war') && formationHas('collector') && formationHas('crow_scout') && formationHas('drummer') ?
    Math.min(BUILD.crystal_war.cap,Math.floor(embers/BUILD.crystal_war.step)*BUILD.crystal_war.bonus):0;
  const brittle=evolution('frost_hunter','brittle') && isSlowed(w)?BUILD.frost_hunter.brittle:0;
  const formation=formationHas('defense_resonance') && DEFENSE_IDS.filter(formationHas).length>=3 && defenseControls(w)?
    BUILD.defense_resonance.damage:0;
  const snareVuln=(source!=='snare_traps' && w.snarePrimed && w.state==='blocked' && w.blockSource==='snare') ? BUILD.snare_traps.firstHitBonus : 0;
  const cap=1+warmth+rally+wealth;
  const vulnerable=1+brittle+formation+snareVuln;
  const base=Math.min(w.hp,raw*(trainingDamageMul(level)+extraRegular+specialization+gateTempo+lv20Dmg)*cap*vulnerable);
  if (!Number.isFinite(base)) return 0;
  const remaining=w.hp-base;
  w.hp=remaining<1e-8 ? 0 : remaining;
  if (!(piercingLesson && piercingLesson.targets.includes(w))) {
    damageBySource[source]=(damageBySource[source]||0)+base;
  }
  // 零血时先退出战斗并结算。命中反馈中断也不能让敌人继续行动。
  if (w.hp===0) startWolfDeath(w,hit);
  else if(base>0&&source!=='spear'){
    startWolfImpact(w,w.x);
  }
  if(globalThis.__EMBER_DEV__===true&&isDevSandbox()&&base>0&&Array.isArray(window.__emberCompanionTestTrace))
    window.__emberCompanionTestTrace.push({source,type:w.type});

  if(brittle||formation||wealth){
    const hitAt=new THREE.Vector3(w.x,.68,w.z);
    if(brittle)evolutionImpact(hitAt,'brittle',.87);
    if(formation)evolutionImpact(hitAt,'resonance',1.26);
    if(wealth)evolutionImpact(hitAt,'wealth',.92);
  }
  return base;
}

function startWolfImpact(w,dir,armor=false){
  const stance={straight:.29,strafe:.24,elite:.35,breaker:.40,howler:.36,armor:.36,alpha:.40,boss:.47};
  w.joltLength=stance[w.type]||.34;w.jolt=w.joltLength;
  w.joltDir=Math.sign(dir)||Math.sign(w.x)||1;w.joltArmor=armor;
  w.visual.hitPose?.(1,w.joltDir,armor,w.type);
}
function pushWolf(w, force, duration) {
  if (w.type==='boss' || w.hp<=0 || !['run','pounce','howl','exposed','blocked'].includes(w.state)) return false;
  breakAction(w);
  w.stagger=Math.max(w.stagger||0,w.isElite?duration*.7:duration);
  w.impulse=Math.max(w.impulse||0,(w.isElite?force*.72:force)+Math.max(0,w.z-w.pounceZ));
  return true;
}
function secondaryHit(w, dmg, source, {armorPierce=false,color=0xaaf0ff}={}) {
  if (!activeWolves.includes(w)) return false;
  const {dmg:resisted}=computeDamage(w,{rawDmg:dmg,isAoe:true,pierceArmor:armorPierce});
  subtractWolfHp(w,resisted,source,{isGold:source==='spear'});
  w.flashTimer=Math.max(w.flashTimer,.55);
  if (w.hp>0) { onWolfHurt(w); return false; }
  const point=new THREE.Vector3(w.x,.65,w.z);
  registerKillCombo(source!=='spear');
  spawnBurst(point,color,12);
  updateHud();
  return true;
}
function burstBuildDamage(center, radius, damage, source, color, armorPierce=false, maxTargets=6) {
  shockwaves.push(createFlameShockwave(scene,center,radius,color));
  const targets = activeWolves
    .filter(w => Math.hypot(w.x - center.x, w.z - center.z) <= radius)
    .sort((a, b) => b.z - a.z)
    .slice(0, maxTargets);
  for (const wolf of targets) {
    secondaryHit(wolf,damage,source,{armorPierce,color});
  }
}
function grantSniper(w, shot) {
  if (!evolution('spear','snipe') || buildWave.sniperLock>0 || shot.sniperEarned) return;
  shot.sniperEarned=true;
  buildWave.sniper=BUILD.spear.instantWindow;
  buildWave.sniperLock=BUILD.spear.instantCooldown;
  showPopup(w.visual.root.position,'下一矛瞬蓄','headshot');
  updateHud();
}
function updateEvolutionEnvironment(t,active) {
  const poisonous=active && icePool && evolution('frost_pool','poison');
  if(poisonous){
    if(!frostMistFx) frostMistFx=createFrostMist(scene,icePool.position);
    frostMistFx.update(t);
  } else if(frostMistFx){
    frostMistFx.dispose();
    frostMistFx=null;
  }
  spikeBarricade?.setThornHeat(active && evolution('spike_barricade','thorns'),t);
  const rally=active && (buildWave.ravenBuff>0 || drumBuff>0&&evolution('drummer','fury'));
  const sync=root=>{
    if(!root) return;
    let aura=allyAuraFx.get(root);
    if(rally && !aura) { aura=createAllyAura(root);allyAuraFx.set(root,aura); }
    aura?.update(rally,t);
  };
  sync(torchThrower?.root);sync(frostHunter?.root);
  for(const ally of supports.values()) sync(ally.root);
}
function clearRoundEvolutionVfx() {
  for(const zone of buildWave.burnZones) zone.visual?.dispose();
  buildWave.burnZones.length=0;
  instantPulse.update(false,0);
  updateEvolutionEnvironment(0,false);
}
function pierceImpact(s,point) {
  const step=s.hitWolves.size;
  if(!s.isCharged || !evolution('spear','pierce') || step<2 || step>4) return;
  const intensity=step-2;
  const color=[0xffcf78,0xffaf55,0xffedb3][intensity];
  spawnBurst(point,color,15+intensity*9);
  evolutionImpact(point,'pierce',1.42+intensity*.47,intensity);
  showPopup(point,'穿星 ×'+step,'pierce',intensity);
}
function moveBuildTime(dt) {
  if (gameState!=='playing') return;
  const wasReady=buildWave.sniper>0;
  for (const key of ['sniper','sniperLock','icefire','assist','freeze','ravenBuff']) {
    if (buildWave[key]>0) buildWave[key]=Math.max(0,buildWave[key]-dt);
  }
  if (wasReady && buildWave.sniper===0) updateHud();
  for (let i=buildWave.burnZones.length-1;i>=0;i--) {
    const zone=buildWave.burnZones[i];
    zone.life-=dt; zone.tick-=dt;
    zone.visual?.update(BUILD.torch_thrower.burnTime-zone.life,zone.life);
    if (zone.tick<=0) {
      zone.tick+=BUILD.torch_thrower.burnTick;
      const budget = Math.min(BUILD.torch_thrower.burnTickCap, zone.hitsLeft ?? BUILD.torch_thrower.burnTotalCap);
      const wolves = activeWolves
        .filter(w => Math.hypot(w.x - zone.at.x, w.z - zone.at.z) <= zone.radius && !(w.burnDelay > 0))
        .sort((a, b) => b.z - a.z)
        .slice(0, Math.max(0, budget));
      if (wolves.length) shockwaves.push(createFlameShockwave(scene,zone.at,zone.radius,0xff8743));
      wolves.forEach(w=>{
        evolutionImpact(new THREE.Vector3(w.x,.22,w.z),'tar',.94);
        w.burnDelay=BUILD.torch_thrower.burnTick*.85;
        secondaryHit(w,BUILD.torch_thrower.burnDmg,'torch_thrower',{color:0xff8743});
      });
      zone.hitsLeft = (zone.hitsLeft ?? BUILD.torch_thrower.burnTotalCap) - wolves.length;
    }
    if (zone.life<=0 || (zone.hitsLeft ?? 1) <= 0) { zone.visual?.dispose();buildWave.burnZones.splice(i,1); }
  }
}
function volleyTarget() {
  return activeWolves.reduce((front,w)=>!front||w.z>front.z?w:front,null);
}
function crowAttack(w, bonus=false) {
  const crow=supports.get('crow_scout');
  if (!crow || !w || crow.flying) return false;
  const dive=evolution('crow_scout','dive');
  const victim=dive?activeWolves.find(other=>other.hp<=1.8 && other.z>-14) || w : w;
  const boosted=feathers>=3 && !bonus;
  if(boosted) feathers-=3;
  const hit=new THREE.Vector3(victim.x,1,victim.z);
  if (dive) pushWolf(victim,BUILD.crow_scout.divePush,.24);
  secondaryHit(victim,(boosted?2:1)+training('crow_scout')*BUILD.crow_scout.perLevel+
    (dive?BUILD.crow_scout.diveDamage:0),'crow_scout',{color:0x7ff5e0});
  spawnBurst(hit,boosted?0xffdf79:0x7ff5e0,boosted?18:9);
  crow.fly([hit]);
  return true;
}
function allyTempo(unit) {
  const lv = unit ? permanentLevel(unit) : 0;
  const trainingSpeed = (trainingTempoMul(lv) - 1) + (lv >= 10 ? 0.08 : 0);
  const drumLv = permanentLevel('drummer');
  const drumLv20 = drumLv >= 20 ? 0.12 : 0;
  return (1+(ownedUpgrades.war_rally||0)*.1+trainingSpeed)*
    (drumBuff>0?1.48+training('drummer')*BUILD.drummer.auraPerLevel+drumLv*0.012+drumLv20:1);
}
function supportingVolley(all, preferred, maxCount = 1) {
  const target=preferred && activeWolves.includes(preferred)?preferred:volleyTarget();
  if (!target) return false;
  const roles=[];
  if (torchThrower) roles.push(()=>fireTorch(target));
  if (frostHunter) roles.push(()=>fireFrostBolt(frostTarget(target)||target));
  if (supports.has('arbalest')) roles.push(()=>fireFrostBolt(activeWolves.find(w=>w.type==='armor'||w.type==='boss')||target,supports.get('arbalest'),'arbalest'));
  if (supports.has('crow_scout')) roles.push(()=>crowAttack(volleyTarget(),true));
  if (!roles.length) return false;
  if (all) roles.forEach(f=>f());
  else {
    const n = Math.min(roles.length, Math.max(1, maxCount));
    for (let k = 0; k < n; k++) roles[(buildWave.assistIndex++)%roles.length]();
  }
  return true;
}
function assistShot(s,w) {
  const atkAllies = ['torch_thrower','frost_hunter','arbalest','crow_scout'].filter(formationHas).length;
  if (s.isCharged && !s.shot.assisted && formationHas('spear_assist') && formationHas('knockback') && formationHas('triple_volley') &&
      atkAllies >= 2 && buildWave.assist<=0 && supportingVolley(false,w,BUILD.spear_assist.allies||2)) {
    s.shot.assisted=true; buildWave.assist=BUILD.spear_assist.cooldown;
    evolutionImpact(new THREE.Vector3(w.x,.74,w.z),'assist',1.65);
  }
}
function readSavedDamage(record) {
  return Object.fromEntries(Object.entries(record || {}).filter(([unit,value])=>
    (unit==='spear' || ALLY_IDS.includes(unit) || DEFENSE_IDS.includes(unit)) && Number.isFinite(value) && value>0));
}
function resultDamageRows() {
  const stats=Object.entries(damageBySource).filter(([,total])=>total>=.1).sort((a,b)=>b[1]-a[1]);
  if (!stats.length) return [];
  const total=stats.reduce((sum,entry)=>sum+entry[1],0), result=stats.slice(0,4);
  if (stats.length>4) result.push(['other',stats.slice(4).reduce((sum,entry)=>sum+entry[1],0)]);
  const weaponId = profile?.weapon || 'spear';
  return [{section:true,title:'战功构成'}, ...result.map(([id,dmg],i)=>({
    damage:true, icon:id==='other'?null:id==='spear'?weaponId:id, title:id==='spear'?(ITEM_NAMES[weaponId]||'微光标枪'):id==='other'?'其他':ITEM_NAMES[id],
    fraction:dmg/total, amount:Number(dmg.toFixed(1)), mvp:i===0,
  })),...(headshots?[{note:true,title:'单局高光 · 精准爆头 '+headshots+' 次'}]:[])];
}

function startWolfDeath(w, {knockDir, blastCenter, isGold=false, spear, headshot=false, air=false, armor=false}={}) {
  const index=activeWolves.indexOf(w);
  if (index<0) return;
  activeWolves.splice(index,1);
  const practice=piercingLesson?.targets.includes(w);
  const dx = blastCenter ? w.x-blastCenter.x : knockDir?.x ?? 0;
  const dz = blastCenter ? w.z-blastCenter.z-.6 : knockDir?.z ?? -1;
  const len = Math.hypot(dx, dz) || 1;
  const landedLast = gameState === 'playing' && WAVES[waveIndex] &&
    waveSpawnCursor >= WAVES[waveIndex].spawns.length &&
    activeWolves.length===0 && !practice;
  const isFinaleKill=landedLast && waveIndex+1>=WAVES.length;
  dyingWolves.push({
    visual: w.visual,
    vx: (dx / len) * (w.isElite ? 4.8 : 6.4),
    vy: isFinaleKill ? (w.isElite?1.45:1.9) : (w.isElite?.48:.68),
    vz: (dz / len) * (w.isElite ? 4.8 : 6.4),
    age: 0,
    duration: isFinaleKill ? .65 : (landedLast ? .40 : .32),
    struck:true,strikeDir:Math.sign(dx)||Math.sign(w.x)||1,strikeArmor:armor,species:w.type,
    baseScale: w.visual.root.scale.x,
    isGold: isGold || landedLast,
  });
  if (!practice) {
    kills++;
    rewardKill(w,headshot,air);
  }
  w.stopHowl?.();
  if(w.visual.circle) w.visual.circle.visible=false;
  w.iceVisual?.update(false,0);
  w.visual.setFlash(.25);
  if(landedLast&&!isFinaleKill){
    hitstopTimer=Math.max(hitstopTimer,.12);
    spawnBurst(new THREE.Vector3(w.x,.65,w.z),0xffcb79,20);
    sound.playNightFinish();
    triggerHaptic('light');
  }
  if(globalThis.__EMBER_DEV__===true&&isDevSandbox()&&Array.isArray(window.__emberDeathTrace))
    window.__emberDeathTrace.push({phase:'pose',type:w.type,night:waveIndex+1,final:isFinaleKill,clear:landedLast});
  if (isFinaleKill) {
    const first=!daily && activePost.id===1 && !profile.cleared;
    finaleLens=captureFinisher(w.visual.root,spear?.vel,first);
    if(finaleLens)finaleLens.duration=first&&spear?1.02:.82;
    finaleSlowTimer = first&&spear?1.02:.82;
    shakeIntensity = Math.max(shakeIntensity, 0.30);
    spawnBurst(new THREE.Vector3(w.x, 1.0, w.z), 0xffe296, 36);
    triggerHaptic('heavy');
  }
}

function registerKillCombo(ally=false) {
  if(ally && killComboTimer<=0) return 0;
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
      if (child.isInstancedMesh) child.dispose?.();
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

function showPopup(worldPos, text, kind = 'normal', intensity = 0, shotTag=null) {
  tmpProj.copy(worldPos).project(camera);
  if (tmpProj.z > 1) return;
  const x = (tmpProj.x * 0.5 + 0.5) * window.innerWidth;
  const y = (-tmpProj.y * 0.5 + 0.5) * window.innerHeight;
  const result=panels.effects.popup(x, y, text, kind, intensity, shotTag);
  if(globalThis.__EMBER_DEV__===true&&isDevSandbox()&&Array.isArray(window.__emberPopupTestTrace))
    window.__emberPopupTestTrace.push({text,result});
}

function showShotHighlight(shot,pos,text,priority) {
  if(shot){
    if((shot.highlightPriority||0)>=priority)return;
    shot.highlightPriority=priority;
  }
  showPopup(pos,text,'headshot',0,shot);
}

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
}
function showWaveBanner(title, sub) {
  panels.effects.showBanner(title, sub);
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
function spawnSingleSpear(origin, velocity, isCharged, shot, echo = false) {
  const mesh = createSpearMesh({ charged: isCharged });
  styleWeapon(mesh, piercingLesson ? 'spear' : profile.weapon);
  mesh.position.copy(origin);
  const lookTarget = origin.clone().add(velocity);
  mesh.lookAt(lookTarget);
  scene.add(mesh);

  const trail = createSpearTrail(scene, isCharged);
  trail.push(origin);
  if (echo) { igniteSpearMesh(mesh); trail.setFlaming(); }

  activeSpears.push({
    mesh,
    trail,
    pos: origin.clone(),
    prevPos: origin.clone(),
    vel: velocity.clone(),
    isCharged,
    isFlaming: echo || !piercingLesson && profile.weapon==='blast', gateInfused:echo, echo,
    pierceLeft: isCharged ? runMods.chargedPierce + (evolution('spear', 'pierce') ? BUILD.spear.pierceExtra : 0) : 1,
    shot, kills:0, hitWolves: new Set(),
    age: 0,
  });
}



function throwSpear() {
  if (gameState !== 'playing' || reloadTimer > 0 || quiver <= 0) return;

  const instant=buildWave.sniper>0;
  const isCharged = chargeReady || instant || (terminal('spear') && buildWave.spearShots > 0 && buildWave.spearShots % 3 === 0);
  const { origin, velocity } = computeLaunch(true, isCharged ? 1 : chargeVal, isCharged);
  buildWave.sniper=0;
  buildWave.spearShots=(buildWave.spearShots||0)+1;

  const shot={hold:0,pushed:new Set()};
  if (isCharged && runMods.tripleVolley) {
    const yawAxis = new THREE.Vector3(0, 1, 0);
    const fanAngles = [-0.095, 0, 0.095];
    for (const ang of fanAngles) {
      const v = velocity.clone().applyAxisAngle(yawAxis, ang);
      spawnSingleSpear(origin, v, true, shot);
    }
  } else {
    spawnSingleSpear(origin, velocity, isCharged, shot);
  }

  spearsThrown++;
  quiver--;
  updateHud();
  reloadTimer = runMods.throwCooldown;
  throwKick = isCharged ? 1.35 : 1.0;
  if (isCharged) shakeIntensity = Math.max(shakeIntensity, 0.055);
  sound.playThrow(isCharged);
}

// ==========================================
// 8. 肉鸽强化系统（同伴 / 烈焰门 / 拒马 / 光锥 / 贯穿 / 齐射）
// ==========================================


function companionPosition(id) {
  const slot=profile.party.indexOf(id);
  return OUTPOST_SLOTS.allies[[1,0,2,3][Math.max(0,slot)]];
}
function attachLv20Halo(root, unit, radius = 0.72) {
  if (!root || permanentLevel(unit) < 20) return;
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(radius * 0.78, radius, 16),
    new THREE.MeshBasicMaterial({ color: 0xffd778, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.06;
  root.add(ring);
}
function applyUpgradeCard(cardId, silent = false) {
  const nextLv = (ownedUpgrades[cardId] || 0) + 1;
  ownedUpgrades[cardId] = nextLv;

  if (cardId === 'frost_hunter') {
    runMods.hasFrostHunter = true;
    if (!frostHunter) {
      frostHunter = createFrostHunterVisual();
      attachLv20Halo(frostHunter.root, 'frost_hunter');
      scene.add(stationWatcher(frostHunter,companionPosition(cardId)));
      frostCooldown = permanentLevel('frost_hunter')>=10 ? .55 : 1.0;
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
    if(!silent){raising=spikeBarricade.root;raising.scale.y=.01;}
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
    updateHud();
  } else if (cardId === 'torch_thrower') {
    runMods.hasTorchThrower = true;
    if (!torchThrower) {
      torchThrower = createTorchThrowerVisual();
      attachLv20Halo(torchThrower.root, 'torch_thrower');
      scene.add(stationWatcher(torchThrower,companionPosition(cardId)));
      torchCooldown = permanentLevel('torch_thrower')>=10 ? .65 : 1.2;
    }
  } else if (['arbalest','collector','drummer','crow_scout'].includes(cardId)) {
    const ally=createSupportAlly(cardId);
    attachLv20Halo(ally.root, cardId);
    supports.set(cardId,ally);
    scene.add(stationWatcher(ally,companionPosition(cardId)));
    if (cardId === 'crow_scout') crowTime = permanentLevel('crow_scout')>=10?0.35:0.55;
  } else if(cardId==='frost_pool') {
    icePool=createFrostPoolVisual();
    scene.add(icePool);
  } else if (cardId === 'snare_traps') {
    runMods.hasSnares = true;
    if (!snareTraps) {
      snareTraps = createSnareTrapsVisual();
      scene.add(snareTraps.root);
    }
  }

  updateHud();
  if (!silent) {
    sound.playUpgradePick();
    triggerHaptic('medium');
  }
}

function hideTutorialTip() {
  tutorialTipShown = false;
}

function advanceToNextWave() {
  clearRoundEvolutionVfx();
  waveIndex++;
  buildWave=freshBuildWave();
  waveTimer = 0;
  waveSpawnCursor = 0;
  waveClearDelay = 0;
  lootSettledDelay = 0;
  nightPickedCrystals = 0;
  nightInterestPrincipal = embers;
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
  updateHud();
  const night = WAVES[waveIndex];
  if (night.piercingPair) {
    const formation = piercingFormation(night.piercingPair);
    if (!daily && activePost.id === 1 && !profile.cleared) {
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
// 营地篝火商店：小关间隙用晶石购买强化
// ==========================================
let shopOpenedAt = 0;

function evolutionGateOpen() {
  return daily || activePost.id > 1 || profile.cleared >= 1;
}
function availableCampCards() {
  return campCandidates({owned:ownedUpgrades,choices:runEvolutions,party:profile.party,plans:carriedPlans(),
    allowAdvanced:daily || activePost.id >= 7 || profile.cleared >= 7,
    allowEvolutionGate:evolutionGateOpen(),
    late:daily && waveIndex >= 7});
}
function campLesson() {
  if (daily || waveIndex !== 0 || profile.cleared !== activePost.id-1) return '';
  if (activePost.id===3) return 'spike_barricade';
  if (activePost.id===4) return profile.party[1] || '';
  return '';
}
function rollShopOffers(previous = [], held = []) {
  const all = availableCampCards();
  const possible = new Set(all.map(card=>card.id));
  const preserved = held.filter(o=>!o.sold && possible.has(o.card.id));
  const lesson = campLesson();
  const count = !daily && profile.cleared < 2 && activePost.id <= 2 ? 2 : 3;
  const pinned = preserved.map(o=>o.card.id);
  if (!previous.length && possible.has(lesson) && !pinned.includes(lesson)) pinned.unshift(lesson);
  if (!daily && activePost.id === 1 && !profile.cleared) {
    pinned.push(...(waveIndex===0?['swift_throw','spear_pouch']:['rapid_pierce','swift_throw']));
  }
  if (!daily && activePost.id === 2 && profile.cleared < 2 && possible.has('torch_thrower_training')) {
    pinned.push('torch_thrower_training');
  }
  if (!daily && activePost.id === 2 && profile.cleared < 2 && possible.has('torch_thrower_evolution')) {
    pinned.push('torch_thrower_evolution');
  }
  if (!daily && activePost.id === 2 && profile.cleared < 2 && possible.has('spear_evolution') && pinned.length < count) {
    pinned.push('spear_evolution');
  }
  if (runPlan==='spike_barricade' && possible.has(runPlan) && !ownedUpgrades[runPlan] && pinned.length<count) pinned.push(runPlan);
  const ids=rollCampCards(all,{count,firstVisits:shopVisit<=2,previous,pinned,owned:ownedUpgrades});
  shopOffers=ids.map(id=>{
    const card=CAMP_CARDS.get(id);
    const prior=preserved.find(offer=>offer.card.id===id);
    const cost=getCardPrice(card);
    return {card,deliveryId:prior?.deliveryId ?? ++offerSerial,price:prior?.price ?? (id===lesson?Math.min(cost,Math.max(NIGHT_SALARY,embers)):cost),
      level:ownedUpgrades[id]||0,sold:false};
  });
}
function canRefreshShop() {
  const unsold=shopOffers.filter(o=>!o.sold);
  if (shopLocked && unsold.length===shopOffers.length) return false;
  const heldSynergy=shopLocked && unsold.some(o=>o.card.kind==='synergy');
  return availableCampCards().some(card=>!unsold.some(o=>o.card.id===card.id) && !(heldSynergy && card.kind==='synergy'));
}

function persistRunCheckpoint() {
  if (!activePost || !ensureMainSave()) return;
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
    runPlan, feathers,
    biteCount:runMods.hasBarricade ? spikeBarricade?.bites : 0,
    ownedUpgrades: { ...ownedUpgrades },
    runEvolutions:{...runEvolutions}, shopVisit, shopLocked,
    damageBySource:{...damageBySource},
    shopOffers: shopOffers.map(({ card, price, level, sold }) => ({ id: card.id, price, level, sold })),
    shopRefreshCost,
    runBattleSec: Math.floor(runBattleSec),
  });
}

function openShop(checkpoint = null) {
  clearRoundEvolutionVfx();
  gameState = 'shop';
  resetAimGesture();
  clearStuckSpears();
  loot.clear();
  aimGuide.update(camera.position, tmpDir, false, 0, false);
  showInterestTip = false;
  if (!checkpoint) {
    const colLv = permanentLevel('collector');
    const extraInterestCap = ownedUpgrades.collector ? Math.ceil(colLv / 2) + (colLv >= 20 ? 4 : 0) : 0;
    const interest = campInterestForBalance(nightInterestPrincipal, extraInterestCap);
    const salary = NIGHT_SALARY;
    const vault = evolution('collector','vault') && ownedUpgrades.collector
      ? Math.min(BUILD.collector.interestCap,Math.floor(embers*BUILD.collector.interestRate)) : 0;
    const collectorBonus = ownedUpgrades.collector ? BUILD.collector.income + BUILD.collector.perLevel*training('collector') + vault
      + Math.floor(colLv / 2)
      + (mastery('collector')?2:0) + (colLv>=10?1:0)
      + (colLv>=20?3:0) : 0;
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
      collectorInterestBonus: extraInterestCap,
    };
    if(globalThis.__EMBER_DEV__===true&&isDevSandbox()&&Array.isArray(window.__emberCompanionTestTrace))
      window.__emberCompanionTestTrace.push({source:'collector-settlement',income:collectorBonus});
  }
  const saved = Array.isArray(checkpoint?.shopOffers) && checkpoint.shopOffers.length
    ? checkpoint.shopOffers.map(entry => ({
      ...entry, deliveryId:++offerSerial, card: CAMP_CARDS.get(entry?.id),
    })) : [];
  if (saved.length && saved.every(o => o.card && Number.isFinite(o.price) && o.price >= 0 && Number.isInteger(o.level) && o.level >= 0)) {
    shopOffers = saved;
    shopRefreshCost = Math.max(SHOP_REFRESH_BASE, Number(checkpoint.shopRefreshCost) || SHOP_REFRESH_BASE);
  } else {
    shopRefreshCost = SHOP_REFRESH_BASE;
    const held=shopLocked ? shopOffers : [];
    shopLocked=false;
    if (!checkpoint) shopVisit++;
    rollShopOffers([],held);
  }
  shopOpenedAt = performance.now();
  renderShop();
  persistRunCheckpoint();
}

const campWeaponEffects={
  spear:'满蓄可贯穿前后排列的敌人。',
  blast:'命中爆开火焰，灼伤附近影狼。',
  lance:'贯穿正面甲板，直伤披甲兽。',
};

function openCampEquipment(builds) {
  if(gameState!=='shop' || !evolutionGateOpen() || !builds.length) return;
  const shopOffset=panels.scrollOffset;
  const infoFor=item=>getBuildInfo(item.id);
  const branchFor=item=>infoFor(item)?.evolution.choices.find(choice=>choice.id===runEvolutions[item.unit]);
  const statusFor=item=>branchFor(item)?.name ||
    (item.charge==null?'已部署':item.level?'本局强化 '+item.level+' 层':'尚未购买基础强化');
  function showList(restoreOffset) {
    panels.show({
      key:'camp-equipment',title:'本局装备',body:'只查看已部署装备的本局效果。',
      initialOffset:restoreOffset,
      rows:builds.map(item=>({
        icon:item.id,title:item.name,status:statusFor(item),run:()=>openItem(item),
      })),
      actions:[{title:'返回营地',primary:true,run:()=>renderShop(shopOffset)}],
    });
  }
  function openItem(item) {
    const listOffset=panels.scrollOffset;
    const info=infoFor(item), branch=branchFor(item);
    const basics=[...(info?.basic||[]),...(item.unit==='spear'?[CAMP_CARDS.get('sharp_spear')]:[])]
      .filter(card=>card && formationHas(card.id));
    const base=campWeaponEffects[item.id] || info?.core || CAMP_CARDS.get(item.id)?.desc(0) || '';
    const rows=[{buildBasic:true,icon:item.id,title:'当前效果',detail:base}];
    if(basics.length) rows.push({section:true,title:'本局基础强化'},...basics.map(card=>({
      buildBasic:true,icon:card.icon,title:card.name+' · Lv.'+ownedUpgrades[card.id],
      detail:card.desc(Math.max(0,ownedUpgrades[card.id]-1)),
    })));
    if(branch) rows.push({section:true,title:'已选进阶'},{
      buildBasic:true,icon:item.id,title:branch.name,detail:branch.desc,done:true,
    });
    panels.show({
      key:'camp-equipment-item',title:item.name,body:branch?'':statusFor(item),rows,
      actions:[{title:'返回装备列表',primary:true,run:()=>showList(listOffset)}],
    });
  }
  showList();
}

function renderShop(initialOffset) {
  const canBuy = () => gameState === 'shop' && performance.now() - shopOpenedAt >= 500;
  function afterPurchase() {
    updateHud();
    persistRunCheckpoint();
    renderShop();
  }
  const buy = (offer, choice = '') => {
    if (!canBuy() || offer.sold || embers < offer.price) return;
    if (offer.card.choices && (!offer.card.choices.some(item=>item.id===choice) || runEvolutions[offer.card.unit])) return;
    embers -= offer.price;
    offer.sold = true;
    if (choice) runEvolutions[offer.card.unit]=choice;
    applyUpgradeCard(offer.card.id);
    afterPurchase();
  };
  const chooseEvolution = offer => {
    if (!canBuy() || offer.sold || embers < offer.price) return;
    const actorIcon=offer.card.unit==='spear' ? (profile.weapon || 'spear') : offer.card.unit;
    panels.show({
      key:'evolution-choice',title:offer.card.unit==='spear'?'进阶 · '+(ITEM_NAMES[actorIcon]||'标枪'):offer.card.name,
      body:'二选一 · '+offer.price+' 晶石 · 本局有效',
      rows:[{evolutionChoices:true,cells:offer.card.choices.map(choice=>({
        title:choice.name,detail:choice.desc,unit:offer.card.unit,icon:offer.card.unit,actorIcon,variant:choice.id,run:()=>buy(offer,choice.id),
      }))}],
      actions:[{title:'返回营地',run:renderShop}],
    });
  };
  const rows = shopOffers.map(offer => {
    const { card, level, price, sold } = offer;
    const reserve=profile.party.slice(1).includes(card.id) || profile.blueprints.includes(card.id);
    const badge = card.maxStacks > 1 ? ` · Lv.${level + 1}` : '';
    const icon = card.kind==='evolution' && card.unit==='spear' ? (profile.weapon || 'spear') : card.icon;
    const title = (card.kind==='evolution' && card.unit==='spear' ? '进阶 · '+(ITEM_NAMES[icon]||'标枪') : card.name) + badge;
    return {
      reserve, deliveryId:offer.deliveryId, held:shopLocked&&!sold,
      icon, title, detail: card.desc(level), price, sold, tier:card.tier, tag:price<card.cost?'体验价':reserve?'后援':card.tag, missing:price-embers,
      status: sold ? '已购' : embers < price ? `${price} 晶石 · 尚缺 ${price - embers}` : `${card.tag} · ${price} 晶石`,
      disabled: sold || embers < price,
      run: () => card.choices ? chooseEvolution(offer) : buy(offer),
    };
  });
  const hasEvolutionOffer = shopOffers.some(offer => !offer.sold && offer.card.kind === 'evolution');
  if (hasEvolutionOffer && !profile.evolutionHintSeen) {
    profile.evolutionHintSeen = true;
    saveExpedition(profile);
    rows.unshift({ note:true, title:'✦ 强化满 2 次（或部署防线），即可刷出金框二选一进阶！' });
  }
  if (fenceHp < MAX_FENCE_HP) {
    const price = getHealPrice(healBuys);
    rows.push({
      icon: HEAL_ITEM.id, title: HEAL_ITEM.name, detail: HEAL_ITEM.desc, price, tag:HEAL_ITEM.tag, missing:price-embers,
      status: price + ' 晶石' + (embers < price ? ' · 尚缺 ' + (price - embers) : ''), disabled: embers < price,
      run: () => {
        if (!canBuy() || fenceHp >= MAX_FENCE_HP || embers < price) return;
        embers -= price;
        healBuys++;
        fenceHp++;
        sound.playUpgradePick();
        afterPurchase();
      },
    });
  }
  const actions = [];
  const threats=nextWaveThreats(WAVES[waveIndex+1]);
  const openThreats=()=>{
    panels.show({
      key:'camp-threat-guide',title:'下夜敌情',body:'图标旁的数字是这一夜的数量。',
      rows:threats.map(({wolf,title,detail,count})=>({wolf,title,detail,status:'×'+count})),
      actions:[{title:'返回营地',run:renderShop}],
    });
  };
  const activeSynergies=SYNERGIES.filter(row=>formationHas(row.id) && row.ready(formationHas));
  if(activeSynergies.length){
    const run=()=>panels.show({
      key:'camp-active-links',title:'已生效的联动',body:'本局已买下，且场上满足条件。',
      rows:activeSynergies.map(row=>({icon:row.unit,title:row.name,detail:row.desc,status:row.condition})),
      actions:[{title:'返回营地',run:renderShop}],
    });
    rows.unshift({campLinks:true,title:'联动 '+activeSynergies.length+' 项',detail:activeSynergies.map(row=>row.name).join(' · '),run});
  }
  const stocked=()=>shopOffers.some(offer=>!offer.sold);
  const shopToolsOpen = daily || activePost.id >= 2 || profile.cleared >= 1;
  const shopLock=shopToolsOpen ? {
    title:shopLocked?'锁货中':'锁货', disabled:!stocked(), run:()=>{
      if (!canBuy()||!stocked()) return;
      shopLocked=!shopLocked; afterPurchase();
    },
  } : null;
  if (shopToolsOpen) {
    const available=canRefreshShop();
    actions.push({
      title: '刷新',
      crystalCost: available ? shopRefreshCost : null,
      disabled: !available || embers < shopRefreshCost,
      run: () => {
        if (!canBuy() || !canRefreshShop() || embers < shopRefreshCost) return;
        const previous = shopOffers.map(offer => offer.card.id);
        embers -= shopRefreshCost;
        shopRefreshCost += SHOP_REFRESH_STEP;
        rollShopOffers(previous,shopLocked?shopOffers:[]);
        afterPurchase();
      },
    });
  }
  actions.push({ title: `迎战第 ${waveIndex + 2} ${daily ? '关' : '夜'}`, primary: true,
    run: () => { if (gameState === 'shop') { panels.show(null); advanceToNextWave(); } },
  });
  if (canAbandon()) actions.push({ title: '放弃驻守', withdraw: true, run: confirmAbandon });
  const builds=buildStripItems();
  const equipmentHelp=evolutionGateOpen() && builds.length ? {
    title:'查看本局装备',run:()=>openCampEquipment(builds),
  } : null;
  panels.show({
    key: 'shop', title: '营地', balance: `${embers} 晶石`,
    initialOffset, equipmentHelp,
    subtitle: `${daily ? '挑战' : activePost.name} · ${waveIndex + 1}/${WAVES.length}`,
    waves: daily ? [] : WAVES, completed: waveIndex + 1,
    builds, threats, showThreats:threats.length?openThreats:null, shopLocked, shopLock,
    ...campIncomeText(lastCampBreakdown, showInterestTip),
    showInterest:()=>{
      const offset=panels.scrollOffset;
      const extra = lastCampBreakdown?.collectorInterestBonus || 0;
      panels.show({key:'camp-interest',title:'营地利息',body:
        campInterestRule(extra),
        actions:[{title:'返回营地',primary:true,run:()=>renderShop(offset)}]});
    },
    rows, actions,
  });
}

let motionClock=0;
function frostTarget(preferred=null) {
  let best=null, bestRank=-Infinity;
  for(const w of activeWolves){
    if(w.hp<=0 || w.z<=-42 || w.z>=2.6 || w.state==='recover') continue;
    const clear=!isSlowed(w), swift=clear&&isFastWolf(w);
    // Favor a quick runner once in range, not one lurking far behind a wolf already at the fence.
    const rank=w.z+(clear?3:0)+(swift?5:0)+(w===preferred?1.6:0);
    if(rank>bestRank){best=w;bestRank=rank;}
  }
  return best;
}
function alliedVelocity(w,origin,speed,lob=false,gravity=SPEAR_GRAVITY) {
  const shot=interceptAllyShot(w,origin,motionClock,speed,iceMoveMultiplier(),iceContains,lob);
  const t=shot.duration;
  return new THREE.Vector3(
    (shot.x-origin.x)/t,
    (shot.y-origin.y-.5*gravity*t*t)/t,
    (shot.z-origin.z)/t,
  );
}
function fireFrostBolt(targetWolf, shooter=frostHunter, kind='frost') {
  if (!shooter || !targetWolf || targetWolf.hp<=0) return;
  shooter.triggerThrow();

  const isArb = kind === 'arbalest';
  const origin = shooter.root.position.clone().add(new THREE.Vector3(.26,.96,-.27));
  const gravity = isArb ? SPEAR_GRAVITY * 0.18 : SPEAR_GRAVITY;
  const vel=alliedVelocity(targetWolf,origin,isArb?42:22,false,gravity);

  const mesh = createFrostSpearMesh();
  if(isArb) mesh.scale.set(1.4,1.4,1.6);
  mesh.position.copy(origin);
  mesh.lookAt(origin.clone().add(vel));
  scene.add(mesh);

  const arbLv20Pierce = isArb && terminal('arbalest') && (++buildWave.arbShots % 2 === 0);
  allyBolts.push({
    kind,
    mesh,
    pos: origin.clone(),
    prevPos: origin.clone(),
    vel,
    gravity,
    age: 0,
    hitWolves:new Set(),
    pierceLeft:isArb ? (arbLv20Pierce || evolution('arbalest','line') ? BUILD.arbalest.pierceHits : 1) : 1,
  });
}

function fireTorch(targetWolf) {
  if (!torchThrower || !targetWolf || targetWolf.hp<=0) return;
  torchThrower.triggerThrow();

  const origin = torchThrower.root.position.clone().add(new THREE.Vector3(.26,.96,-.27));
  const vel=alliedVelocity(targetWolf,origin,20,true);

  const mesh = createTorchMesh();
  mesh.position.copy(origin);
  scene.add(mesh);
  allyBolts.push({ kind: 'torch', mesh, pos: origin.clone(), prevPos: origin.clone(), vel, age: 0 });
}

// 统一结算击杀：直接击杀不给晶石，战场晶石 100% 通过地面随机晶石拾取飘字获得
function rewardKill(w, isHeadshot = false, isAir = false) {
  unlockAchievement('first_kill');
  if (w.isReinforcement) return;
  if (ownedUpgrades.collector && evolution('collector','mine') && buildWave.mineDrops<BUILD.collector.lootCap) {
    buildWave.mineKills++;
    if (w.isElite || buildWave.mineKills%5===0) {
      const amount=Math.min(BUILD.collector.loot,BUILD.collector.lootCap-buildWave.mineDrops);
      buildWave.mineDrops+=amount;
      loot.spawnCrystal(w.x+.23,w.z,amount,{beam:true});
    }
  }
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
    const remainingBosses = activeWolves.filter((o) => o !== w && o.type === 'boss' && o.hp > 0);
    bossHealth = remainingBosses.length
      ? remainingBosses.reduce((s, o) => s + o.hp, 0) / remainingBosses.reduce((s, o) => s + o.maxHp, 0)
      : null;
    updateHud();
  }
}

function triggerFlameExplosion(centerPos, radius = 3.85, dmg = 2, fromTorch = false, maxTargets = Infinity, shot = null, charged = false, meta={}) {
  const source=fromTorch?'torch_thrower':meta.gate?'flame_gate':'spear';
  if (source==='spear' && charged && mastery('spear')) dmg+=.35;
  if (meta.gate) {
    const gateLv = permanentLevel('flame_gate');
    radius += gateLv * 0.04;
    if (gateLv >= 20) radius *= 1.25;
  }
  const firstFlame = fromTorch && terminal('torch_thrower') && (++buildWave.torchShots % 3 === 0);
  shockwaves.push(createFlameShockwave(scene, centerPos, radius));
  spawnBurst(centerPos, 0xff7724, fromTorch ? 20 : 34);
  if(fromTorch && evolution('torch_thrower','blast'))evolutionImpact(centerPos,'blast',radius);
  if(fromTorch && evolution('torch_thrower','tar'))evolutionImpact(centerPos,'tar',radius*.88);
  if(meta.gate && shot?.gateEcho)evolutionImpact(centerPos,'echo',radius*.84);
  sound.playFlameBoom(fromTorch);
  shakeIntensity = Math.max(shakeIntensity, fromTorch ? 0.06 : 0.16);
  if (!fromTorch && shot) impact(shot,.08);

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

  let playerBlastContact=null;
  let interrupted=charged && hitList.length ? repel(centerPos,shot) : '';
  let boomKills = 0, blastHeadPos=null;
  let clanged = false, icefireAt = null, chainAt = null;
  for (const item of hitList) {
    const w = item.w;
    if (!activeWolves.includes(w)) continue;
    if (meta.gate) w.gateHeat=1.2;
    if (formationHas('icefire') && !icefireAt && buildWave.icefire<=0 && isSlowed(w)) {
      icefireAt=new THREE.Vector3(w.x,.3,w.z);
      buildWave.icefire=BUILD.icefire.cooldown;
    }
    const blastDirect = source==='spear' && !meta.gate && w===meta.direct;
    const targetDmg = blastDirect ? dmg + (charged ? 0.5 : 0.35) : dmg;
    const res = computeDamage(w, { rawDmg: targetDmg, isAoe: !blastDirect, pierceArmor: false, isHeadshot: Boolean(blastDirect && meta.head) });
    const precise=w===meta.direct && meta.head && !res.hitArmorFront;
    subtractWolfHp(w,res.dmg,source,{blastCenter:centerPos,isGold:!fromTorch,headshot:precise,armor:res.hitArmorFront});
    if(shot&&source!=='torch_thrower'&&res.dmg>0&&(!playerBlastContact||w===meta.direct))playerBlastContact={w,armored:res.hitArmorFront,weak:res.hitWeakFlank,head:res.usedHeadshot};
    if (res.usedHeadshot) {
      blastHeadPos=new THREE.Vector3(w.x,1.35,w.z);
      if (!fromTorch && shot) grantSniper(w, shot);
    }
    const terminalPush=firstFlame && !w.isElite && w.type!=='boss';
    if ((fromTorch && evolution('torch_thrower','blast')) || terminalPush)
      pushWolf(w,BUILD.torch_thrower.blastPush+(terminalPush?.9:0),terminalPush?.58:.42);
    if (charged && w.state==='howl') interrupted=breakAction(w)||interrupted;
    w.flashTimer = 1.0;
    if (res.hitArmorFront) {
      const p = new THREE.Vector3(w.x, 1.05, w.z);
      spawnBurst(p, 0xd8e8ff, 10);
      if (!clanged) {
        clanged = true;
        sound.playArmorClang(fromTorch);
      }
      showPopup(p, '甲板减伤', 'clang');
    }
    if (w.hp <= 0) {
      boomKills++;
      registerKillCombo(fromTorch);
      if (!fromTorch && shot) grantSniper(w, shot);
      if (precise && shot) {
        headshots++;
        if (headshots>=5) unlockAchievement('headshot_5');
      }
      if (meta.gate && shot && !shot.gateChain && evolution('flame_gate','chain')) {
        shot.gateChain=true;
        chainAt=new THREE.Vector3(w.x,.35,w.z);
      }
      const diePos = new THREE.Vector3(w.x, 0.95, w.z);
      const away = new THREE.Vector3(w.x - centerPos.x, 0, w.z - centerPos.z - 0.6);
      spawnBurst(diePos, 0xff9b42, 18);
      spawnShards(diePos, away, !fromTorch, 6);
    } else {
      onWolfHurt(w);
    }
  }
  if(globalThis.__EMBER_DEV__===true && fromTorch && isDevSandbox() && Array.isArray(window.__emberDevTorchProbe))
    window.__emberDevTorchProbe.push({post:activePost.id,night:waveIndex+1,hits:hitList.length,kills:boomKills});
  if (fromTorch && evolution('torch_thrower','tar')) {
    const field=buildWave.burnZones;
    if (field.length>=(BUILD.torch_thrower.burnZonesMax||2)) field.shift().visual?.dispose();
    const at=centerPos.clone(), burnRadius=radius*.82;
    field.push({at,life:BUILD.torch_thrower.burnTime,tick:BUILD.torch_thrower.burnFirstTick??0.35,hitsLeft:BUILD.torch_thrower.burnTotalCap,radius:burnRadius,
      visual:createEmberPatch(scene,at,burnRadius)});
  }
  if (icefireAt) {
    burstBuildDamage(icefireAt,BUILD.icefire.radius,BUILD.icefire.damage,source,0x9cf2ff);
    evolutionImpact(icefireAt,'icefire',BUILD.icefire.radius);
    showPopup(icefireAt,'冰火骤裂','weakspot');
  }
  if (chainAt){
    evolutionImpact(chainAt,'chain',BUILD.flame_gate.chainRadius);
    burstBuildDamage(chainAt,BUILD.flame_gate.chainRadius,BUILD.flame_gate.chainDmg,'flame_gate',0xff9041);
  }
  if(playerBlastContact){
    const {w,armored,weak,head}=playerBlastContact;
    markSpearHit(shot,new THREE.Vector3(w.x,.9,w.z));
    if(!shot.blastHitAudible&&!interrupted&&!armored){
      shot.blastHitAudible=true;
      if(weak)sound.playWeakspotBreak();
      else sound.playOnlinePlayerHit(head,w.hp<=0,1,head);
    }
  }
  if(interrupted) showPopup(centerPos,interrupted,'weakspot');
  if (boomKills > 0) {
    if (!fromTorch) unlockAchievement('flame_boom');
    if(!interrupted && !fromTorch && boomKills>=2) showShotHighlight(shot,centerPos,`烈焰连爆 ×${boomKills}!`,1+boomKills);
  }
  if(!interrupted&&blastHeadPos&&boomKills<2)showShotHighlight(shot,blastHeadPos,'爆头',1);
  updateHud();
}

// 未死亡的受伤：更新狼王血条，半血召唤狼群
function explodeSpear(s, point, direct = null, head = false) {
  const isBlast=profile.weapon==='blast' && !s.gateInfused;
  const through=direct && isBlast && !s.echo && s.isCharged && evolution('spear','pierce');
  const step=s.isCharged && evolution('spear','pierce') ?
    Math.min(BUILD.spear.pierceMax,BUILD.spear.pierceStep*Math.max(0,s.hitWolves.size-1)) : 0;
  const radius=through?BUILD.spear.forkArea:isBlast?(s.isCharged?2.8:2.4):3.85;
  const base=(isBlast?(s.isCharged?1.5:1):2)+.5*(ownedUpgrades.sharp_spear || 0)+step;
  triggerFlameExplosion(point,radius,base*(s.echo?BUILD.flame_gate.echoDamage:1),false,
    through?3:isBlast&&!s.isCharged?4:5,s.shot,s.isCharged,{gate:s.gateInfused,direct,head});
  return Boolean(through && --s.pierceLeft>0);
}

function syncBossHealth() {
  const bosses = activeWolves.filter((w) => w.type === 'boss' && w.hp > 0);
  if (!bosses.length) { bossHealth = null; return; }
  const cur = bosses.reduce((s, w) => s + w.hp, 0);
  const max = bosses.reduce((s, w) => s + w.maxHp, 0);
  bossHealth = max > 0 ? Math.max(0, cur / max) : null;
}
function onWolfHurt(w) {
  if (w.type !== 'boss') return;
  syncBossHealth();
  updateHud();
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
    w.stopHowl?.();
    removeAndDispose(w.visual.root);
    activeWolves.splice(wolfIndex, 1);
  }
  fenceHp = Math.max(0, fenceHp - 1);
  damageFlash = 0.88;
  shakeIntensity = 0.34;
  sound.playFenceHit();
  triggerHaptic('heavy');
  updateHud();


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
    const ring=new THREE.Mesh(new THREE.RingGeometry(.93,1,36),
      new THREE.MeshBasicMaterial({color:0x9beeff,transparent:true,opacity:.72,side:THREE.DoubleSide,depthWrite:false}));
    ring.position.y=1.12; ring.visible=false;
    visual.root.add(ring); visual.circle=ring;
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
  if(type==='armor'){addArmorVisual(visual);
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
  const visual = createEnemyVisual(cfg.type);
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

  const laneX = cfg.fixedX ?? Math.max(-2.4, Math.min(2.4, (cfg.x || 0) * 0.7));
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
    syncBossHealth();
    updateHud();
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

let unlockPreview=null, showcaseFallback=null, redrawResultScene=false;
function clearUnlockPreview() {
  const preview=unlockPreview;
  unlockPreview=null;showcaseFallback=null;
  if (!preview) return;
  redrawResultScene=true;
  try {preview.dispose();} catch(error) {console.warn('军备演示清理未完成',error);}
}

function presentUnlock(itemId,postId,onAccept) {
  clearUnlockPreview();
  if(!itemId) return onAccept();
  const campDelivery=itemId==='collector'?BUILD.collector.income:0;
  try { if(!campDelivery) unlockPreview=createUnlockShowcase(itemId); }
  catch(err) { console.warn('军备演示暂不可用',err); }
  let accepted=false;
  const card={
    key:'unlock-showcase',title:'新军备解锁',
    showcase:{name:ITEM_NAMES[itemId], detail:showcaseDetail(itemId), itemId, postId, campDelivery, armorReadout:unlockPreview?.armorReadout, live:Boolean(unlockPreview)},
    actions:[{title:'收下',primary:true,retry:true,run:()=>{
      if(accepted) return;
      accepted=true;
      clearUnlockPreview();
      onAccept();
    }}],
  };
  if(unlockPreview) showcaseFallback=()=>panels.show({...card,showcase:{...card.showcase,live:false}});
  panels.show(card);
}

function clearEntities() {
  clearUnlockPreview();
  clearRoundEvolutionVfx();
  raising=null; peckTime=1; feathers=0; magnetPrompt=0;
  for(const ally of supports.values()) removeAndDispose(ally.root);
  supports.clear();
  if(icePool) { removeAndDispose(icePool); icePool=null; }
  rubbleTime=0; drumTime=0; drumBuff=0; bowTime=0;
  for (const w of activeWolves) {
    w.stopHowl?.();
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
  evolutionImpactLimits.clear();

  tutorialEndRing.visible = false;

  if (frostHunter) {
    removeAndDispose(frostHunter.root);
    frostHunter = null;
  }
  if (flameGate) {
    removeAndDispose(flameGate.root);
    flameGate = null;
  }
  if (spikeBarricade) {
    removeAndDispose(spikeBarricade.root);
    spikeBarricade = null;
  }
  if (torchThrower) {
    removeAndDispose(torchThrower.root);
    torchThrower = null;
  }
  if (snareTraps) {
    removeAndDispose(snareTraps.root);
    snareTraps = null;
  }
  loot.clear();
  bossHealth = null;
  updateHud();
}

function buildStripItems() {
  const unlocked=Boolean(profile) && evolutionGateOpen();
  const weapon=profile?.weapon || 'spear';
  const weaponLv=SPEAR_BASICS.reduce((sum,id)=>sum+(Number(ownedUpgrades[id])||0),0)
    +(Number(ownedUpgrades.sharp_spear)||0);
  const entry=(unit,id,level,hasBasics)=>({
    unit, id, name:ITEM_NAMES[id], level,
    evolved:Boolean(runEvolutions[unit]),
    charge:unlocked && hasBasics && !runEvolutions[unit] ? buildCharge(unit,ownedUpgrades) : null,
    ready:unit==='spear' && buildWave.sniper>0,
  });
  return [
    ...(unlocked||weaponLv?[entry('spear',weapon,weaponLv,true)]:[]),
    ...[...ALLY_IDS,...DEFENSE_IDS,'triple_volley','knockback'].filter(formationHas)
      .map(id=>entry(id,id,training(id),ALLY_IDS.includes(id))),
  ];
}

function updateHud() {
  panels.updateHud({
    stage: `${daily ? '挑战' : activePost.name} · ${Math.min(waveIndex + 1, WAVES.length)}/${WAVES.length}`,
    kills, embers, hp: fenceHp, maxHp: MAX_FENCE_HP, night: waveIndex, waves: WAVES,
    quiver, quiverMax: runMods.quiverMax, boss: bossHealth, builds:buildStripItems(),
  });
}

function startRun(startWaveIdx = 0) {
  sound.unlock();
  clearEntities();
  piercingLesson=null;
  queuedCrystal=null;
  shopLocked = false; shopVisit = 0; shopOffers = [];

  Object.assign(AIM_GUIDE_SPEC, BASE_AIM_SPEC);
  aimGuide.setSpec(AIM_GUIDE_SPEC);
  ownedUpgrades = {};
  runMods = freshRunMods();
  runEvolutions = {};
  buildWave=freshBuildWave();
  damageBySource={};
  quiver = BASE_QUIVER_MAX;
  quiverRegen = 0;
  embers = 0;
  embersEarned = 0;
  torchCooldown = 1.6;
  crowTime = 1.8;
  runBattleSec = 0;
  nightPickedCrystals = 0;
  nightInterestPrincipal = 0;
  healBuys = 0;
  lastCampBreakdown = null;
  showInterestTip = false;
  autoCollectTriggered = false;
  updateHud();

  gameState = 'playing';
  waveIndex = Math.max(0, Math.min(WAVES.length - 1, startWaveIdx));
  waveTimer = 0;
  waveSpawnCursor = 0;
  waveClearDelay = 0;
  lootSettledDelay = 0;
  fenceHp = MAX_FENCE_HP;
  kills = 0;
  headshots = 0;
  airKills = 0;
  spearsThrown = 0;
  spearsHit = 0;

  // 第一关从教学段开始：投矛未毕业前不扣心、不刷随机晶石
  tutorialStage = !profile.cleared && activePost.id===1 && !daily && waveIndex===0 ? 1 : 0;
  if(activePost.id===1 && !daily && profile.cleared) {
    const [first,...rest]=activePost.nights;
    WAVES=[{...first,subtitle:'守住雪原入口',spawns:[
      {delay:.5,x:-2,type:'straight',speed:6.2},
      {delay:2,x:2,type:'straight',speed:6.4},
      {delay:3,x:0,type:'straight',speed:6.4},
    ]},...rest];
  }
  tutorialTipTimer = 0;
  tutorialTipShown = false;
  tutorialKillPos = null;
  hookTutorialLeft = 0;
  hookTutorialTimer = 0;
  hookTutorialDone = false;
  hookTutorialCleared = false;
  panels.effects.clear();
  resetAimGesture();
  reloadTimer = 0;
  hitstopTimer = 0;
  shakeIntensity = 0;
  damageFlash = 0;

  panels.show(null);
  resetAimCenter();
  updateHud();
  styleWeapon(heldSpearMesh,profile.weapon);
  runPlan=tutorialStage?'':profile.frontPlan;
  if(!tutorialStage && profile.party[0]) applyUpgradeCard(profile.party[0],true);
  if(runPlan) applyUpgradeCard(runPlan,true);
  updateHud();
  showWaveBanner(WAVES[waveIndex].name, '');
  sound.playWaveHorn();
  setKeepScreenOn(true);
}

function endRun(won, withdrawn=false) {
  if(gameState!=='playing' && !(withdrawn && gameState==='shop')) return;
  finaleSlowTimer = 0;finaleLens=null;
  clearRoundEvolutionVfx();
  clearRunCheckpoint();
  const cleared=won?WAVES.length:waveIndex+Number(withdrawn && gameState==='shop');
  const currentTier = daily ? (endlessMod?.tier || profile.selectedChallengeTier || 1) : 1;
  const {income,tickets,first,firstTierClear,tierFirstGold,endlessBonus,finalBlueprintRefund,earnedStars,firstPerfect,perfectBonus}=settleExpedition(profile,activePost.id,won,kills,cleared,daily,fenceHp,currentTier);
  const totalBattleSec = recordBattleTime(profile, runBattleSec);
  const firstIslandLight=daily && firstTierClear && currentTier===1;
  if (daily) {
    // A direct retry can defer the island ceremony until the player next opens the map.
    freshBeacon=false;
    if(firstTierClear)freshIslandTier=currentTier;
    nextFocus = profile.cleared >= 5 ? OUTPOSTS.length : Math.min(9,profile.cleared);
    returnFrom = nextFocus;
  } else {
    returnFrom = activePost.id - 1;
    nextFocus = first ? Math.min(9, activePost.id) : returnFrom;
    freshBeacon = first;
  }
  resultMusic=withdrawn?null:won?'victory':'defeat';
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
  panels.show(null);
  bossHealth = null;
  updateHud();

  const headline = withdrawn ? '放弃驻守' : won ? (daily ? '挑战通关' : '烽火已点亮') : (daily ? '挑战结束' : '守夜结束');
  let choice = '';
  const info = first ? rewardInfo(activePost.id) : null;
  rewardTargetGroup = first ? rewardGroup(activePost.id) : 'all';
  function toMap(page) {
    clearUnlockPreview();
    panels.show(null);
    openMap(page, rewardTargetGroup);
  }
  function showResult() {
    const pick = first && activePost.id === 7 && !profile.armory.length;
    const rows = [];
    const bonus = tierFirstGold ? `含 ${currentTier} 阶首通 +${tierFirstGold}` : endlessBonus ? `含今日首战 +${endlessBonus}` : firstPerfect ? `含首次满星 +${perfectBonus}` : '';
    rows.push({ summary:true, title:'本局结算',
      stats:[[daily ? `${currentTier}阶守住关数` : '守住夜数', cleared + ' / ' + WAVES.length], ['击退影狼', kills]],
      rewards:[{currency:'gold',title:'金币',value:income,bonus},...(tickets?[{currency:'ticket',title:'招募券',value:tickets}]:[])] });
    if (firstTierClear && currentTier < CHALLENGE_MAX_TIER) rows.push({ note:true, title:`✦ 已解锁星辉岛 ${currentTier + 1} 阶挑战！` });
    if (firstIslandLight) rows.push({ note:true, title:'星辉岛的烽火已永久点亮' });
    if (finalBlueprintRefund) rows.push({note:true,title:'已拥有捕兽夹，返还 '+finalBlueprintRefund+' 金币'});
    if (info && !pick && !finalBlueprintRefund) {
      const icon = choice || rewardIcon(activePost.id) || profile.armory[0];
      const alternate = choice === 'lance' ? 'arbalest' : 'lance';
      rows.push({ unlock:choice ? '永久军备 · 已收入配队' : info.tag, title: choice ? ITEM_NAMES[choice] : info.unlocks.join(' · '),
        detail: choice ? ITEM_NAMES[alternate] + '已上架「军需」' : info.desc,
        status: choice ? '' : info.where, icon });
    }
    const actions = [];
    if (pick) {
      rows.push({section:true,title:info.tag});
      const cells=['lance','arbalest'].map(id=>({
        icon: id, title: ITEM_NAMES[id], detail: id === 'lance' ? '穿透正面护甲\n直接伤害披甲兽' : '自动发射重弩\n优先瞄准披甲兽',
        status: '领取军备', run: () => {
          if (!claimArmory(profile, id, 0)) return;
          choice = id;
          rewardTargetGroup = id === 'lance' ? 'weapons' : 'allies';
          presentUnlock(id,activePost.id,showResult);
        },
      }));
      rows.push({choices:true,cells},{note:true,title:'点选一件领取，另一件可在军需中兑换。'},...resultDamageRows());
    } else {
      rows.push(...resultDamageRows());
      const links=[];
      const withGifts = profile.cleared >= 5;
      if (hasFollowFeature() && !profile.followGiftClaimed) links.push({ icon:'gift', title: '关注作者',
        status: withGifts && canClaimFollowGift(profile) ? '领 10 连抽' : '获取新据点与更新',
        run: () => openFollowGuide({ profile, onClaimGift: () => launchBonusTenPull('follow10', showResult) }) });
      if (links.length) rows.push({social:true,cells:links});
      actions.push({ title: '返回沙盘', primary: !first, run: () => toMap('map') });
      if (!first) {
        actions.push({title:'换配队',run:()=>toMap('pack')});
        actions.push({ title: daily ? '再次挑战' : '再战一次', retry:true, run: () => startRun() });
      }
      if (first) actions.push({ title: '前往配队', primary: true, run: () => toMap('pack') });
    }
    const report={ daily, won, withdrawn, place:activePost.name, cleared,
      total:WAVES.length, kills, earnedStars, firstIslandLight };
    const share = sharing.action('battle',{profile,result:report,
          onReward:pick?null:mode=>launchBonusTenPull(mode,showResult)},
        {title:'分享战报',modalTitle:'分享守夜战报'});
    if(share){
      const social=rows.find(row=>row.social);
      if(social) social.cells.unshift(share); else rows.push({social:true,cells:[share]});
    }
    panels.show({ key:'reward', title:headline, rows, actions,
      stars:won && !daily ? earnedStars : 0, hearts:fenceHp });
  }
  function showProducerThanks(next) {
    panels.show({
      key: 'producer-thanks',
      title: '给守到最后的你',
      body: '嗨，谢谢你真的玩到这里！',
      rows: [
        { note: true, title: '我是《微光守望》的制作人亚凡——一个一边被 AI 替代随时准备被裁员、一边又用 AI 业余做游戏的奶爸。' },
        { note: true, title: '这是我做的第三个小游戏，前两个已经胎死腹中、我连上线都没敢上。我就想做出一款足够精良的作品，希望它能让你暂时忘掉生活的烦恼，也想让做独立游戏的人和玩家相信：一个人，也能把游戏做好。' },
        { note: true, title: '如果哪里玩着不爽，非常欢迎去社区直接吐槽，每一条我都会看并尽快修。要是觉得这游戏还不错，能顺手给个好评、或者分享给朋友，对我来说真的特别重要！你的支持是我最大的动力！' },
        { note: true, title: '—— 亚凡' },
      ],
      actions: [{ title: '继续查看结算', primary: true, run: next }],
    });
  }
  const afterUnlock = () => {
    if (first && won && !daily && activePost.id === 10) showProducerThanks(showResult);
    else showResult();
  };
  if(first && won && !daily && activePost.id!==7 && !finalBlueprintRefund) presentUnlock(rewardIcon(activePost.id),activePost.id,afterUnlock);
  else afterUnlock();

  if (daily) {
    if (cleared >= 5) unlockAchievement('endless_5');
    if (cleared >= 10) unlockAchievement('endless_10');
  }
  if (won) {
    if(!daily) recordWaveCleared(progressNight(WAVES.length));
    if (fenceHp >= MAX_FENCE_HP) unlockAchievement('perfect_fence');
    if(sound.musicOff || sound.scoreFailed) sound.playVictory();
  } else if (!withdrawn) {
    damageFlash = 1.0;
    shakeIntensity = 0.42;
    if(sound.musicOff || sound.scoreFailed) sound.playGameOver();
  }

  const clearedWaves = cleared;
  const snap = getProfileSnapshot();
  const runChallengeScore = daily && clearedWaves > 0 ? challengeRankScore(currentTier, clearedWaves) : 0;
  if (!isDevSandbox()) tapRanks?.submitScores({
    progress: !daily && clearedWaves > 0 ? progressNight(clearedWaves) : 0,
    achievements: snap.unlockedCount,
    // Periodic challenge ranks only receive the current, non-withdrawn result.
    challenge: daily && !withdrawn ? runChallengeScore : 0,
    duration: totalBattleSec,
    stars: !daily && won ? totalMainlineStars() : 0,
  });
  // 小红书继续使用各榜原有规则。
  if (!daily && clearedWaves > 0) {
    submitRankScore(1, progressNight(clearedWaves));
    if (won) submitMainlineStars();
  }
  if (snap.unlockedCount > 0) {
    submitRankScore(2, snap.unlockedCount);
  }
  if (daily && runChallengeScore > 0) {
    submitRankScore(3, runChallengeScore);
  }
  if (totalBattleSec > 0) {
    submitRankScore(4, totalBattleSec);
  }
}

function totalMainlineStars() {
  return profile.stars.reduce((total, best) => total + best, 0);
}

function submitMainlineStars() {
  const stars = totalMainlineStars();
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

// 每通过一小关立即上报进度/关数/累计时长，避免玩家中途退出丢失成绩。
// 时长用"历史落账 + 本局累计"只读计算，不调用 recordBattleTime，否则结算会重复累加。
function submitWaveRanks(clearedWaves, isDaily) {
  if (clearedWaves <= 0) return;
  if (isDaily) submitRankScore(3, clearedWaves);
  else submitRankScore(1, progressNight(clearedWaves));
  const totalSec = (profile.battleSeconds || 0) + Math.max(0, Math.floor(runBattleSec || 0));
  if (totalSec > 0) submitRankScore(4, totalSec);
  if (!isDevSandbox()) tapRanks?.submitScores({
    progress: isDaily ? 0 : progressNight(clearedWaves),
    duration: totalSec,
  });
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
      spawnBurst(center,0x8ef2ff,12);
      shockwaves.push(createFlameShockwave(scene,center,5,0x5bdfff));
      if(!profile.magnetTried) {profile.magnetTried=true;saveExpedition(profile);}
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
  if (gameState !== 'playing' || e.isPrimary === false || e.button !== 0) return;
  const control = panels.controlAt(e.clientX, e.clientY);
  if (control) {
    resetAimGesture();
    if (control === 'pause') pauseBattle();
    else openSettings();
    return;
  }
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
    } catch {}
  }
});

window.addEventListener('pointermove', (e) => {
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
  if (e.pointerId === undefined || e.pointerId === aimPointerId) resetAimGesture();
}
window.addEventListener('pointercancel', cancelAim);
renderer.domElement.addEventListener('lostpointercapture', cancelAim);
window.addEventListener('blur', resetAimGesture);

let fieldOrigin='playing';
function fieldCard(title, body, action, accept, backLabel='', backAction=null) {
  fieldOrigin=gameState;
  gameState='reading';
  resetAimGesture();
  function finish(callback) {
    panels.show(null);
    gameState = fieldOrigin;
    if (gameState === 'shop') renderShop();
    if (callback) callback();
  }
  const actions = [];
  if (backLabel) actions.push({ title: backLabel, run: () => finish(backAction) });
  actions.push({ title: action, primary: true, run: () => finish(accept) });
  panels.show({ key: 'field', title, body, actions });
}
// 新玩家在第一个据点还不知道沙盘存在，不提供放弃，避免误触；已通关过第一关或处于 Dev 沙盒时允许随时放弃
const canAbandon=()=>daily || activePost.id>1 || (profile && profile.cleared>=1) || isDevSandbox();
function confirmAbandon() {
  // 高亮主按钮默认继续留守，暗色次按钮才是放弃，防止误触
  fieldCard('放弃驻守？','已守住的夜数和金币照常结算，下次从第一夜开始。',gameState==='shop'?'留在营地':'继续留守',null,'放弃驻守',()=>endRun(false,true));
}
function pauseBattle() {
  if (gameState==='playing') fieldCard('守夜暂停','狼群与晶石均已暂停。','继续守夜',null,canAbandon()?'放弃驻守':'',confirmAbandon);
}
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
  openBattleTerrain();
  clearEntities();
  piercingLesson = null;
  queuedCrystal = null;
  shopLocked = false; shopVisit = 0; shopOffers = [];
  shopVisit = Math.max(1, Number(cp.shopVisit) || (Number(cp.waveIndex) || 0) + 1);
  shopLocked = cp.shopLocked === true;

  Object.assign(AIM_GUIDE_SPEC, BASE_AIM_SPEC);
  aimGuide.setSpec(AIM_GUIDE_SPEC);
  ownedUpgrades = {};
  runMods = freshRunMods();
  runEvolutions = {};
  buildWave=freshBuildWave();
  damageBySource={};
  quiver = BASE_QUIVER_MAX;
  quiverRegen = 0;
  waveIndex = Math.max(0, Math.min(WAVES.length - 1, cp.waveIndex));
  waveTimer = 0;
  waveSpawnCursor = 0;
  waveClearDelay = 0;
  lootSettledDelay = 0;
  fenceHp = Math.max(1, Math.min(MAX_FENCE_HP, Number(cp.fenceHp) || MAX_FENCE_HP));
  embers = Math.max(0, Math.floor(Number(cp.embers) || 0));
  embersEarned = Math.max(embers, Math.floor(Number(cp.embersEarned) || embers));
  healBuys = Math.max(0, Math.floor(Number(cp.healBuys) || 0));
  nightPickedCrystals = 0;
  nightInterestPrincipal = 0;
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
  panels.show(null);
  resetAimCenter();
  styleWeapon(heldSpearMesh, profile.weapon);
  runPlan=cp.runPlan||'';
  feathers=Math.max(0,Math.floor(Number(cp.feathers)||0));
  const oldCards=cp.ownedUpgrades && typeof cp.ownedUpgrades==='object' ? {...cp.ownedUpgrades} : {};
  if (!oldCards.torch_thrower_training && (oldCards.torch_radius || oldCards.torch_haste)) {
    oldCards.torch_thrower_training=Math.max(Number(oldCards.torch_radius)||0,Number(oldCards.torch_haste)||0);
  }
  for (const [cardId,stacks] of Object.entries(oldCards)) {
    const card=CAMP_CARDS.get(cardId);
    if (!card) continue;
    const count=Math.max(0,Math.min(card.maxStacks,Math.floor(Number(stacks)||0)));
    for (let i=0;i<count;i++) applyUpgradeCard(cardId,true);
  }
  for (const [unit,id] of Object.entries(cp.runEvolutions || {})) {
    if (CAMP_CARDS.get(unit+'_evolution')?.choices.some(choice=>choice.id===id)) runEvolutions[unit]=id;
  }
  damageBySource=readSavedDamage(cp.damageBySource);
  if(spikeBarricade) for(let i=0;i<Math.min(2,cp.biteCount||0);i++) spikeBarricade.bite();
  quiver = runMods.quiverMax;
  updateHud();
  if (daily && waveIndex === WAVES.length - 1) {
    gameState = 'playing';
    endRun(true);
    return;
  }
  setKeepScreenOn(true);
  openShop(cp);
}

let devController, isolatedDevBoot=false;
async function loadExpeditionForBoot() {
  for (;;) {
    try {
      const data=await loadExpedition();
      if(!cloudSync||!canRestoreCloudToEmpty())return data;
      let open=true,restored=null,timer;
      await Promise.race([
        cloudSync.restoreFresh({
          stillEmpty:()=>open&&canRestoreCloudToEmpty(),
          apply:cloud=>open?(restored=restoreCloudToEmpty(cloud)):false,
        }),
        new Promise(resolve=>{timer=setTimeout(resolve,650);}),
      ]);
      open=false;clearTimeout(timer);
      return restored||data;
    }
    catch(error) {
      if(!(error instanceof ExpeditionReadError)) throw error;
      if(devSaveCase==='save-empty')showDevSaveResult('通过：没有从第一关重开，也没写入新存档。点「退出模拟」。');
      await new Promise(retry=>{
        const bypass=globalThis.__EMBER_DEV__===true&&!devSaveCase?document.createElement('button'):null;
        const done=()=>{bypass?.remove();retry();};
        const show=()=>fieldCard('暂时无法读取存档',
          '本次没有覆盖记录。可以重试读档，请不要清理缓存。','重试读档',done,
          '查看日志',()=>{show();showDiagnosticLog(true);});
        show();
        if(bypass){
          bypass.id='dev-isolated-boot';
          bypass.textContent='只进测试沙盒（不碰原档）';
          bypass.style.cssText='position:fixed;z-index:950;left:50%;transform:translateX(-50%);bottom:calc(18px + env(safe-area-inset-bottom));min-height:44px;padding:8px 16px;border:1px solid #e7bf74;background:#263d45;color:#ffeec3;border-radius:10px';
          bypass.onclick=()=>{isolatedDevBoot=true;panels.show(null);done();};
          document.body.appendChild(bypass);
        }
      });
      if(isolatedDevBoot){setDevSandbox(true);return makeDevPreset('max');}
    }
  }
}
window.addEventListener('ember:primary-save-failed',()=>panels.effects.toast('本次进度未能保存，请暂时不要退出游戏。'));
const ready=Promise.all([loadExpeditionForBoot(), historyReady]).then(([data])=>{
  profile=data;
  queueCloudSync();
  if(devSaveCase==='save-probe'&&profile.lastDraw===beijingDay())
    showDevSaveResult('通过：重开后仍保留 '+profile.gold+' 金币。点「退出模拟」。');
  if(isolatedDevBoot){
    devController.activate();
    setDevAchievements([]);
    devController.openPanel();
  }
  if(globalThis.__EMBER_TAPTAP__!==true||hasConfirmedTapProfile())rewardAchievementMilestones();
  if (globalThis.__EMBER_UI_PREVIEW__ === true) {
    devController.activate();
    Object.assign(profile, makeDevPreset('max'));
    devController.openPanel();
  }
  if (!isDevSandbox()) {
    const snap = getProfileSnapshot();
    tapTap?.syncAchievements(snap.unlocked);
    // Backfill the TapTap save only to permanent boards, never a fresh week or month.
    tapRanks?.submitScores({
      progress: snap.bestWave,
      achievements: snap.unlockedCount,
      challenge: profile.bestEndlessNight <= CHALLENGE_MAX_SCORE ? profile.bestEndlessNight : 0,
      duration: profile.battleSeconds,
      stars: totalMainlineStars(),
    }, ['all']);
  }
  submitMainlineStars();
  panel=routePanel(profile,(index,tier)=>table.select(index,tier),(index,isDaily)=>{
    daily=isDaily;
    if (daily) {
      activePost = OUTPOSTS[2];
      endlessMod = getChallengeTier(profile.selectedChallengeTier || 1);
      WAVES = createChallengeStages(endlessMod);
    } else {
      activePost=OUTPOSTS[index];
      endlessMod = null;
      WAVES = activePost.nights;
    }
    table.depart(()=>{
      document.body.classList.remove('view-map');
      openBattleTerrain();
      startRun();
    });
  }, sharing, launchBonusTenPull, dailyRecruitBonus);
  nextFocus=Math.min(9,profile.cleared);
  const cp = loadRunCheckpoint();
  if (!profile.cleared) {
    if (cp && !cp.daily && cp.postId === OUTPOSTS[0].id && cp.waveIndex < OUTPOSTS[0].nights.length - 1) {
      resumeFromCheckpoint(cp);
    } else {
      if (globalThis.__EMBER_TAPTAP__ !== true && !profile.updated) saveExpedition(profile);
      openBattleTerrain();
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
        headshots=Math.max(0,Number(cp.headshots)||0);
        damageBySource=readSavedDamage(cp.damageBySource);
        runBattleSec = Math.max(0, cp.runBattleSec || 0);
        gameState = 'shop';
        endRun(false, true);
      }
    );
  } else {
    openMap();
  }
});
function islandProgress(){
  return {
    challengeCleared:profile.challengeClearedTier||0,
    challengeTier:profile.selectedChallengeTier||1,
  };
}
async function openMap(initialPage = 'map', initialGroup = 'all', initialSupplyTab='') {
  await ready;
  if(table?.active || gameState==='playing' || panels.key === 'reward') return;
  gameState='map';
  resetAimGesture();
  syncAtlasFollowHint();
  damageFlash=0;
  shakeIntensity=0;
  document.body.classList.add('view-map');
  if (!table) table=createSandTable(renderer,OUTPOSTS,(index,tier)=>{if(tier)profile.selectedChallengeTier=tier;panel.render(index);},panels.mapActionAt);
  panel.setDelayGuide(freshBeacon);
  table.show(nextFocus,profile.cleared,freshBeacon?returnFrom:nextFocus,profile.stars,{
    ...islandProgress(),
    ignite:freshBeacon, islandIgnition:freshIslandTier,
    waiting:()=>!panel.onMap,
    done:()=>panel.setDelayGuide(false),
  });
  panel.show(initialPage, initialGroup, initialSupplyTab);
  submitMainlineStars();
  freshBeacon=false;freshIslandTier=0;
}
document.getElementById('atlas-rank-btn').addEventListener('click', () => openRankModal(hasRankFeature() || tapRanks ? 'rank' : 'ach'));
const SETTINGS_STORAGE_KEY = devSaveKey('ember_watch_settings_1');
function saveUserSettings() {
  if(isDevSandbox()) return;
  const payload = { muted: Boolean(sound.muted), musicOff:sound.musicOff, haptics: isHapticsEnabled() };
  try { localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(payload)); } catch { noteDiagnostic('设置','保存失败'); }
  saveContainerData(SETTINGS_STORAGE_KEY, payload);
}

let settingsLoaded=false;
async function initUserSettings() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(SETTINGS_STORAGE_KEY)); } catch { noteDiagnostic('设置','读取失败'); }
  const remote = await loadContainerData(SETTINGS_STORAGE_KEY);
  if (remote && remote.data && typeof remote.data === 'object') saved = remote.data;
  if (saved) {
    if (typeof saved.muted === 'boolean') sound.muted = saved.muted;
    sound.musicOff=Boolean(saved.musicOff??saved.muted);
    if (typeof saved.haptics === 'boolean') setHapticsEnabled(saved.haptics);
  }
  settingsLoaded=true;
  syncSettingsPanel();
}

const elSettingsModal = document.getElementById('settings-modal');
let settingsOrigin = null;
const elDiagList=document.getElementById('settings-diagnostics-list');
const elDiagPanel=document.getElementById('settings-diagnostics-panel');
const elDiagView=document.getElementById('settings-diagnostics-view');
const elSettingsList=elSettingsModal.querySelector('.settings-list');
// Hosts without a ranking tab can expose the same progress story in settings.
const elProgressShare = shareAdapter?.progressInSettings
  ? elSettingsList.appendChild(document.createElement('button')) : null;
const elLogSheet=document.getElementById('diagnostics-text-sheet');
const elLogText=document.getElementById('diagnostics-copy-text');
const elLogCopy=document.getElementById('diagnostics-copy');
const elLogStatus=document.getElementById('diagnostics-copy-status');
async function copyLogText(value) {
  const tap=globalThis.tap;
  if(PLATFORM_ID==='taptap'&&typeof tap?.setClipboardData==='function'){
    const copied=await new Promise(resolve=>{
      const done=value=>{clearTimeout(timer);resolve(value);};
      const timer=setTimeout(()=>done(false),1400);
      try{
        const p=tap.setClipboardData({data:value,success:()=>done(true),fail:()=>done(false)});
        p?.then?.(()=>done(true),()=>done(false));
      }catch{done(false);}
    });
    if(copied)return true;
  }
  try{
    if(typeof navigator.clipboard?.writeText==='function'){await navigator.clipboard.writeText(value);return true;}
  }catch{}
  return false;
}
elLogCopy.addEventListener('click',async()=>{
  if(elLogCopy.disabled||!elLogText.value)return;
  elLogCopy.disabled=true;
  const copied=await copyLogText(elLogText.value);
  elLogCopy.disabled=false;
  if(elLogSheet.hidden)return;
  elLogStatus.textContent=copied?'已复制':'自动复制未成功，请长按文本手动复制。';
});
document.getElementById('diagnostics-copy-back').addEventListener('click',()=>showDiagnosticLog(false));
function showDiagnosticLog(show) {
  elDiagPanel.hidden=!show||PLATFORM_ID!=='wechat';
  elSettingsList.hidden=show;
  elLogSheet.hidden=!(show&&PLATFORM_ID!=='wechat');
  if (!show) {elLogText.value='';return;}
  const lines=readDiagnostics();
  if(!elLogSheet.hidden){
    elLogText.value=lines.join('\n');
    elLogText.placeholder='日志为空';
    elLogCopy.disabled=lines.length===0;
    elLogStatus.textContent=lines.length?'':'日志为空。';
    elLogSheet.focus();
    return;
  }
  elDiagList.replaceChildren();
  for(const line of lines.length?lines:['日志为空。开启后遇到的错误会记录在这里。']){
    const entry=document.createElement('p');
    entry.textContent=line;
    elDiagList.appendChild(entry);
  }
}
function syncSettingsPanel() {
  if (PLATFORM_ID === 'taptap') document.getElementById('settings-haptic-row').hidden = !supportsHaptics();
  elDiagView.hidden=!diagnosticsEnabled();
  for (const [name, enabled] of [['sound', !sound.muted], ['music', !sound.musicOff], ['haptic', isHapticsEnabled()], ['diagnostics',diagnosticsEnabled()]]) {
    document.getElementById('settings-' + name + '-state').textContent = enabled ? '已开启' : '已关闭';
  }
}
function openSettings() {
  if (!elSettingsModal.classList.contains('hidden')) return;
  if (elProgressShare) setShareButton(elProgressShare, profile && sharing.action('progress', { profile }));
  if (gameState === 'playing') {
    settingsOrigin = gameState;
    gameState = 'reading';
    resetAimGesture();
  } else {
    settingsOrigin = null;
  }
  const cloudRow=document.getElementById('settings-cloud-state');
  cloudRow.hidden=!cloudSync||isDevSandbox()||!profile;
  cloudRow.textContent=cloudStatus;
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
  showDiagnosticLog(false);
}
let cloudStatus='云存档 · 查看同步状态', cloudState='none', cloudSyncTimer;
async function syncCloudInBackground(options){
  if(!cloudSync||isDevSandbox()||!profile)return;
  const status=await cloudSync.sync(getCurrentCloudSnapshot,options);
  if(status==='busy'||status==='rate'||status==='none')return status;
  cloudState=status;
  const titles={
    synced:'已同步',current:'已同步',conflict:'发现不同进度，本机未改',
    'account-changed':'账号或历史不一致，本机未改',quota:'云空间已满，本机已保存',
    'bind-required':'启用自动同步',legacy:'发现旧测试云档，本机未改',
    offline:'暂未同步，本机已保存',unconfirmed:'云端未确认，本机已保存'
  };
  cloudStatus='云存档 · '+(titles[status]||'暂未同步');
  document.getElementById('settings-cloud-state').textContent=cloudStatus;
  return status;
}
function queueCloudSync(){
  if(!cloudSync||isDevSandbox()||cloudSyncTimer)return;
  cloudSyncTimer=setTimeout(async()=>{
    cloudSyncTimer=null;
    const state=await syncCloudInBackground();
    if(['rate','offline','busy','unconfirmed'].includes(state))queueCloudSync();
  },65000);
}
window.addEventListener('ember:primary-saved',queueCloudSync);
window.addEventListener('online',queueCloudSync);
document.getElementById('settings-cloud-state').addEventListener('click',()=>{
  if(!cloudSync||isDevSandbox()||!profile)return;
  closeSettings();
  if(cloudState==='bind-required'||cloudState==='none'){
    fieldCard('启用自动云存档？','将已保存的本机进度同步到当前 TapTap 账号，以后在后台同步。请确认当前登录的是你自己的账号。',
      '确认启用',()=>void syncCloudInBackground({bind:true}),'取消');
  }else if(cloudState==='conflict'){
    void cloudSync.inspectConflict().then(branches=>{
      if(!branches?.length){fieldCard('发现不同进度','暂不能安全区分两边进度，已暂停云同步。','知道了');return;}
      const heads=branches.map(x=>x.rev), local=getCurrentCloudSnapshot();
      const previous=gameState;
      gameState='reading';resetAimGesture();
      const finish=()=>{panels.show(null);gameState=previous;};
      const actions=[{title:'先不决定',run:finish},{title:'保留本机进度',run:()=>{
        finish();void syncCloudInBackground({resolveHeads:heads});
      }}];
      branches.forEach((b,i)=>actions.push({title:'继续云进度 '+(i+1)+' · '+b.cleared+' 据点',run:async()=>{
        finish();
        fieldCard('改用这份云进度？','原本机进度先保留在本机恢复记录中，不会被删除。','确认',async()=>{
          const status=await cloudSync.chooseCloudRevision(b.rev,heads,p=>chooseCloudProgress(p,local));
          if(status!=='restored'){fieldCard('进度未切换','可能还有进行中的守夜，或记录已变动。未替换进度。','知道了');return;}
          await syncCloudInBackground({resolveHeads:heads});
          location.reload();
        },'返回');
      }}));
      panels.show({key:'field',title:'选择继续的进度',body:'本机已过 '+(local?.cleared??0)+' 个据点。没有自动替换任何进度。',actions});
    });
  } else fieldCard('云存档',cloudStatus+'。不影响本机存档。','知道了');
});
function toggleSoundSetting() {
  sound.muted = !sound.muted;
  syncSettingsPanel();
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
document.getElementById('settings-music-row').addEventListener('click',()=>{
  sound.musicOff=!sound.musicOff;
  if(sound.musicOff) sound.score.stop(); else sound.unlock();
  syncSettingsPanel();
  saveUserSettings();
});
window.addEventListener('pointerdown',()=>sound.unlock(),true);
document.getElementById('settings-sound-row').addEventListener('click', toggleSoundSetting);
document.getElementById('settings-haptic-row').addEventListener('click', toggleHapticSetting);
document.getElementById('settings-diagnostics-row').addEventListener('click',()=>{
  setDiagnosticsEnabled(!diagnosticsEnabled()); syncSettingsPanel();
});
elDiagView.addEventListener('click',()=>showDiagnosticLog(diagnosticsEnabled()));
document.getElementById('settings-diagnostics-back').addEventListener('click',()=>showDiagnosticLog(false));

if (devSaveCase) installDevSaveBar();
if (globalThis.__EMBER_DEV__ !== false && !devSaveCase) {
  let realProfileBackup = null;
  function resetDevScene(){
    closeSettings();
    closeRankModal();
    for(const id of ['share-modal','follow-modal','bonus-ten-modal']) document.getElementById(id)?.classList.add('hidden');
    panel?.hide();
    table?.hide();
    panels.show(null);
    clearEntities();
    panels.effects.clear();
    resetAimGesture();
    setKeepScreenOn(false);
    freshBeacon=false;freshIslandTier=0;
    daily=false;
    endlessMod=null;
    gameState='gameover';
    document.body.classList.remove('view-map','subpage-open');
  }
  devController = setupDevTools({
    outposts: OUTPOSTS,
    challengeModifiers: CHALLENGE_MODIFIERS,
    challengeCount: CHALLENGE_STAGE_COUNT,
    getProfile: () => profile,
    onEnterSandbox: () => {
      if (!realProfileBackup && profile) {
        realProfileBackup = JSON.parse(JSON.stringify(profile));
      }
      setDevSandbox(true);
      setDevAchievements(Object.keys(getProfileSnapshot().unlocked));
    },
    onApplyPreset: (kind) => {
      if (!profile) return;
      const next = makeDevPreset(kind==='fresh'?'fresh':'max');
      if(kind==='max'){
        next.challengeClearedTier=3;next.selectedChallengeTier=3;
        next.upgradeGuideDone=true;next.magnetHintDone=true;next.supplyLessonDone=true;
      }
      if(kind.startsWith('tier')||kind.startsWith('reveal')||kind==='before-island'){
        next.guide='';next.guideQueue=[];next.upgradeGuideDone=true;next.magnetHintDone=true;
      }
      if(kind==='before-island')next.cleared=4;
      if(['beacon-first','equipment-guide','collector-return','interest-two','final-reward','armory-audit'].includes(kind)){
        next.guide='';next.guideQueue=[];next.magnetHintDone=true;next.upgradeGuideDone=kind!=='equipment-guide';
        if(kind==='beacon-first'){
          Object.assign(next,makeDevPreset('fresh'));
        }else if(kind==='equipment-guide'){
          next.cleared=6;next.itemTraining={};next.supplyLessonDone=true;
        }else if(kind==='interest-two'){
          next.cleared=3;next.weapon='spear';next.tool='hook';next.party=[];next.frontPlan='';next.blueprints=[];
        }else{
          next.cleared=kind==='collector-return'?7:9;
          next.finalBlueprintV1=false;next.supplyOwned=[];next.armory=['arbalest'];
          next.party=kind==='collector-return'?['torch_thrower','frost_hunter','arbalest']:['torch_thrower','frost_hunter','arbalest','collector'];
          next.frontPlan='knockback';next.blueprints=['spike_barricade',...(kind!=='collector-return'?['frost_pool']:[])];
          next.stars=next.stars.map((stars,i)=>i<next.cleared?stars:0);
          if(kind==='armory-audit'){next.gold=40;next.tickets=15;next.supplyLessonDone=true;}
        }
      }
      if(kind==='first-branch'){next.cleared=4;next.guide='';next.guideQueue=[];next.upgradeGuideDone=true;next.magnetHintDone=true;}
      if(kind.startsWith('reveal')){
        next.challengeClearedTier=Number(kind.slice(-1))-1;next.selectedChallengeTier=next.challengeClearedTier+1;
        next.bestEndlessNight=0;next.lastEndlessBonusDay='';
      }
      if(kind.startsWith('tier')){
        next.challengeClearedTier=Number(kind.slice(-1));
        next.selectedChallengeTier=Math.min(3,next.challengeClearedTier+1);
        next.bestEndlessNight=0;next.lastEndlessBonusDay='';
      }
      if(kind.startsWith('torch')){
        next.cleared=kind==='torch5'?4:kind==='torch9'?8:1;next.itemTraining={};next.armory=[];next.supplyOwned=[];
        next.weapon='spear';next.tool='hook';next.party=['torch_thrower'];next.frontPlan='torch_thrower';next.blueprints=[];
      }
      if(kind==='training'){next.magnetHintDone=false;next.upgradeGuideDone=false;next.cleared=5;next.tool='hook';next.guide='';}
      if(kind==='wallet'){next.tickets=99;next.lastDraw=beijingDay();next.supplyOwned=[];next.guide='';}
      if(kind==='soft-pity'||kind==='hard-pity'){
        next.cleared=6;next.tickets=18;next.lastDraw='';next.lastNoteGiftDay='';next.supplyOwned=[];
        next.recruitPity=kind==='soft-pity'?40:49;next.guide='';next.guideQueue=[];next.supplyLessonDone=true;
      }
      if(kind==='slot-layout'){
        next.gold=9999;next.guide='';next.guideQueue=[];next.upgradeGuideDone=true;next.magnetHintDone=true;next.supplyLessonDone=true;
        next.party=['torch_thrower','frost_hunter','arbalest'];
        next.frontPlan='knockback';next.blueprints=['spike_barricade','frost_pool'];
      }
      Object.assign(profile, next);
      nextFocus = Math.min(9, profile.cleared);
      if (table && table.active) {
        table.show(nextFocus, profile.cleared, nextFocus, profile.stars, islandProgress());
      }
      if (panel) panel.render();
    },
    onExitSandbox: () => {
      if(isolatedDevBoot){location.reload();return;}
      resetDevScene();
      setDevAchievements(null);
      if (realProfileBackup && profile) {
        Object.assign(profile, realProfileBackup);
        realProfileBackup = null;
      }
      setDevSandbox(false);
      nextFocus = Math.min(9, profile.cleared);
      openMap();
    },
    onJumpStage: ({ daily: isDaily, postIndex, waveIdx, modId, extraEmbers = 0, preBuy = [] }) => {
      resetDevScene();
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
      openBattleTerrain();
      startRun(waveIdx);
      if (extraEmbers > 0) {
        embers += extraEmbers;
        embersEarned += extraEmbers;
        nightInterestPrincipal = embers;
      }
      if (Array.isArray(preBuy)) {
        for (const cardId of preBuy) applyUpgradeCard(cardId, true);
      }
      updateHud();
    },
    onJumpResult: (postIndex) => {
      resetDevScene();
      daily = false;
      const idx = Math.max(0, Math.min(OUTPOSTS.length - 1, Number(postIndex) || 0));
      activePost = OUTPOSTS[idx];
      endlessMod = null;
      WAVES = activePost.nights;
      openBattleTerrain();
      document.body.classList.remove('view-map');
      profile.cleared = idx;
      if (idx === 6) profile.armory = [];
      startRun(WAVES.length - 1);
      kills = 18 + idx * 4;
      headshots = 6 + idx;
      damageBySource = { spear: 32 + idx * 6 };
      if (profile.party[0]) damageBySource[profile.party[0]] = 18 + idx * 4;
      if (profile.party[1]) damageBySource[profile.party[1]] = 12 + idx * 3;
      endRun(true);
    },
    onBackToMap: () => {
      resetDevScene();
      nextFocus=Math.min(OUTPOSTS.length-1,profile.cleared);
      openMap();
    },
    onUiPreview: (kind) => {
      resetDevScene();
      nextFocus=Math.min(OUTPOSTS.length-1,profile.cleared);
      if(kind==='save-probe'||kind==='save-empty'){startDevSaveCase(kind);return;}
      if(kind==='soft-pity'||kind==='hard-pity'){openMap('supply','all','recruit');return;}
      if(kind.startsWith('ally-')){
        const economy=kind==='ally-economy',few=kind==='ally-few';
        profile.weapon='spear';profile.party=[];profile.frontPlan='';profile.blueprints=[];profile.itemTraining={};
        activePost=OUTPOSTS[5];WAVES=activePost.nights;openBattleTerrain();
        startRun(economy?0:WAVES.length-1);waveSpawnCursor=WAVES[waveIndex].spawns.length;
        const lineup=economy?['collector','drummer','crow_scout','torch_thrower']:['torch_thrower','frost_hunter','arbalest','crow_scout'];
        lineup.forEach(id=>applyUpgradeCard(id,true));
        profile.party=lineup;
        if(economy){
          // Collector is camp income, not an attack. This goes through the actual camp accounting.
          runEvolutions.drummer='volley';
          loot.spawnCrystal(-1,-6,3,{life:30});loot.spawnCrystal(.8,-6.4,3,{life:30});
        }
        const types=few?['armor','howler']:['straight','strafe','armor','howler','elite','alpha','straight','breaker','strafe','boss','straight','elite'];
        types.forEach((type,i)=>{
          const x=(i%4-1.5)*(few?1.18:1.35);
          const w=spawnWolf({type,x,fixedX:x,startZ:-8.8-Math.floor(i/4)*1.6,speed:.55,crosses:0});
          w.hp=w.maxHp=Math.max(w.hp,18);
          if(type==='howler'&&!few){w.state='howl';w.actionTime=9;w.specialUsed=true;}
        });
        torchCooldown=frostCooldown=bowTime=crowTime=peckTime=drumTime=0;
        const controls=document.createElement('div');
        document.getElementById('dev-hit-controls')?.remove();
        controls.id='dev-hit-controls';
        controls.style.cssText='position:fixed;top:calc(62px + env(safe-area-inset-top));left:12%;right:12%;z-index:945;display:flex;gap:6px;justify-content:center;padding:5px;background:#23333bee;border-radius:9px';
        const add=(title,fn)=>{const b=document.createElement('button');b.textContent=title;b.onclick=fn;controls.appendChild(b);};
        add('同伴同时发动',()=>{torchCooldown=frostCooldown=bowTime=crowTime=peckTime=drumTime=0;sound.unlock();});
        if(economy)add('结束本夜看采集员',()=>{
          if(gameState!=='playing')return;
          for(const w of activeWolves){w.stopHowl?.();removeAndDispose(w.visual.root);}
          activeWolves.length=0;controls.remove();
          openShop();
        });
        document.body.appendChild(controls);
        const watch=()=>{if(!isDevSandbox()||gameState!=='playing'||!controls.isConnected){controls.remove();return;}requestAnimationFrame(watch);};
        requestAnimationFrame(watch);
        return;
      }
      if(kind==='finish-night'||kind==='finish-final'||kind==='finish-face'){
        profile.cleared=5;profile.weapon='spear';profile.party=[];profile.frontPlan='';profile.blueprints=[];profile.itemTraining={};
        activePost=OUTPOSTS[5];WAVES=activePost.nights;openBattleTerrain();
        startRun(kind==='finish-night'?0:WAVES.length-1);waveSpawnCursor=WAVES[waveIndex].spawns.length;
        const w=spawnWolf({type:'straight',x:0,fixedX:0,startZ:kind==='finish-face'?-4.5:-8.2,speed:kind==='finish-face'?5:.06});
        if(kind!=='finish-face'){
          const button=document.createElement('button');
          button.id='dev-finish-shot';button.textContent='实射·最后一只';
          button.style.cssText='position:fixed;top:calc(64px + env(safe-area-inset-top));left:34%;z-index:945;padding:9px';
          button.onclick=()=>{
            if(!isDevSandbox()||gameState!=='playing'||!activeWolves.includes(w)){button.remove();return;}
            const head=new THREE.Vector3(),body=new THREE.Vector3();
            w.visual.root.updateWorldMatrix(true,true);w.visual.getHitCenters(head,body);
            const launch=body.clone().add(new THREE.Vector3(.12,.02,2.6));
            const velocity=body.clone().sub(launch).normalize().multiplyScalar(28);velocity.y+=.44;
            sound.unlock();sound.playThrow(false);spawnSingleSpear(launch,velocity,false,{hold:0,pushed:new Set()});
            button.remove();
          };
          document.getElementById(button.id)?.remove();document.body.appendChild(button);
          const watch=()=>{if(!isDevSandbox()||!activeWolves.includes(w)||!button.isConnected){button.remove();return;}requestAnimationFrame(watch);};
          requestAnimationFrame(watch);
        }else panels.effects.toast('不要出手，最后一只扑脸不触发击杀特效');
        return;
      }
      if(kind.startsWith('hit-')){
        profile.weapon='spear';profile.party=[];profile.frontPlan='';profile.blueprints=[];profile.itemTraining={};
        activePost=OUTPOSTS[5];WAVES=activePost.nights;openBattleTerrain();startRun(WAVES.length-1);
        waveSpawnCursor=WAVES[waveIndex].spawns.length;
        const pairs={'hit-few':['straight','strafe'],'hit-armor':['armor','elite'],
          'hit-flank':['armor','armor'],'hit-special':['breaker','howler'],'hit-boss':['alpha','boss']};
        const types=pairs[kind]||['howler','armor','strafe','elite','straight','breaker','strafe','straight','strafe','straight','elite','straight'];
        const dense=kind==='hit-pack';
        const flank=kind==='hit-flank', targets=[];
        types.forEach((type,i)=>{
          const x=dense?(i%4-1.5)*1.8:(i===0?-1.37:1.37), z=dense?-9-Math.floor(i/4)*1.7:-7.7;
          const w=spawnWolf({type,x,fixedX:x,startZ:flank&&i===1?-9.4:z,hp:14,speed:flank&&i===1?1.3:dense?.7:.42,crosses:flank&&i===1?1:type==='armor'?0:undefined});
          targets.push(w);
          if(flank&&i===1)w.crossPlan=[-8.8,-7.1];
          // Dev-only durable targets so the first throw can visibly wound even the 1 HP species.
          w.hp=w.maxHp=Math.max(w.hp,8);
          if(type==='howler'&&dense){w.state='howl';w.actionTime=10;w.specialUsed=true;}
        });
        document.getElementById('dev-hit-controls')?.remove();
        const controls=document.createElement('div');
        controls.id='dev-hit-controls';
        controls.style.cssText='position:fixed;top:calc(60px + env(safe-area-inset-top));left:12%;right:12%;z-index:945;display:flex;gap:8px;justify-content:center;padding:5px;background:#23333bd9;border-radius:8px';
        const names={straight:'普通狼',strafe:'快狼',armor:'披甲兽',elite:'红眼狼',breaker:'啃障狼',howler:'蓝鬃狼',alpha:'暗影精英',boss:'狼王'};
        for(let i=0;i<2;i++){
          const button=document.createElement('button');
          button.type='button';button.dataset.testShot=String(i);
          button.textContent=flank?(i===0?'实射·正面':'等待横穿…'):dense?(i===0?'实射·打断蓝鬃狼':'实射·普通命中'):'实射·'+names[types[i]];
          button.onclick=()=>{
            if(!isDevSandbox()||gameState!=='playing')return;
            const type=dense?(i===0?'howler':'straight'):types[i];
            const w=flank?targets[i]:activeWolves.find(w=>w.type===type);
            if(!w||!activeWolves.includes(w)||(flank&&i===1&&w.state!=='exposed'))return;
            const head=new THREE.Vector3(),body=new THREE.Vector3();
            w.visual.root.updateWorldMatrix(true,true);w.visual.getHitCenters(head,body);
            const launch=body.clone().add(new THREE.Vector3((w.x<0?-1:1)*.24,.035,2.5));
            const velocity=body.clone().sub(launch).normalize().multiplyScalar(29);velocity.y+=.4;
            sound.unlock();sound.playThrow(dense&&i===0);
            spawnSingleSpear(launch,velocity,dense&&i===0,{hold:0,pushed:new Set()});
          };
          controls.appendChild(button);
        }
        document.body.appendChild(controls);
        const watch=()=>{
          if(!isDevSandbox()||gameState!=='playing'||activePost.id!==6||!controls.isConnected){controls.remove();return;}
          if(flank){
            const side=controls.children[1], ready=activeWolves.includes(targets[1])&&targets[1].state==='exposed';
            side.disabled=!ready; side.textContent=ready?'实射·侧腹':'等待横穿…';
          }
          requestAnimationFrame(watch);
        };
        requestAnimationFrame(watch);
        panels.effects.toast(flank?'左边打正面，右边横穿亮出侧腹时再投矛':dense?'试按「实射·打断蓝鬃狼」，看关键提示':'自己投矛或点上面的实射按钮，对比两种狼');
        return;
      }
      if(kind==='slot-layout'){openMap('pack');return;}
      if(kind==='finisher'||kind==='finisher-boss'){
        const boss=kind==='finisher-boss';
        profile.cleared=boss?9:0;profile.weapon='spear';profile.frontPlan='';profile.party=[];profile.itemTraining={};
        activePost=OUTPOSTS[boss?9:0];WAVES=activePost.nights;openBattleTerrain();startRun(WAVES.length-1);
        // An actual live spear hit through the battle loop, not an animation replay.
        waveSpawnCursor=WAVES[waveIndex].spawns.length;
        const wolf=spawnWolf({type:boss?'boss':'straight',x:boss?.9:-.54,startZ:boss?-8.9:-7.6,speed:0,hp:1});
        const head=new THREE.Vector3(),body=new THREE.Vector3();
        wolf.visual.root.updateWorldMatrix(true,true);wolf.visual.getHitCenters(head,body);
        const launch=body.clone().add(new THREE.Vector3(boss?-1.2:1.3,.12,3.45));
        const velocity=body.clone().sub(launch).normalize().multiplyScalar(29);velocity.y+=.7;
        spawnSingleSpear(launch,velocity,true,{hold:0,pushed:new Set()});
        return;
      }
      if(kind==='fresh'){activePost=OUTPOSTS[0];WAVES=activePost.nights;openBattleTerrain();startRun(0);return;}
      if(kind==='before-island'||kind==='equipment-guide'||kind==='max'){openMap('map');return;}
      if(kind==='interest-two'){
        daily=false;activePost=OUTPOSTS[3];endlessMod=null;WAVES=activePost.nights;
        openBattleTerrain();startRun(0);
        embers=10;embersEarned=10;nightInterestPrincipal=10;
        loot.spawnCrystal(0,-3,12,{life:60,beam:true,scale:1.35});
        updateHud();return;
      }
      if(kind.startsWith('reveal')){
        const tier=Number(kind.slice(-1));
        daily=true;activePost=OUTPOSTS[2];
        endlessMod=CHALLENGE_MODIFIERS.find(m=>m.tier===tier);
        WAVES=createChallengeStages(endlessMod);openBattleTerrain();startRun(WAVES.length-1);
        // Go through the real challenge settlement in the sandbox before returning to the map.
        endRun(true);return;
      }
      if(kind==='armory-audit'){openMap('supply','all','armory');return;}
      if(kind==='wallet'){openMap('supply','all','recruit');return;}
      if(kind==='island'){nextFocus=OUTPOSTS.length;openMap('map');return;}
      if (['map','pack','supply'].includes(kind)) {
        openMap(kind);
        return;
      }
      daily = false;
      activePost = OUTPOSTS[kind === 'choice' ? 6 : 0];
      endlessMod = null;
      WAVES = activePost.nights;
      openBattleTerrain();
      document.body.classList.remove('view-map');
      if (kind === 'reward' || kind === 'choice') {
        profile.cleared = kind === 'choice' ? 6 : 0;
        profile.armory = [];
        startRun(WAVES.length-1);
        kills = 24;
        endRun(true);
      } else {
        startRun(0);
        if (kind === 'camp') {
          nightInterestPrincipal = 10;
          nightPickedCrystals = 12;
          embers = nightInterestPrincipal + nightPickedCrystals;
          openShop();
        }
      }
    },
    onAddTickets: (amount) => { if (isDevSandbox()) { profile.tickets+=amount; panel?.render(); panels.effects.toast('沙盒招募券 +'+amount); } },
    onAddEmbers: (amount) => {
      embers += amount;
      embersEarned += amount;
      updateHud();
      if (gameState === 'shop') renderShop();
    },
    onClearWave: () => {
      if (gameState !== 'playing') return;
      tutorialStage = 0;
      hookTutorialLeft = 0;
      hookTutorialDone = true;
      hookTutorialCleared = true;
      piercingLesson = null;
      hideTutorialTip();
      for (const w of activeWolves) {
        w.stopHowl?.();
        removeAndDispose(w.visual.root);
      }
      activeWolves.length = 0;
      const night = WAVES[waveIndex];
      if (night) waveSpawnCursor = night.spawns.length;
      if (waveIndex + 1 >= WAVES.length) {
        endRun(true);
      } else {
        waveClearDelay = 0.05;
        updateHud();
      }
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
  if (!elRankModal.classList.contains('hidden') || !elSettingsModal.classList.contains('hidden')) return;
  if (['reward','unlock-showcase'].includes(panels.key) && ['Space', 'KeyR'].includes(e.code)) {
    e.preventDefault();
    if (!e.repeat) panels.retry();
    return;
  }
  if ((e.code === 'Space' || e.code === 'KeyR') && (gameState === 'gameover' || gameState === 'victory' || gameState === 'title')) {
    e.preventDefault();
    openMap();
  }
});


window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(computeSafePixelRatio());
  renderer.setSize(window.innerWidth, window.innerHeight, !window.emberHost);
  applySafeAreaLayout();
});

// ==========================================
// 11. 主循环（含前后台暂停、上下文丢失处理与自动降档）
// ==========================================
let prevTime = performance.now(), rafId=null, slowFrames=0;
const devDiagnostics=globalThis.__EMBER_DEV__===true;
let contextLost=false, frameFaults=0, recoveryActive=false, frameHalted=false, recoveredAt=-Infinity;
let runtimeBanner=null, lastReportKey='';

function stopLoop() {
  if(rafId!==null){cancelAnimationFrame(rafId);rafId=null;}
}
function canAnimate() {
  return !document.hidden && !contextLost && !recoveryActive && !frameHalted;
}
function startLoop() {
  if(!canAnimate() || rafId!==null) return;
  prevTime=performance.now();
  rafId=requestAnimationFrame(animate);
}
function reportRuntimeError(error, phase='运行') {
  const detail=String(error?.message || error || '未知异常');
  const key=phase+':'+detail;
  if(key!==lastReportKey){
    lastReportKey=key;
    noteDiagnostic('运行',['脚本','异步操作','恢复画面'].includes(phase)?phase:'画面帧');
    console.error(phase,error);
  }
  if(globalThis.__EMBER_DEV__!==true || runtimeBanner) return;
  if(window.emberHost){
    runtimeBanner=window.emberHost;
    try {window.emberHost.report('画面遇到异常（'+detail.slice(0,98)+'）');} catch {}
    return;
  }
  const banner=document.createElement('div'), msg=document.createElement('span'), back=document.createElement('button');
  banner.id='error-banner';
  banner.setAttribute('role','alert');
  msg.textContent='画面遇到异常（'+detail.slice(0,98)+'）';
  back.type='button';back.textContent='返回沙盘';
  back.onclick=()=>{banner.remove();runtimeBanner=null;recoverFromFrame(true);};
  banner.appendChild(msg);banner.appendChild(back);document.body.appendChild(banner);
  runtimeBanner=banner;
}
async function recoverFromFrame(returnToMap=false) {
  if(recoveryActive) return;
  recoveryActive=true;stopLoop();
  const checkpoint=!returnToMap && (gameState==='playing'||gameState==='shop') ? loadRunCheckpoint() : null;
  const matching=checkpoint && checkpoint.postId===activePost.id &&
    Boolean(checkpoint.daily)===daily && checkpoint.waveIndex>=0 && checkpoint.waveIndex<WAVES.length-1;
  try {
    await ready;
    resetAimGesture();
    setKeepScreenOn(false);
    panels.show(null);
    table?.hide?.();
    // Do not settle another run, erase a checkpoint, or overwrite earned rewards during recovery.
    if(matching) resumeFromCheckpoint(checkpoint);
    else {
      clearEntities();
      gameState='gameover';
      if(!returnToMap && !profile.cleared){
        daily=false;endlessMod=null;activePost=OUTPOSTS[0];WAVES=activePost.nights;
        openBattleTerrain();document.body.classList.remove('view-map');startRun(0);
      } else await openMap('map');
    }
    frameFaults=0;frameHalted=false;
  } catch(error) {
    frameHalted=true;
    reportRuntimeError(error,'恢复画面');
  } finally {
    recoveryActive=false;startLoop();
  }
}

if(globalThis.__EMBER_TAPTAP__===true){
  const host=globalThis.tap;
  try {host?.onShow?.(()=>noteDiagnostic('页面','TapTap 报告回到前台'));} catch {}
}
document.addEventListener('visibilitychange', () => {
  if(globalThis.__EMBER_TAPTAP__===true)noteDiagnostic('页面',document.hidden?'网页切到后台':'网页回到前台');
  if(document.hidden){sound.score.stop();resetAimGesture();stopLoop();}
  else {if(sound.ctx) sound.unlock();startLoop();}
});
renderer.domElement.addEventListener('webglcontextlost', e=>{
  e.preventDefault();
  noteDiagnostic('运行','图形上下文丢失');
  contextLost=true;sound.score.stop();resetAimGesture();stopLoop();
});
renderer.domElement.addEventListener('webglcontextrestored', ()=>{
  contextLost=false;frameFaults=0;frameHalted=false;startLoop();
});
window.addEventListener('error',e=>reportRuntimeError(e.error||e.message,'脚本'));
window.addEventListener('unhandledrejection',e=>reportRuntimeError(e.reason,'异步操作'));

function animate(now) {
  if(gameState!=='playing')hitMark.style.display='none';
  rafId=null;
  if(!canAnimate()) return;
  try {
    animateFrame(now);
    if (composite) {
      if ((gameState === 'reading' || gameState === 'victory' || gameState === 'gameover') && !panels.showcaseRect)
        renderer.render(scene,camera);
      composite();
    }
    frameFaults=0;
  } catch(error) {
    reportRuntimeError(error,'渲染帧');
    if(++frameFaults>=3){
      if(!devDiagnostics && now-recoveredAt>=5000){recoveredAt=now;recoverFromFrame();}
      else frameHalted=true;
    }
  }
  if(canAnimate()) rafId=requestAnimationFrame(animate);
}

function animateFrame(now) {
  panels.showHud(gameState === 'playing');
  const rawDt = Math.min(0.05, (now - prevTime) / 1000);
  prevTime = now;
  const elapsed = now * 0.001;
  motionClock=elapsed;
  if (gameState==='playing') readEncounter();
  const motif=table?.active?'map':gameState==='shop'||gameState==='upgrade'?'camp':
    (gameState==='victory'||gameState==='gameover')?resultMusic:
    gameState==='playing'?(WAVES[waveIndex]?.kind==='boss'?'boss':'battle'):null;
  if(settingsLoaded && !sound.scoreFailed){
    try {
      sound.score.update(sound.ctx,sound.musicOff?null:motif,activeWolves.length>=4||waveIndex===WAVES.length-1);
    } catch(err) {
      sound.scoreFailed=true;
      sound.score.stop();
      console.warn('背景音乐暂不可用',err);
    }
  }
  if (gameState==='reading') return;
  updateEnemyIntel();
  if(table?.active) { table.render(rawDt,now); return; }
  if (gameState==='victory' || gameState==='gameover') {
    const viewport=panels.showcaseRect;
    if(unlockPreview && viewport){
      try {
        unlockPreview.update(rawDt);
        unlockPreview.render(renderer,viewport);
      } catch(error) {
        console.warn('军备动画已降级为静态卡片',error);
        const fallback=showcaseFallback;
        clearUnlockPreview();
        fallback?.();
      }
    } else if(redrawResultScene){
      redrawResultScene=false;
      if(!composite) renderer.render(scene,camera);
    }
    return;
  }

  // 连续掉帧时自动降档（关闭阴影 + 限制像素预算），保障移动端流畅交互
  if (qualityTier === 'default' && rawDt > 0.042) {
    slowFrames++;
    if (slowFrames >= 30) {
      qualityTier = 'low';
      renderer.shadowMap.enabled = false;
      renderer.setPixelRatio(computeSafePixelRatio());
      renderer.setSize(window.innerWidth, window.innerHeight, !window.emberHost);
    }
  } else if (slowFrames > 0) {
    slowFrames = Math.max(0, slowFrames - 1);
  }

  // 顿帧与末夜终结慢动作子弹时间
  let dt = rawDt;
  if (hitstopTimer > 0) {
    hitstopTimer -= rawDt;
    dt = rawDt * 0.08;
  } else if (finaleSlowTimer > 0) {
    finaleSlowTimer = Math.max(0, finaleSlowTimer - rawDt);
    dt = rawDt * 0.14;
  }

  moveBuildTime(dt);
  updateEvolutionEnvironment(elapsed,gameState==='playing');
  updateEnvironment(dt, elapsed);

  // 受伤红闪衰减
  if (damageFlash > 0) {
    damageFlash = Math.max(0, damageFlash - rawDt * 1.8);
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
    const spearLv = permanentLevel('spear');
    const regenTime = QUIVER_REGEN_TIME / (trainingTempoMul(spearLv) + 0.15 * (ownedUpgrades.spear_pouch || 0) + (spearLv >= 10 ? .10 : 0));
    quiverRegen += dt;
    if (quiverRegen >= regenTime) {
      quiverRegen = 0;
      // 空手时补到的矛也走一遍取矛动作
      if (quiver === 0) reloadTimer = Math.max(reloadTimer, runMods.throwCooldown);
      quiver++;
      updateHud();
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
    const spearLv = permanentLevel('spear');
    const chargeSpeed = trainingTempoMul(spearLv) + (spearLv >= 10 ? 0.10 : 0);
    const autoFull = terminal('spear') && buildWave.spearShots > 0 && buildWave.spearShots % 3 === 0 ? 1 : 0;
    chargeVal = buildWave.sniper>0 ? 1 : Math.min(1,Math.max(autoFull,chargeVal)+rawDt*chargeSpeed/runMods.chargeDuration);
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

  if(finaleSlowTimer>0 && finaleLens && gameState==='playing'){
    const observe=globalThis.__EMBER_DEV__===true&&isDevSandbox()&&Array.isArray(window.__emberDevFinisherFrames)
      ? frame=>window.__emberDevFinisherFrames.push(frame):null;
    frameFinisher(camera,finaleLens,1-finaleSlowTimer/finaleLens.duration,observe);
  }

  // 第一人称右手标枪姿态（竖屏略微内收，确保手机上清晰可见矛尖与弧形光锥起点）
  // 冷却期间播放右手向肩后取矛再举起的动作；箭袋空时手中无矛
  const visibleHeld = gameState === 'playing' && quiver > 0 && !(finaleLens&&finaleSlowTimer>.12);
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
  instantPulse.update(visibleHeld && buildWave.sniper>0,elapsed);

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

  const magnetLesson=gameState==='playing' && profile.tool==='magnet' && !profile.magnetTried &&
    magnetPrompt<4 && loot.magnetTarget();
  if(magnetLesson) magnetPrompt+=dt;
  const tutCrystal = gameState === 'playing' ? loot.tutorialCrystal() || magnetLesson : null;
  let crystal = null;
  if (tutCrystal) {
    tmpMark.copy(tutCrystal.mesh.position).project(camera);
    if (tmpMark.z < 1) crystal = {
      magnet:!!magnetLesson,
      x: (tmpMark.x * .5 + .5) * window.innerWidth,
      y: (.5 - tmpMark.y * .5) * window.innerHeight,
    };
  }

  // 更新 3D 肉鸽实体（烈焰门、尖刺拒马、霜晶猎手）
  if (flameGate) flameGate.update(elapsed);
  if (spikeBarricade) spikeBarricade.update(dt);
  if(raising && gameState==='playing'){
    raising.scale.y=Math.min(1,raising.scale.y+dt*1.9);
    if(raising.scale.y===1){
      spawnBurst(raising.position.clone().add(new THREE.Vector3(0,.6,0)),0xffc668,18);
      raising=null;
    }
  }
  if (frostHunter) {
    frostHunter.update(dt, elapsed);
    if (gameState === 'playing' && activeWolves.length > 0) {
      frostCooldown -= dt;
      if (frostCooldown <= 0) {
        const targetWolf=frostTarget();
        if (targetWolf) {
          fireFrostBolt(targetWolf);
          frostCooldown = 2 / allyTempo('frost_hunter');
        }
      }
    }
  }
  if (snareTraps) {
    const snareLv = permanentLevel('snare_traps');
    snareTraps.update(dt, 1 + snareLv * 0.02 + (snareLv >= 20 ? 0.25 : 0));
  }
  if(gameState==='playing') {
    runBattleSec += dt;
    drumBuff=Math.max(0,drumBuff-dt);
    buildWave.barPushCd = Math.max(0, (buildWave.barPushCd || 0) - dt);
    buildWave.iceSlipCd = Math.max(0, (buildWave.iceSlipCd || 0) - dt);
    for(const ally of supports.values()) ally.update(dt,elapsed);
    if(supports.has('drummer') && activeWolves.length && (drumTime-=dt)<=0) {
      const drummer=supports.get('drummer'); drummer.triggerThrow();
      spawnBurst(drummer.root.position,0xf8b85a,14);
      const drumLv = permanentLevel('drummer');
      drumBuff=BUILD.drummer.rallyDuration + drumLv * 0.06 + (mastery('drummer')?.45:0) + (drumLv>=10?.35:0);
      if(terminal('drummer')) {
        for(const wolf of activeWolves) if(!wolf.isElite && wolf.z>-23) pushWolf(wolf,1.15,.36);
      }
      drumTime=BUILD.drummer.rallyInterval-training('drummer')*BUILD.drummer.tempoPerLevel;
      if (evolution('drummer','volley')) {
        supportingVolley(true);
        showPopup(drummer.root.position,'齐鸣号令','headshot');
      }
    }
    const rallyMul = allyTempo('crow_scout');
    if(supports.has('arbalest') && activeWolves.length && (bowTime-=dt)<=0) {
      const target=activeWolves.find(w=>w.type==='armor'||w.type==='boss') || activeWolves.reduce((a,b)=>a.z>b.z?a:b);
      fireFrostBolt(target,supports.get('arbalest'),'arbalest'); bowTime=2/(allyTempo('arbalest')*(1+training('arbalest')*BUILD.arbalest.tempoPerLevel));
    }
    const crow=supports.get('crow_scout');
    if(crow){
      crowTime-=dt;
      peckTime-=dt;
      if(!crow.flying && crowTime<=0 && !magnetLesson){
        const crowLv = permanentLevel('crow_scout');
        const limit=3+training('crow_scout')+Number(mastery('crow_scout'))+Number(crowLv>=10);
        const gems=loot.gatherForCrow(queuedCrystal||pressedCrystal,limit);
        if(gems.length){
          crow.fly(gems.map(item=>item.pos),index=>{
            const {pos,value}=gems[index];
            if(!loot.collectForCrow(gems[index])) return;
            const gained = value + BUILD.crow_scout.bonusCrystal + (crowLv >= 20 ? 1 : 0);
            embers+=gained; embersEarned+=gained; nightPickedCrystals+=gained;
            feathers+=1;
            if (crowLv >= 20 && feathers >= 3) {
              feathers -= 3;
              const target = volleyTarget();
              if (target) burstBuildDamage(target.visual.root.position.clone(), 2.6, 2.2, 'crow_scout', 0xffdf79, false);
            }
            if(evolution('crow_scout','chorus') && ++buildWave.ravenPickups>=BUILD.crow_scout.cadence) {
              buildWave.ravenPickups=0;
              buildWave.ravenBuff=BUILD.crow_scout.resonanceTime;
              showPopup(crow.root.position,'鸦羽共鸣','headshot');
            }
            spawnBurst(pos,0x7ff5e0,8);
            showPopup(pos,`拾晶鸦 +${gained}`,'headshot');
            sound.playUpgradePick();
            updateHud();
          });
          const crowSpeedMul = 1 + crowLv * 0.022;
          crowTime=(crowLv>=10?0.6:0.85)/crowSpeedMul;
        } else crowTime=.12;
      }
      if(peckTime<=0 && activeWolves.length && crowAttack(volleyTarget())) peckTime=2.1/rallyMul;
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
          torchCooldown = 3/((1+BUILD.torch_thrower.tempoPerLevel*training('torch_thrower')) * allyTempo('torch_thrower'));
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
      // 非教学夜清场后自动提前推进时间轴（最多留 0.6s 喘息），避免干等空雪地
      if (waveSpawnCursor < curWave.spawns.length && activeWolves.length === 0 && !tutorialStage) {
        const next = curWave.spawns[waveSpawnCursor];
        if (typeof next.needKills !== 'number' && !next.needHook && !next.needClear && next.delay - waveTimer > 0.6) {
          waveTimer = next.delay - 0.6;
        }
      }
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
        if (loot.count()>0 || supports.get('crow_scout')?.flying) {
          lootSettledDelay=0;
          if (waveClearDelay===0) loot.protectLoose();
          waveClearDelay+=dt;
          if (!autoCollectTriggered && waveClearDelay>=2) {
            autoCollectTriggered=true;
            loot.startAutoCollect();
          }
        } else {
          lootSettledDelay+=dt;
          if (lootSettledDelay>=.72) {
            if (!daily) recordWaveCleared(progressNight(waveIndex + 1));
            submitWaveRanks(waveIndex + 1, daily);
            if (daily && waveIndex + 1 === 5) unlockAchievement('endless_5');
            if (waveIndex >= WAVES.length - 1) {
              endRun(true);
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

  for (let i = activeWolves.length - 1; i >= 0; i--) {
    const w = activeWolves[i];

    if (w.flashTimer > 0) {
      w.flashTimer = Math.max(0, w.flashTimer - dt * 4.5);
      w.visual.setFlash(w.flashTimer);
    }

    const root=w.visual.root;
    if(w.jolt>0){
      w.jolt=Math.max(0,w.jolt-dt);
      const time=1-w.jolt/(w.joltLength||.34);
      const bend=time<.18?time/.18:Math.pow((1-time)/.82,1.65);
      w.visual.hitPose?.(bend,w.joltDir||1,w.joltArmor,w.type);

    }
    const brittle=evolution('frost_hunter','brittle') && isSlowed(w);
    if((w.frozen>0||brittle) && !w.iceVisual) w.iceVisual=createIceShell(root);
    w.iceVisual?.update(w.frozen>0,elapsed,brittle);
    if(w.visual.flank) w.visual.flank.visible=w.state==='exposed';
    if(w.visual.circle){
      w.visual.circle.visible=w.state==='howl';
      w.visual.circle.scale.setScalar(.35+w.actionTime*.4);
    }
    if(w.lean>0){
      w.lean=Math.max(0,w.lean-dt);
      root.rotation.z=.36*Math.sin(w.lean*Math.PI/.34)*Math.sign(w.crossTargetX||1);
    }
    if(w.recoil>0){
      w.recoil=Math.max(0,w.recoil-dt);
      root.rotation.x=-.48*Math.sin(w.recoil*Math.PI/.32);
    }
    if(w.stagger>0){
      const push=w.impulse*Math.min(1,dt/w.stagger);
      w.z-=push; w.impulse-=push;
      w.stagger=Math.max(0,w.stagger-dt);
      root.position.set(w.x,Math.max(0,root.position.y-dt*5),w.z);
      w.visual.update(dt,'idle');
      continue;
    }
    const onIce=standingInIce(w);
    w.armorCracked=Math.max(0,(w.armorCracked||0)-dt);
    w.gateHeat=Math.max(0,(w.gateHeat||0)-dt);
    w.burnDelay=Math.max(0,(w.burnDelay||0)-dt);
    if (onIce && evolution('frost_pool','slip') && !w.iceSlipped && w.type!=='boss') {
      w.iceSlipped=true; w.frozen=Math.max(w.frozen||0,BUILD.frost_pool.slipTime);
      spawnBurst(root.position,0x9ceeff,9);
    }
    if (onIce && !w.isElite && terminal('frost_pool') && buildWave.iceSlipCd <= 0) {
      buildWave.iceSlipCd = 6;
      w.frozen=Math.max(w.frozen||0,.85);
      showPopup(w.visual.root.position,'冻住','weakspot');
    }
    if (onIce && evolution('frost_pool','poison')) {
      w.poisonTick=(w.poisonTick||0)-dt;
      if (w.poisonTick<=0) {
        w.poisonTick=BUILD.frost_pool.poisonInterval;
        if (secondaryHit(w,BUILD.frost_pool.poison,'frost_pool')) continue;
      }
    }
    if (w.frozen>0) {
      if(!w.iceVisual) w.iceVisual=createIceShell(root);
      w.iceVisual.update(true,elapsed);
      w.frozen-=dt; w.visual.update(dt,'idle');
      continue;
    }
    const slowMul=onIce?iceMoveMultiplier():w.slowTimer>0?.48:1;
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
      const bypassing=w.bypass>0;
      if(bypassing) w.bypass-=dt;
      const targetX=wolfLaneX(w,w.z,elapsed,bypassing);
      const dx = targetX - w.x;
      w.x += dx * Math.min(1, dt * 4.2);

      w.visual.root.position.set(w.x, 0, w.z);
      w.visual.root.rotation.y = Math.atan2(dx, moveSpeed * 0.45) * 0.45;
      w.visual.update(dt, 'run', { speed: 10 + moveSpeed * 0.55 });

      // 尖刺拒马拦停聚怪
      if(w.type==='howler' && !w.specialUsed && w.z>=-18.5) {
        w.specialUsed=true; w.state='howl'; w.actionTime=3.5;
        shockwaves.push(createFlameShockwave(scene,w.visual.root.position.clone(),3.4));
        w.stopHowl=sound.playWolfHowl();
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
        const barLv = permanentLevel('spike_barricade');
        w.blockTimer = w.type==='breaker'?0.95:BARRICADE_CONFIG.holdDuration + barLv * 0.08 + (mastery('spike_barricade')?.35:0) + (barLv>=10?.18:0);
        w.z = BARRICADE_CONFIG.z - 0.85;
        if (spikeBarricade) spikeBarricade.triggerRattle();
        if (!w.isElite && w.type!=='breaker' && terminal('spike_barricade') && buildWave.barPushCd <= 0) {
          buildWave.barPushCd = 6;
          w.state='run'; w.blockSource=null; w.blockTimer=0;
          w.z-=.12;
          pushWolf(w,1.65,.42);
        }
      } else if (snareTraps && !w.snared && Math.abs(w.z - SNARE_CONFIG.z) < 0.6 && snareTraps.tryTrigger(w.x)) {
        const snareLv = permanentLevel('snare_traps');
        const lv20Mul = snareLv >= 20 ? 2 : 1;
        w.snared = true;
        w.state = 'blocked';
        w.blockSource = 'snare';
        w.blockTimer = (SNARE_CONFIG.holdDuration + snareLv * 0.08 + (snareLv>=10?.42:0)) * lv20Mul;
        w.snarePrimed=evolution('snare_traps','volatile');
        const breakArmor=evolution('snare_traps','break');
        if (breakArmor || (w.type==='armor' && snareLv >= 20)) w.armorCracked=BUILD.snare_traps.armorRelease * lv20Mul;
        const trapDamage = (SNARE_CONFIG.baseDamage || 0) + (breakArmor ? BUILD.snare_traps.breakDamage : 0) + (mastery('snare_traps') ? .45 : 0);
        if (trapDamage && secondaryHit(w, trapDamage, 'snare_traps', { armorPierce: breakArmor, color: 0xe3c3a0 })) continue;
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
        w.visual.root.rotation.x=0.3*(1-Math.max(0,w.blockTimer)/0.95);
        if(w.blockTimer<=0 && spikeBarricade && runMods.hasBarricade) {
          const bites=spikeBarricade.bite();
          spawnBurst(w.visual.root.position,0xb08c59,12);
          showPopup(w.visual.root.position,['木桩开裂','拒马倾斜','拒马断裂'][bites-1],'elite');
          w.blockTimer=0.95;
          if (evolution('spike_barricade','thorns')) secondaryHit(w,BUILD.spike_barricade.biteThorn,'spike_barricade',{color:0xffab69});
          if (bites < 3 && evolution('spike_barricade','fracture')) {
            w.state='run'; w.blockSource=null; w.blockTimer=0; w.visual.root.rotation.x=0;
            pushWolf(w,BUILD.spike_barricade.bitePush,BUILD.spike_barricade.biteStun);
          }
          if(bites===3) {
            // 折断后需在营地重买（已选质变 runEvolutions.spike_barricade 永久保留，重买后自动生效）
            runMods.hasBarricade=false;
            ownedUpgrades.spike_barricade=0;
            rubbleTime=1;
            if (evolution('spike_barricade','fracture')) {
              for (const wolf of activeWolves) pushWolf(wolf,BUILD.spike_barricade.fracturePush,BUILD.spike_barricade.fractureStun);
              shockwaves.push(createFlameShockwave(scene,new THREE.Vector3(0,.2,BARRICADE_CONFIG.z),5.7,0xffdb91));
              showPopup(new THREE.Vector3(0,.9,BARRICADE_CONFIG.z),'崩裂震退','weakspot');
            }
            for(const other of activeWolves) if(other.state==='blocked' && other.blockSource==='barricade') {
              other.state='run'; other.passedBarricade=true; other.visual.root.rotation.x=0;
            }
          }
        }
      } else if (w.blockTimer <= 0) {
        if(w.blockSource==='barricade') {
          if (evolution('spike_barricade','thorns') && secondaryHit(w,BUILD.spike_barricade.thorn,'spike_barricade',{color:0xffab69})) continue;
          w.bypass=0.8;
        }
        w.snarePrimed=false;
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
      w.pounceProgress += dt * pounceRate(w.pounceProgress) * slowMul;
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
    b.vel.y += (b.gravity ?? SPEAR_GRAVITY) * dt;
    b.pos.addScaledVector(b.vel, dt);
    b.age += dt;
    b.mesh.position.copy(b.pos);
    b.mesh.lookAt(b.pos.clone().add(b.vel));

    let hitBolt = false;
    for (let j = activeWolves.length - 1; j >= 0; j--) {
      const w = activeWolves[j];
      if (b.hitWolves?.has(w)) continue;
      w.visual.getHitCenters(tmpHead, tmpBody);
      const r = 1.05 * w.visual.scaleFactor * w.hitScale;
      if (distPointToSegmentSq(tmpBody, b.prevPos, b.pos) <= r * r) {
        hitBolt = true;
        if (b.kind === 'torch') break;
        b.hitWolves.add(w);
        const splashBosses = [];
        if (b.kind === 'frost') {
          const level=training('frost_hunter'), radius=1.6+level*BUILD.frost_hunter.rangePerLevel;
          const lv20Freeze = terminal('frost_hunter') && (++buildWave.frostShots % 3 === 0);
          const freeze = lv20Freeze || (evolution('frost_hunter','freeze') && buildWave.freeze<=0);
          if (freeze) {
            if (!lv20Freeze) buildWave.freeze=BUILD.frost_hunter.freezeCooldown;
            shockwaves.push(createFlameShockwave(scene,new THREE.Vector3(w.x,.22,w.z),radius,0x8beaef));
            evolutionImpact(new THREE.Vector3(w.x,.20,w.z),'freeze',radius);
            showPopup(tmpBody,'极寒冻结','weakspot');
          }
          const group=[w,...activeWolves.filter(near=>near!==w && Math.hypot(near.x-w.x,near.z-w.z)<=radius).slice(0,2+Number(level===2))];
          for (const near of group) {
            near.slowTimer=Math.max(near.slowTimer,(near===w?3.6:3)+level*BUILD.frost_hunter.slowPerLevel);
            if (freeze) {
              if (near.state === 'howl' || (near.type === 'breaker' && near.state === 'blocked')) {
                near.state = 'run'; near.blockSource = null; near.blockTimer = 0; near.actionTime = 0;
              }
              if (near.type === 'boss') {
                near.frozen = Math.max(near.frozen || 0, BUILD.frost_hunter.bossStun);
                if (near === w) subtractWolfHp(near, BUILD.frost_hunter.shatterBonus, 'frost_hunter',{knockDir:b.vel});
                else splashBosses.push(near);
              } else {
                near.frozen = Math.max(near.frozen || 0, BUILD.frost_hunter.freezeTime);
              }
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
        subtractWolfHp(w,res.dmg,isArb?'arbalest':'frost_hunter',{knockDir:b.vel,armor:res.hitArmorFront});
        spawnBurst(tmpBody, res.hitArmorFront ? 0xd8e8ff : 0x7ef2ff, 14);
        if (res.hitArmorFront) {startWolfImpact(w,b.vel.x,true);sound.playArmorClang(true);}
        else sound.playSpearBodyHit(isArb,w.type,true);

        if (w.hp <= 0) {
          registerKillCombo(true);
          spawnShards(tmpBody, b.vel, false, 6);
          showPopup(tmpBody, isArb ? '重弩击杀' : '冰霜击碎', 'normal');
          if (isArb && (w.type==='armor' || w.type==='elite' || w.type==='boss') && evolution('arbalest','shatter')) {
            evolutionImpact(tmpBody,'armor',BUILD.arbalest.shatterRadius);
            burstBuildDamage(tmpBody.clone(),BUILD.arbalest.shatterRadius,BUILD.arbalest.shatterDamage,'arbalest',0xe3cead,true);
            updateHud();
            hitBolt=--b.pierceLeft<=0;
            break; // The burst may remove other entries from the live target array.
          }
          updateHud();
        } else {
          onWolfHurt(w);
          const popText = res.hitArmorFront
            ? '甲板减伤'
            : isArb
              ? (w.type === 'armor' ? '重弩破甲' : '重弩命中')
              : (res.hitWeakFlank ? '弱点命中!' : '冰冻减速');
          showPopup(tmpBody, popText, res.hitArmorFront ? 'clang' : (res.hitWeakFlank ? 'weakspot' : 'normal'));
        }
        if (splashBosses.length) {
          for (const near of splashBosses) {
            if (activeWolves.includes(near)) secondaryHit(near, BUILD.frost_hunter.shatterBonus, 'frost_hunter', { color: 0x8beaef });
          }
          hitBolt = --b.pierceLeft <= 0;
          break;
        }
        hitBolt=--b.pierceLeft<=0;
        if (hitBolt) break;
      }
    }

    if (hitBolt || b.pos.y <= 0.12 || b.age > 3.5) {
      if (b.kind === 'torch' && b.age <= 3.5) {
        const level=training('torch_thrower');
        const blastEvo = evolution('torch_thrower', 'blast');
        const torchRadius = 2.60 + BUILD.torch_thrower.rangePerLevel * level + (blastEvo ? BUILD.torch_thrower.blastRadius : 0);
        const torchCap = 3 + Number(level === 2) + (blastEvo ? BUILD.torch_thrower.blastTargets : 0);
        triggerFlameExplosion(new THREE.Vector3(b.pos.x, .3, b.pos.z), torchRadius, 1, true, torchCap);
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
      !s.gateInfused &&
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
        if (!s.isFlaming) { igniteSpearMesh(s.mesh); s.trail.setFlaming(); }
        s.isFlaming = true;
        s.gateInfused = true;
        if (s.isCharged && !s.shot.gateEcho && evolution('flame_gate','echo')) {
          s.shot.gateEcho=true;
          evolutionImpact(new THREE.Vector3(crossX,crossY,FLAME_GATE_CONFIG.z),'echo',2.0,0,Math.atan2(-s.vel.x,-s.vel.z));
          const extra=s.vel.clone().applyAxisAngle(new THREE.Vector3(0,1,0),crossX>0?.125:-.125);
          spawnSingleSpear(new THREE.Vector3(crossX,crossY,FLAME_GATE_CONFIG.z-.09),extra,true,s.shot,true);
        }
        spawnBurst(new THREE.Vector3(crossX, crossY, FLAME_GATE_CONFIG.z), 0xff8c38, 16);
        sound.playIgnite();
        showPopup(new THREE.Vector3(crossX, crossY + 0.5, FLAME_GATE_CONFIG.z), '烈焰附魔!', 'air');
      }
    }

    let spearConsumed = false;

    // 检测是否命中暗影影狼（满蓄力微光贯穿矛可连穿多只）
    for (let j = activeWolves.length - 1; j >= 0; j--) {
      const w = activeWolves[j];
      if (!w || w.hp<=0 || s.hitWolves.has(w)) continue;

      w.visual.getHitCenters(tmpHead, tmpBody);
      const sc = w.visual.scaleFactor * w.hitScale;

      const headR = headHitRadius * sc;
      const bodyR = bodyHitRadius * sc;

      const dHeadSq = distPointToSegmentSq(tmpHead, s.prevPos, s.pos);
      const dBodySq = distPointToSegmentSq(tmpBody, s.prevPos, s.pos);

      if (dHeadSq <= headR * headR || dBodySq <= bodyR * bodyR) {
        s.hitWolves.add(w);
        if (s.hitWolves.size === 1) spearsHit++;
        else pierceImpact(s,tmpBody);

        const rawHeadshot = dHeadSq <= headR * headR;
        if (s.isFlaming) {
          if (explodeSpear(s,tmpBody.clone(),w,rawHeadshot)) {
            assistShot(s,w);
            continue;
          }
          assistShot(s,w);
          removeAndDispose(s.mesh);
          s.trail.dispose();
          activeSpears.splice(i, 1);
          spearConsumed = true;
          break;
        }

        const isAir = w.state === 'pounce' && w.pounceProgress > 0.35;
        const interrupted=s.isCharged && w.state==='howl' ? breakAction(w) : '';
        const repelled=s.isCharged ? repel(tmpBody,s.shot) : '';
        const notice=interrupted||repelled;
        const sharpBonus = ownedUpgrades.sharp_spear || 0;
        const pierceBonus=s.isCharged && evolution('spear','pierce')?
          Math.min(BUILD.spear.pierceMax,(s.hitWolves.size-1)*BUILD.spear.pierceStep):0;
        const rawDmg = (s.isCharged ? 2+(mastery('spear')?.35:0) : 1) + sharpBonus + pierceBonus;
        const dmgRes = computeDamage(w, {
          rawDmg,
          isAoe: false,
          pierceArmor: profile.weapon === 'lance',
          isHeadshot: rawHeadshot,
        });
        const isHeadshot = dmgRes.usedHeadshot;
        const isBigKill = (isHeadshot && w.isElite) || isAir || s.isCharged || dmgRes.hitWeakFlank || s.kills >= 1;
        subtractWolfHp(w,dmgRes.dmg,'spear',{
          knockDir:s.vel,isGold:isBigKill,spear:s,headshot:isHeadshot,air:isAir,armor:dmgRes.hitArmorFront,
        });
        if(dmgRes.dmg>0) markSpearHit(s.shot,s.mesh.position);
        startWolfImpact(w,s.vel.x,dmgRes.hitArmorFront);
        const testImpact=globalThis.__EMBER_DEV__===true&&isDevSandbox()&&Array.isArray(window.__emberHitTestTrace)?
          {type:w.type,alive:w.hp>0,armor:dmgRes.hitArmorFront,interrupted:!!interrupted,hp:w.hp,zAtHit:w.z}:null;
        // 狙击瞬蓄：爆头命中（不必击杀）即触发下一矛免蓄
        if (isHeadshot && !(piercingLesson && piercingLesson.targets.includes(w))) grantSniper(w, s.shot);

        if (w.hp <= 0) {
          const practice = piercingLesson && piercingLesson.targets.includes(w);
          if (practice) {
            if (s.isCharged && piercingLesson.targets.every(target=>s.hitWolves.has(target))) finishPiercingLesson();
          } else {
            grantSniper(w, s.shot);
          }
          if (isHeadshot && !practice) {
            headshots++;
            if (headshots >= 5) unlockAchievement('headshot_5');
          }
          if (isAir) {
            airKills++;
            unlockAchievement('air_kill');
          }
          s.kills++;
          if (s.kills >= 2) {
            unlockAchievement('multi_pierce');
          }

          const combo = practice && piercingLesson ? 1 : registerKillCombo();
          const hitPos = isHeadshot ? tmpHead : tmpBody;
          const burstColor = dmgRes.hitWeakFlank ? 0xffae42 : (s.isCharged ? 0xfff0b5 : (isHeadshot ? 0xffd275 : 0x5aefff));
          spawnBurst(hitPos, burstColor, isBigKill ? 34 : 22);
          spawnShards(hitPos, s.vel, isBigKill, isBigKill ? 9 : 6);
          shockwaves.push(createFlameShockwave(scene, new THREE.Vector3(w.x, 0.45, w.z), isBigKill ? 2.1 : 1.35));

          impact(s.shot,s.kills>=2 ? .12 : isAir ? .11 : isBigKill ? .09 : .04);
          shakeIntensity=Math.max(shakeIntensity,isBigKill ? .14 : .046);
          if(isBigKill) fovPulse=Math.max(fovPulse,1.65);
          if(dmgRes.hitArmorFront) sound.playArmorClang();
          else if(dmgRes.hitWeakFlank) sound.playWeakspotBreak();
          else if(!notice) sound.playOnlinePlayerHit(isHeadshot||s.isCharged,true,combo,!isBigKill);
          if (s.kills >= 2) {
            showShotHighlight(s.shot,tmpHead,`一矛${s.kills}杀!`,1+s.kills);
          } else if(notice && !isAir){
            showPopup(tmpBody,notice,'weakspot');
          } else if (dmgRes.hitWeakFlank) {
            showPopup(tmpBody, '弱点命中!', 'weakspot');
          } else if (isAir) {
            showPopup(tmpHead, '空中绝杀!', 'air');
          } else if (isHeadshot) {
            showShotHighlight(s.shot,tmpHead,'爆头',1);
          }
          updateHud();
        } else {
          // 精英狼未死：按是否打铁/破防分化视听反馈
          onWolfHurt(w);
          w.flashTimer = 1.0;
          if (dmgRes.hitArmorFront) {
            // 正面打铁：清脆“铛！”声 + 银白火星弹开（标枪不插进甲板）
            spawnBurst(tmpBody, 0xd8e8ff, 16);
            impact(s.shot,.024);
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
            w.lean=.34;
            impact(s.shot,.085);
            shakeIntensity = Math.max(shakeIntensity, 0.14);
            fovPulse = Math.max(fovPulse, 1.8);
            sound.playWeakspotBreak();
            showPopup(tmpBody, '弱点命中!', 'weakspot');
            const embedded = createSpearMesh();
            embedded.position.set(0, 0.12, 0.08);
            embedded.rotation.set(0.45, Math.PI, 0.15);
            embedded.scale.setScalar(0.85);
            w.visual.attachNode.add(embedded);
          } else {
            w.slowTimer = 1.6;
            spawnBurst(tmpBody, 0xff8a4d, 14);
            impact(s.shot,notice ? .07 : .035);
            shakeIntensity = Math.max(shakeIntensity, 0.09);
            if(!notice) sound.playOnlinePlayerHit(false,false);
            if(notice)showPopup(tmpBody,notice,'weakspot');
            else if(isHeadshot)showShotHighlight(s.shot,tmpHead,'爆头',1);

            const embedded = createSpearMesh();
            embedded.position.set(0, 0.12, 0.08);
            embedded.rotation.set(0.45, Math.PI, 0.15);
            embedded.scale.setScalar(0.85);
            w.visual.attachNode.add(embedded);
          }
        }

        if(testImpact){testImpact.zAfterHit=w.z;window.__emberHitTestTrace.push(testImpact);}
        assistShot(s,w);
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
          explodeSpear(s,s.mesh.position.clone());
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
    dw.age += dt;
    const k = Math.min(1, dw.age / dw.duration);
    dw.visual.root.position.x += dw.vx * dt * (1 - k * 0.6);
    dw.visual.root.position.z += dw.vz * dt * (1 - k * 0.6);
    dw.visual.root.position.y = Math.max(0, dw.visual.root.position.y + dw.vy * dt - 6 * dt * k);
    dw.visual.root.rotation.x -= dt * 3.4;
    if(dw.struck){
      dw.visual.hitPose?.(Math.max(0,1-dw.age/.16),dw.strikeDir,dw.strikeArmor,dw.species);
      dw.visual.update(dt,'idle');
    }
    if(!dw.split && k>.46){
      dw.split=true;
      dw.visual.fracture(dw.isGold);
      if(globalThis.__EMBER_DEV__===true&&isDevSandbox()&&Array.isArray(window.__emberDeathTrace))
        window.__emberDeathTrace.push({phase:'split',type:dw.species,age:dw.age});
      const pos=dw.visual.root.position.clone();
      spawnBurst(pos,0xc0dff2,8);
      pos.y+=.9;
      spawnShards(pos,new THREE.Vector3(dw.vx,0,dw.vz),dw.isGold,dw.isGold?10:6);
      spawnBurst(pos,dw.isGold?0xffcf65:0x70dbff,12);
    }
    dw.visual.root.scale.setScalar(dw.baseScale * Math.max(0.05, 1 - THREE.MathUtils.smoothstep(k,.44,1)));
    dw.visual.setFlash(dw.split?Math.max(0,.75-(k-.46)*1.4):.22*Math.max(0,1-3*k));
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
    if (!shockwaves[i].update(dt)) {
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

  if (gameState === 'playing') panels.paintEffects({
    combo:killCombo, comboTime:killComboTimer, bars: enemyBars(), crystal, tutorial: tutorialTipShown && tutorialStage === 1,
    lessonAge: Math.max(0,tutorialTipTimer-.7)*1000, intel: lastIntel, flash: damageFlash,
  }, now);
  renderer.render(scene, camera);
  paintHitMark(now);
}

startLoop();
