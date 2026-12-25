// 小红书小工具端能力桥接（兼容普通浏览器预览）

let detectedFollowMode = 'capsule'; // 'capsule' | 'profile'
let detectedFollowRect = null;

function isVisibleRect(r) {
  return !!(r && typeof r.width === 'number' && typeof r.height === 'number' && r.width > 0 && r.height > 0);
}

export function getFollowAnchor() {
  return { mode: detectedFollowMode, rect: detectedFollowRect ? Object.assign({}, detectedFollowRect) : null };
}

// 读取小红书顶部胶囊与安全区（参考 ember-watch 实机方案），写入 --content-top 与 --content-bottom
export async function applySafeAreaLayout() {
  const mt = getMiniTool();
  if (!mt || typeof mt.getWindowInfo !== 'function') {
    return { mode: detectedFollowMode, top: 56, bottom: 12 };
  }
  try {
    const info = await mt.getWindowInfo();
    const safeArea = (info && info.safeArea) || {};
    const statusBar = Number(info && info.statusBarHeight) || 0;
    const winH = Number(info && info.windowHeight) || window.innerHeight || 0;
    const menuButtons = (info && info.menuButtons) || {};
    const capsule = menuButtons.capsule;
    const hasCapsule = isVisibleRect(capsule);
    detectedFollowMode = hasCapsule ? 'capsule' : 'profile';

    if (hasCapsule) {
      detectedFollowRect = {
        left: capsule.left, top: capsule.top, right: capsule.right,
        bottom: capsule.bottom, width: capsule.width, height: capsule.height,
      };
    } else if (isVisibleRect(menuButtons.me)) {
      const me = menuButtons.me;
      detectedFollowRect = {
        left: me.left, top: me.top, right: me.right,
        bottom: me.bottom, width: me.width, height: me.height,
      };
    } else {
      detectedFollowRect = null;
    }

    const rects = hasCapsule
      ? [capsule]
      : [menuButtons.back, menuButtons.me, menuButtons.share].filter(isVisibleRect);
    let top = Math.max(statusBar, Number(safeArea.top) || 0, 44);
    for (let i = 0; i < rects.length; i++) {
      if (rects[i].bottom > top) top = rects[i].bottom;
    }
    const bottom = Math.max(0, winH - (Number(safeArea.bottom) || winH));
    const topPx = Math.ceil(top);
    const botPx = Math.ceil(bottom);
    document.documentElement.style.setProperty('--content-top', topPx + 'px');
    document.documentElement.style.setProperty('--content-bottom', botPx + 'px');
    return { mode: detectedFollowMode, top: topPx, bottom: botPx };
  } catch (e) {}
  return { mode: detectedFollowMode, top: 56, bottom: 12 };
}

function getMiniTool() {
  return window.xhs && window.xhs.miniTool ? window.xhs.miniTool : null;
}

export function isXhsEnv() {
  return !!getMiniTool();
}

function readBuildVersion(launchOptions) {
  const env = launchOptions && launchOptions.miniToolEnv;
  const val = env && env.buildVersion;
  if (typeof val !== 'number' && typeof val !== 'string') return null;
  if (!/^[1-9]\d{6,}$/.test(String(val))) return null;
  const num = Number(val);
  return Number.isSafeInteger(num) ? num : null;
}

let cachedClientVersion = undefined;

export async function getClientVersion() {
  if (cachedClientVersion !== undefined) return cachedClientVersion;
  const xhs = window.xhs;
  let build = readBuildVersion(xhs && xhs.launchOptions);
  if (build === null) {
    const mt = getMiniTool();
    if (mt && typeof mt.getLaunchOptions === 'function') {
      try {
        build = readBuildVersion(await mt.getLaunchOptions());
      } catch (e) {
        build = null;
      }
    }
  }
  cachedClientVersion = build !== null ? Math.floor(build / 1000) : null;
  return cachedClientVersion;
}

export async function readStorage(key) {
  const mt = getMiniTool();
  if (mt) {
    if (typeof mt.getStorage === 'function') {
      try {
        const res = await mt.getStorage({ key });
        if (res && res.data !== undefined && res.data !== null) return String(res.data);
      } catch (e) {}
    }
    return null;
  }
  try {
    return window.localStorage.getItem(key);
  } catch (e) {
    return null;
  }
}

export async function writeStorage(key, value) {
  const str = typeof value === 'string' ? value : JSON.stringify(value);
  const mt = getMiniTool();
  if (mt) {
    if (typeof mt.setStorage === 'function') {
      try {
        await mt.setStorage({ key, data: str });
        return true;
      } catch (e) {}
    }
    return false;
  }
  try {
    window.localStorage.setItem(key, str);
    return true;
  } catch (e) {
    return false;
  }
}

export async function keepScreenOn(on) {
  const mt = getMiniTool();
  const ver = await getClientVersion();
  if (!mt || ver === null || ver < 9550 || typeof mt.setKeepScreenOn !== 'function') return;
  try {
    await mt.setKeepScreenOn({ keepScreenOn: !!on });
  } catch (e) {}
}

export async function vibrate(type) {
  const mt = getMiniTool();
  const ver = await getClientVersion();
  if (!mt || ver === null || ver < 9500 || typeof mt.vibrateShort !== 'function') return;
  try {
    await mt.vibrateShort({ type: type || 'light' });
  } catch (e) {}
}

// 探测作者关注状态（未公开接口，必须带异常与缺失自动放行兜底）
export async function checkAuthorFollowed() {
  const mt = getMiniTool();
  if (!mt || typeof mt.getFollowStatus !== 'function') {
    return { supported: false, followed: true };
  }
  try {
    const res = await mt.getFollowStatus({});
    if (res && typeof res.follow_status === 'number') {
      return {
        supported: true,
        followed: res.follow_status === 1 || res.follow_status === 2,
      };
    }
    return { supported: false, followed: true };
  } catch (e) {
    return { supported: false, followed: true };
  }
}

async function writeTempBase64(data) {
  const mt = getMiniTool();
  if (!mt || typeof mt.writeTempFile !== 'function') return null;
  try {
    const res = await mt.writeTempFile({ data });
    return res && res.filePath ? res.filePath : null;
  } catch (e) {
    return null;
  }
}

// 视频笔记：同步传 video_url 与 cover_url（解决发布页无封面问题）
export async function triggerNoteRevive({ videoBase64, coverDataUrl, title, content }) {
  const mt = getMiniTool();
  if (!mt || typeof mt.postNote !== 'function') return { ok: false, unsupported: true };
  if (!videoBase64 || !videoBase64.startsWith('data:video/mp4;base64,')) return { ok: false };
  const videoPath = await writeTempBase64(videoBase64);
  const coverPath = coverDataUrl ? await writeTempBase64(coverDataUrl) : null;
  const videoRes = { video_url: videoPath || videoBase64 };
  if (coverPath || coverDataUrl) {
    videoRes.cover_url = coverPath || coverDataUrl;
  }
  try {
    await mt.postNote({
      title: String(title).slice(0, 20),
      content: String(content).slice(0, 1000),
      pageType: 'video_publish',
      mediaInfo: { video_resources: videoRes },
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, cancelled: /取消|cancel/i.test(e && (e.errMsg || e.message || e)) };
  }
}

// 破纪录/高排名荣耀贺卡图文笔记分享
export async function triggerPhotoNote({ posterDataUrl, title, content }) {
  const mt = getMiniTool();
  if (!mt || typeof mt.postNote !== 'function') return { ok: true, preview: true };
  const coverPath = posterDataUrl ? await writeTempBase64(posterDataUrl) : null;
  try {
    await mt.postNote({
      title: String(title).slice(0, 20),
      content: String(content).slice(0, 1000),
      pageType: 'photo_publish',
      mediaInfo: {
        image_resources: [{ url: coverPath || posterDataUrl }],
      },
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, cancelled: /取消|cancel/i.test(e && (e.errMsg || e.message || e)) };
  }
}

// 结算页多选项评论引导
export async function triggerCommentChoice({ content, posterDataUrl }) {
  const mt = getMiniTool();
  if (!mt || typeof mt.interactionOpenApi !== 'function') {
    return { ok: true, preview: true };
  }
  try {
    const payload = {
      action: 'post_comment',
      content: String(content || ''),
    };
    if (posterDataUrl) {
      const filePath = await writeTempBase64(posterDataUrl);
      if (filePath) {
        payload.media_bean = [{ media_type: 'image', cover_image_url: filePath }];
      }
    }
    const res = await mt.interactionOpenApi({ payload, saveToAlbum: false });
    return { ok: !!(res && res.routed !== false) };
  } catch (e) {
    return { ok: false, error: e };
  }
}

// 主榜编解码：无尽模式直接按最远飞行米数降序排名
export function encodeMainBoardScore({ distance }) {
  return Math.max(0, Math.min(999999, Math.floor(distance)));
}

export function formatMainBoardScore(score) {
  if (typeof score !== 'number' || !isFinite(score)) return '--';
  return '🪽 ' + Math.floor(score) + 'm';
}

export function formatBoardScore(board, score) {
  if (typeof score !== 'number' || !isFinite(score)) return '--';
  const val = Math.max(0, Math.floor(score));
  if (board === 2) return '🛫 ' + val + ' 次';
  if (board === 3) {
    const m = Math.floor(val / 60);
    const s = val % 60;
    return m > 0 ? '⏱️ ' + m + '分' + s + '秒' : '⏱️ ' + s + '秒';
  }
  return '🪽 ' + val + 'm';
}

export async function submitBoards({ mainScore, totalRuns, totalFlightSec }) {
  const mt = getMiniTool();
  const ver = await getClientVersion();
  if (!mt || ver === null || ver < 9510 || typeof mt.submitScore !== 'function') return;
  try {
    await mt.submitScore({ board: 1, score: Math.max(-1000000, Math.min(1000000, mainScore)) });
  } catch (e) {}
  if (totalRuns > 0) {
    try {
      await mt.submitScore({ board: 2, score: Math.min(1000000, Math.floor(totalRuns)) });
    } catch (e) {}
  }
  if (totalFlightSec > 0) {
    try {
      await mt.submitScore({ board: 3, score: Math.min(1000000, Math.floor(totalFlightSec)) });
    } catch (e) {}
  }
}

export async function fetchBoard(board, period) {
  const b = board === 2 || board === 3 ? board : 1;
  const p = period === 'day' || period === 'week' || period === 'month' ? period : 'all';
  const mt = getMiniTool();
  const ver = await getClientVersion();
  if (!mt || ver === null || ver < 9510 || typeof mt.getRankList !== 'function') {
    return { supported: false, board: b, period: p, list: [], my: null };
  }
  try {
    const listRes = await mt.getRankList({ board: b, period: p });
    let myRes = null;
    if (typeof mt.getMyRank === 'function') {
      try {
        myRes = await mt.getMyRank({ board: b, period: p });
      } catch (e) {}
    }
    return {
      supported: true,
      board: b,
      period: p,
      list: (listRes && Array.isArray(listRes.data)) ? listRes.data : [],
      my: myRes,
    };
  } catch (e) {
    return { supported: false, board: b, period: p, list: [], my: null, errCode: e && e.errCode };
  }
}

export async function fetchMainBoard(period) {
  return fetchBoard(1, period);
}

// 查询日/周/月/总四榜中最亮眼的排名头衔（用于破纪录/高排名荣耀贺卡）
export async function fetchBestRankBadge() {
  const mt = getMiniTool();
  const ver = await getClientVersion();
  if (!mt || ver === null || ver < 9510 || typeof mt.getMyRank !== 'function') return null;
  const periods = [
    { key: 'all', label: '总榜' },
    { key: 'month', label: '月榜' },
    { key: 'week', label: '周榜' },
    { key: 'day', label: '今日榜' },
  ];
  let best = null;
  for (let i = 0; i < periods.length; i++) {
    try {
      const res = await mt.getMyRank({ board: 1, period: periods[i].key });
      if (res && res.status === 'EXACT' && typeof res.rank === 'number' && res.rank <= 20) {
        if (!best || res.rank < best.rank) {
          best = { period: periods[i].key, label: periods[i].label, rank: res.rank };
        }
      }
    } catch (e) {}
  }
  return best;
}
