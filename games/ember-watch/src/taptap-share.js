import { canClaimDailyShareGift } from './expedition.js';

const ignore = () => {};
const idString = value => typeof value === 'string' ? value.trim() : '';
const SHARE_SOURCES = new Map([
  ['battle', 'settlement'],
  ['achievement', 'achievement'],
  ['ranking', 'ranking'],
  ['recruit', 'recruit'],
  ['progress', 'progress'],
]);

function openShareboard(sdk, templateId, sceneParam, { opened, failed = ignore } = {}) {
  try {
    sdk.showShareboard({ templateId, sceneParam, success: opened, fail: failed });
    return true;
  } catch {
    failed();
    return false;
  }
}

function posterSaver(sdk) {
  const directory = idString(sdk.env?.USER_DATA_PATH);
  if (!directory || typeof sdk.getFileSystemManager !== 'function' ||
      typeof sdk.saveImageToPhotosAlbum !== 'function') return null;
  let fileCounter = 0;
  return dataUrl => new Promise(resolve => {
    const match = /^data:image\/jpeg;base64,(.+)$/.exec(dataUrl);
    if (!match) return resolve(false);
    const filePath = directory + '/ember-watch-poster-' + Date.now() + '-' + (++fileCounter) + '.jpg';
    let fs, wrote = false, settled = false;
    const timeout = setTimeout(() => done(false), 30000);
    function done(saved) {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      if (wrote) {
        try { fs.unlink?.({ filePath, fail: ignore }); } catch {}
      }
      resolve(saved);
    }
    try {
      fs = sdk.getFileSystemManager();
      if (typeof fs?.writeFile !== 'function') return done(false);
      fs.writeFile({
        filePath, data: match[1], encoding: 'base64',
        success() {
          wrote = true;
          if (settled) {
            try { fs.unlink?.({ filePath, fail: ignore }); } catch {}
            return;
          }
          try { sdk.saveImageToPhotosAlbum({ filePath, success: () => done(true), fail: () => done(false) }); }
          catch { done(false); }
        },
        fail: () => done(false),
      });
    } catch { done(false); }
  });
}

export function createTapTapShareAdapter(sdk, config, { isShareBlocked = () => false, openPoster } = {}) {
  const templates = config?.shareTemplateIds;
  const battleTemplate = idString(templates?.battle) || idString(config?.resultShareTemplateId);
  const rewardTemplate = idString(config?.shareRewardTemplateId);
  const ordinaryTemplates = new Set([battleTemplate, ...Object.values(templates || {}).map(idString)]);
  const save = posterSaver(sdk);
  let listening = false, activeReward = null, sequence = 0;

  function cancelReward(attempt = activeReward) {
    if (!attempt || attempt !== activeReward) return;
    activeReward = null;
    clearTimeout(attempt.timeout);
    // A later share from the host menu must not claim an abandoned game action.
    globalThis.document?.removeEventListener('pointerdown', attempt.leave, true);
    globalThis.document?.removeEventListener('keydown', attempt.leave, true);
  }

  // TapTap's H5 share result is separate from showShareboard's panel-open success.
  function shareResult(result) {
    const attempt = activeReward;
    if (!attempt?.opened) return;
    if (typeof result?.sceneParam === 'string' && result.sceneParam !== attempt.sceneParam) return;
    if (typeof result?.templateId === 'string' && result.templateId !== rewardTemplate) return;
    cancelReward(attempt);
    if (result?.errMsg !== 'onShareMessage:ok' || !idString(result.channel)) return;
    if (isShareBlocked() || !canClaimDailyShareGift(attempt.profile)) return;
    if (attempt.grant('share10')) attempt.afterGrant?.();
    else attempt.onFailure('暂时领不了分享奖励，请稍后重试');
  }

  function rewardAction({ context, onFailure = ignore }) {
    const { profile, onReward: grant } = context;
    if (!rewardTemplate || ordinaryTemplates.has(rewardTemplate) || isShareBlocked() ||
        typeof sdk.showShareboard !== 'function' || typeof sdk.onShareMessage !== 'function' ||
        typeof grant !== 'function' || !canClaimDailyShareGift(profile)) return null;
    return {
      icon: 'gift',
      title: '分享成功领 10 连抽',
      run(afterGrant) {
        if (isShareBlocked() || activeReward || !canClaimDailyShareGift(profile)) return;
        if (!listening) {
          try {
            sdk.onShareMessage(shareResult);
            listening = true;
          } catch {
            onFailure();
            return;
          }
        }
        const sceneParam = 'source=share-reward&attempt=' + Date.now() + '-' + (++sequence);
        const attempt = { profile, grant, afterGrant, onFailure, sceneParam, opened: false };
        attempt.timeout = setTimeout(() => cancelReward(attempt), 120000);
        activeReward = attempt;
        attempt.leave = () => cancelReward(attempt);
        globalThis.document?.addEventListener('pointerdown', attempt.leave, true);
        globalThis.document?.addEventListener('keydown', attempt.leave, true);
        return openShareboard(sdk, rewardTemplate, sceneParam, {
          opened: () => { if (activeReward === attempt) attempt.opened = true; },
          failed: () => { cancelReward(attempt); onFailure(); },
        });
      },
    };
  }

  return {
    action(request) {
      const { scene, title, story, context, onFailure = ignore } = request;
      const source = SHARE_SOURCES.get(scene);
      if (!source || isShareBlocked() || typeof sdk.showShareboard !== 'function') return null;
      const templateId = scene === 'battle' ? battleTemplate : idString(templates?.[scene]);
      if (!templateId || templateId === rewardTemplate || (scene !== 'battle' && templateId === battleTemplate)) return null;
      const reward = rewardAction(request);
      const share = () => {
        cancelReward();
        return openShareboard(sdk, templateId, 'source=' + source, { failed: onFailure });
      };
      return {
        icon: 'share',
        title: scene === 'battle' ? '分享守夜' : title,
        status: scene === 'battle' && context.profile?.cleared >= 5 ? reward?.title || '' : '',
        run() {
          if (!openPoster || typeof story !== 'function') return share();
          return openPoster(story(), {
            footer: 'TapTap 搜「微光守望」', share, reward: rewardAction(request)?.run,
            save, onClose: () => cancelReward(),
          }).catch(() => share());
        },
      };
    },
    rewardAction(request) {
      return request.scene === 'progress' ? rewardAction(request) : null;
    },
  };
}
