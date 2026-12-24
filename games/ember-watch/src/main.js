import {devSaveCase,devSaveKey,installDevSaveBar,startDevSaveCase,showDevSaveResult} from './dev-save-case.js';
import { diagnosticsEnabled, setDiagnosticsEnabled, noteDiagnostic, readDiagnostics } from './diagnostics.js';
import { createBattle, MAX_FENCE_HP } from './battle.js';
import { createBattleView } from './battle-view.js';
import { createCamp } from './camp.js';
import { createEnemyBody } from './enemies.js';
import { createFirstPerson } from './first-person.js';
import { createCompositor } from './composite.js';
import { createUnlockShowcase, showcaseDetail } from './unlock-showcase.js';
import { bindMenuPanels } from './canvas-menus.js';
import { createGameUI } from './game-ui.js';
import { webHost } from './web-panels.js';
import * as THREE from '../node_modules/three/build/three.module.min.js';
import { createSandTable } from './frontier.js';
import { beijingDay, hasConfirmedTapProfile, getCurrentCloudSnapshot, restoreCloudProgress, loadExpedition, ExpeditionReadError, saveExpedition, settleExpedition, claimArmory, recordBattleTime, syncAchievementTickets, ITEM_NAMES, saveRunCheckpoint, loadRunCheckpoint, clearRunCheckpoint, canClaimFollowGift, setDevSandbox, isDevSandbox, makeDevPreset } from './expedition.js';
import { setupDevTools } from './dev-tools.js';
import { openSharePoster, openFollowGuide, openBonusTenPullModal } from './share-follow.js';
import { createShareActions } from './share-actions.js';
import { battleStory } from './share-content.js';
import { routePanel, rewardInfo, rewardGroup, rewardIcon, insignia } from './route-panel.js';
import { buildSnowOutpostScene, buildBattleRoute } from './scene.js';
import { ALLY_IDS, BUILD, buildCharge, CAMP_CARDS, DEFENSE_IDS, getBuildInfo, SPEAR_BASICS, SYNERGIES } from './roguelike.js';
import {
  OUTPOSTS, CHALLENGE_STAGE_COUNT, CHALLENGE_MAX_TIER, CHALLENGE_MAX_SCORE, CHALLENGE_MODIFIERS,
  createChallengeStages, getDailyChallengeMod, getChallengeTier, challengeRankScore, formatChallengeRank,
  campIncomeText, campInterestRule, nextWaveThreats, HEAL_ITEM,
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
  initProfile, mergeCloudAchievements,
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

const TOUCH_SENSITIVITY = 1.38;
const IS_TOUCH_DEVICE =
  (typeof window !== 'undefined' && 'ontouchstart' in window) ||
  (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0);

let endlessMod=null;
let profile;
let returnFrom=0;
let nextFocus=0;
let freshBeacon=false, freshIslandTier=0;
let showInterestTip=false;
let rewardTargetGroup='all';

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
  const src=run.daily?[2,6,9][Math.min(2,Math.max(0,(endlessMod?.tier||profile.selectedChallengeTier||1)-1))]:run.post.id;
  setBattleRoute(src);
  if(globalThis.__EMBER_DEV__===true&&window.__emberDevIslandTrace)window.__emberDevBattleTerrain=src;
}
let panel;
let table;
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


const loot = createLootSystem(scene);
const view = createBattleView({ scene, hooks: { sound, haptic: triggerHaptic, popup: showPopup, banner: showWaveBanner, mark: markSpearHit } });
const run = createBattle({ createBody: createEnemyBody, loot, emit(name, ...args) {
  view.on[name]?.(...args);
  hero.on[name]?.(...args);
  onBattle[name]?.(...args);
} });
view.attach(run);
const hero = createFirstPerson({ scene, run, view });
const { camera, pointer: pointerNDC } = hero;
// 开发包的冒烟检查从这里读取真实战斗状态
if (globalThis.__EMBER_DEV__ === true) window.__emberDev = { run, view, loot, camera, panels };
const camp = createCamp(run);
// 战斗事件里属于界面、存档与流程的部分；画面和声音在 battle-view.js
const onBattle = {
  hud: updateHud,
  feat: unlockAchievement,
  nightStarted(night) { showWaveBanner(night.name, ''); sound.playWaveHorn(); },
  tutorialPassed() { showWaveBanner('干得漂亮！', '轻点光柱，钩回晶石'); },
  lessonCard() { fieldCard('一穿二', '长按蓄满，一矛能穿透两只狼。', '开打'); },
  lessonPassed() {
    profile.seen.push('piercing-pair');
    saveExpedition(profile);
    hero.hold(profile.weapon);
    unlockAchievement('multi_pierce');
    showWaveBanner('一矛穿双狼！', '');
  },
  magnetPulled() {
    if (profile.magnetTried) return;
    profile.magnetTried = true;
    saveExpedition(profile);
  },
  nightCleared(final) {
    const night = run.waveIndex + 1;
    if (!run.daily) recordWaveCleared(progressNight(night));
    submitWaveRanks(night, run.daily);
    if (run.daily && night === 5) unlockAchievement('endless_5');
    if (final) endRun(true);
    else openShop();
  },
  lost() { endRun(false); },
  cleared() { clearUnlockPreview(); },
};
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
  if(remaining<=0||run.phase!=='playing'){hitMark.style.display='none';return;}
  const p=hitMarkScreen.copy(hitMarkPoint).project(camera);
  if(p.z>1||Math.abs(p.x)>1||Math.abs(p.y)>1){hitMark.style.display='none';return;}
  const bounds=renderer.domElement.getBoundingClientRect();
  hitMark.style.left=(bounds.left+(1+p.x)*bounds.width/2)+'px';
  hitMark.style.top=(bounds.top+(1-p.y)*bounds.height/2)+'px';
  hitMark.style.opacity=String(Math.min(1,remaining/55));
  hitMark.style.display='block';
}

// 蓄力与瞄准状态
let pointerScreen = { x: window.innerWidth / 2, y: window.innerHeight * 0.46 };

function enemyBars() {
  const bars = [];
  for (const w of run.wolves) {
    if (w.maxHp < 3 || w.type === 'boss' || w.hp >= w.maxHp) continue;
    tmpProj.set(w.x, 1.65 * w.hitScale, w.z).project(camera);
    if (Math.abs(tmpProj.z) > 1) continue;
    bars.push({ x: (tmpProj.x * .5 + .5) * window.innerWidth,
      y: (.5 - tmpProj.y * .5) * window.innerHeight,
      ratio: Math.max(0, Math.min(1, w.hp / w.maxHp)) });
  }
  return bars;
}

function readSavedDamage(record) {
  return Object.fromEntries(Object.entries(record || {}).filter(([unit,value])=>
    (unit==='spear' || ALLY_IDS.includes(unit) || DEFENSE_IDS.includes(unit)) && Number.isFinite(value) && value>0));
}
function resultDamageRows() {
  const stats=Object.entries(run.damage).filter(([,total])=>total>=.1).sort((a,b)=>b[1]-a[1]);
  if (!stats.length) return [];
  const total=stats.reduce((sum,entry)=>sum+entry[1],0), result=stats.slice(0,4);
  if (stats.length>4) result.push(['other',stats.slice(4).reduce((sum,entry)=>sum+entry[1],0)]);
  const weaponId = profile?.weapon || 'spear';
  return [{section:true,title:'战功构成'}, ...result.map(([id,dmg],i)=>({
    damage:true, icon:id==='other'?null:id==='spear'?weaponId:id, title:id==='spear'?(ITEM_NAMES[weaponId]||'微光标枪'):id==='other'?'其他':ITEM_NAMES[id],
    fraction:dmg/total, amount:Number(dmg.toFixed(1)), mvp:i===0,
  })),...(run.headshots?[{note:true,title:'单局高光 · 精准爆头 '+run.headshots+' 次'}]:[])];
}

const tmpProj = new THREE.Vector3();

// ==========================================
// 6. 视觉反馈：碎光粒子、飘字、横幅
// ==========================================

function showPopup(worldPos, text, kind = 'normal', intensity = 0, shotTag=null) {
  tmpProj.copy(worldPos).project(camera);
  if (tmpProj.z > 1) return;
  const x = (tmpProj.x * 0.5 + 0.5) * window.innerWidth;
  const y = (-tmpProj.y * 0.5 + 0.5) * window.innerHeight;
  panels.effects.popup(x, y, text, kind, intensity, shotTag);
}


let lastIntel = '';
function updateEnemyIntel() {
  let hint = '';
  if (run.phase === 'playing' && run.lesson) {
    hint = run.chargeReady ? (run.lesson.aligned ? '对准了，松手！' : '让光线穿过两只狼')
      : run.charging ? '继续按住，矛尖发亮即蓄满' : run.lesson.hint;
  } else if (run.phase === 'playing') {
    for (const w of run.wolves) {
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

function endNightEffects() {
  run.nightly.burnZones.length = 0;
  view.clearNight();
}
function advanceToNextWave() {
  endNightEffects();
  if (!run.nextNight(hero.aim().origin)) { endRun(true); return; }
  if (run.lesson) hero.hold('spear');
}

// ==========================================
// 营地界面：规则见 camp.js
// ==========================================
let shopOpenedAt = 0;

function persistRunCheckpoint() {
  if (!run.post || !ensureMainSave()) return;
  saveRunCheckpoint({ postId: run.post.id, daily: run.daily, endlessModId: endlessMod ? endlessMod.id : '', ...camp.snapshot() });
}

function openShop(checkpoint = null) {
  endNightEffects();
  run.phase = 'shop';
  resetAimGesture();
  view.clearStuck();
  loot.clear();
  hero.lowerAim();
  showInterestTip = false;
  if (!checkpoint) {
    const { interest } = camp.collect();
    if (interest > 0 && !profile.interestSeen) {
      showInterestTip = true;
      profile.interestSeen = true;
      saveExpedition(profile);
    }
    camp.restock();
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
  if(run.phase!=='shop' || !camp.evolutionOpen() || !builds.length) return;
  const shopOffset=panels.scrollOffset;
  const infoFor=item=>getBuildInfo(item.id);
  const branchFor=item=>infoFor(item)?.evolution.choices.find(choice=>choice.id===run.evolutions[item.unit]);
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
      .filter(card=>card && run.has(card.id));
    const base=campWeaponEffects[item.id] || info?.core || CAMP_CARDS.get(item.id)?.desc(0) || '';
    const rows=[{buildBasic:true,icon:item.id,title:'当前效果',detail:base}];
    if(basics.length) rows.push({section:true,title:'本局基础强化'},...basics.map(card=>({
      buildBasic:true,icon:card.icon,title:card.name+' · Lv.'+run.upgrades[card.id],
      detail:card.desc(Math.max(0,run.upgrades[card.id]-1)),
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
  const canBuy = () => run.phase === 'shop' && performance.now() - shopOpenedAt >= 500;
  function afterPurchase() {
    updateHud();
    persistRunCheckpoint();
    renderShop();
  }
  const buy = (offer, choice = '') => {
    if (canBuy() && camp.buy(offer, choice)) afterPurchase();
  };
  const chooseEvolution = offer => {
    if (!canBuy() || !camp.affordable(offer)) return;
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
  const rows = camp.offers.map(offer => {
    const { card, level, price, sold } = offer;
    const reserve=profile.party.slice(1).includes(card.id) || profile.blueprints.includes(card.id);
    const badge = card.maxStacks > 1 ? ` · Lv.${level + 1}` : '';
    const icon = card.kind==='evolution' && card.unit==='spear' ? (profile.weapon || 'spear') : card.icon;
    const title = (card.kind==='evolution' && card.unit==='spear' ? '进阶 · '+(ITEM_NAMES[icon]||'标枪') : card.name) + badge;
    return {
      reserve, deliveryId:offer.deliveryId, held:camp.locked&&!sold,
      icon, title, detail: card.desc(level), price, sold, tier:card.tier, tag:price<card.cost?'体验价':reserve?'后援':card.tag, missing:price-run.embers,
      status: sold ? '已购' : run.embers < price ? `${price} 晶石 · 尚缺 ${price - run.embers}` : `${card.tag} · ${price} 晶石`,
      disabled: sold || run.embers < price,
      run: () => card.choices ? chooseEvolution(offer) : buy(offer),
    };
  });
  const hasEvolutionOffer = camp.offers.some(offer => !offer.sold && offer.card.kind === 'evolution');
  if (hasEvolutionOffer && !profile.evolutionHintSeen) {
    profile.evolutionHintSeen = true;
    saveExpedition(profile);
    rows.unshift({ note:true, title:'✦ 强化满 2 次（或部署防线），即可刷出金框二选一进阶！' });
  }
  if (run.fenceHp < MAX_FENCE_HP) {
    const price = camp.healPrice();
    rows.push({
      icon: HEAL_ITEM.id, title: HEAL_ITEM.name, detail: HEAL_ITEM.desc, price, tag:HEAL_ITEM.tag, missing:price-run.embers,
      status: price + ' 晶石' + (run.embers < price ? ' · 尚缺 ' + (price - run.embers) : ''), disabled: run.embers < price,
      run: () => {
        if (!canBuy() || !camp.heal()) return;
        sound.playUpgradePick();
        afterPurchase();
      },
    });
  }
  const actions = [];
  const threats=nextWaveThreats(run.waves[run.waveIndex+1]);
  const openThreats=()=>{
    panels.show({
      key:'camp-threat-guide',title:'下夜敌情',body:'图标旁的数字是这一夜的数量。',
      rows:threats.map(({wolf,title,detail,count})=>({wolf,title,detail,status:'×'+count})),
      actions:[{title:'返回营地',run:renderShop}],
    });
  };
  const activeSynergies=SYNERGIES.filter(row=>run.has(row.id) && row.ready(run.has));
  if(activeSynergies.length){
    const run=()=>panels.show({
      key:'camp-active-links',title:'已生效的联动',body:'本局已买下，且场上满足条件。',
      rows:activeSynergies.map(row=>({icon:row.unit,title:row.name,detail:row.desc,status:row.condition})),
      actions:[{title:'返回营地',run:renderShop}],
    });
    rows.unshift({campLinks:true,title:'联动 '+activeSynergies.length+' 项',detail:activeSynergies.map(row=>row.name).join(' · '),run});
  }
  const stocked=()=>camp.offers.some(offer=>!offer.sold);
  const shopToolsOpen = run.daily || run.post.id >= 2 || profile.cleared >= 1;
  const shopLock=shopToolsOpen ? {
    title:camp.locked?'锁货中':'锁货', disabled:!stocked(), run:()=>{
      if (!canBuy()||!stocked()) return;
      camp.locked=!camp.locked; afterPurchase();
    },
  } : null;
  if (shopToolsOpen) {
    const available=camp.canRefresh();
    actions.push({
      title: '刷新',
      crystalCost: available ? camp.refreshCost : null,
      disabled: !available || run.embers < camp.refreshCost,
      run: () => {
        if (canBuy() && camp.refresh()) afterPurchase();
      },
    });
  }
  actions.push({ title: `迎战第 ${run.waveIndex + 2} ${run.daily ? '关' : '夜'}`, primary: true,
    run: () => { if (run.phase === 'shop') { panels.show(null); advanceToNextWave(); } },
  });
  if (canAbandon()) actions.push({ title: '放弃驻守', withdraw: true, run: confirmAbandon });
  const builds=buildStripItems();
  const equipmentHelp=camp.evolutionOpen() && builds.length ? {
    title:'查看本局装备',run:()=>openCampEquipment(builds),
  } : null;
  panels.show({
    key: 'shop', title: '营地', balance: `${run.embers} 晶石`,
    initialOffset, equipmentHelp,
    subtitle: `${run.daily ? '挑战' : run.post.name} · ${run.waveIndex + 1}/${run.waves.length}`,
    waves: run.daily ? [] : run.waves, completed: run.waveIndex + 1,
    builds, threats, showThreats:threats.length?openThreats:null, shopLocked:camp.locked, shopLock,
    ...campIncomeText(camp.income, showInterestTip),
    showInterest:()=>{
      const offset=panels.scrollOffset;
      const extra = camp.income?.collectorInterestBonus || 0;
      panels.show({key:'camp-interest',title:'营地利息',body:
        campInterestRule(extra),
        actions:[{title:'返回营地',primary:true,run:()=>renderShop(offset)}]});
    },
    rows, actions,
  });
}

// 站右侧哨台时，火把掷手和霜晶猎手改用左手


// 统一结算击杀：直接击杀不给晶石，战场晶石 100% 通过地面随机晶石拾取飘字获得


// 未死亡的受伤：更新狼王血条，半血召唤狼群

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


function buildStripItems() {
  const unlocked=Boolean(profile) && camp.evolutionOpen();
  const weapon=profile?.weapon || 'spear';
  const weaponLv=SPEAR_BASICS.reduce((sum,id)=>sum+(Number(run.upgrades[id])||0),0)
    +(Number(run.upgrades.sharp_spear)||0);
  const entry=(unit,id,level,hasBasics)=>({
    unit, id, name:ITEM_NAMES[id], level,
    evolved:Boolean(run.evolutions[unit]),
    charge:unlocked && hasBasics && !run.evolutions[unit] ? buildCharge(unit,run.upgrades) : null,
    ready:unit==='spear' && run.nightly.sniper>0,
  });
  return [
    ...(unlocked||weaponLv?[entry('spear',weapon,weaponLv,true)]:[]),
    ...[...ALLY_IDS,...DEFENSE_IDS,'triple_volley','knockback'].filter(run.has)
      .map(id=>entry(id,id,run.training(id),ALLY_IDS.includes(id))),
  ];
}

function updateHud() {
  panels.updateHud({
    stage: `${run.daily ? '挑战' : run.post.name} · ${Math.min(run.waveIndex + 1, run.waves.length)}/${run.waves.length}`,
    kills:run.kills, embers:run.embers, hp: run.fenceHp, maxHp: MAX_FENCE_HP, night: run.waveIndex, waves: run.waves,
    quiver:run.quiver, quiverMax: run.mods.quiverMax, boss: run.bossHealth, builds:buildStripItems(),
  });
}


function startRun(startWaveIdx = 0) {
  sound.unlock();
  camp.reset();
  showInterestTip = false;
  resetAimGesture();
  Object.assign(view, { hitstop: 0, shake: 0, damageFlash: 0 });
  panels.effects.clear();
  panels.show(null);
  resetAimCenter();
  hero.hold(profile.weapon);
  run.start(startWaveIdx);
  setKeepScreenOn(true);
}

function endRun(won, withdrawn=false) {
  if(run.phase!=='playing' && !(withdrawn && run.phase==='shop')) return;
  view.endSlowMotion();
  endNightEffects();
  clearRunCheckpoint();
  const cleared=won?run.waves.length:run.waveIndex+Number(withdrawn && run.phase==='shop');
  const currentTier = run.daily ? (endlessMod?.tier || profile.selectedChallengeTier || 1) : 1;
  const {income,tickets,first,firstTierClear,tierFirstGold,endlessBonus,finalBlueprintRefund,earnedStars,firstPerfect,perfectBonus}=settleExpedition(profile,run.post.id,won,run.kills,cleared,run.daily,run.fenceHp,currentTier);
  const totalBattleSec = recordBattleTime(profile, run.battleSec);
  const firstIslandLight=run.daily && firstTierClear && currentTier===1;
  if (run.daily) {
    // A direct retry can defer the island ceremony until the player next opens the map.
    freshBeacon=false;
    if(firstTierClear)freshIslandTier=currentTier;
    nextFocus = profile.cleared >= 5 ? OUTPOSTS.length : Math.min(9,profile.cleared);
    returnFrom = nextFocus;
  } else {
    returnFrom = run.post.id - 1;
    nextFocus = first ? Math.min(9, run.post.id) : returnFrom;
    freshBeacon = first;
  }
  resultMusic=withdrawn?null:won?'victory':'defeat';
  run.phase = won ? 'victory' : 'gameover';
  run.endTutorial();
  setKeepScreenOn(false);
  resetAimGesture();
  hero.lowerAim();
  panels.show(null);
  run.bossHealth = null;
  updateHud();

  const headline = withdrawn ? '放弃驻守' : won ? (run.daily ? '挑战通关' : '烽火已点亮') : (run.daily ? '挑战结束' : '守夜结束');
  let choice = '';
  const info = first ? rewardInfo(run.post.id) : null;
  rewardTargetGroup = first ? rewardGroup(run.post.id) : 'all';
  function toMap(page) {
    clearUnlockPreview();
    panels.show(null);
    openMap(page, rewardTargetGroup);
  }
  function showResult() {
    const pick = first && run.post.id === 7 && !profile.armory.length;
    const rows = [];
    const bonus = tierFirstGold ? `含 ${currentTier} 阶首通 +${tierFirstGold}` : endlessBonus ? `含今日首战 +${endlessBonus}` : firstPerfect ? `含首次满星 +${perfectBonus}` : '';
    rows.push({ summary:true, title:'本局结算',
      stats:[[run.daily ? `${currentTier}阶守住关数` : '守住夜数', cleared + ' / ' + run.waves.length], ['击退影狼', run.kills]],
      rewards:[{currency:'gold',title:'金币',value:income,bonus},...(tickets?[{currency:'ticket',title:'招募券',value:tickets}]:[])] });
    if (firstTierClear && currentTier < CHALLENGE_MAX_TIER) rows.push({ note:true, title:`✦ 已解锁星辉岛 ${currentTier + 1} 阶挑战！` });
    if (firstIslandLight) rows.push({ note:true, title:'星辉岛的烽火已永久点亮' });
    if (finalBlueprintRefund) rows.push({note:true,title:'已拥有捕兽夹，返还 '+finalBlueprintRefund+' 金币'});
    if (info && !pick && !finalBlueprintRefund) {
      const icon = choice || rewardIcon(run.post.id) || profile.armory[0];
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
          presentUnlock(id,run.post.id,showResult);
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
        actions.push({ title: run.daily ? '再次挑战' : '再战一次', retry:true, run: () => startRun() });
      }
      if (first) actions.push({ title: '前往配队', primary: true, run: () => toMap('pack') });
    }
    const report={ daily:run.daily, won, withdrawn, place:run.post.name, cleared,
      total:run.waves.length, kills:run.kills, earnedStars, firstIslandLight };
    const share = sharing.action('battle',{profile,result:report,
          onReward:pick?null:mode=>launchBonusTenPull(mode,showResult)},
        {title:'分享战报',modalTitle:'分享守夜战报'});
    if(share){
      const social=rows.find(row=>row.social);
      if(social) social.cells.unshift(share); else rows.push({social:true,cells:[share]});
    }
    panels.show({ key:'reward', title:headline, rows, actions,
      stars:won && !run.daily ? earnedStars : 0, hearts:run.fenceHp });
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
    if (first && won && !run.daily && run.post.id === 10) showProducerThanks(showResult);
    else showResult();
  };
  if(first && won && !run.daily && run.post.id!==7 && !finalBlueprintRefund) presentUnlock(rewardIcon(run.post.id),run.post.id,afterUnlock);
  else afterUnlock();

  if (run.daily) {
    if (cleared >= 5) unlockAchievement('endless_5');
    if (cleared >= 10) unlockAchievement('endless_10');
  }
  if (won) {
    if(!run.daily) recordWaveCleared(progressNight(run.waves.length));
    if (run.fenceHp >= MAX_FENCE_HP) unlockAchievement('perfect_fence');
    if(sound.musicOff || sound.scoreFailed) sound.playVictory();
  } else if (!withdrawn) {
    view.damageFlash = 1.0;
    view.shake = 0.42;
    if(sound.musicOff || sound.scoreFailed) sound.playGameOver();
  }

  const clearedWaves = cleared;
  const snap = getProfileSnapshot();
  const runChallengeScore = run.daily && clearedWaves > 0 ? challengeRankScore(currentTier, clearedWaves) : 0;
  if (!isDevSandbox()) tapRanks?.submitScores({
    progress: !run.daily && clearedWaves > 0 ? progressNight(clearedWaves) : 0,
    achievements: snap.unlockedCount,
    // Periodic challenge ranks only receive the current, non-withdrawn result.
    challenge: run.daily && !withdrawn ? runChallengeScore : 0,
    duration: totalBattleSec,
    stars: !run.daily && won ? totalMainlineStars() : 0,
  });
  // 小红书继续使用各榜原有规则。
  if (!run.daily && clearedWaves > 0) {
    submitRankScore(1, progressNight(clearedWaves));
    if (won) submitMainlineStars();
  }
  if (snap.unlockedCount > 0) {
    submitRankScore(2, snap.unlockedCount);
  }
  if (run.daily && runChallengeScore > 0) {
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
// 10. 输入控制（桌面鼠标指哪打哪；手机触屏用底部相对滑动，100% 不挡弹道）
// ==========================================
let aimPointerId = null;
function resetAimGesture() {
  const id = aimPointerId;
  aimPointerId = null;
  run.pressed = null;
  run.aimIdle();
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
  return OUTPOSTS.slice(0,run.post.id-1).reduce((sum,post)=>sum+post.nights.length,night);
}

// 每通过一小关立即上报进度/关数/累计时长，避免玩家中途退出丢失成绩。
// 时长用"历史落账 + 本局累计"只读计算，不调用 recordBattleTime，否则结算会重复累加。
function submitWaveRanks(clearedWaves, isDaily) {
  if (clearedWaves <= 0) return;
  if (isDaily) submitRankScore(3, clearedWaves);
  else submitRankScore(1, progressNight(clearedWaves));
  const totalSec = (profile.battleSeconds || 0) + Math.max(0, Math.floor(run.battleSec || 0));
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


renderer.domElement.addEventListener('pointerdown', (e) => {
  if (run.phase !== 'playing' || e.isPrimary === false || e.button !== 0) return;
  const control = panels.controlAt(e.clientX, e.clientY);
  if (control) {
    resetAimGesture();
    if (control === 'pause') pauseBattle();
    else openSettings();
    return;
  }
  resetAimGesture();
  aimPointerId = e.pointerId;
  run.pressed=loot.findTapTarget(camera,e.clientX,e.clientY,IS_TOUCH_DEVICE ? 40 : 24,true);
  if (run.pressed) loot.preserveCrystal(run.pressed, 0.8);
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

  run.charging = true;
  run.charge = 0;
  run.chargeReady = false;
  if (renderer.domElement.setPointerCapture) {
    try {
      renderer.domElement.setPointerCapture(e.pointerId);
    } catch {}
  }
});

window.addEventListener('pointermove', (e) => {
  if (run.phase !== 'playing' || (run.charging && e.pointerId !== aimPointerId)) return;
  if (run.charging && Math.abs(e.clientX - tapStartX) + Math.abs(e.clientY - tapStartY) > TAP_MAX_MOVE) {
    tapMoved = true;
  }
  if (e.pointerType === 'touch') {
    if (!run.charging) return;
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
  if (!run.charging || e.pointerId !== aimPointerId || run.phase !== 'playing') return;
  aimPointerId = null;
  run.charging = false;

  const target = run.pressed || loot.findTapTarget(camera,e.clientX,e.clientY,IS_TOUCH_DEVICE ? 40 : 24,true);
  const tap = !tapMoved && performance.now()-tapStartTime <= (target ? 450 : TAP_MAX_MS);
  if (!((tap || (target && target.tutorial && !tapMoved)) && run.pick(target, () => tapToGround(e.clientX, e.clientY)))) {
    const { origin, ray } = hero.aim();
    run.throwSpear(origin, ray);
  }
  run.pressed=null;
  run.charge = 0;
  run.chargeReady = false;
});

function cancelAim(e) {
  if (e.pointerId === undefined || e.pointerId === aimPointerId) resetAimGesture();
}
window.addEventListener('pointercancel', cancelAim);
renderer.domElement.addEventListener('lostpointercapture', cancelAim);
window.addEventListener('blur', resetAimGesture);

let fieldOrigin='playing';
function fieldCard(title, body, action, accept, backLabel='', backAction=null) {
  fieldOrigin=run.phase;
  run.phase='reading';
  resetAimGesture();
  function finish(callback) {
    panels.show(null);
    run.phase = fieldOrigin;
    if (run.phase === 'shop') renderShop();
    if (callback) callback();
  }
  const actions = [];
  if (backLabel) actions.push({ title: backLabel, run: () => finish(backAction) });
  actions.push({ title: action, primary: true, run: () => finish(accept) });
  panels.show({ key: 'field', title, body, actions });
}
// 新玩家在第一个据点还不知道沙盘存在，不提供放弃，避免误触；已通关过第一关或处于 Dev 沙盒时允许随时放弃
const canAbandon=()=>run.daily || run.post.id>1 || (profile && profile.cleared>=1) || isDevSandbox();
function confirmAbandon() {
  // 高亮主按钮默认继续留守，暗色次按钮才是放弃，防止误触
  fieldCard('放弃驻守？','已守住的夜数和金币照常结算，下次从第一夜开始。',run.phase==='shop'?'留在营地':'继续留守',null,'放弃驻守',()=>endRun(false,true));
}
function pauseBattle() {
  if (run.phase==='playing') fieldCard('守夜暂停','狼群与晶石均已暂停。','继续守夜',null,canAbandon()?'放弃驻守':'',confirmAbandon);
}
const bestiary={
  elite:['赤眸狼','能扛普通一矛，爆头或蓄满可一击击破。'],
  breaker:['啃障狼','会啃拒马，第三口就拆毁。'],
  howler:['蓝鬃嚎叫狼','远距离仰头呼援，需玩家满蓄命中或震退才能打断。'],
  armor:['披甲兽','正面甲板减伤且不吃爆头，趁它横穿场地时瞄准侧腹，或用贯甲矛/重弩破甲。'],
  boss:['暗影狼王','半血召唤狼群。'],
};
function readEncounter() {
  const wolf=run.wolves.find(w=>bestiary[w.type] && !profile.seen.includes(w.type));
  if (!wolf) return;
  const [title,body]=bestiary[wolf.type];
  fieldCard(title,body,'迎战',()=>{profile.seen.push(wolf.type); saveExpedition(profile);});
}

function resumeFromCheckpoint(cp) {
  run.daily = Boolean(cp.daily);
  if (run.daily) {
    run.post = OUTPOSTS[2];
    endlessMod = CHALLENGE_MODIFIERS.find((m) => m.id === cp.endlessModId) || getDailyChallengeMod(new Date(cp.savedAt || Date.now()));
    run.waves = createChallengeStages(endlessMod);
  } else {
    run.post = OUTPOSTS.find((o) => o.id === cp.postId) || OUTPOSTS[0];
    endlessMod = null;
    run.waves = run.post.nights;
  }
  document.body.classList.remove('view-map');
  openBattleTerrain();
  panels.show(null);
  resetAimCenter();
  hero.hold(profile.weapon);
  run.restore(cp);
  run.damage = readSavedDamage(cp.damageBySource);
  camp.restore(cp);
  updateHud();
  if (run.daily && run.waveIndex === run.waves.length - 1) {
    run.phase = 'playing';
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
      if(!cloudSync||isDevSandbox())return data;
      await historyReady;
      // Only boot may adopt another snapshot. Late downloads cannot replace a live run.
      let open=true,restored=null,timer;
      try{
        await Promise.race([
          cloudSync.restore(getCurrentCloudSnapshot,(snapshot,local)=>{
            if(!open)return false;
            restored=restoreCloudProgress(snapshot,local);
            if(restored)mergeCloudAchievements(snapshot.achievements);
            return !!restored;
          }),
          new Promise(resolve=>{timer=setTimeout(resolve,2400);}),
        ]);
      }finally{open=false;clearTimeout(timer);}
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
  run.profile=profile=data;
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
    run.daily=isDaily;
    if (run.daily) {
      run.post = OUTPOSTS[2];
      endlessMod = getChallengeTier(profile.selectedChallengeTier || 1);
      run.waves = createChallengeStages(endlessMod);
    } else {
      run.post=OUTPOSTS[index];
      endlessMod = null;
      run.waves = run.post.nights;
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
        run.post = cpPost;
        run.daily = Boolean(cp.daily);
        endlessMod = run.daily
          ? (CHALLENGE_MODIFIERS.find((m) => m.id === cp.endlessModId) || getDailyChallengeMod())
          : null;
        run.waves = run.daily ? createChallengeStages(endlessMod) : run.post.nights;
        run.waveIndex = Math.max(0, cpCleared - 1);
        run.fenceHp = Math.max(1, Math.min(MAX_FENCE_HP, cp.fenceHp || MAX_FENCE_HP));
        run.kills = Math.max(0, cp.kills || 0);
        run.headshots=Math.max(0,Number(cp.headshots)||0);
        run.damage=readSavedDamage(cp.damageBySource);
        run.battleSec = Math.max(0, cp.runBattleSec || 0);
        run.phase = 'shop';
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
  if(table?.active || run.phase==='playing' || panels.key === 'reward') return;
  run.phase='map';
  resetAimGesture();
  syncAtlasFollowHint();
  view.damageFlash=0;
  view.shake=0;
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
  if (run.phase === 'playing') {
    settingsOrigin = run.phase;
    run.phase = 'reading';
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
  if (settingsOrigin && run.phase === 'reading') {
    run.phase = settingsOrigin;
  }
  settingsOrigin = null;
  showDiagnosticLog(false);
}
let cloudSyncTimer;
async function flushCloud(){
  clearTimeout(cloudSyncTimer);
  cloudSyncTimer=null;
  if(!cloudSync||isDevSandbox()||!profile||!hasConfirmedTapProfile())return;
  const status=await cloudSync.sync(getCurrentCloudSnapshot);
  if(status==='retry')queueCloudSync(65000);
}
function queueCloudSync(delay=1800){
  if(!cloudSync||isDevSandbox()||cloudSyncTimer||!hasConfirmedTapProfile())return;
  cloudSyncTimer=setTimeout(flushCloud,delay);
}
if(cloudSync){
  window.addEventListener('ember:primary-saved',()=>queueCloudSync());
  window.addEventListener('online',flushCloud);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)void flushCloud();});
}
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
    run.clear();
    panels.effects.clear();
    resetAimGesture();
    setKeepScreenOn(false);
    freshBeacon=false;freshIslandTier=0;
    run.daily=false;
    endlessMod=null;
    run.phase='gameover';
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
      run.daily = Boolean(isDaily);
      if (run.daily) {
        run.post = OUTPOSTS[2];
        endlessMod = CHALLENGE_MODIFIERS.find((m) => m.id === modId) || CHALLENGE_MODIFIERS[0];
        run.waves = createChallengeStages(endlessMod);
      } else {
        run.post = OUTPOSTS[postIndex] || OUTPOSTS[0];
        endlessMod = null;
        run.waves = run.post.nights;
      }
      openBattleTerrain();
      startRun(waveIdx);
      if (extraEmbers > 0) {
        run.embers += extraEmbers;
        run.embersEarned += extraEmbers;
        run.nightInterestPrincipal = run.embers;
      }
      if (Array.isArray(preBuy)) {
        for (const cardId of preBuy) run.addCard(cardId, true);
      }
      updateHud();
    },
    onJumpResult: (postIndex) => {
      resetDevScene();
      run.daily = false;
      const idx = Math.max(0, Math.min(OUTPOSTS.length - 1, Number(postIndex) || 0));
      run.post = OUTPOSTS[idx];
      endlessMod = null;
      run.waves = run.post.nights;
      openBattleTerrain();
      document.body.classList.remove('view-map');
      profile.cleared = idx;
      if (idx === 6) profile.armory = [];
      startRun(run.waves.length - 1);
      run.kills = 18 + idx * 4;
      run.headshots = 6 + idx;
      run.damage = { spear: 32 + idx * 6 };
      if (profile.party[0]) run.damage[profile.party[0]] = 18 + idx * 4;
      if (profile.party[1]) run.damage[profile.party[1]] = 12 + idx * 3;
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
        run.post=OUTPOSTS[5];run.waves=run.post.nights;openBattleTerrain();
        startRun(economy?0:run.waves.length-1);run.waveSpawnCursor=run.waves[run.waveIndex].spawns.length;
        const lineup=economy?['collector','drummer','crow_scout','torch_thrower']:['torch_thrower','frost_hunter','arbalest','crow_scout'];
        lineup.forEach(id=>run.addCard(id,true));
        profile.party=lineup;
        if(economy){
          // Collector is camp income, not an attack. This goes through the actual camp accounting.
          run.evolutions.drummer='volley';
          loot.spawnCrystal(-1,-6,3,{life:30});loot.spawnCrystal(.8,-6.4,3,{life:30});
        }
        const types=few?['armor','howler']:['straight','strafe','armor','howler','elite','alpha','straight','breaker','strafe','boss','straight','elite'];
        types.forEach((type,i)=>{
          const x=(i%4-1.5)*(few?1.18:1.35);
          const w=run.spawnWolf({type,x,fixedX:x,startZ:-8.8-Math.floor(i/4)*1.6,speed:.55,crosses:0});
          w.hp=w.maxHp=Math.max(w.hp,18);
          if(type==='howler'&&!few){w.state='howl';w.actionTime=9;w.specialUsed=true;}
        });
        run.torchCooldown=run.frostCooldown=run.bowTime=run.crowTime=run.peckTime=run.drumTime=0;
        const controls=document.createElement('div');
        document.getElementById('dev-hit-controls')?.remove();
        controls.id='dev-hit-controls';
        controls.style.cssText='position:fixed;top:calc(62px + env(safe-area-inset-top));left:12%;right:12%;z-index:945;display:flex;gap:6px;justify-content:center;padding:5px;background:#23333bee;border-radius:9px';
        const add=(title,fn)=>{const b=document.createElement('button');b.textContent=title;b.onclick=fn;controls.appendChild(b);};
        add('同伴同时发动',()=>{run.torchCooldown=run.frostCooldown=run.bowTime=run.crowTime=run.peckTime=run.drumTime=0;sound.unlock();});
        if(economy)add('结束本夜看采集员',()=>{
          if(run.phase!=='playing')return;
          run.dismissWolves();controls.remove();
          openShop();
        });
        document.body.appendChild(controls);
        const watch=()=>{if(!isDevSandbox()||run.phase!=='playing'||!controls.isConnected){controls.remove();return;}requestAnimationFrame(watch);};
        requestAnimationFrame(watch);
        return;
      }
      if(kind==='finish-night'||kind==='finish-final'||kind==='finish-face'){
        profile.cleared=5;profile.weapon='spear';profile.party=[];profile.frontPlan='';profile.blueprints=[];profile.itemTraining={};
        run.post=OUTPOSTS[5];run.waves=run.post.nights;openBattleTerrain();
        startRun(kind==='finish-night'?0:run.waves.length-1);run.waveSpawnCursor=run.waves[run.waveIndex].spawns.length;
        const w=run.spawnWolf({type:'straight',x:0,fixedX:0,startZ:kind==='finish-face'?-4.5:-8.2,speed:kind==='finish-face'?5:.06});
        if(kind!=='finish-face'){
          const button=document.createElement('button');
          button.id='dev-finish-shot';button.textContent='实射·最后一只';
          button.style.cssText='position:fixed;top:calc(64px + env(safe-area-inset-top));left:34%;z-index:945;padding:9px';
          button.onclick=()=>{
            if(!isDevSandbox()||run.phase!=='playing'||!run.wolves.includes(w)){button.remove();return;}
            const head=new THREE.Vector3(),body=new THREE.Vector3();
            w.body.root.updateWorldMatrix(true,true);w.body.getHitCenters(head,body);
            const launch=body.clone().add(new THREE.Vector3(.12,.02,2.6));
            const velocity=body.clone().sub(launch).normalize().multiplyScalar(28);velocity.y+=.44;
            sound.unlock();sound.playThrow(false);run.addSpear(launch,velocity,false);
            button.remove();
          };
          document.getElementById(button.id)?.remove();document.body.appendChild(button);
          const watch=()=>{if(!isDevSandbox()||!run.wolves.includes(w)||!button.isConnected){button.remove();return;}requestAnimationFrame(watch);};
          requestAnimationFrame(watch);
        }else panels.effects.toast('不要出手，最后一只扑脸不触发击杀特效');
        return;
      }
      if(kind.startsWith('hit-')){
        profile.weapon='spear';profile.party=[];profile.frontPlan='';profile.blueprints=[];profile.itemTraining={};
        run.post=OUTPOSTS[5];run.waves=run.post.nights;openBattleTerrain();startRun(run.waves.length-1);
        run.waveSpawnCursor=run.waves[run.waveIndex].spawns.length;
        const pairs={'hit-few':['straight','strafe'],'hit-armor':['armor','elite'],
          'hit-flank':['armor','armor'],'hit-special':['breaker','howler'],'hit-boss':['alpha','boss']};
        const types=pairs[kind]||['howler','armor','strafe','elite','straight','breaker','strafe','straight','strafe','straight','elite','straight'];
        const dense=kind==='hit-pack';
        const flank=kind==='hit-flank', targets=[];
        types.forEach((type,i)=>{
          const x=dense?(i%4-1.5)*1.8:(i===0?-1.37:1.37), z=dense?-9-Math.floor(i/4)*1.7:-7.7;
          const w=run.spawnWolf({type,x,fixedX:x,startZ:flank&&i===1?-9.4:z,hp:14,speed:flank&&i===1?1.3:dense?.7:.42,crosses:flank&&i===1?1:type==='armor'?0:undefined});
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
            if(!isDevSandbox()||run.phase!=='playing')return;
            const type=dense?(i===0?'howler':'straight'):types[i];
            const w=flank?targets[i]:run.wolves.find(w=>w.type===type);
            if(!w||!run.wolves.includes(w)||(flank&&i===1&&w.state!=='exposed'))return;
            const head=new THREE.Vector3(),body=new THREE.Vector3();
            w.body.root.updateWorldMatrix(true,true);w.body.getHitCenters(head,body);
            const launch=body.clone().add(new THREE.Vector3((w.x<0?-1:1)*.24,.035,2.5));
            const velocity=body.clone().sub(launch).normalize().multiplyScalar(29);velocity.y+=.4;
            sound.unlock();sound.playThrow(dense&&i===0);
            run.addSpear(launch,velocity,dense&&i===0);
          };
          controls.appendChild(button);
        }
        document.body.appendChild(controls);
        const watch=()=>{
          if(!isDevSandbox()||run.phase!=='playing'||run.post.id!==6||!controls.isConnected){controls.remove();return;}
          if(flank){
            const side=controls.children[1], ready=run.wolves.includes(targets[1])&&targets[1].state==='exposed';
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
        run.post=OUTPOSTS[boss?9:0];run.waves=run.post.nights;openBattleTerrain();startRun(run.waves.length-1);
        // An actual live spear hit through the battle loop, not an animation replay.
        run.waveSpawnCursor=run.waves[run.waveIndex].spawns.length;
        const wolf=run.spawnWolf({type:boss?'boss':'straight',x:boss?.9:-.54,startZ:boss?-8.9:-7.6,speed:0,hp:1});
        const head=new THREE.Vector3(),body=new THREE.Vector3();
        wolf.body.root.updateWorldMatrix(true,true);wolf.body.getHitCenters(head,body);
        const launch=body.clone().add(new THREE.Vector3(boss?-1.2:1.3,.12,3.45));
        const velocity=body.clone().sub(launch).normalize().multiplyScalar(29);velocity.y+=.7;
        run.addSpear(launch,velocity,true);
        return;
      }
      if(kind==='fresh'){run.post=OUTPOSTS[0];run.waves=run.post.nights;openBattleTerrain();startRun(0);return;}
      if(kind==='before-island'||kind==='equipment-guide'||kind==='max'){openMap('map');return;}
      if(kind==='interest-two'){
        run.daily=false;run.post=OUTPOSTS[3];endlessMod=null;run.waves=run.post.nights;
        openBattleTerrain();startRun(0);
        run.embers=10;run.embersEarned=10;run.nightInterestPrincipal=10;
        loot.spawnCrystal(0,-3,12,{life:60,beam:true,scale:1.35});
        updateHud();return;
      }
      if(kind.startsWith('reveal')){
        const tier=Number(kind.slice(-1));
        run.daily=true;run.post=OUTPOSTS[2];
        endlessMod=CHALLENGE_MODIFIERS.find(m=>m.tier===tier);
        run.waves=createChallengeStages(endlessMod);openBattleTerrain();startRun(run.waves.length-1);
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
      run.daily = false;
      run.post = OUTPOSTS[kind === 'choice' ? 6 : 0];
      endlessMod = null;
      run.waves = run.post.nights;
      openBattleTerrain();
      document.body.classList.remove('view-map');
      if (kind === 'reward' || kind === 'choice') {
        profile.cleared = kind === 'choice' ? 6 : 0;
        profile.armory = [];
        startRun(run.waves.length-1);
        run.kills = 24;
        endRun(true);
      } else {
        startRun(0);
        if (kind === 'camp') {
          run.nightInterestPrincipal = 10;
          run.nightPickedCrystals = 12;
          run.embers = run.nightInterestPrincipal + run.nightPickedCrystals;
          openShop();
        }
      }
    },
    onAddTickets: (amount) => { if (isDevSandbox()) { profile.tickets+=amount; panel?.render(); panels.effects.toast('沙盒招募券 +'+amount); } },
    onAddEmbers: (amount) => {
      run.embers += amount;
      run.embersEarned += amount;
      updateHud();
      if (run.phase === 'shop') renderShop();
    },
    onClearWave: () => {
      if (run.phase !== 'playing') return;
      run.endTutorial();
      run.lesson = null;
      run.dismissWolves();
      const night = run.waves[run.waveIndex];
      if (night) run.waveSpawnCursor = night.spawns.length;
      if (run.waveIndex + 1 >= run.waves.length) {
        endRun(true);
      } else {
        updateHud();
      }
    },
    onFullHeal: () => {
      run.fenceHp = MAX_FENCE_HP;
      updateHud();
    },
    onSpawnEnemy: (type) => {
      if (run.phase !== 'playing') return;
      const cfg = type === 'boss'
        ? { type: 'boss', x: 0, speed: 3.4, hp: 38, startZ: -32 }
        : type === 'armor'
          ? { type: 'armor', x: -1.8, speed: 4.5, startZ: -30, crosses: 2 }
          : type === 'howler'
            ? { type: 'howler', x: 1.8, speed: 4.4, startZ: -30 }
            : { type: 'breaker', x: 0, speed: 4.8, startZ: -30 };
      run.spawnWolf(cfg);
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
  if ((e.code === 'Space' || e.code === 'KeyR') && (run.phase === 'gameover' || run.phase === 'victory' || run.phase === 'title')) {
    e.preventDefault();
    openMap();
  }
});


window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  // Keep the next drag anchored to the same aim point after tablet rotation.
  if (window.emberHost) setAimScreen((1 + pointerNDC.x) * window.innerWidth / 2, (1 - pointerNDC.y) * window.innerHeight / 2);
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
  const checkpoint=!returnToMap && (run.phase==='playing'||run.phase==='shop') ? loadRunCheckpoint() : null;
  const matching=checkpoint && checkpoint.postId===run.post.id &&
    Boolean(checkpoint.daily)===run.daily && checkpoint.waveIndex>=0 && checkpoint.waveIndex<run.waves.length-1;
  try {
    await ready;
    resetAimGesture();
    setKeepScreenOn(false);
    panels.show(null);
    table?.hide?.();
    // Do not settle another run, erase a checkpoint, or overwrite earned rewards during recovery.
    if(matching) resumeFromCheckpoint(checkpoint);
    else {
      run.clear();
      run.phase='gameover';
      if(!returnToMap && !profile.cleared){
        run.daily=false;endlessMod=null;run.post=OUTPOSTS[0];run.waves=run.post.nights;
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
  if(run.phase!=='playing')hitMark.style.display='none';
  rafId=null;
  if(!canAnimate()) return;
  try {
    animateFrame(now);
    if (composite) {
      if ((run.phase === 'reading' || run.phase === 'victory' || run.phase === 'gameover') && !panels.showcaseRect)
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
  panels.showHud(run.phase === 'playing');
  const rawDt = Math.min(0.05, (now - prevTime) / 1000);
  prevTime = now;
  const elapsed = now * 0.001;
  run.clock=elapsed;
  if (run.phase==='playing') readEncounter();
  const motif=table?.active?'map':run.phase==='shop'||run.phase==='upgrade'?'camp':
    (run.phase==='victory'||run.phase==='gameover')?resultMusic:
    run.phase==='playing'?(run.waves[run.waveIndex]?.kind==='boss'?'boss':'battle'):null;
  if(settingsLoaded && !sound.scoreFailed){
    try {
      sound.score.update(sound.ctx,sound.musicOff?null:motif,run.wolves.length>=4||run.waveIndex===run.waves.length-1);
    } catch(err) {
      sound.scoreFailed=true;
      sound.score.stop();
      console.warn('背景音乐暂不可用',err);
    }
  }
  if (run.phase==='reading') return;
  updateEnemyIntel();
  if(table?.active) { table.render(rawDt,now); return; }
  if (run.phase==='victory' || run.phase==='gameover') {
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

  hero.play(rawDt, elapsed, dt => updateEnvironment(dt, elapsed));

  // 教学晶石与磁吸提示的屏幕标记
  const marked = run.phase === 'playing' ? loot.tutorialCrystal() || run.magnetLesson : null;
  let crystal = null;
  if (marked) {
    tmpMark.copy(marked.mesh.position).project(camera);
    if (tmpMark.z < 1) crystal = {
      magnet: Boolean(run.magnetLesson),
      x: (tmpMark.x * .5 + .5) * window.innerWidth,
      y: (.5 - tmpMark.y * .5) * window.innerHeight,
    };
  }

  if (run.phase === 'playing') panels.paintEffects({
    combo:run.killCombo, comboTime:run.killComboTimer, bars: enemyBars(), crystal, tutorial: run.tutorialTipShown && run.tutorialStage === 1,
    lessonAge: Math.max(0,run.tutorialTipTimer-.7)*1000, intel: lastIntel, flash: view.damageFlash,
  }, now);
  renderer.render(scene, camera);
  paintHitMark(now);
}

startLoop();
