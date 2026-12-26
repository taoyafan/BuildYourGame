import {
  REVIVE_MIN_DIST,
  createFlightState,
  resetRun,
  pendingLesson,
  restartLesson,
  reviveRun,
  resumeFromReady,
  stepFlight,
  getTutorialDemoInput,
} from './flight-physics.js';
import { createScene3D } from './scene3d.js';
import { createCanvasUI } from './canvas-ui.js';
import { captureCompositePoster, captureRecordPoster, snapshotHeroScene, createHighlightRecorder, exportHighlight } from './recorder.js';
import { unlockAudio, setMuted, startMusic, stopMusic, playFlap, playDragWarn, playRingBoost, playCrash } from './audio.js';
import {
  PLATFORM_ID,
  readStorage,
  writeStorage,
  applySafeAreaLayout,
  getFollowAnchor,
  keepScreenOn,
  vibrate,
  checkAuthorFollowed,
  triggerNoteRevive,
  triggerPhotoNote,
  triggerCommentChoice,
  encodeMainBoardScore,
  formatBoardScore,
  submitBoards,
  fetchBoard,
  fetchBestRankBadge,
} from './platform.js';

const IS_TOY = PLATFORM_ID === 'bilibili';
const STATS_KEY = 'wing-flight.stats.v1';
const ENABLE_FOLLOW_GATE = true;
const FREE_CHALLENGE_RUNS = 2;
const INTRO_POLL = 'fly-to-work';
const $ = (id) => document.getElementById(id);

const els = {
  canvas: $('stage'),
  uiCanvas: $('ui-layer'),
  screenTitle: $('screen-title'),
  btnStart: $('btn-start'),
  btnSound: $('btn-sound'),
  btnRankTitle: $('btn-rank-title'),
  btnRankResult: $('btn-rank-result'),
  titleBest: $('title-best'),
  modalFollow: $('modal-follow'),
  followArrow: $('follow-arrow'),
  followArrowTxt: $('follow-arrow-txt'),
  followStep1: $('follow-step-1'),
  followDesc: $('follow-desc'),
  modalRevive: $('modal-revive'),
  reviveTitle: $('revive-title'),
  reviveDesc: $('revive-desc'),
  reviveCanvas: $('revive-preview-canvas'),
  btnReviveNote: $('btn-revive-note'),
  btnReviveSkip: $('btn-revive-skip'),
  modalIntroVote: $('modal-intro-vote'),
  introVoteChoices: $('intro-vote-choices'),
  btnVoteClose: $('btn-vote-close'),
  voteForm: $('vote-custom'),
  voteAnswer: $('vote-answer'),
  voteHint: $('vote-hint'),
  modalResult: $('modal-result'),
  resultBadge: $('result-badge'),
  resultHeadline: $('result-headline'),
  statTime: $('stat-time'),
  statRings: $('stat-rings'),
  statBest: $('stat-best'),
  btnRetry: $('btn-retry'),
  quickCommentChips: $('quick-comment-chips'),
  modalLike: $('modal-like'),
  btnLikeGo: $('btn-like-go'),
  btnLikeSkip: $('btn-like-skip'),
  modalRecord: $('modal-record'),
  recordBadge: $('record-badge'),
  recordHeadline: $('record-headline'),
  recordPoster: $('record-poster'),
  btnRecordNote: $('btn-record-note'),
  btnRecordComment: $('btn-record-comment'),
  btnRecordRetry: $('btn-record-retry'),
  btnRecordRank: $('btn-record-rank'),
  modalRank: $('modal-rank'),
  rankBoardTabs: $('rank-board-tabs'),
  rankTabs: $('rank-tabs'),
  btnRankClose: $('btn-rank-close'),
  rankMy: $('rank-my'),
  rankList: $('rank-list'),
};

const state = createFlightState();
const scene3d = createScene3D(els.canvas);
const canvasUI = createCanvasUI(els.uiCanvas);
const recorder = createHighlightRecorder(els.canvas, els.uiCanvas, !IS_TOY);
scene3d.rebuildCourseMeshes(state.course);

const profile = {
  runs: 0,
  challengeRuns: 0,
  bestDist: 0,
  bestTime: null,
  totalFlightSec: 0,
  followUnlocked: false,
  seenPoll: '',
  likePromptShown: false,
  tutPass: { climb: 0, right: 0 },
};

let lastPosterDataUrl = '';
let lastHeroCanvas = null;
let lastRunClip = null;
let previewClip = null;
let previewStart = 0;
let previewFrame = -1;
let videoData = null;
let toastText = '';
let toastTimer = 0;
let flapSoundCooldown = 0;
let dragSoundCooldown = 0;

function formatTimer(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const d = Math.floor((sec - Math.floor(sec)) * 10);
  return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s + '.' + d;
}

function formatBestText() {
  return Math.floor(profile.bestDist) + 'm';
}

function positionFollowArrow() {
  if (IS_TOY) return;
  const anchor = getFollowAnchor();
  const isCapsule = anchor.mode === 'capsule';
  if (els.followStep1) {
    els.followStep1.innerHTML = isCapsule
      ? '点击屏幕右上角 <strong>「···」</strong> → 点击 <strong>关注作者</strong>'
      : '点击屏幕右上角 <strong>人物头像图标</strong> → 点击 <strong>关注作者</strong>';
  }
  els.followArrowTxt.textContent = isCapsule ? '点这里「···」关注作者' : '点这里人物图标关注作者';
  if (anchor.rect) {
    const r = anchor.rect;
    const centerX = isCapsule ? r.left + r.width * 0.25 : r.left + r.width * 0.5;
    els.followArrow.style.top = Math.ceil(r.bottom + 8) + 'px';
    els.followArrow.style.right = 'auto';
    els.followArrow.style.left = Math.max(12, Math.min(window.innerWidth - 176, Math.round(centerX - 80))) + 'px';
  }
}

function showToast(msg, duration) {
  toastText = msg || '';
  toastTimer = duration || 1.6;
}

async function loadProfile() {
  const raw = await readStorage(STATS_KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        profile.runs = Number(parsed.runs) || 0;
        // 旧存档只有总局数，无法区分教学尝试，保留全部免费挑战。
        profile.challengeRuns = Number(parsed.challengeRuns) || 0;
        profile.bestDist = Number(parsed.bestDist) || 0;
        profile.bestTime = typeof parsed.bestTime === 'number' ? parsed.bestTime : null;
        profile.totalFlightSec = Number(parsed.totalFlightSec) || 0;
        profile.followUnlocked = !!parsed.followUnlocked;
        profile.seenPoll = parsed.seenPoll || '';
        profile.likePromptShown = !!parsed.likePromptShown;
        if (parsed.tutPass && typeof parsed.tutPass === 'object') {
          profile.tutPass.climb = Number(parsed.tutPass.climb) || 0;
          profile.tutPass.right = Number(parsed.tutPass.right) || 0;
        }
      }
    } catch (e) {}
  }
  // 冷启动检查一次真实关注状态（关注后退出重进立即生效）
  if (!IS_TOY) {
    const follow = await checkAuthorFollowed();
    if (follow.supported && follow.followed) {
      profile.followUnlocked = true;
      await saveProfile();
    }
  }
  els.titleBest.textContent = '最佳：' + formatBestText();

  if (!IS_TOY && profile.seenPoll !== INTRO_POLL && state.phase === 'title') {
    profile.seenPoll = INTRO_POLL;
    els.modalIntroVote.classList.remove('hidden');
    window.setTimeout(() => els.btnVoteClose.classList.remove('hidden'), 5000);
    await saveProfile();
  }
}

async function saveProfile() {
  await writeStorage(STATS_KEY, profile);
  els.titleBest.textContent = '最佳：' + formatBestText();
}

// --- 纯 Canvas 原生多点 TouchEvent + 桌面鼠标（左右半屏绝对位置映射 + 顶部奖杯命中） ---
const activeTouchId = { left: null, right: null };
const mouseDownSide = { left: false, right: false };
const keys = {};

function clearFlightInput() {
  activeTouchId.left = null;
  activeTouchId.right = null;
  mouseDownSide.left = false;
  mouseDownSide.right = false;
  toastTimer = 0;
  toastText = '';
  for (const key of Object.keys(keys)) keys[key] = false;
}

// 只响应回到游戏后的新按下动作。旧触点、松手和排行榜点击都不会解除悬停。
function resumeIfReady() {
  if (state.phase !== 'ready') return;
  startMusic();
  if (resumeFromReady(state)) {
    showToast('稳住双翅，穿过金环！', 1.1);
  }
}

function setTarget(side, val) {
  if (side === 'left') state.leftTarget = val;
  else state.rightTarget = val;
}

els.uiCanvas.addEventListener('touchstart', (e) => {
  if (state.phase !== 'flying' && state.phase !== 'ready') return;
  e.preventDefault();
  unlockAudio();
  const halfW = window.innerWidth * 0.5;
  for (let i = 0; i < e.changedTouches.length; i++) {
    const t = e.changedTouches[i];
    if (canvasUI.hitRankButton(t.clientX, t.clientY)) {
      openRankModal();
      continue;
    }
    const side = t.clientX < halfW ? 'left' : 'right';
    if (activeTouchId[side] === null) {
      resumeIfReady();
      activeTouchId[side] = t.identifier;
      setTarget(side, canvasUI.yToTarget(side, t.clientY));
    }
  }
}, { passive: false });

els.uiCanvas.addEventListener('touchmove', (e) => {
  if (state.phase !== 'flying') return;
  e.preventDefault();
  for (let i = 0; i < e.changedTouches.length; i++) {
    const t = e.changedTouches[i];
    if (t.identifier === activeTouchId.left) {
      setTarget('left', canvasUI.yToTarget('left', t.clientY));
    } else if (t.identifier === activeTouchId.right) {
      setTarget('right', canvasUI.yToTarget('right', t.clientY));
    }
  }
}, { passive: false });

function handleTouchEnd(e) {
  for (let i = 0; i < e.changedTouches.length; i++) {
    const id = e.changedTouches[i].identifier;
    if (id === activeTouchId.left) {
      activeTouchId.left = null;
      state.leftTarget = 0;
    } else if (id === activeTouchId.right) {
      activeTouchId.right = null;
      state.rightTarget = 0;
    }
  }
}
els.uiCanvas.addEventListener('touchend', handleTouchEnd);
els.uiCanvas.addEventListener('touchcancel', handleTouchEnd);

els.uiCanvas.addEventListener('mousedown', (e) => {
  if (state.phase !== 'flying' && state.phase !== 'ready') return;
  e.preventDefault();
  unlockAudio();
  if (canvasUI.hitRankButton(e.clientX, e.clientY)) {
    openRankModal();
    return;
  }
  const side = e.clientX < window.innerWidth * 0.5 ? 'left' : 'right';
  resumeIfReady();
  mouseDownSide[side] = true;
  setTarget(side, canvasUI.yToTarget(side, e.clientY));
});

window.addEventListener('mousemove', (e) => {
  if (mouseDownSide.left) setTarget('left', canvasUI.yToTarget('left', e.clientY));
  if (mouseDownSide.right) setTarget('right', canvasUI.yToTarget('right', e.clientY));
});

window.addEventListener('mouseup', () => {
  if (mouseDownSide.left) {
    mouseDownSide.left = false;
    state.leftTarget = 0;
  }
  if (mouseDownSide.right) {
    mouseDownSide.right = false;
    state.rightTarget = 0;
  }
});

// 全局禁止非输入框的 iOS 长按选中、上下文菜单与双指缩放
function preventNonInputSelect(e) {
  const tag = e.target && e.target.tagName ? e.target.tagName.toUpperCase() : '';
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;
  e.preventDefault();
}
document.addEventListener('selectstart', preventNonInputSelect);
document.addEventListener('contextmenu', preventNonInputSelect);
document.addEventListener('gesturestart', preventNonInputSelect);

// 桌面端键盘调试支持（W/S 控左翅，↑/↓ 控右翅）
window.addEventListener('keydown', (e) => {
  if (state.phase === 'ready') {
    if (e.repeat || !els.modalRank.classList.contains('hidden')) return;
    if (['KeyW', 'KeyS', 'ArrowUp', 'ArrowDown'].includes(e.code)) resumeIfReady();
  }
  keys[e.code] = true;
});
window.addEventListener('keyup', (e) => {
  keys[e.code] = false;
});

function applyKeyboardInput(dt) {
  if (state.phase !== 'flying') return;
  const speed = 5.2 * dt;
  if (activeTouchId.left === null && !mouseDownSide.left) {
    if (keys.KeyW) state.leftTarget = Math.min(1, state.leftTarget + speed);
    else if (keys.KeyS) state.leftTarget = Math.max(-1, state.leftTarget - speed);
  }
  if (activeTouchId.right === null && !mouseDownSide.right) {
    if (keys.ArrowUp) state.rightTarget = Math.min(1, state.rightTarget + speed);
    else if (keys.ArrowDown) state.rightTarget = Math.max(-1, state.rightTarget - speed);
  }
}

function clearVideoPreview() {
  if (previewClip) previewClip.cancelled = true;
  previewClip = null;
  videoData = null;
}

function drawReplay(now) {
  const elapsed = Math.max(0, now - previewStart);
  const index = Math.floor(elapsed * previewClip.fps / 1000) % previewClip.count;
  if (index === previewFrame) return;
  previewClip.draw(els.reviveCanvas.getContext('2d'), index);
  previewFrame = index;
}

async function prepareReplay(clip) {
  if (IS_TOY) {
    els.btnReviveNote.disabled = false;
    els.btnReviveNote.textContent = '分享给好友，继续飞';
    els.reviveDesc.textContent = '每局可续飞一次。回到金环前，准备好再起飞。';
    return;
  }
  els.btnReviveNote.disabled = true;
  els.btnReviveNote.textContent = '正在生成视频…';
  els.reviveDesc.textContent = '发视频笔记，回到金环前，准备好再飞。';
  const data = await exportHighlight(clip);
  if (clip !== previewClip) return;
  videoData = data;
  els.btnReviveNote.disabled = false;
  els.btnReviveNote.textContent = data ? '发视频笔记 · 继续飞' : '重新生成视频';
  if (!data) els.reviveDesc.textContent = '视频生成失败，可以重试或直接看结算。';
}

function hideAllModals() {
  els.screenTitle.classList.add('hidden');
  els.modalFollow.classList.add('hidden');
  els.modalRevive.classList.add('hidden');
  els.modalIntroVote?.classList.add('hidden');
  els.modalResult.classList.add('hidden');
  els.modalLike?.classList.add('hidden');
  els.modalRecord.classList.add('hidden');
  els.modalRank.classList.add('hidden');
  clearVideoPreview();
}

function isTutorialMastered() {
  return profile.tutPass.climb >= 1 && profile.tutPass.right >= 1;
}

let starting = false;
async function tryStartNewRun() {
  if (starting) return;
  starting = true;
  try {
    await startAfterCheck();
  } finally {
    starting = false;
  }
}

async function startAfterCheck() {
  unlockAudio();
  await profileReady;
  const skipTutorial = isTutorialMastered();
  if (ENABLE_FOLLOW_GATE && skipTutorial && profile.challengeRuns >= FREE_CHALLENGE_RUNS && !profile.followUnlocked) {
    const checkingAgain = !els.modalFollow.classList.contains('hidden');
    if (IS_TOY && checkingAgain) els.followDesc.textContent = '正在确认关注状态…';
    const check = await checkAuthorFollowed();
    if (check.supported && !check.followed) {
      hideAllModals();
      positionFollowArrow();
      if (IS_TOY) {
        els.followDesc.textContent = checkingAgain
          ? '还没检测到关注。点顶部的「关注」后，稍等一下再试。'
          : '两局免费挑战已用完。点击顶部「关注」，就能无限挑战。';
      } else {
        els.followDesc.textContent = '作者也是想飞着下班的打工人，业余熬夜才做出来。不收费也没广告，点个免费关注就能一直畅玩，还能追更我做的新奇小游戏～';
      }
      els.modalFollow.classList.remove('hidden');
      return;
    }
    // Toy 权限未开通时只放行本局，后续可重新检测。
    if (!IS_TOY || check.supported) {
      profile.followUnlocked = true;
      await saveProfile();
    }
  }

  hideAllModals();
  clearFlightInput();
  lastHeroCanvas = null;
  lastRunClip = null;
  const firstLaunch = state.phase === 'title';
  resetRun(state, skipTutorial);
  state.tutPass = profile.tutPass;
  scene3d.rebuildCourseMeshes(state.course);
  keepScreenOn(true);
  if (firstLaunch) {
    els.uiCanvas.after(els.btnSound);
    state.phase = 'launch';
    state.launchProgress = 0;
  } else {
    startMusic();
    beginFlight();
  }
}

function beginFlight() {
  state.phase = 'flying';
  const lesson = pendingLesson(state);
  if (lesson && lesson.id > 0) restartLesson(state, lesson);
  recorder.start();
}

let lastRecordPosterDataUrl = '';
let lastRecordBadgeText = '';

async function recordRun(practice = false) {
  const dist = Math.floor(state.maxDist);
  const prevBest = Math.floor(profile.bestDist);
  const isNewPersonalBest = dist > prevBest && dist >= 25;

  profile.runs += 1;
  // 按开局时的赛道结算。首次穿完教学环后继续飞，整局仍算教学。
  if (state.course.skipTutorial) profile.challengeRuns += 1;
  profile.totalFlightSec += state.elapsed;
  if (dist > profile.bestDist) profile.bestDist = dist;
  await saveProfile();

  if (IS_TOY && practice) return;
  const mainScore = encodeMainBoardScore({ distance: profile.bestDist });
  await submitBoards({
    mainScore,
    totalRuns: profile.runs,
    totalFlightSec: profile.totalFlightSec,
  });
  return { dist, isNewPersonalBest };
}

async function finalizeRun() {
  const { dist, isNewPersonalBest } = await recordRun();
  // 仅当刷新个人纪录或单局飞出 >= 50m 时查询四榜看是否进入前列
  let rankBadge = null;
  if (isNewPersonalBest || dist >= 50) {
    rankBadge = await fetchBestRankBadge();
  }
  return { dist, isNewPersonalBest, rankBadge };
}

function showResultOrRecord(summary) {
  hideAllModals();
  const dist = summary ? summary.dist : Math.floor(state.maxDist);
  const rankBadge = summary ? summary.rankBadge : null;
  const isNewPersonalBest = summary ? summary.isNewPersonalBest : false;

  // 破纪录或进入日/周/月/总榜前 20 -> 弹出独立金色荣耀贺卡页（带专属战绩宣传图，不放失败视频）
  if (rankBadge || isNewPersonalBest) {
    const title = rankBadge
      ? '🏆 冲上' + rankBadge.label + '第 ' + rankBadge.rank + ' 名！'
      : '🔥 刷新个人纪录！';
    lastRecordBadgeText = title;
    lastRecordPosterDataUrl = captureRecordPoster(els.canvas, {
      dist,
      rings: state.ringsPassed,
      badgeTitle: title,
      footer: IS_TOY ? '来 B 站玩《我要飞着下班》' : undefined,
      heroCanvas: lastHeroCanvas,
      clip: lastRunClip,
    });
    els.recordBadge.textContent = title;
    els.recordHeadline.textContent = '飞出 ' + dist + 'm · 连钻 ' + state.ringsPassed + ' 环';
    els.recordPoster.src = lastRecordPosterDataUrl;
    els.modalRecord.classList.remove('hidden');
    return;
  }

  // 累计飞行满 90 秒或玩满 5 局后，在普通结算时弹出一次性委婉求赞卡片
  if (!IS_TOY && !profile.likePromptShown && (profile.totalFlightSec >= 90 || profile.runs >= 5)) {
    profile.likePromptShown = true;
    saveProfile();
    els.modalLike.classList.remove('hidden');
    return;
  }

  // 普通翻车局 -> 极简清爽结算 + 底部轻量 3 吐槽胶囊
  els.resultBadge.textContent = '💥 坠机了';
  els.resultBadge.classList.remove('win');
  els.resultHeadline.textContent = '本局飞出 ' + dist + 'm';
  els.statTime.textContent = formatTimer(state.elapsed);
  els.statRings.textContent = String(state.ringsPassed);
  els.statBest.textContent = formatBestText();
  els.modalResult.classList.remove('hidden');
}

// 失败时复用真实飞行场景和物理，仅以隔离状态演示；不计成绩、不写存档、不拍进复活录像。
let lessonDemo = null;
const demoBanner = document.createElement('div');
demoBanner.id = 'lesson-demo-banner';
demoBanner.className = 'lesson-demo-banner hidden';
const demoLabel = document.createElement('strong');
demoLabel.textContent = '动作演示 · 看它怎么飞';
const demoSkip = document.createElement('button');
demoSkip.type = 'button';
demoSkip.textContent = '再试一次';
demoBanner.append(demoLabel, demoSkip);
document.body.appendChild(demoBanner);

function finishLessonDemo() {
  if (!lessonDemo) return;
  const lesson = lessonDemo.lesson;
  lessonDemo = null;
  demoBanner.classList.add('hidden');
  clearFlightInput();
  restartLesson(state, lesson);
  scene3d.rebuildCourseMeshes(state.course);
  recorder.start();
  showToast('你来试试，练习不限次数', 1.8);
}
demoSkip.onclick = finishLessonDemo;

function startLessonDemo(lesson) {
  clearFlightInput();
  recorder.stop();
  const example = createFlightState();
  resetRun(example, false, state.course.runSeed);
  const target = example.course.rings.find(r => r.id === lesson.id);
  if (!target) {
    restartLesson(state, lesson);
    scene3d.rebuildCourseMeshes(state.course);
    recorder.start();
    return;
  }
  restartLesson(example, target);
  lessonDemo = { lesson, example, target, lead: .38, clock: 0, carry: 0, hold: 0, done: false };
  demoLabel.textContent = '动作演示 · 看它怎么飞';
  demoBanner.classList.remove('hidden');
  scene3d.rebuildCourseMeshes(example.course);
}

function drawLessonDemo(now, dt) {
  const d = lessonDemo;
  if (!d) return;
  if (d.lead > 0) {
    d.lead -= dt;
    if (d.lead <= 0) resumeFromReady(d.example);
  } else if (d.done) {
    d.hold += dt;
    if (d.hold >= .65) { finishLessonDemo(); return; }
  } else {
    d.carry += dt;
    while (d.carry >= 1/60 && !d.done) {
      d.carry -= 1/60;
      d.clock += 1000/60;
      const controls = getTutorialDemoInput(d.target.tutorial, d.clock);
      d.example.leftTarget = controls.left;
      d.example.rightTarget = controls.right;
      stepFlight(d.example, 1/60, {
        onCourseExtended: () => scene3d.rebuildCourseMeshes(d.example.course),
        onRing: ring => {
          if (ring.id !== d.target.id) return;
          d.done = true;
          scene3d.triggerRingBurst(ring.x, ring.y, ring.z, ring.r, false);
          demoLabel.textContent = '成功穿环 · 轮到你啦';
        },
        onCrash: () => { d.done = true; },
      });
      if (d.clock > 9000) d.done = true;
    }
  }
  scene3d.updateVisuals(d.example, dt);
  canvasUI.render(d.example, {left:true,right:true}, '', now, d.target.tutorial);
}

function onRunCrashed(reason) {
  stopMusic();
  playCrash();
  vibrate('heavy');
  scene3d.triggerShake(0.32);
  scene3d.spawnFeathers(state.x, state.y, state.z, 20, 7.5);
  showToast(reason, 1.3);

  const lesson = pendingLesson(state);
  if (lesson) {
    // 记录真实尝试，重练不等排行榜请求，也不进入发笔记或结算流程。
    void recordRun(true);
    window.setTimeout(() => {
      startLessonDemo(lesson);
    }, 550);
    return;
  }

  const dist = Math.floor(state.maxDist);

  // 延迟 0.55 秒看清爆羽毛定格后抽取撞击前约 1 秒高光帧作封面与视频回放
  window.setTimeout(async () => {
    const clip = recorder.stop();
    lastRunClip = clip;
    lastPosterDataUrl = captureCompositePoster(els.canvas, els.uiCanvas, {
      dist,
      rings: state.ringsPassed,
      reason: IS_TOY ? '来 B 站挑战我，看看谁先飞到家！' : reason,
      heroCanvas: lastHeroCanvas,
      clip,
    });
    const canRevive = !state.revivedThisRun &&
      (IS_TOY || dist >= REVIVE_MIN_DIST || state.ringsPassed >= 1);

    if (canRevive && clip) {
      previewClip = clip;
      previewStart = performance.now();
      previewFrame = -1;
      drawReplay(previewStart);
      els.reviveTitle.textContent = '飞了 ' + dist + 'm，还能再飞一次！';
      els.btnReviveSkip.disabled = false;
      els.modalRevive.classList.remove('hidden');
      prepareReplay(clip);
    } else {
      const summary = await finalizeRun();
      showResultOrRecord(summary);
    }
  }, 550);
}

// 静音偏好独立保存，读取较慢时优先采用玩家刚刚按下的选择。
const MUTE_KEY = 'wing-flight.muted';
let muted = false;
let soundChanged = false;
function applySoundSetting(value) {
  muted = value;
  setMuted(value);
  els.btnSound.setAttribute('aria-pressed', String(value));
  els.btnSound.title = value ? '开启声音' : '静音';
}
readStorage(MUTE_KEY).then(raw => {
  if (!soundChanged) applySoundSetting(raw === '1');
});
els.btnSound.addEventListener('click', () => {
  soundChanged = true;
  applySoundSetting(!muted);
  writeStorage(MUTE_KEY, muted ? '1' : '0');
});

// --- 按钮事件 ---
els.btnStart.addEventListener('click', () => {
  tryStartNewRun();
});

els.btnRetry.addEventListener('click', () => {
  tryStartNewRun();
});

if (IS_TOY) {
  $('btn-check-follow').addEventListener('click', tryStartNewRun);
  $('btn-revive-retry').addEventListener('click', async () => {
    if (!previewClip) return;
    clearVideoPreview();
    await recordRun();
    tryStartNewRun();
  });
  $('btn-follow-home').addEventListener('click', () => {
    if (starting) return;
    hideAllModals();
    state.phase = 'title';
    els.titleBest.before(els.btnSound);
    els.screenTitle.classList.remove('hidden');
  });
}

els.btnReviveNote.addEventListener('click', async () => {
  if (!previewClip || els.btnReviveNote.disabled) return;
  if (!IS_TOY && !videoData) return prepareReplay(previewClip);
  const dist = Math.floor(state.maxDist);
  els.btnReviveNote.disabled = true;
  els.btnReviveSkip.disabled = !IS_TOY;
  const clip = previewClip;
  els.btnReviveNote.textContent = IS_TOY ? '正在打开分享…' : '正在打开视频编辑页…';
  const res = await triggerNoteRevive(IS_TOY ? { posterDataUrl: lastPosterDataUrl } : {
    videoBase64: videoData,
    coverDataUrl: lastPosterDataUrl,
    title: '飞了' + dist + '米两只手打架翻车了😭',
    content: '我要飞着下班！结果左手控左翅右手控右翅，看着超简单飞了' +
      dist + 'm直接一头栽下去了🫠 你们能飞多远？ #我要飞着下班 #小红书小游戏 #打工人摸鱼',
  });
  if (clip !== previewClip) return;
  els.btnReviveSkip.disabled = false;
  if (res.ok) {
    hideAllModals();
    clearFlightInput();
    reviveRun(state);
  } else if (IS_TOY) {
    els.btnReviveNote.disabled = !!res.unsupported;
    els.btnReviveNote.textContent = res.unsupported ? '当前环境不支持分享' : '重新分享，继续飞';
    els.reviveDesc.textContent = toyShareError(res);
  } else {
    els.btnReviveNote.disabled = false;
    els.btnReviveNote.textContent = '发视频笔记 · 继续飞';
    els.reviveDesc.textContent = res.unsupported ? '当前平台不支持发视频笔记续飞，可以直接看结算。'
      : res.cancelled ? '已取消，视频还在，可以重新打开。'
      : '视频编辑页未打开，可以重试或直接看结算。';
  }
});

els.btnReviveSkip.addEventListener('click', () => {
  if (!previewClip) return;
  els.btnReviveSkip.disabled = true;
  els.btnReviveNote.disabled = true;
  clearVideoPreview();
  finalizeRun().then((summary) => showResultOrRecord(summary));
});

function toyShareError(res) {
  if (res.unsupported) return '请在支持分享的哔哩哔哩 App 中打开。';
  return res.cancelled ? '已取消分享，可以再试一次。' : '分享面板未打开，请重试。';
}

if (IS_TOY) {
  function bindShare(button, tip, poster) {
    const prompt = tip.textContent;
    button.addEventListener('click', async () => {
      button.disabled = true;
      const res = await triggerPhotoNote({ posterDataUrl: poster() });
      button.disabled = false;
      tip.textContent = res.ok ? prompt : toyShareError(res);
    });
  }
  bindShare($('btn-share-result'), $('toy-result-tip'), () => lastPosterDataUrl);
  bindShare(els.btnRecordNote, $('toy-record-tip'), () => lastRecordPosterDataUrl);
  bindShare($('btn-invite'), $('toy-record-tip'), () => null);
} else {
  bindNoteActions();
}

function bindNoteActions() {
  // 选项只打开草稿。评论区是否成功跳转与用户是否发送分开处理。
  let openingComment = false;
  function closeIntroVote() {
    els.voteAnswer.blur();
    els.modalIntroVote.classList.add('hidden');
  }

  async function openIntroComment(answer) {
    if (!answer || openingComment) return;
    openingComment = true;
    const res = await triggerCommentChoice({ content: answer, posterDataUrl: '' });
    openingComment = false;
    if (res.preview) {
      els.voteHint.textContent = '浏览器预览 · 评论草稿 “' + answer + '”';
      els.voteHint.classList.remove('hidden');
      els.btnVoteClose.classList.remove('hidden');
    } else if (res.ok) {
      closeIntroVote();
    } else {
      els.voteHint.textContent = '评论区未打开，请重试或关闭投票';
      els.voteHint.classList.remove('hidden');
      els.btnVoteClose.classList.remove('hidden');
    }
  }

  els.modalIntroVote.addEventListener('click', (e) => {
    if (e.target === els.modalIntroVote) closeIntroVote();
  });
  els.btnVoteClose.addEventListener('click', closeIntroVote);
  els.introVoteChoices.addEventListener('click', (e) => {
    const btn = e.target.closest('.vote-choice');
    if (btn) openIntroComment(btn.textContent.trim());
  });
  els.voteAnswer.addEventListener('input', () => {
    els.voteForm.querySelector('button').disabled = !els.voteAnswer.value.trim();
  });
  els.voteForm.addEventListener('submit', (e) => {
    e.preventDefault();
    openIntroComment(els.voteAnswer.value.trim());
  });

  // 结算页 3 个轻吐槽快捷评论胶囊
  const QUICK_CHIPS = [
    (dist) => '《我要飞着下班》飞了' + dist + 'm又坠机了！左右手完全不听使唤，有没有大佬教教怎么稳住😭',
    (dist) => '刚飞出' + dist + 'm差半个翅膀漏环，血压上来了再来一把🫠',
    (_dist, best) => '本来只想摸鱼玩一局，结果飞到' + best + 'm根本停不下来，这游戏有点东西👍',
  ];

  els.quickCommentChips.addEventListener('click', async (e) => {
    const chip = e.target.closest('.quick-chip');
    if (!chip) return;
    const idx = Number(chip.getAttribute('data-chip'));
    const fn = QUICK_CHIPS[idx];
    if (!fn) return;
    const content = fn(Math.floor(state.maxDist), Math.floor(profile.bestDist));
    const res = await triggerCommentChoice({ content, posterDataUrl: lastPosterDataUrl });
    if (res.preview) showToast('浏览器预览评论：' + content.slice(0, 24) + '…', 2.0);
  });

  els.btnLikeGo.addEventListener('click', async () => {
    const content = '《我要飞着下班》真挺好玩的，不知不觉玩了好久，已经飞到' + Math.floor(profile.bestDist) + 'm了，给打工人作者点个赞❤️';
    els.modalLike.classList.add('hidden');
    const res = await triggerCommentChoice({ content, posterDataUrl: '' });
    if (res.preview) showToast('浏览器预览求赞评论：' + content.slice(0, 24) + '…', 2.0);
    else tryStartNewRun();
  });

  els.btnLikeSkip.addEventListener('click', () => {
    els.modalLike.classList.add('hidden');
    tryStartNewRun();
  });

  // 荣耀贺卡页双分享入口（发笔记炫耀 + 晒到评论区）
  els.btnRecordNote.addEventListener('click', async () => {
    const dist = Math.floor(state.maxDist);
    const res = await triggerPhotoNote({
      posterDataUrl: lastRecordPosterDataUrl,
      title: lastRecordBadgeText.replace(/[🏆🔥]/g, '').trim() + ' 飞出' + dist + '米！',
      content: '《我要飞着下班》' + lastRecordBadgeText + ' 一口气飞出 ' + dist +
        'm、连钻 ' + state.ringsPassed + ' 个金环！左手控左翅右手控右翅，谁来破我纪录？ #我要飞着下班 #小红书小游戏',
    });
    if (res.preview) {
      showToast('浏览器预览：已生成荣耀战绩笔记', 1.8);
    }
  });

  els.btnRecordComment.addEventListener('click', async () => {
    const dist = Math.floor(state.maxDist);
    const content = '《我要飞着下班》' + lastRecordBadgeText + ' 刚飞出 ' + dist +
      'm（连钻 ' + state.ringsPassed + ' 环），有谁能破我纪录？🪽';
    const res = await triggerCommentChoice({
      content,
      posterDataUrl: lastRecordPosterDataUrl,
    });
    if (res.preview) {
      showToast('浏览器预览评论草稿：' + content.slice(0, 26) + '…', 2.2);
    }
  });
}

els.btnRecordRetry.addEventListener('click', () => {
  tryStartNewRun();
});

let currentRankBoard = 1;
let currentRankPeriod = 'all';

function formatLocalBoardStat(board) {
  if (board === 2) return '我的累计飞行：' + formatBoardScore(2, profile.runs);
  if (board === 3) return '我的累计时长：' + formatBoardScore(3, profile.totalFlightSec);
  return '我的最好成绩：' + formatBoardScore(1, profile.bestDist);
}

async function loadRankView(board, period) {
  currentRankBoard = board === 2 || board === 3 ? board : 1;
  currentRankPeriod = period || 'all';
  const bTabs = els.rankBoardTabs.querySelectorAll('.rank-tab');
  for (let i = 0; i < bTabs.length; i++) {
    bTabs[i].classList.toggle('active', Number(bTabs[i].getAttribute('data-board')) === currentRankBoard);
  }
  const pTabs = els.rankTabs.querySelectorAll('.rank-tab');
  for (let i = 0; i < pTabs.length; i++) {
    pTabs[i].classList.toggle('active', pTabs[i].getAttribute('data-period') === currentRankPeriod);
  }
  els.rankMy.textContent = formatLocalBoardStat(currentRankBoard);
  els.rankList.innerHTML = '<div class="rank-empty">加载排行榜中…</div>';

  const res = await fetchBoard(currentRankBoard, currentRankPeriod);
  if (!res.supported) {
    els.rankList.innerHTML = '<div class="rank-empty">当前为本地预览或未开启排行榜，发布到平台后自动展示全服榜单。</div>';
    return;
  }
  if (res.my && res.my.status === 'EXACT') {
    els.rankMy.textContent = '我的排名：第 ' + res.my.rank + ' 名（' + formatBoardScore(currentRankBoard, res.my.score) + '）';
  }
  if (!res.list || res.list.length === 0) {
    els.rankList.innerHTML = '<div class="rank-empty">暂时还没有人上榜，快来抢第一名！</div>';
    return;
  }
  const rows = [];
  for (let i = 0; i < res.list.length; i++) {
    const item = res.list[i];
    const name = item.nickname ? String(item.nickname) : '神秘打工人';
    rows.push(
      '<div class="rank-row">' +
      '<span class="rank-pos' + (item.rank <= 3 ? ' top' : '') + '">#' + item.rank + '</span>' +
      '<span class="rank-name">' + escapeHtml(name) + '</span>' +
      '<span class="rank-val dist">' + formatBoardScore(currentRankBoard, item.score) + '</span>' +
      '</div>'
    );
  }
  els.rankList.innerHTML = rows.join('');
}

async function openRankModal() {
  els.modalRank.classList.remove('hidden');
  await loadRankView(currentRankBoard, 'all'); // 默认显示总榜
}

els.rankBoardTabs.addEventListener('click', (e) => {
  const tab = e.target.closest('.rank-tab');
  if (!tab) return;
  const b = Number(tab.getAttribute('data-board'));
  if (b) loadRankView(b, currentRankPeriod);
});

els.rankTabs.addEventListener('click', (e) => {
  const tab = e.target.closest('.rank-tab');
  if (!tab) return;
  const p = tab.getAttribute('data-period');
  if (p) loadRankView(currentRankBoard, p);
});

function escapeHtml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

els.btnRankTitle.addEventListener('click', openRankModal);
els.btnRankResult.addEventListener('click', openRankModal);
els.btnRecordRank.addEventListener('click', openRankModal);
els.btnRankClose.addEventListener('click', () => {
  els.modalRank.classList.add('hidden');
});

// --- 主循环 ---
window.addEventListener('resize', () => {
  scene3d.resize();
  canvasUI.resize();
});

const physicsEvents = {
  onFlap(side, strength) {
    if (flapSoundCooldown <= 0) {
      playFlap(strength);
      vibrate('light');
      flapSoundCooldown = 0.09;
    }
  },
  onDragWarn() {
    if (dragSoundCooldown <= 0) {
      playDragWarn();
      dragSoundCooldown = 0.28;
    }
  },
  onRing(ring) {
    playRingBoost(state.ringsPassed);
    vibrate('medium');
    scene3d.spawnFeathers(state.x, state.y, state.z, 12, 5.4);
    if (ring) scene3d.triggerRingBurst(ring.x, ring.y, ring.z, ring.r, ring.kind === 'hard');
    // 静默抓拍帅气穿环瞬间作为破纪录荣耀海报的 3D 实机底图
    lastHeroCanvas = snapshotHeroScene(els.canvas);
    if (ring && ring.tutorial && profile.tutPass[ring.tutorial] !== undefined) {
      profile.tutPass[ring.tutorial] += 1;
      saveProfile();
    }
    if (ring && ring.tutorial === 'right') {
      showToast(Math.abs(state.roll) > .22 ? (state.roll > 0 ? '右翅稍高，摆平后回中' : '左翅稍高，摆平后回中') : '稳住双翅，飞向下一环', 1.6);
    } else if (ring && ring.kind === 'hard') {
      showToast('🔥 险环突破！', 1.0);
    } else if (ring && ring.kind === 'relief' && ring.waveNum >= 1) {
      showToast('⚡ 进入第 ' + (ring.waveNum + 1) + ' 波 · 环口更窄！', 1.2);
    } else {
      showToast('✨ 完美穿环！', 0.85);
    }
  },
  onTutorialPause() {
    clearFlightInput();
  },
  onCourseExtended() {
    scene3d.rebuildCourseMeshes(state.course);
  },
  onCrash(reason) {
    onRunCrashed(reason);
  },
};

let lastTime = performance.now();
function loop(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
  lastTime = now;

  if (lessonDemo) {
    drawLessonDemo(now, dt);
    window.requestAnimationFrame(loop);
    return;
  }

  if (previewClip) {
    drawReplay(now);
    window.requestAnimationFrame(loop);
    return;
  }

  if (toastTimer > 0) {
    toastTimer -= dt;
    if (toastTimer <= 0) toastText = '';
  }
  if (flapSoundCooldown > 0) flapSoundCooldown -= dt;
  if (dragSoundCooldown > 0) dragSoundCooldown -= dt;

  // 追赶镜头期间不消耗体力、计时或推进赛道。重试和复活直接进入追尾镜头。
  if (state.phase === 'launch') {
    const previous = state.launchProgress;
    state.launchProgress = Math.min(1, previous + dt / 1.08);
    // 对齐办公室镜头掠过窗台、角色展翼的时刻。
    if (previous < 0.46 && state.launchProgress >= 0.46) startMusic();
    if (state.launchProgress >= 1) {
      beginFlight();
    }
  }
  applyKeyboardInput(dt);
  stepFlight(state, dt, physicsEvents);
  scene3d.updateVisuals(state, dt);
  let tutorialMode = '';
  if (state.phase === 'flying') {
    for (let i = 0; i < state.course.rings.length; i++) {
      const r = state.course.rings[i];
      if (!r.passed && r.tutorial && (profile.tutPass[r.tutorial] || 0) < 1) {
        const distToRing = r.z - state.z;
        if (distToRing > -2 && distToRing < 72) {
          tutorialMode = r.tutorial;
          break;
        }
      }
    }
  }

  canvasUI.render(
    state,
    {
      left: activeTouchId.left !== null || mouseDownSide.left,
      right: activeTouchId.right !== null || mouseDownSide.right,
    },
    toastText,
    now,
    tutorialMode
  );
  recorder.tick(now);

  window.requestAnimationFrame(loop);
}

applySafeAreaLayout().then((insets) => {
  canvasUI.setSafeInsets(insets.top, insets.bottom);
  positionFollowArrow();
});
const profileReady = loadProfile();
window.requestAnimationFrame(loop);
