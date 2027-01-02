import { encodeProgress } from './score-format.js';
import { createScene3D } from './scene3d.js';
import { captureCompositePoster, captureRecordPoster, snapshotHeroScene, createHighlightRecorder, exportHighlight } from './recorder.js';
import { configureMusic, unlockAudio, setMuted, startMusic, stopMusic, playWin, playFlap, playDragWarn, playRingBoost, playCrash } from './audio.js';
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

export function startGame({
  game, flight, createControls, createCanvasUI, theme, music, bars, copy,
  createTutorial,
}) {
  const { title: gameTitle, slug, poll: INTRO_POLL, freeRuns: FREE_CHALLENGE_RUNS } = game;
  const STATS_KEY = slug + '.stats.v1';
  const { REVIVE_MIN_DIST, createFlightState, resetRun, reviveRun, resumeFromReady, stepFlight } = flight;
  configureMusic(music, bars);
  const $ = (id) => document.getElementById(id);

  const els = {
    canvas: $('stage'),
    uiCanvas: $('ui-layer'),
    screenTitle: $('screen-title'),
    finish: $('modal-cleared'),
    pause: $('modal-pause'),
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
  const scene3d = createScene3D(els.canvas, theme);
  const canvasUI = createCanvasUI(els.uiCanvas);
  const recorder = createHighlightRecorder(els.canvas, els.uiCanvas, !IS_TOY);
  scene3d.rebuildCourseMeshes(state.course);

  const profile = {
    runs: 0,

    bestDist: 0,
    bestTime: null,
    totalFlightSec: 0,
    followUnlocked: false,
    seenPoll: '',
    likePromptShown: false,
  };

  const staged = !!els.finish;
  const progressBoard = staged && !IS_TOY;
  if (progressBoard) profile.bestProgress = 0;
  const runKey = staged ? 'coastChallengeRuns' : 'challengeRuns';
  profile[runKey] = 0;
  if (staged) profile.unlockedStage = 1;
  let stage = 1;
  function updateStageTitle() {
    if (!staged) return;
    [els.btnStart, $('btn-second'), $('btn-third')].forEach((card, i) => {
      const number = i + 1;
      card.disabled = number > profile.unlockedStage;
      card.setAttribute('aria-current', number === profile.unlockedStage ? 'step' : 'false');
      card.setAttribute('aria-label', game.stages[i] + (card.disabled ? '，通关上一关解锁' : '，点击起飞'));
    });
  }

  let lastPosterDataUrl = '';
  let lastHeroCanvas = null;
  let lastRunClip = null;
  let newRingRecord = false;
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
    return staged && !profile.bestDist ? '—' : Math.floor(profile.bestDist) + 'm';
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
          if (staged) {
            profile.unlockedStage = [1, 2, 3].includes(parsed.unlockedStage)
              ? parsed.unlockedStage : (parsed.endlessUnlocked ? 2 : 1);
          }
          if (progressBoard) {
            profile.bestProgress = Number(parsed.bestProgress) || 0;
            if (!profile.bestProgress && profile.unlockedStage > 1) {
              // 已解锁下一关就能确认上一关全过，不能从历史距离推算无尽环数。
              const passed = profile.unlockedStage - 1;
              const prior = flight.createCourse(passed > 1, 1, passed);
              profile.bestProgress = encodeProgress(passed, prior.finishCount);
            }
          }
          profile[runKey] = Number(parsed[runKey]) || 0;
          profile.bestDist = Number(parsed.bestDist) || 0;
          profile.bestTime = typeof parsed.bestTime === 'number' ? parsed.bestTime : null;
          profile.totalFlightSec = Number(parsed.totalFlightSec) || 0;
          profile.followUnlocked = !!parsed.followUnlocked;
          profile.seenPoll = parsed.seenPoll || '';
          profile.likePromptShown = !!parsed.likePromptShown;
        }
      } catch (e) {}
    }
    updateStageTitle();
    // 冷启动检查一次真实关注状态（关注后退出重进立即生效）
    if (!__WING_FLIGHT_DEV__ && !IS_TOY) {
      const follow = await checkAuthorFollowed();
      if (follow.supported && follow.followed) {
        profile.followUnlocked = true;
        await saveProfile();
      }
    }
    els.titleBest.textContent = (staged ? '无尽最佳：' : '最佳：') + formatBestText();

    if (!IS_TOY && profile.seenPoll !== INTRO_POLL && state.phase === 'title') {
      profile.seenPoll = INTRO_POLL;
      els.modalIntroVote.classList.remove('hidden');
      window.setTimeout(() => els.btnVoteClose.classList.remove('hidden'), 5000);
      await saveProfile();
    }
  }

  async function saveProfile() {
    await writeStorage(STATS_KEY, profile);
    els.titleBest.textContent = (staged ? '无尽最佳：' : '最佳：') + formatBestText();
  }

  const controls = createControls({ state, els, canvasUI, openRankModal, pauseFlight, resumeIfReady });
  function clearFlightInput() {
    controls.clear();
    toastTimer = 0;
    toastText = '';
  }

  // 只响应回到游戏后的新按下动作。旧触点、松手和菜单点击都不会解除悬停。
  function resumeIfReady() {
    if (state.phase !== 'ready') return;
    startMusic();
    if (state.resumePending) {
      state.resumePending = false;
      state.phase = 'flying';
      return;
    }
    if (resumeFromReady(state)) {
      showToast(copy.resume, 1.1);
    }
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

  let flightCard = null;
  // 复活页转到破纪录页时保留同一段录像，共用正在进行的编码。
  const encodedClips = new WeakMap();
  function videoFor(clip) {
    if (!encodedClips.has(clip)) encodedClips.set(clip, exportHighlight(clip).then(data => {
      if (!data) encodedClips.delete(clip);
      return data;
    }));
    return encodedClips.get(clip);
  }

  function clearVideoPreview(keepClip = false) {
    if (flightCard) {
      $('clear-poster').removeAttribute('src');
      flightCard = null;
    }
    if (previewClip && !keepClip) previewClip.cancelled = true;
    previewClip = null;
    videoData = null;
  }

  function drawReplay(now) {
    const elapsed = Math.max(0, now - previewStart);
    const index = Math.floor(elapsed * previewClip.fps / 1000) % previewClip.count;
    if (index === previewFrame) return;
    const screen = flightCard ? $('clear-replay') : els.reviveCanvas;
    previewClip.draw(screen.getContext('2d'), index);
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
    const data = await videoFor(clip);
    if (clip !== previewClip || flightCard) return;
    videoData = data;
    els.btnReviveNote.disabled = false;
    els.btnReviveNote.textContent = data ? '发视频笔记 · 继续飞' : '重新生成视频';
    if (!data) els.reviveDesc.textContent = '视频生成失败，可以重试或直接看结算。';
  }

  async function showFlightCard({ clip, cleared = false, badge, lesson }) {
    const { stage: level, finishCount: goal } = state.course;
    const rings = state.ringsPassed;
    const dist = Math.floor(state.maxDist);
    const title = cleared ? (level === 1 ? '成功逃离公司！' : '飞过海湾啦！') : badge;
    const stageName = game.stages[level - 1];
    const progress = level + '-' + rings;
    const nextStop = level === 1 ? '下一站，去海边吹吹风' : '下一站，飞进城市的夜色';
    const gap = goal - rings;
    const message = gap === 1 ? '就差最后一个环了！' : '还差 ' + gap + ' 环就能过关！';
    const poster = captureRecordPoster(els.canvas, {
      gameTitle, rings, dist, clip,
      clearedStage: cleared ? level : null,
      progressStage: !cleared && goal ? level : null,
      heroCanvas: cleared ? snapshotHeroScene(els.canvas) : lastHeroCanvas,
      badgeTitle: goal ? stageName + (cleared ? ' · 通关' : ' · 新纪录') : title,
      footer: cleared ? nextStop : goal ? message : undefined,
    });
    const content = cleared
      ? '《' + gameTitle + '》' + title + ' ' + rings + ' 个金环全过，' +
        (level === 1 ? '我先去海边了，你飞到哪了？' : '下一站挑战无尽，你能飞多远？')
      : goal ? '《' + gameTitle + '》我终于飞到 ' + progress + ' 了！' + message + ' 你们飞到哪了？'
        : copy.record(title, dist, rings);
    const card = flightCard = {
      posterDataUrl: poster, lesson, cleared, content,
      title: cleared ? title : goal ? '新纪录！我飞到 ' + progress + ' 了' : '无尽飞行挑战 ' + dist + ' 米',
    };
    $('finish-label').textContent = stageName;
    $('finish-heading').textContent = title;
    $('finish-summary').textContent = cleared ? rings + ' / ' + goal + ' 环 · 全部通过' :
      goal ? '最高进度 ' + progress + ' · ' + message : '飞出 ' + dist + 'm · 连穿 ' + rings + ' 环';
    $('clear-poster').src = poster;
    $('clear-status').textContent = '';
    $('btn-endless').textContent = cleared ? '下一关 · ' + game.stages[level].split(' · ')[1] + ' →' :
      lesson ? '免费重练当前环' : '再飞一次';
    $('btn-card-rank').classList.toggle('hidden', cleared);
    $('btn-replay-first').classList.toggle('hidden', !cleared);
    $('btn-replay-first').textContent = '重玩本关';
    const share = $('btn-clear-comment');
    share.disabled = !poster;
    share.querySelector('span').textContent = IS_TOY ? '分享给好友' : '晒到评论区';
    const video = $('btn-clear-video');
    const label = $('clear-video-label');
    video.classList.toggle('hidden', IS_TOY);
    label.textContent = '生成视频中…';
    video.disabled = true;
    els.finish.classList.remove('hidden');
    if (IS_TOY) return;
    if (clip?.count) {
      previewClip = clip;
      previewStart = performance.now();
      previewFrame = -1;
      drawReplay(previewStart);
      const data = await videoFor(clip);
      if (flightCard !== card) return;
      card.videoBase64 = data;
    } else {
      const canvas = $('clear-replay');
      canvas.getContext('2d').drawImage(els.canvas, 0, 0, canvas.width, canvas.height);
    }
    video.disabled = !card.videoBase64 && !poster;
    label.textContent = card.videoBase64 ? '发视频笔记' : '发图文笔记';
    if (!card.videoBase64) $('clear-status').textContent = '视频生成失败，可用战绩海报发笔记';
  }

  async function shareFlightCard(asNote) {
    const card = flightCard;
    if (!card || card.busy) return;
    card.busy = true;
    const status = $('clear-status');
    status.textContent = '正在打开…';
    try {
      let result;
      if (IS_TOY || (asNote && !card.videoBase64)) result = await triggerPhotoNote(card);
      else if (asNote) result = await triggerNoteRevive({ ...card, coverDataUrl: card.posterDataUrl });
      else result = await triggerCommentChoice(card);
      if (flightCard !== card) return;
      status.textContent = result.preview ? '已生成战绩海报' :
        result.ok || result.cancelled ? '' : '未能打开，请稍后重试';
    } catch {
      if (flightCard === card) status.textContent = '未能打开，请稍后重试';
    } finally {
      card.busy = false;
    }
  }

  function hideAllModals() {
    els.finish?.classList.add('hidden');
    els.pause?.classList.add('hidden');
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

  let pausedPhase;
  function pauseFlight() {
    if (!els.pause || !['ready', 'flying'].includes(state.phase)) return;
    pausedPhase = state.phase;
    state.phase = 'paused';
    controls.clear();
    stopMusic();
    keepScreenOn(false);
    $('pause-stage').textContent = game.stages[state.course.stage - 1];
    $('pause-progress').textContent = Math.floor(state.maxDist) + ' m · 穿环 ' + state.ringsPassed +
      (state.course.finishCount ? ' / ' + state.course.finishCount : '');
    els.pause.classList.remove('hidden');
  }

  function returnHome() {
    if (starting) return;
    if (state.phase === 'paused') recorder.discard();
    stopMusic();
    keepScreenOn(false);
    clearFlightInput();
    hideAllModals();
    state.resumePending = false;
    resetRun(state, false);
    state.phase = 'title';
    els.titleBest.before(els.btnSound);
    updateStageTitle();
    els.screenTitle.classList.remove('hidden');
  }

  function startStage(next) {
    if (starting) return;
    stage = next;
    return tryStartNewRun();
  }

  if (staged) {
    $('btn-clear-comment').onclick = () => shareFlightCard(false);
    $('btn-clear-video').onclick = () => shareFlightCard(true);
    $('btn-continue').onclick = () => {
      if (state.phase !== 'paused') return;
      controls.clear();
      if (pausedPhase === 'flying') {
        state.resumePending = true;
        state.leftTarget = state.leftAngle;
        state.rightTarget = state.rightAngle;
      }
      state.phase = 'ready';
      els.pause.classList.add('hidden');
      keepScreenOn(true);
    };
    $('btn-pause-rank').onclick = openRankModal;
    for (const button of document.querySelectorAll('[data-home]')) button.onclick = returnHome;
    for (const modal of [els.modalResult, els.modalRecord, els.modalLike]) {
      if (!modal) continue;
      const home = document.createElement('button');
      home.type = 'button';
      home.className = 'btn btn-link home-action';
      home.textContent = '返回首页';
      home.onclick = returnHome;
      (modal.querySelector('.result-actions') ?? modal.querySelector('.card')).appendChild(home);
    }
    els.btnRetry.textContent = '再飞一次';
    els.rankBoardTabs.querySelector('[data-board="1"]').textContent = '🪽 无尽距离';
    if (progressBoard) {
      const tab = document.createElement('button');
      tab.className = 'rank-tab';
      tab.type = 'button';
      tab.dataset.board = '4';
      tab.textContent = '关卡进度';
      els.rankBoardTabs.prepend(tab);
      const names = ['', '无尽距离', '飞行次数', '飞行时长', '关卡进度'];
      for (const button of els.rankBoardTabs.querySelectorAll('button')) {
        button.textContent = names[button.dataset.board];
      }
    }
    $('btn-third').onclick = () => startStage(3);
    $('btn-second').onclick = () => startStage(2);
    $('btn-replay-first').onclick = () => startStage(state.course.stage);
    $('btn-card-rank').onclick = openRankModal;
    $('btn-endless').onclick = () => {
      if (!flightCard) return;
      if (flightCard.lesson) {
        const { lesson } = flightCard;
        hideAllModals();
        keepScreenOn(true);
        tutorial.repeat(lesson);
      } else {
        startStage(state.course.stage + (flightCard.cleared ? 1 : 0));
      }
    };
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.textContent = '重玩第一关';
    retry.className = 'btn btn-link';
    retry.onclick = () => startStage(1);
    els.followDesc.parentElement.appendChild(retry);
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
    if (staged) stage = Math.min(stage || profile.unlockedStage, profile.unlockedStage);
    const skipTutorial = !staged || stage > 1;
    if (!__WING_FLIGHT_DEV__ && skipTutorial && profile[runKey] >= FREE_CHALLENGE_RUNS && !profile.followUnlocked) {
      const checkingAgain = !els.modalFollow.classList.contains('hidden');
      if (IS_TOY && checkingAgain) els.followDesc.textContent = '正在确认关注状态…';
      const check = await checkAuthorFollowed();
      if (check.supported && !check.followed) {
        hideAllModals();
        positionFollowArrow();
        if (IS_TOY) {
          els.followDesc.textContent = checkingAgain
            ? '还没检测到关注。点顶部的「关注」后，稍等一下再试。'
            : '免费挑战已用完。点击顶部「关注」，就能无限挑战。';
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
    newRingRecord = false;
    const firstLaunch = state.phase === 'title';
    resetRun(state, skipTutorial, undefined, staged ? stage : undefined);
    scene3d.rebuildCourseMeshes(state.course);
    keepScreenOn(true);
    if (firstLaunch) els.uiCanvas.after(els.btnSound);
    if (firstLaunch && (!staged || stage === 1)) {
      state.phase = 'launch';
      state.launchProgress = 0;
    } else {
      startMusic();
      beginFlight();
    }
  }

  function updateProgress() {
    if (!progressBoard) return;
    const progress = encodeProgress(state.course.stage, state.ringsPassed);
    if (progress <= profile.bestProgress) return;
    profile.bestProgress = progress;
    return true;
  }

  function beginFlight() {
    state.phase = game.waitForTouch ? 'ready' : 'flying';
    const counted = !__WING_FLIGHT_DEV__ && staged && state.course.skipTutorial;
    if (counted) profile[runKey] += 1;
    if (updateProgress() || counted) void saveProfile();
    recorder.start();
  }

  let lastRecordPosterDataUrl = '';
  let lastRecordBadgeText = '';

  async function recordRun(practice = false) {
    const dist = Math.floor(state.maxDist);
    const prevBest = Math.floor(profile.bestDist);
    const isNewPersonalBest = state.course.finishCount ? newRingRecord : dist > prevBest && dist >= 25;

    profile.runs += 1;
    // 固定关卡只累计次数和时长，距离榜按无尽成绩结算。
    if (!staged) profile[runKey] += 1;
    profile.totalFlightSec += state.elapsed;
    if (!state.course.finishCount && dist > profile.bestDist) profile.bestDist = dist;
    await saveProfile();

    if (IS_TOY && practice) return;
    const mainScore = !state.course.finishCount ? encodeMainBoardScore({ distance: profile.bestDist }) : null;
    await submitBoards({
      progressScore: progressBoard ? profile.bestProgress : undefined,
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
    if (!state.course.finishCount && (isNewPersonalBest || dist >= 50)) {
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
      if (progressBoard) {
        void showFlightCard({ clip: lastRunClip, badge: title });
        return;
      }
      lastRecordBadgeText = title;
      lastRecordPosterDataUrl = captureRecordPoster(els.canvas, {
        gameTitle,
        dist,
        rings: state.ringsPassed,
        badgeTitle: title,
        footer: IS_TOY ? '来 B 站玩《' + gameTitle + '》' : undefined,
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
    els.resultBadge.textContent = state.course.finishCount
      ? game.stages[state.course.stage - 1].split(' · ')[0] + ' · 还差 ' + (state.course.finishCount - state.ringsPassed) + ' 环'
      : '💥 坠机了';
    els.resultBadge.classList.remove('win');
    els.resultHeadline.textContent = staged
      ? (state.course.finishCount ? '穿过 ' + state.ringsPassed + ' / ' + state.course.finishCount + ' 环' : '无尽飞行 · ' + state.ringsPassed + ' 环')
      : '本局飞出 ' + dist + 'm';
    if (staged) els.statTime.previousElementSibling.textContent = '本局距离';
    els.statTime.textContent = staged ? dist + 'm' : formatTimer(state.elapsed);
    if (staged) els.statRings.previousElementSibling.textContent = '本局进度';
    els.statRings.textContent = staged ? state.course.stage + '-' + state.ringsPassed : String(state.ringsPassed);
    const goal = state.course.finishCount;
    if (staged) els.statBest.previousElementSibling.textContent = goal ? '完成度' : '无尽最佳';
    els.statBest.textContent = goal ? Math.floor(100 * state.ringsPassed / goal) + '%' : formatBestText();
    els.modalResult.classList.remove('hidden');
  }

  const tutorial = createTutorial?.({ state, profile, recorder, scene3d, canvasUI, clearFlightInput, showToast });

  function onRunCrashed(reason) {
    stopMusic();
    playCrash();
    vibrate('heavy');
    scene3d.triggerShake(0.32);
    scene3d.spawnFeathers(state.x, state.y, state.z, 20, 7.5);
    showToast(reason, 1.3);

    const lesson = flight.pendingLesson?.(state);
    if (lesson) {
      // 记录真实尝试，重练不等排行榜请求，也不进入发笔记或结算流程。
      void recordRun(true);
      window.setTimeout(() => {
        const offer = newRingRecord;
        newRingRecord = false;
        tutorial.start(lesson, offer ? clip => {
          keepScreenOn(false);
          void showFlightCard({ clip, lesson, badge: '🔥 刷新个人纪录！' });
        } : null);
      }, 550);
      return;
    }

    const dist = Math.floor(state.maxDist);

    // 延迟 0.55 秒看清爆羽毛定格后抽取撞击前约 1 秒高光帧作封面与视频回放
    window.setTimeout(async () => {
      const clip = recorder.stop();
      lastRunClip = clip;
      lastPosterDataUrl = captureCompositePoster(els.canvas, els.uiCanvas, {
        gameTitle,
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
        const remaining = state.course.finishCount - state.ringsPassed;
        els.reviveTitle.textContent = remaining > 0
          ? (remaining === 1 ? '就差最后一个环了！' : '还差 ' + remaining + ' 环就能过关！')
          : '飞了 ' + dist + 'm，还能再飞一次！';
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
  const MUTE_KEY = slug + '.muted';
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
    startStage(1);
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
    $('btn-follow-home').addEventListener('click', returnHome);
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
      ...copy.revive(dist),
    });
    if (clip !== previewClip) return;
    els.btnReviveSkip.disabled = false;
    if (res.ok) {
      hideAllModals();
      clearFlightInput();
      reviveRun(state);
      if (progressBoard) recorder.start();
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
    clearVideoPreview(progressBoard);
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
      copy.comment,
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
      const content = '《' + gameTitle + '》真挺好玩的，不知不觉玩了好久，已经飞到' + Math.floor(profile.bestDist) + 'm了，给打工人作者点个赞❤️';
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
        content: copy.record(lastRecordBadgeText, dist, state.ringsPassed),
      });
      if (res.preview) {
        showToast('浏览器预览：已生成荣耀战绩笔记', 1.8);
      }
    });

    els.btnRecordComment.addEventListener('click', async () => {
      const dist = Math.floor(state.maxDist);
      const content = '《' + gameTitle + '》' + lastRecordBadgeText + ' 刚飞出 ' + dist +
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

  const defaultBoard = progressBoard ? 4 : 1;
  let currentRankBoard = defaultBoard;
  let rankRequest = 0;
  let currentRankPeriod = 'all';

  function formatLocalBoardStat(board) {
    if (board === 4) return '我的最高进度：' + formatBoardScore(4, profile.bestProgress);
    if (board === 2) return '我的累计飞行：' + formatBoardScore(2, profile.runs);
    if (board === 3) return '我的累计时长：' + formatBoardScore(3, profile.totalFlightSec);
    if (staged) return '我的无尽最佳：' + formatBestText();
    return '我的最好成绩：' + formatBoardScore(1, profile.bestDist);
  }

  async function loadRankView(board, period) {
    const request = ++rankRequest;
    currentRankBoard = board === 2 || board === 3 || (progressBoard && board === 4) ? board : 1;
    currentRankPeriod = period || 'all';
    const bTabs = els.rankBoardTabs.querySelectorAll('.rank-tab');
    for (let i = 0; i < bTabs.length; i++) {
      bTabs[i].classList.toggle('active', Number(bTabs[i].getAttribute('data-board')) === currentRankBoard);
    }
    const pTabs = els.rankTabs.querySelectorAll('.rank-tab');
    for (let i = 0; i < pTabs.length; i++) {
      pTabs[i].classList.toggle('active', pTabs[i].getAttribute('data-period') === currentRankPeriod);
    }
    if (staged) {
      els.modalRank.querySelector('.modal-note').textContent = [
        '', '按第三关无尽飞行的最远距离排名 · 前 100 名', '按各关累计飞行次数排名 · 前 100 名', '按各关累计飞行时长排名 · 前 100 名',
        '关卡 - 已穿环数 · 例如 2-7 表示第二关已穿 7 环',
      ][currentRankBoard];
    }
    els.rankMy.textContent = formatLocalBoardStat(currentRankBoard);
    els.rankList.innerHTML = '<div class="rank-empty">加载排行榜中…</div>';

    const res = await fetchBoard(currentRankBoard, currentRankPeriod);
    if (request !== rankRequest) return;
    if (!res.supported) {
      els.rankList.innerHTML = '<div class="rank-empty">暂时无法加载排行榜，个人成绩已保存在本机。</div>';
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
    await loadRankView(defaultBoard, 'all'); // 默认显示总榜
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
      if (updateProgress() && ring.kind !== 'finish') {
        if (state.course.finishCount && state.ringsPassed > 0) newRingRecord = true;
        void saveProfile();
      }
      playRingBoost(state.ringsPassed);
      vibrate('medium');
      scene3d.spawnFeathers(state.x, state.y, state.z, 12, 5.4);
      if (ring) scene3d.triggerRingBurst(ring.x, ring.y, ring.z, ring.r, ring.kind === 'hard');
      // 静默抓拍帅气穿环瞬间作为破纪录荣耀海报的 3D 实机底图
      lastHeroCanvas = snapshotHeroScene(els.canvas);
      if (ring.kind === 'finish') {
        scene3d.spawnFeathers(state.x, state.y, state.z, 48, 9);
        clearFlightInput();
        stopMusic();
        playWin();
        keepScreenOn(false);
        const cleared = state.course.stage;
        profile.unlockedStage = Math.max(profile.unlockedStage, cleared + 1);
        updateStageTitle();
        void recordRun();
        // 把穿环后的羽毛和星光也录进视频。进入下一关无需等待 MP4 编码。
        window.setTimeout(() => {
          const clip = recorder.stop();
          void showFlightCard({ cleared: true, clip });
        }, 700);
      } else if (state.course.finishCount && !ring.tutorial && state.ringsPassed === state.course.finishCount - 1) {
        showToast('最后一环，冲线！', 1.6);
      } else if (tutorial && ring.tutorial && !state.revivedThisRun && !flight.pendingLesson(state)) {
        tutorial.onPass();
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

    if (state.phase === 'paused') {
      window.requestAnimationFrame(loop);
      return;
    }
    if (tutorial?.draw(now, dt)) {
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
    controls.update?.(dt);
    stepFlight(state, dt, physicsEvents);
    scene3d.updateVisuals(state, dt);
    canvasUI.render(state, controls.view(), toastText, now, tutorial?.mode());
    if (!state.resumePending) recorder.tick(now);

    window.requestAnimationFrame(loop);
  }

  applySafeAreaLayout().then((insets) => {
    canvasUI.setSafeInsets(insets.top, insets.bottom);
    positionFollowArrow();
  });
  const profileReady = loadProfile();
  window.requestAnimationFrame(loop);
}
