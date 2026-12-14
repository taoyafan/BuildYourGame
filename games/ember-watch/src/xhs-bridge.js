import { gameInsets } from './viewport.js';
/**
 * 小红书小工具容器适配桥接（遵循在线文档版本判断与降级规范，普通浏览器静默降级）
 */
function getMiniTool() {
  return (window.xhs && window.xhs.miniTool) || null;
}

function isVisibleRect(rect) {
  return !!(rect && rect.width > 0 && rect.height > 0);
}

function readBuildVersion(launchOptions) {
  const miniToolEnv = launchOptions && launchOptions.miniToolEnv;
  const value = miniToolEnv && miniToolEnv.buildVersion;
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  if (!/^[1-9]\d{6,}$/.test(String(value))) return null;
  const version = Number(value);
  return Number.isSafeInteger(version) ? version : null;
}

let cachedBuildVersion = undefined;

export async function getBuildVersion() {
  if (cachedBuildVersion !== undefined) return cachedBuildVersion;
  const xhs = window.xhs;
  const syncVal = readBuildVersion(xhs && xhs.launchOptions);
  if (syncVal !== null) {
    cachedBuildVersion = syncVal;
    return syncVal;
  }
  const miniTool = getMiniTool();
  if (!miniTool || typeof miniTool.getLaunchOptions !== 'function') {
    cachedBuildVersion = null;
    return null;
  }
  try {
    const opts = await miniTool.getLaunchOptions();
    cachedBuildVersion = readBuildVersion(opts);
    return cachedBuildVersion;
  } catch (_) {
    cachedBuildVersion = null;
    return null;
  }
}

export function isClientVersionAtLeast(buildVersion, minClientVersion) {
  if (!Number.isSafeInteger(buildVersion) || buildVersion <= 0) return false;
  return Math.floor(buildVersion / 1000) >= minClientVersion;
}

let detectedFollowMode = 'profile'; // 'capsule' | 'profile'
let detectedFollowRect = null;

export function getFollowUiMode() {
  return detectedFollowMode;
}

export function getFollowAnchor() {
  return { mode: detectedFollowMode, rect: detectedFollowRect ? { ...detectedFollowRect } : null };
}

/**
 * 读取窗口与胶囊/独立按钮避让信息，写入 CSS 变量 --content-top 与 --content-bottom，并返回右上角关注入口形态
 */
export async function applySafeAreaLayout() {
  const miniTool = getMiniTool();
  if (!miniTool || typeof miniTool.getWindowInfo !== 'function') {
    return detectedFollowMode;
  }
  try {
    const info = await miniTool.getWindowInfo();
    const menuButtons = (info && info.menuButtons) || {};
    const capsule = menuButtons.capsule;
    const hasCapsule = isVisibleRect(capsule);
    detectedFollowMode = hasCapsule ? 'capsule' : 'profile';
    if (hasCapsule) {
      detectedFollowRect = {
        left: capsule.left,
        top: capsule.top,
        right: capsule.right,
        bottom: capsule.bottom,
        width: capsule.width,
        height: capsule.height,
      };
    } else if (isVisibleRect(menuButtons.me)) {
      const me = menuButtons.me;
      detectedFollowRect = {
        left: me.left,
        top: me.top,
        right: me.right,
        bottom: me.bottom,
        width: me.width,
        height: me.height,
      };
    } else {
      detectedFollowRect = null;
    }

    const rects = hasCapsule
      ? [capsule]
      : [menuButtons.back, menuButtons.me, menuButtons.share].filter(isVisibleRect);
    const { top, bottom } = gameInsets(info || {}, rects);
    document.documentElement.style.setProperty('--content-top', top + 'px');
    document.documentElement.style.setProperty('--content-bottom', bottom + 'px');
  } catch (_) {
    // 忽略旧端或非容器报错
  }
  return detectedFollowMode;
}

// ==========================================
// 分享 / 发笔记 / 评论区晒图 / 相册保存
// ==========================================
async function writePosterTempFile(dataUrl) {
  const miniTool = getMiniTool();
  if (!miniTool || typeof miniTool.writeTempFile !== 'function' || !dataUrl) return null;
  try {
    const res = await miniTool.writeTempFile({ data: dataUrl });
    return (res && res.filePath) || null;
  } catch (_) {
    return null;
  }
}

function shareCapabilitiesFor(buildVersion) {
  const miniTool = getMiniTool();
  return {
    card: isClientVersionAtLeast(buildVersion, 9530) && !!miniTool && typeof miniTool.share === 'function',
    note: !!miniTool && typeof miniTool.postNote === 'function',
    comment: isClientVersionAtLeast(buildVersion, 9490) && !!miniTool && typeof miniTool.interactionOpenApi === 'function',
    album: !!miniTool && typeof miniTool.saveImageToPhotosAlbum === 'function',
  };
}

export function getKnownShareCapabilities() {
  return shareCapabilitiesFor(cachedBuildVersion ?? readBuildVersion(window.xhs?.launchOptions));
}

export async function getShareCapabilities() {
  return shareCapabilitiesFor(await getBuildVersion());
}

export async function shareWithFriends() {
  const caps = await getShareCapabilities();
  if (!caps.card) return { ok: false, reason: 'unsupported' };
  try {
    await getMiniTool().share({ type: 'card' });
    return { ok: true };
  } catch (err) {
    return { ok: false, errCode: err && err.errCode, message: (err && err.errMsg) || '' };
  }
}

export async function postNoteWithImage({ title, content, dataUrl }) {
  const caps = await getShareCapabilities();
  if (!caps.note) return { ok: false, reason: 'unsupported' };
  const filePath = await writePosterTempFile(dataUrl);
  const url = filePath || dataUrl;
  if (!url) return { ok: false, reason: 'no_image' };
  try {
    await getMiniTool().postNote({
      title: String(title || '').slice(0, 20),
      content: String(content || '').slice(0, 1000),
      pageType: 'photo_publish',
      mediaInfo: { image_resources: [{ url }] },
    });
    return { ok: true };
  } catch (err) {
    return { ok: false, errCode: err && err.errCode, message: (err && err.errMsg) || '' };
  }
}

export async function shareToComment({ content, dataUrl, snapshotInfo }) {
  const caps = await getShareCapabilities();
  if (!caps.comment) return { ok: false, reason: 'unsupported' };
  const filePath = await writePosterTempFile(dataUrl);
  const payload = {
    action: 'post_comment',
    content: String(content || ''),
  };
  if (filePath) {
    payload.media_bean = [{ media_type: 'image', cover_image_url: filePath }];
  }
  if (snapshotInfo) {
    try {
      const serialized = JSON.stringify(snapshotInfo);
      if (serialized.length <= 1800) payload.miniToolSnapshotInfo = serialized;
    } catch (_) {}
  }
  try {
    const res = await getMiniTool().interactionOpenApi({ payload, saveToAlbum: true });
    return { ok: true, routed: !!(res && res.routed) };
  } catch (err) {
    return { ok: false, errCode: err && err.errCode, message: (err && err.errMsg) || '' };
  }
}

export async function savePosterImage(dataUrl) {
  const caps = await getShareCapabilities();
  if (!caps.album || !dataUrl) return { ok: false, reason: 'unsupported' };
  const filePath = (await writePosterTempFile(dataUrl)) || dataUrl;
  try {
    await getMiniTool().saveImageToPhotosAlbum({ filePath });
    return { ok: true };
  } catch (err) {
    return { ok: false, errCode: err && err.errCode, message: (err && err.errMsg) || '' };
  }
}

let tapTapDeviceHost;
let wakeRequested = false, wakePending = false, screenLock, watchVisibility = false;
export function setTapTapDeviceHost(host) {
  tapTapDeviceHost = host;
}
function deviceApi(method) {
  return [window.emberHost, getMiniTool(), tapTapDeviceHost]
    .find(host => typeof host?.[method] === 'function');
}
async function keepWebScreenOn() {
  if (!wakeRequested || wakePending || screenLock || document.visibilityState === 'hidden') return;
  wakePending = true;
  try {
    const lock = await navigator.wakeLock.request('screen');
    if (!wakeRequested || document.visibilityState === 'hidden') await lock.release();
    else {
      screenLock = lock;
      lock.addEventListener('release', () => { if (screenLock === lock) screenLock = null; });
    }
  } catch {} finally { wakePending = false; }
}

/** 游戏局内防熄屏：优先用宿主能力，TapTap H5 允许标准网页唤醒锁降级。 */
export async function setKeepScreenOn(enabled) {
  const host = deviceApi('setKeepScreenOn');
  if (host) {
    try { await host.setKeepScreenOn({ keepScreenOn: Boolean(enabled) }); return; } catch {}
  }
  if (!tapTapDeviceHost || typeof navigator.wakeLock?.request !== 'function') return;
  wakeRequested = Boolean(enabled);
  if (!watchVisibility) {
    watchVisibility = true;
    document.addEventListener('visibilitychange', keepWebScreenOn);
  }
  if (wakeRequested) return keepWebScreenOn();
  const lock = screenLock;
  screenLock = null;
  if (lock) try { await lock.release(); } catch {}
}

// 震动总开关（设置面板可关闭；默认开启）
let hapticsEnabled = true;
export function setHapticsEnabled(enabled) {
  hapticsEnabled = Boolean(enabled);
}
export function isHapticsEnabled() {
  return hapticsEnabled;
}

/**
 * 触感短振反馈（客户端 9.50+ 支持）
 * @param {'light' | 'medium' | 'heavy'} type
 */
export function triggerHaptic(type = 'light') {
  if (!hapticsEnabled) return;
  const host = deviceApi('vibrateShort');
  if (host) {
    try { host.vibrateShort({ type })?.catch?.(() => {}); return; } catch {}
  }
  if (tapTapDeviceHost && typeof navigator.vibrate === 'function') {
    try { navigator.vibrate(type === 'heavy' ? 24 : type === 'medium' ? 15 : 9); } catch {}
  }
}

export function supportsHaptics() {
  return Boolean(deviceApi('vibrateShort') || (tapTapDeviceHost && typeof navigator.vibrate === 'function'));
}

// ==========================================
// 容器 Storage 本地缓存（9.46+，不回退浏览器存储）
// ==========================================
export async function loadContainerData(key) {
  const buildVersion = await getBuildVersion();
  const miniTool = getMiniTool();
  if (
    !isClientVersionAtLeast(buildVersion, 9460) ||
    !miniTool ||
    typeof miniTool.getStorage !== 'function'
  ) {
    return { available: false, data: null };
  }
  try {
    const res = await miniTool.getStorage({ key });
    const raw = res && res.data;
    if (raw === null || raw === undefined || raw === '') {
      return { available: true, data: null };
    }
    return { available: true, data: JSON.parse(raw) };
  } catch (_) {
    return { available: false, data: null };
  }
}

export async function saveContainerData(key, value) {
  let serialized;
  try {
    serialized = JSON.stringify(value);
  } catch (_) {
    return false;
  }
  const buildVersion = await getBuildVersion();
  const miniTool = getMiniTool();
  if (
    !isClientVersionAtLeast(buildVersion, 9460) ||
    !miniTool ||
    typeof miniTool.setStorage !== 'function'
  ) {
    return false;
  }
  try {
    const res = await miniTool.setStorage({ key, data: serialized });
    return !!(res && res.errMsg === 'setStorage:ok');
  } catch (_) {
    return false;
  }
}

// ==========================================
// 排行榜 API（9.51+，带 45s 分榜分周期本地缓存）
// ==========================================
const rankCache = new Map();
const RANK_CACHE_TTL = 45000;

export async function isRankingSupported() {
  const buildVersion = await getBuildVersion();
  const miniTool = getMiniTool();
  return (
    isClientVersionAtLeast(buildVersion, 9510) &&
    !!miniTool &&
    typeof miniTool.submitScore === 'function' &&
    typeof miniTool.getRankList === 'function' &&
    typeof miniTool.getMyRank === 'function'
  );
}

let rankSubmitChain = Promise.resolve();
let lastRankSubmitAt = 0;
const submittedBoardScores = new Map();
const RANK_SUBMIT_GAP_MS = 350;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function submitRankScore(board, score) {
  if (!Number.isFinite(score)) return Promise.resolve({ ok: false, reason: 'invalid' });
  const clamped = Math.max(-1000000, Math.min(1000000, score));
  const run = async () => {
    const supported = await isRankingSupported();
    if (!supported) return { ok: false, reason: 'unsupported' };
    const prev = submittedBoardScores.get(board);
    if (typeof prev === 'number' && clamped <= prev) {
      return { ok: true, skipped: true, score: prev };
    }
    const wait = RANK_SUBMIT_GAP_MS - (Date.now() - lastRankSubmitAt);
    if (wait > 0) await sleep(wait);

    let lastErr = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      lastRankSubmitAt = Date.now();
      try {
        const res = await getMiniTool().submitScore({ board, score: clamped });
        submittedBoardScores.set(board, clamped);
        for (const k of Array.from(rankCache.keys())) {
          if (k.startsWith(`${board}:`)) rankCache.delete(k);
        }
        return { ok: true, score: res && res.score };
      } catch (err) {
        lastErr = err;
        if (attempt === 0) await sleep(800);
      }
    }
    const code = lastErr && lastErr.errCode;
    return { ok: false, errCode: code, message: (lastErr && lastErr.errMsg) || '' };
  };
  const task = rankSubmitChain.then(run, run);
  rankSubmitChain = task.catch(() => {});
  return task;
}

export async function fetchRankBoard(board, period = 'week', forceRefresh = false) {
  const supported = await isRankingSupported();
  if (!supported) {
    return { status: 'unavailable', message: '请在小红书 App（9.51+）中打开查看全服排行' };
  }

  const cacheKey = `${board}:${period}`;
  const now = Date.now();
  const cached = rankCache.get(cacheKey);
  if (!forceRefresh && cached && now - cached.ts < RANK_CACHE_TTL) {
    return cached.payload;
  }

  const miniTool = getMiniTool();
  try {
    const [listRes, myRes] = await Promise.all([
      miniTool.getRankList({ board, period }),
      miniTool.getMyRank({ board, period }),
    ]);
    const payload = {
      status: 'ok',
      list: listRes && Array.isArray(listRes.data) ? listRes.data : [],
      mine: myRes || { status: 'NOT_PARTICIPATING', rank: null, score: null },
    };
    rankCache.set(cacheKey, { ts: now, payload });
    return payload;
  } catch (err) {
    const code = err && err.errCode;
    if (code === 1005 || code === 10003) {
      return { status: 'unauthorized', message: '排行榜权限暂未开通，将在正式版开放' };
    }
    if (code === 2002) {
      return { status: 'loading', message: '榜单正在同步中，请稍后刷新重试' };
    }
    return { status: 'error', message: '榜单暂时无法读取，请稍后重试' };
  }
}
