import {
  REVIVE_MIN_DIST,
  createFlightState,
  resetRun,
  reviveRun,
  stepFlight,
} from './flight-physics.js';
import { createScene3D } from './scene3d.js';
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
  (info) => '假如我有翅膀：第一件事先去医院挂号，顺便藏好怕被抓去切片🏥（试飞成绩：' + info.resultText + '）',
  (info) => '假如我有翅膀：直接开直播原地起飞，明天就辞职！但看我' + info.resultText + '的水平，老板让我继续加班😅',
  (info) => '假如我有翅膀：别做梦了，我两只手根本不听使唤，' + info.resultText + '直接一头拍墙上了🫠',
];

const $ = (id) => document.getElementById(id);

const els = {
  canvas: $('stage'),
  hud: $('hud'),
  hudDistNow: $('hud-dist-now'),
  hudRings: $('hud-rings'),
  staminaFill: $('stamina-fill'),
  hudWind: $('hud-wind'),
  hudToast: $('hud-toast'),
  controls: $('controls'),
  zoneLeft: $('zone-left'),
  zoneRight: $('zone-right'),
  knobLeft: $('knob-left'),
  knobRight: $('knob-right'),
  screenTitle: $('screen-title'),
  btnStart: $('btn-start'),
  btnRankTitle: $('btn-rank-title'),
  btnRankHud: $('btn-rank-hud'),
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
  revivePoster: $('revive-poster'),
  btnReviveNote: $('btn-revive-note'),
  btnReviveSkip: $('btn-revive-skip'),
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
scene3d.rebuildCourseMeshes(state.course);

const profile = {
  runs: 0,
  bestDist: 0,
  bestTime: null,
  totalFlightSec: 0,
  followUnlocked: false,
};

let lastPosterDataUrl = '';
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
  els.hudToast.textContent = msg;
  els.hudToast.classList.remove('hidden');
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
}

async function saveProfile() {
  await writeStorage(STATS_KEY, profile);
  els.titleBest.textContent = '最佳：' + formatBestText();
}

// --- 左右半屏大热区 原生多点 TouchEvent + 桌面鼠标 绝对位置圆形把手 ---
const activeTouchId = { left: null, right: null };
const mouseDownSide = { left: false, right: false };

function updateTargetFromY(side, clientY) {
  const zone = side === 'left' ? els.zoneLeft : els.zoneRight;
  const track = zone.querySelector('.track');
  const rect = track.getBoundingClientRect();
  // 把手指 Y 坐标 1:1 映射到轨道 [-1, +1]（顶 = +1 抬翅，底 = -1 压翅）
  const pad = 26;
  const topY = rect.top + pad;
  const botY = rect.bottom - pad;
  const ratio = (clientY - topY) / Math.max(1, botY - topY);
  const clamped = Math.max(0, Math.min(1, ratio));
  const value = 1 - clamped * 2;
  if (side === 'left') state.leftTarget = value;
  else state.rightTarget = value;
}

function bindControlZone(zone, side) {
  const knob = side === 'left' ? els.knobLeft : els.knobRight;

  // 移动端原生多点触控（Android Chrome 61 & iOS WKWebView 100% 稳定，且阻止长按选区）
  zone.addEventListener('touchstart', (e) => {
    if (state.phase !== 'flying') return;
    e.preventDefault();
    unlockAudio();
    if (activeTouchId[side] === null && e.changedTouches.length > 0) {
      const t = e.changedTouches[0];
      activeTouchId[side] = t.identifier;
      knob.classList.add('active');
      updateTargetFromY(side, t.clientY);
    }
  }, { passive: false });

  zone.addEventListener('touchmove', (e) => {
    if (state.phase !== 'flying') return;
    e.preventDefault();
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === activeTouchId[side]) {
        updateTargetFromY(side, t.clientY);
        break;
      }
    }
  }, { passive: false });

  const endTouch = (e) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === activeTouchId[side]) {
        activeTouchId[side] = null;
        knob.classList.remove('active');
        if (side === 'left') state.leftTarget = 0;
        else state.rightTarget = 0;
        break;
      }
    }
  };
  zone.addEventListener('touchend', endTouch);
  zone.addEventListener('touchcancel', endTouch);

  // 桌面端鼠标拖动调试
  zone.addEventListener('mousedown', (e) => {
    if (state.phase !== 'flying') return;
    e.preventDefault();
    unlockAudio();
    mouseDownSide[side] = true;
    knob.classList.add('active');
    updateTargetFromY(side, e.clientY);
  });
  window.addEventListener('mousemove', (e) => {
    if (!mouseDownSide[side]) return;
    updateTargetFromY(side, e.clientY);
  });
  window.addEventListener('mouseup', () => {
    if (!mouseDownSide[side]) return;
    mouseDownSide[side] = false;
    knob.classList.remove('active');
    if (side === 'left') state.leftTarget = 0;
    else state.rightTarget = 0;
  });
}

// 全局禁止非输入框的 iOS 长按选中、上下文菜单与双指缩放
function preventNonInputSelect(e) {
  const tag = e.target && e.target.tagName ? e.target.tagName.toUpperCase() : '';
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;
  e.preventDefault();
}
document.addEventListener('selectstart', preventNonInputSelect);
document.addEventListener('contextmenu', preventNonInputSelect);
document.addEventListener('gesturestart', preventNonInputSelect);

bindControlZone(els.zoneLeft, 'left');
bindControlZone(els.zoneRight, 'right');

// 桌面端键盘调试支持（W/S 控左翅，↑/↓ 控右翅）
const keys = {};
window.addEventListener('keydown', (e) => {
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

function hideAllModals() {
  els.screenTitle.classList.add('hidden');
  els.modalFollow.classList.add('hidden');
  els.modalRevive.classList.add('hidden');
  els.modalResult.classList.add('hidden');
  els.modalRank.classList.add('hidden');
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
  els.hud.classList.remove('hidden');
  els.controls.classList.remove('hidden');
  resetRun(state);
  scene3d.rebuildCourseMeshes(state.course);
  keepScreenOn(true);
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
  els.controls.classList.add('hidden');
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

  // 延迟 0.55 秒看清爆羽毛定格后弹复活/结算
  window.setTimeout(() => {
    lastPosterDataUrl = scene3d.capturePoster({
      dist,
      rings: state.ringsPassed,
      reason,
    });

    const canRevive = profile.runs >= 2 &&
      !state.revivedThisRun &&
      (dist >= REVIVE_MIN_DIST || state.ringsPassed >= 1);

    if (canRevive) {
      els.controls.classList.add('hidden');
      els.reviveTitle.textContent = '飞了 ' + dist + 'm，差半个翅膀就进环了！';
      els.reviveDesc.textContent = '发篇笔记晒出你的翻车瞬间，立即从前方安全高空续飞一次！';
      els.revivePoster.src = lastPosterDataUrl;
      els.modalRevive.classList.remove('hidden');
    } else {
      finalizeRun().then(() => showResultModal());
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
  const dist = Math.floor(state.maxDist);
  els.btnReviveNote.disabled = true;
  const res = await triggerNoteRevive({
    videoBase64: null,
    posterDataUrl: lastPosterDataUrl,
    title: '飞了' + dist + '米两只手打架翻车了😭',
    content: '假如你长了一对翅膀但没给说明书……左手控左翅右手控右翅，看着超简单结果飞了' +
      dist + 'm直接一头栽下去了🫠 你们能飞多远？ #假如你有一个翅膀 #小红书小游戏 #打工人摸鱼',
  });
  els.btnReviveNote.disabled = false;

  if (res.ok) {
    hideAllModals();
    els.controls.classList.remove('hidden');
    reviveRun(state);
    showToast('🪽 续飞成功！稳住双手！', 1.5);
  } else {
    showToast('未完成发笔记，可再试一次或直接看结算', 1.8);
  }
});

els.btnReviveSkip.addEventListener('click', () => {
  finalizeRun().then(() => showResultModal());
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
els.btnRankHud.addEventListener('click', openRankModal);
els.btnRankResult.addEventListener('click', openRankModal);
els.btnRankClose.addEventListener('click', () => {
  els.modalRank.classList.add('hidden');
});

// --- 主循环 ---
window.addEventListener('resize', () => scene3d.resize());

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

function syncHudAndKnobs(dt) {
  if (toastTimer > 0) {
    toastTimer -= dt;
    if (toastTimer <= 0) els.hudToast.classList.add('hidden');
  }
  if (flapSoundCooldown > 0) flapSoundCooldown -= dt;
  if (dragSoundCooldown > 0) dragSoundCooldown -= dt;

  // 把手位置 1:1 跟随目标角度
  const lp = (1 - state.leftTarget) * 0.5;
  const rp = (1 - state.rightTarget) * 0.5;
  els.knobLeft.style.top = (14 + lp * 72) + '%';
  els.knobRight.style.top = (14 + rp * 72) + '%';

  els.knobLeft.classList.toggle('boost', state.leftBoostFlash > 0);
  els.knobRight.classList.toggle('boost', state.rightBoostFlash > 0);
  els.knobLeft.classList.toggle('drag-warn', state.leftDragFlash > 0);
  els.knobRight.classList.toggle('drag-warn', state.rightDragFlash > 0);

  if (state.phase === 'flying' || state.phase === 'crashed') {
    const dist = Math.floor(state.maxDist);
    els.hudDistNow.textContent = dist + 'm';
    els.hudRings.textContent = String(state.ringsPassed);

    const stam = Math.max(0, Math.min(100, state.stamina));
    els.staminaFill.style.width = stam + '%';
    els.staminaFill.classList.toggle('mid', stam > 25 && stam <= 55);
    els.staminaFill.classList.toggle('low', stam <= 25);

    if (state.windLabel) {
      els.hudWind.textContent = state.windLabel;
      els.hudWind.classList.remove('hidden');
    } else {
      els.hudWind.classList.add('hidden');
    }
  }
}

let lastTime = performance.now();
function loop(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
  lastTime = now;

  applyKeyboardInput(dt);
  stepFlight(state, dt, physicsEvents);
  syncHudAndKnobs(dt);
  scene3d.updateVisuals(state, dt);

  window.requestAnimationFrame(loop);
}

applySafeAreaLayout().then(() => positionFollowArrow());
loadProfile();
window.requestAnimationFrame(loop);
