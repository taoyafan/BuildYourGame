const PENDING_REVIVE_KEY = 'cloud-stair.revive.pending.v1';
const FOLLOW_BONUS_KEY = 'cloud-stair.follow.bonus.v1';

function getMiniTool() {
  return window.xhs && window.xhs.miniTool ? window.xhs.miniTool : null;
}

export function isXhsEnv() {
  return !!getMiniTool();
}

export async function readStorage(key) {
  const miniTool = getMiniTool();
  if (miniTool && typeof miniTool.getStorage === 'function') {
    try {
      const res = await miniTool.getStorage({ key });
      if (res && res.data !== undefined && res.data !== null) return res.data;
    } catch {}
  }
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export async function writeStorage(key, value) {
  const str = typeof value === 'string' ? value : JSON.stringify(value);
  const miniTool = getMiniTool();
  if (miniTool && typeof miniTool.setStorage === 'function') {
    try {
      await miniTool.setStorage({ key, data: str });
      return true;
    } catch {}
  }
  try {
    window.localStorage.setItem(key, str);
    return true;
  } catch {
    return false;
  }
}

async function writeTempImage(dataUrl) {
  const miniTool = getMiniTool();
  if (!miniTool || typeof miniTool.writeTempFile !== 'function') return null;
  try {
    const base64 = dataUrl.indexOf(',') >= 0 ? dataUrl.split(',')[1] : dataUrl;
    const res = await miniTool.writeTempFile({
      data: base64,
      encoding: 'base64',
      fileExtension: 'jpg',
    });
    return res && res.filePath ? res.filePath : null;
  } catch {
    return null;
  }
}

function parseSnapshot(raw) {
  if (!raw) return null;
  try {
    const obj = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (obj && typeof obj.index === 'number' && obj.index > 0) return obj;
  } catch {}
  return null;
}

export async function consumeReviveSnapshot() {
  const miniTool = getMiniTool();
  let snap = null;
  if (window.xhs && window.xhs.launchOptions && window.xhs.launchOptions.miniToolSnapshotInfo) {
    snap = parseSnapshot(window.xhs.launchOptions.miniToolSnapshotInfo);
  }
  if (!snap && miniTool && typeof miniTool.getLaunchOptions === 'function') {
    try {
      const opts = await miniTool.getLaunchOptions();
      if (opts && opts.miniToolSnapshotInfo) snap = parseSnapshot(opts.miniToolSnapshotInfo);
    } catch {}
  }
  if (!snap) {
    const saved = await readStorage(PENDING_REVIVE_KEY);
    snap = parseSnapshot(saved);
  }
  if (snap) {
    await writeStorage(PENDING_REVIVE_KEY, '');
    // Ignore stale snapshots older than 30 minutes
    if (snap.ts && Date.now() - snap.ts > 30 * 60 * 1000) return null;
  }
  return snap;
}

export async function triggerCommentRevive({ snapshot, posterDataUrl, caption }) {
  const payloadSnap = {
    index: snapshot.index,
    chain: snapshot.chain || 0,
    perfects: snapshot.perfects || 0,
    commentUsed: true,
    noteUsed: !!snapshot.noteUsed,
    followUsed: !!snapshot.followUsed,
    ts: Date.now(),
  };
  await writeStorage(PENDING_REVIVE_KEY, payloadSnap);
  const miniTool = getMiniTool();
  if (miniTool && typeof miniTool.interactionOpenApi === 'function') {
    try {
      const filePath = posterDataUrl ? await writeTempImage(posterDataUrl) : null;
      const payload = {
        action: 'post_comment',
        content: caption,
        miniToolSnapshotInfo: JSON.stringify(payloadSnap),
      };
      if (filePath) {
        payload.media_bean = [{ media_type: 'image', cover_image_url: filePath }];
      }
      const res = await miniTool.interactionOpenApi({ payload, saveToAlbum: true });
      return { ok: !!(res && res.routed !== false), closedByContainer: true };
    } catch (err) {
      return { ok: false, error: err };
    }
  }
  // Plain browser preview fallback: clear pending and revive immediately for local testing.
  await writeStorage(PENDING_REVIVE_KEY, '');
  return { ok: true, preview: true };
}

export async function triggerNoteRevive({ posterDataUrl, title, content }) {
  const miniTool = getMiniTool();
  if (miniTool && typeof miniTool.postNote === 'function') {
    try {
      const filePath = posterDataUrl ? await writeTempImage(posterDataUrl) : null;
      const imageUrl = filePath || posterDataUrl;
      await miniTool.postNote({
        title: title.slice(0, 20),
        content: content.slice(0, 1000),
        pageType: 'photo_publish',
        mediaInfo: {
          image_resources: [{ url: imageUrl }],
        },
      });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err };
    }
  }
  return { ok: true, preview: true };
}

export async function hasFollowBonus() {
  const val = await readStorage(FOLLOW_BONUS_KEY);
  return val === '1' || val === 'true';
}

export async function unlockFollowBonus() {
  await writeStorage(FOLLOW_BONUS_KEY, '1');
  return true;
}
