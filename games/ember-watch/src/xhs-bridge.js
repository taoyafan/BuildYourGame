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

export function getFollowUiMode() {
  return detectedFollowMode;
}

/**
 * 读取窗口与胶囊/独立按钮避让信息，写入 CSS 变量 --content-top，并返回右上角关注入口形态
 */
export async function applySafeAreaLayout() {
  const miniTool = getMiniTool();
  if (!miniTool || typeof miniTool.getWindowInfo !== 'function') {
    return detectedFollowMode;
  }
  try {
    const info = await miniTool.getWindowInfo();
    const safeTop = (info && info.safeArea && info.safeArea.top) || 0;
    const menuButtons = (info && info.menuButtons) || {};
    const capsule = menuButtons.capsule;
    const hasCapsule = isVisibleRect(capsule);
    detectedFollowMode = hasCapsule ? 'capsule' : 'profile';

    const rects = hasCapsule
      ? [capsule]
      : [menuButtons.back, menuButtons.me, menuButtons.share].filter(isVisibleRect);
    const contentTop = rects.reduce((top, rect) => Math.max(top, rect.bottom), safeTop);
    if (contentTop > 0) {
      document.documentElement.style.setProperty('--content-top', `${Math.ceil(contentTop + 8)}px`);
    }
  } catch (_) {
    // 忽略旧端或非容器报错
  }
  return detectedFollowMode;
}

/**
 * 游戏局内防熄屏（客户端 9.55+ 支持，失败静默忽略）
 */
export async function setKeepScreenOn(enabled) {
  const miniTool = getMiniTool();
  if (!miniTool || typeof miniTool.setKeepScreenOn !== 'function') return;
  try {
    await miniTool.setKeepScreenOn({ keepScreenOn: Boolean(enabled) });
  } catch (_) {}
}

/**
 * 触感短振反馈（客户端 9.50+ 支持）
 * @param {'light' | 'medium' | 'heavy'} type
 */
export function triggerHaptic(type = 'light') {
  const miniTool = getMiniTool();
  if (!miniTool || typeof miniTool.vibrateShort !== 'function') return;
  try {
    const res = miniTool.vibrateShort({ type });
    if (res && typeof res.catch === 'function') {
      res.catch(() => {});
    }
  } catch (_) {}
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
