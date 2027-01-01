// 哔哩哔哩 Toy 平台适配层（依赖页面引入的官方 toy-sdk.js，本地预览自动降级）
import { encodeMainBoardScore, formatMainBoardScore, formatBoardScore } from '../../src/score-format.js';

export const PLATFORM_ID = 'bilibili';
export { encodeMainBoardScore, formatMainBoardScore, formatBoardScore };

const toySdk = () => window.toy || null;

function withTimeout(request, ms) {
  let timer;
  return Promise.race([
    request,
    new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), ms); }),
  ]).finally(() => clearTimeout(timer));
}

export function isNativeEnv() {
  return Boolean(toySdk());
}

export function getFollowAnchor() {
  return { mode: 'profile', rect: null };
}

let containerListener = null;
function applyContainerSafeArea(state) {
  const safe = (state && state.safeArea) || {};
  const top = Math.ceil(Number(safe.top) || 0);
  const bottom = Math.ceil(Number(safe.bottom) || 0);
  document.documentElement.style.setProperty('--content-top', top + 'px');
  document.documentElement.style.setProperty('--content-bottom', bottom + 'px');
  return { mode: 'profile', top, bottom };
}

export async function applySafeAreaLayout() {
  const toy = toySdk();
  if (toy && typeof toy.getContainerState === 'function') {
    try {
      const insets = applyContainerSafeArea(await toy.getContainerState());
      if (typeof toy.onContainerChange === 'function' && !containerListener) {
        containerListener = toy.onContainerChange((state) => applyContainerSafeArea(state));
      }
      return insets;
    } catch (e) {}
  }
  const top = 12;
  const bottom = 12;
  document.documentElement.style.setProperty('--content-top', top + 'px');
  document.documentElement.style.setProperty('--content-bottom', bottom + 'px');
  return { mode: 'profile', top, bottom };
}

// Toy 云存储 key 仅允许字母、数字、下划线、短横线，且不能以 __ 开头。
function cloudKey(key) {
  const mapped = String(key).replace(/[^A-Za-z0-9_-]/g, '_').replace(/^_+/, '');
  return mapped.slice(0, 128);
}

export async function readStorage(key) {
  const toy = toySdk();
  if (toy && typeof toy.getCloudStorage === 'function') {
    try {
      const res = await withTimeout(toy.getCloudStorage([cloudKey(key)]), 2500);
      if (res && res[cloudKey(key)] !== undefined && res[cloudKey(key)] !== null) {
        return String(res[cloudKey(key)]);
      }
    } catch (e) {}
  }
  try {
    return window.localStorage.getItem(key);
  } catch (e) {
    return null;
  }
}

export async function writeStorage(key, value) {
  const str = typeof value === 'string' ? value : JSON.stringify(value);
  const toy = toySdk();
  let localOk = false;
  try {
    window.localStorage.setItem(key, str);
    localOk = true;
  } catch (e) {}
  if (toy && typeof toy.setCloudStorage === 'function' && BufferSafe(str)) {
    try {
      await withTimeout(toy.setCloudStorage({ [cloudKey(key)]: str }), 2500);
      return true;
    } catch (e) {}
  }
  return localOk;
}

function BufferSafe(str) {
  return new TextEncoder().encode(str).length <= 1024;
}

let wakeLock = null;
export async function keepScreenOn(on) {
  if (!on || typeof navigator.wakeLock?.request !== 'function') return;
  try {
    if (!wakeLock) wakeLock = await navigator.wakeLock.request('screen');
    wakeLock.addEventListener?.('release', () => { wakeLock = null; });
  } catch (e) {}
}

export async function vibrate(type) {
  if (typeof navigator.vibrate !== 'function') return;
  try {
    navigator.vibrate(type === 'heavy' ? 24 : type === 'medium' ? 15 : 9);
  } catch (e) {}
}

// 关注状态：B 站 Toy 通过 getAuthorRelation 获取，失败默认放行不卡流程。
export async function checkAuthorFollowed() {
  const toy = toySdk();
  if (!toy || typeof toy.getAuthorRelation !== 'function') {
    return { supported: false, followed: true };
  }
  try {
    const res = await withTimeout(toy.getAuthorRelation(), 3500);
    const following = res?.data?.isFollowing;
    if (res?.status === 'ok' && [true, false, 0, 1].includes(following)) {
      return { supported: true, followed: Boolean(following) };
    }
  } catch (e) {}
  return { supported: false, followed: true };
}

async function supports(toy, name) {
  if (typeof toy?.[name] !== 'function') return false;
  if (typeof toy.isSupport !== 'function') return true;
  return withTimeout(toy.isSupport(name), 2500);
}

// Toy 的成功回调只表示分享面板已调起，不代表对方收到。仅在用户主动点击时调用。
async function shareScore({ posterDataUrl }) {
  const toy = toySdk();
  try {
    if (posterDataUrl && await supports(toy, 'sharePicture')) {
      await withTimeout(toy.sharePicture({ base64Data: posterDataUrl }), 30000);
    } else if (await supports(toy, 'share')) {
      await withTimeout(toy.share({ path: 'index.html' }), 30000);
    } else {
      return { ok: false, unsupported: true };
    }
    return { ok: true };
  } catch (e) {
    const message = [e?.code, e?.message, e?.errMsg].join(' ');
    return { ok: false, cancelled: /取消|cancel/i.test(message), unsupported: /unsupported/i.test(message) };
  }
}

export { shareScore as triggerNoteRevive, shareScore as triggerPhotoNote };

// Toy 没有直达评论区的能力。
export async function triggerCommentChoice() {
  return { ok: false, unsupported: true };
}

// 按事件提交榜单，只提交一次，服务端只保留历史最高分；不重试避免触发限流。
export async function submitBoards({ mainScore, totalRuns, totalFlightSec }) {
  const toy = toySdk();
  if (!toy || typeof toy.submitScore !== 'function') return;
  const boards = [];
  if (Number.isFinite(mainScore)) {
    boards.push({ board: 1, score: Math.max(-16777216, Math.min(16777215, Math.floor(mainScore))) });
  }
  if (totalRuns > 0) boards.push({ board: 2, score: Math.min(16777215, Math.floor(totalRuns)) });
  if (totalFlightSec > 0) boards.push({ board: 3, score: Math.min(16777215, Math.floor(totalFlightSec)) });
  await Promise.all(boards.map(async item => {
    try { await withTimeout(toy.submitScore(item), 1500); } catch (e) {}
  }));
}

export async function fetchBoard(board, period) {
  const b = board === 2 || board === 3 ? board : 1;
  const p = period === 'day' || period === 'week' || period === 'month' ? period : 'all';
  const toy = toySdk();
  if (!toy || typeof toy.getRankList !== 'function') {
    return { supported: false, board: b, period: p, list: [], my: null };
  }
  try {
    const listRes = await withTimeout(toy.getRankList({ board: b, period: p, limit: 50 }), 3000);
    const list = Array.isArray(listRes) ? listRes : (listRes && Array.isArray(listRes.data) ? listRes.data : []);
    let my = null;
    if (typeof toy.getMyRank === 'function') {
      try {
        const mine = await withTimeout(toy.getMyRank({ board: b, period: p }), 2000);
        if (mine && mine.ranked) {
          my = { status: 'EXACT', rank: mine.rank, score: mine.score };
        }
      } catch (e) {}
    }
    return { supported: true, board: b, period: p, list, my };
  } catch (e) {
    return { supported: false, board: b, period: p, list: [], my: null };
  }
}

export async function fetchBestRankBadge() {
  const toy = toySdk();
  if (!toy || typeof toy.getMyRank !== 'function') return null;
  const periods = [
    { key: 'all', label: '总榜' },
    { key: 'month', label: '月榜' },
    { key: 'week', label: '周榜' },
    { key: 'day', label: '今日榜' },
  ];
  let best = null;
  await Promise.all(periods.map(async period => {
    try {
      const res = await withTimeout(toy.getMyRank({ board: 1, period: period.key }), 1500);
      if (res && res.ranked && typeof res.rank === 'number' && res.rank <= 20) {
        if (!best || res.rank < best.rank) {
          best = { period: period.key, label: period.label, rank: res.rank };
        }
      }
    } catch (e) {}
  }));
  return best;
}
