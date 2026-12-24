import {
  REVIVE_MIN_DIST,
  createFlightState,
  resetRun,
  reviveRun,
  stepFlight,
} from './flight-physics.js';
import { createScene3D } from './scene3d.js';
import { createCanvasUI } from './canvas-ui.js';
import { captureCompositePoster, createHighlightRecorder, exportHighlight } from './recorder.js';
import { unlockAudio, playFlap, playDragWarn, playRingBoost, playCrash } from './audio.js';
import {
  readStorage,
  writeStorage,
  applySafeAreaLayout,
  getFollowAnchor,
  keepScreenOn,
  vibrate,
  checkAuthorFollowed,
  triggerNoteRevive,
  triggerCommentChoice,
  encodeMainBoardScore,
  formatMainBoardScore,
  submitBoards,
  fetchMainBoard,
} from './xhs-bridge.js';

const STATS_KEY = 'wing-flight.stats.v1';
const ENABLE_FOLLOW_GATE = false; // 试玩调手感期关闭关注门禁，正式送审前改为 true

// 结算页 4 个高共鸣脑洞梗选项
const COMMENT_TEMPLATES = [
  (info) => '假如我有翅膀：每天多睡1小时直接飞去上班！结果刚飞了' + info.dist + 'm就坠机，还是乖乖挤地铁吧😭',
  (info) => '假如我有翅膀：长了翅膀肯定是病啊，第一件事赶紧去医院挂号治好它🏥（试飞成绩：' + info.resultText + '）',
  (info) => '假如我有翅膀：直接开直播原地起飞，明天就辞职！但看我' + info.resultText + '的水平，老板让我继续加班😅',
  (info) => '假如我有翅膀：别做梦了，我两只手根本不听使唤，' + info.resultText + '直接一头拍墙上了🫠',
];

const INTRO_POLL = 'fly-to-work';
const $ = (id) => document.getElementById(id);

const els = {
  canvas: $('stage'),
  uiCanvas: $('ui-layer'),
  screenTitle: $('screen-title'),
  btnStart: $('btn-start'),
  btnRankTitle: $('btn-rank-title'),
  btnRankResult: $('btn-rank-result'),
  titleBest: $('title-best'),
  modalFollow: $('modal-follow'),
  followArrow: $('follow-arrow'),
  followArrowTxt: $('follow-arrow-txt'),
  followDesc: $('follow-desc'),
  followHint: $('follow-hint'),
  btnFollowCheck: $('btn-follow-check'),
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
  commentChoices: $('comment-choices'),
  customInput: $('custom-comment-input'),
  btnCustomComment: $('btn-custom-comment'),
  btnRetry: $('btn-retry'),
  modalRank: $('modal-rank'),
  btnRankClose: $('btn-rank-close'),
  rankMy: $('rank-my'),
  rankList: $('rank-list'),
};

const state = createFlightState();
const scene3d = createScene3D(els.canvas);
const canvasUI = createCanvasUI(els.uiCanvas);
const recorder = createHighlightRecorder(els.canvas, els.uiCanvas);
scene3d.rebuildCourseMeshes(state.course);

const profile = {
  runs: 0,
  bestDist: 0,
  bestTime: null,
  totalFlightSec: 0,
  followUnlocked: false,
  seenPoll: '',
};

let lastPosterDataUrl = '';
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
  const anchor = getFollowAnchor();
  if (anchor.rect) {
    const r = anchor.rect;
    const centerX = anchor.mode === 'capsule' ? r.left + r.width * 0.25 : r.left + r.width * 0.5;
    els.followArrow.style.top = Math.ceil(r.bottom + 8) + 'px';
    els.followArrow.style.right = 'auto';
    els.followArrow.style.left = Math.max(12, Math.min(window.innerWidth - 150, Math.round(centerX - 65))) + 'px';
    els.followArrowTxt.textContent = anchor.mode === 'capsule' ? '点这里「···」关注作者' : '点这里关注作者';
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
        profile.bestDist = Number(parsed.bestDist) || 0;
        profile.bestTime = typeof parsed.bestTime === 'number' ? parsed.bestTime : null;
        profile.totalFlightSec = Number(parsed.totalFlightSec) || 0;
        profile.followUnlocked = !!parsed.followUnlocked;
        profile.seenPoll = parsed.seenPoll || '';
      }
    } catch (e) {}
  }
  // 冷启动检查一次真实关注状态（关注后退出重进立即生效）
  const follow = await checkAuthorFollowed();
  if (follow.supported && follow.followed) {
    profile.followUnlocked = true;
    await saveProfile();
  }
  els.titleBest.textContent = '最佳：' + formatBestText();

  if (profile.seenPoll !== INTRO_POLL && state.phase === 'title') {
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
  state.phase = 'flying';
  showToast('稳住双翅，穿过金环！', 1.1);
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
  els.modalIntroVote.classList.add('hidden');
  els.modalResult.classList.add('hidden');
  els.modalRank.classList.add('hidden');
  clearVideoPreview();
}

async function tryStartNewRun() {
  unlockAudio();
  // 第 3 局起检查作者关注状态（前 2 局免费试飞；runs 已持久化，未关注退出重进不会重置）
  if (ENABLE_FOLLOW_GATE && profile.runs >= 2 && !profile.followUnlocked) {
    const check = await checkAuthorFollowed();
    if (check.supported && !check.followed) {
      hideAllModals();
      positionFollowArrow();
      els.followDesc.textContent = '最好成绩 ' + formatBestText() + '，差一点就能飞更远！';
      els.followHint.textContent = '提示：关注后请关闭退出小工具，重新点开即可无限次继续飞。';
      els.modalFollow.classList.remove('hidden');
      return;
    }
    profile.followUnlocked = true;
    await saveProfile();
  }

  hideAllModals();
  clearFlightInput();
  const firstLaunch = state.phase === 'title';
  resetRun(state);
  scene3d.rebuildCourseMeshes(state.course);
  keepScreenOn(true);
  if (firstLaunch) {
    state.phase = 'launch';
    state.launchProgress = 0;
  } else {
    recorder.start();
  }
}

async function finalizeRun() {
  profile.runs += 1;
  profile.totalFlightSec += state.elapsed;
  const dist = Math.floor(state.maxDist);
  if (dist > profile.bestDist) profile.bestDist = dist;
  await saveProfile();

  const mainScore = encodeMainBoardScore({ distance: profile.bestDist });
  submitBoards({
    mainScore,
    totalRuns: profile.runs,
    totalFlightSec: profile.totalFlightSec,
  });
}

function showResultModal() {
  hideAllModals();
  const dist = Math.floor(state.maxDist);

  els.resultBadge.textContent = '💥 坠机了';
  els.resultBadge.classList.remove('win');
  els.resultHeadline.textContent = '本局飞出 ' + dist + 'm';

  els.statTime.textContent = formatTimer(state.elapsed);
  els.statRings.textContent = String(state.ringsPassed);
  els.statBest.textContent = formatBestText();
  els.customInput.value = '';
  els.modalResult.classList.remove('hidden');
}

function onRunCrashed(reason) {
  playCrash();
  vibrate('heavy');
  scene3d.triggerShake(0.32);
  scene3d.spawnFeathers(state.x, state.y, state.z, 20, 7.5);
  showToast(reason, 1.3);

  const dist = Math.floor(state.maxDist);

  // 延迟 0.55 秒看清爆羽毛定格后截取合画海报与末尾视频
  window.setTimeout(async () => {
    lastPosterDataUrl = captureCompositePoster(els.canvas, els.uiCanvas, {
      dist,
      rings: state.ringsPassed,
      reason,
    });
    const clip = recorder.stop();
    const canRevive = !state.revivedThisRun &&
      (dist >= REVIVE_MIN_DIST || state.ringsPassed >= 1);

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
      await finalizeRun();
      showResultModal();
    }
  }, 550);
}

// --- 按钮事件 ---
els.btnStart.addEventListener('click', () => {
  tryStartNewRun();
});

els.btnRetry.addEventListener('click', () => {
  tryStartNewRun();
});

els.btnFollowCheck.addEventListener('click', async () => {
  const res = await checkAuthorFollowed();
  if (!res.supported || res.followed) {
    profile.followUnlocked = true;
    await saveProfile();
    tryStartNewRun();
  } else {
    els.followHint.textContent = '暂未检测到关注状态：请先点右上角「···」关注作者，然后关闭退出游戏重新点开即可生效！';
  }
});

els.btnReviveNote.addEventListener('click', async () => {
  if (!previewClip) return;
  if (!videoData) return prepareReplay(previewClip);
  const dist = Math.floor(state.maxDist);
  els.btnReviveNote.disabled = true;
  els.btnReviveSkip.disabled = true;
  els.btnReviveNote.textContent = '正在打开视频编辑页…';
  const res = await triggerNoteRevive({
    videoBase64: videoData,
    title: '飞了' + dist + '米两只手打架翻车了😭',
    content: '我要飞着下班！结果左手控左翅右手控右翅，看着超简单飞了' +
      dist + 'm直接一头栽下去了🫠 你们能飞多远？ #我要飞着下班 #小红书小游戏 #打工人摸鱼',
  });
  els.btnReviveSkip.disabled = false;
  if (res.ok) {
    hideAllModals();
    clearFlightInput();
    reviveRun(state);
  } else {
    els.btnReviveNote.disabled = false;
    els.btnReviveNote.textContent = '发视频笔记 · 继续飞';
    els.reviveDesc.textContent = res.unsupported ? '请在支持发视频笔记的小红书客户端打开。'
      : res.cancelled ? '已取消，视频还在，可以重新打开。'
      : '视频编辑页未打开，可以重试或直接看结算。';
  }
});

els.btnReviveSkip.addEventListener('click', () => {
  els.btnReviveSkip.disabled = true;
  els.btnReviveNote.disabled = true;
  clearVideoPreview();
  finalizeRun().then(() => showResultModal());
});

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
    els.btnVoteClose.classList.remove('hidden');
  } else if (res.ok) {
    closeIntroVote();
  } else {
    els.voteHint.textContent = '评论区未打开，请重试或关闭投票';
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

function buildResultInfo() {
  const dist = Math.floor(state.maxDist);
  return {
    dist,
    resultText: '飞了' + dist + 'm',
  };
}

els.commentChoices.addEventListener('click', async (e) => {
  const btn = e.target.closest('.choice-btn');
  if (!btn) return;
  const idx = Number(btn.getAttribute('data-choice'));
  const fn = COMMENT_TEMPLATES[idx];
  if (!fn) return;
  const content = fn(buildResultInfo());
  const res = await triggerCommentChoice({ content, posterDataUrl: lastPosterDataUrl });
  if (res.preview) {
    showToast('浏览器预览评论草稿：' + content.slice(0, 26) + '…', 2.4);
  }
});

els.btnCustomComment.addEventListener('click', async () => {
  const text = (els.customInput.value || '').trim();
  if (!text) {
    showToast('先写一句你的脑洞吧！', 1.4);
    return;
  }
  const info = buildResultInfo();
  const content = '假如我有翅膀：' + text + '（试飞成绩：' + info.resultText + '）';
  const res = await triggerCommentChoice({ content, posterDataUrl: lastPosterDataUrl });
  if (res.preview) {
    showToast('浏览器预览评论草稿：' + content.slice(0, 26) + '…', 2.4);
  }
});

async function openRankModal() {
  els.modalRank.classList.remove('hidden');
  els.rankMy.textContent = '我的最好成绩：' + formatBestText();
  els.rankList.innerHTML = '<div class="rank-empty">加载排行榜中…</div>';

  const res = await fetchMainBoard();
  if (!res.supported) {
    els.rankList.innerHTML = '<div class="rank-empty">当前为本地预览或未开启排行榜授权，上传小红书真机后自动展示全服榜单。</div>';
    return;
  }
  if (res.my && res.my.status === 'EXACT') {
    els.rankMy.textContent = '我的排名：第 ' + res.my.rank + ' 名（' + formatMainBoardScore(res.my.score) + '）';
  }
  if (!res.list || res.list.length === 0) {
    els.rankList.innerHTML = '<div class="rank-empty">暂时还没有人上榜，快来抢第一名！</div>';
    return;
  }
  const rows = [];
  for (let i = 0; i < res.list.length; i++) {
    const item = res.list[i];
    const isClear = item.score > 1000;
    const name = item.nickname ? String(item.nickname) : '神秘打工人';
    rows.push(
      '<div class="rank-row">' +
      '<span class="rank-pos' + (item.rank <= 3 ? ' top' : '') + '">#' + item.rank + '</span>' +
      '<span class="rank-name">' + escapeHtml(name) + '</span>' +
      '<span class="rank-val' + (isClear ? '' : ' dist') + '">' + formatMainBoardScore(item.score) + '</span>' +
      '</div>'
    );
  }
  els.rankList.innerHTML = rows.join('');
}

function escapeHtml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

els.btnRankTitle.addEventListener('click', openRankModal);
els.btnRankResult.addEventListener('click', openRankModal);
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
    const sx = state.x + (side === 'left' ? -1.4 : 1.4);
    scene3d.spawnFeathers(sx, state.y, state.z, 2, 2.8);
  },
  onDragWarn() {
    if (dragSoundCooldown <= 0) {
      playDragWarn();
      dragSoundCooldown = 0.28;
    }
  },
  onRing() {
    playRingBoost();
    vibrate('medium');
    scene3d.spawnFeathers(state.x, state.y, state.z, 10, 5.2);
    showToast('⚡ 体力回满 · 加速冲刺！', 1.0);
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
    state.launchProgress = Math.min(1, state.launchProgress + dt / 1.08);
    if (state.launchProgress >= 1) {
      state.phase = 'flying';
      recorder.start();
    }
  }
  applyKeyboardInput(dt);
  stepFlight(state, dt, physicsEvents);
  scene3d.updateVisuals(state, dt);
  canvasUI.render(
    state,
    {
      left: activeTouchId.left !== null || mouseDownSide.left,
      right: activeTouchId.right !== null || mouseDownSide.right,
    },
    toastText,
    now
  );
  recorder.tick(now);

  window.requestAnimationFrame(loop);
}

applySafeAreaLayout().then((insets) => {
  canvasUI.setSafeInsets(insets.top, insets.bottom);
  positionFollowArrow();
});
loadProfile();
window.requestAnimationFrame(loop);
