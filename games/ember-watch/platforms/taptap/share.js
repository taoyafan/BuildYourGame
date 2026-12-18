import { diagnosticErrorCode, noteDiagnostic } from '../../src/diagnostics.js';
import { canClaimDailyShareGift } from '../../src/expedition.js';

const ignore = () => {};
const idString = value => typeof value === 'string' ? value.trim() : '';
const REWARD_TITLE = '分享领 10 连抽';
const REWARD_SCENE = 'source=share-reward';
const shareMessage = result => idString(typeof result === 'string' ? result : result?.errMsg);
const shareFailed = message => /:(?:fail|cancel)(?::|\s|$)/.test(message);
const errorCode = result => {
  const code = String(result?.errno ?? result?.errNo ?? '');
  return /^-?\d{1,10}$/.test(code) ? '（代码 ' + code + '）' : '';
};
const SHARE_SOURCES = new Map([
  ['battle', 'settlement'],
  ['achievement', 'achievement'],
  ['ranking', 'ranking'],
  ['recruit', 'recruit'],
  ['progress', 'progress'],
]);

function openShareboard(sdk, templateId, sceneParam, { opened, failed = ignore } = {}) {
  const onFail=error=>{
    if (!/:cancel(?:\b|$)/.test(shareMessage(error))) noteDiagnostic('分享','打开面板失败 '+diagnosticErrorCode(error));
    failed(error);
  };
  try {
    sdk.showShareboard({ templateId, sceneParam, success: opened, fail: onFail });
    return true;
  } catch (error) {
    onFail(error);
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
  let listening = false, activeReward = null;

  function cancelReward(attempt = activeReward) {
    if (!attempt || attempt !== activeReward) return false;
    activeReward = null;
    clearTimeout(attempt.timeout);
    clearTimeout(attempt.openTimeout);
    clearTimeout(attempt.resumeTimeout);
    return true;
  }

  function matchesAttempt(attempt, result) {
    if (!attempt || attempt !== activeReward) return false;
    const templateId = idString(result?.templateId);
    if (templateId && templateId !== rewardTemplate) return false;
    let scene = idString(result?.sceneParam ?? result?.query?.sceneParam);
    if (scene.includes('%')) try { scene = decodeURIComponent(scene); } catch {}
    // Some hosts only return the share result, not the scene.
    return !scene || scene === REWARD_SCENE;
  }

  function failReward(attempt, result) {
    if (!cancelReward(attempt)) return;
    const cancelled = /:cancel(?:\b|$)/.test(shareMessage(result));
    if (!cancelled) noteDiagnostic('分享','分享结果未确认 '+diagnosticErrorCode(result));
    attempt.feedback(cancelled ? '已取消分享，今日奖励仍可领取' :
      'TapTap 未确认分享成功' + errorCode(result) + '，未扣今日次数', '可重试');
  }

  function grantReward(attempt, result) {
    if (!matchesAttempt(attempt, result) || !cancelReward(attempt)) return;
    if (isShareBlocked() || !canClaimDailyShareGift(attempt.profile)) {
      attempt.feedback('今天的分享十连已领取', '今日已领');
      return;
    }
    if (attempt.grant('share10')) {
      attempt.feedback('10 连抽已发放', '已发放');
      attempt.afterGrant?.();
    } else {
      attempt.feedback('分享已确认，但暂时无法开奖，请稍后重试', '可重试');
    }
  }

  // Some hosts deliver the result to the listener. Others first ask for a
  // share option and call the success/fail functions returned by that listener.
  // The showShareboard panel's own success never grants anything.
  function onShareMessage(result, provideOptions) {
    const attempt = activeReward;
    if (!matchesAttempt(attempt, result)) return;
    const message = shareMessage(result);
    const positive = /^(?:onShareMessage|onShareAppMessage|shareAppMessage):ok$/.test(message);
    if (shareFailed(message)) return failReward(attempt, result);
    if (positive) return grantReward(attempt, result);
    if (!idString(result?.channel) && typeof provideOptions !== 'function') return;
    const callbacks = {
      success: outcome => shareFailed(shareMessage(outcome)) ? failReward(attempt, outcome) : grantReward(attempt, outcome),
      fail: outcome => failReward(attempt, outcome),
    };
    if (typeof provideOptions === 'function') provideOptions(callbacks);
    else return callbacks;
  }

  function startListening() {
    if (listening) return true;
    const nativeListener = typeof sdk.onShareMessage === 'function' ? sdk.onShareMessage : sdk.onShareAppMessage;
    if (typeof nativeListener !== 'function') return false;
    // The API reference also documents an options-style success/fail listener.
    const outcomes = {
      success: result => shareFailed(shareMessage(result)) ? failReward(activeReward, result) : grantReward(activeReward, result),
      fail: result => { if (matchesAttempt(activeReward, result)) failReward(activeReward, result); },
    };
    try {
      nativeListener.call(sdk, Object.assign(onShareMessage, outcomes));
    } catch {
      try { nativeListener.call(sdk, outcomes); } catch { return false; }
    }
    listening = true;
    return true;
  }

  function returningFromShare() {
    const attempt = activeReward;
    if (!attempt) return;
    clearTimeout(attempt.resumeTimeout);
    attempt.resumeTimeout = setTimeout(() => {
      if (attempt === activeReward) attempt.feedback('TapTap 尚未确认成功，未扣今日次数；可重试', '未确认 · 可重试');
    }, 4000);
  }

  const rewardSupported = rewardTemplate && !ordinaryTemplates.has(rewardTemplate) &&
    typeof sdk.showShareboard === 'function' && startListening();
  if (rewardSupported && typeof sdk.onShow === 'function') {
    try { sdk.onShow(returningFromShare); } catch {}
  }

  function rewardAction({ context, onFailure = ignore }) {
    const { profile, onReward: grant } = context;
    if (!rewardSupported || isShareBlocked() ||
        typeof grant !== 'function' || !canClaimDailyShareGift(profile)) return null;
    return {
      icon: 'gift',
      title: REWARD_TITLE,
      run({ afterGrant, feedback = onFailure } = {}) {
        if (isShareBlocked() || !canClaimDailyShareGift(profile)) {
          feedback('今天的分享十连已领取', '今日已领');
          return;
        }
        // Ignore only a double-tap. A missing native reply must not block retries.
        if (activeReward && Date.now() - activeReward.started < 800) return;
        cancelReward();
        const attempt = { profile, grant, afterGrant, feedback, started: Date.now() };
        feedback('正在打开 TapTap 分享面板…', '正在打开…');
        attempt.openTimeout = setTimeout(() => {
          if (attempt === activeReward) feedback('TapTap 未确认打开面板；没弹出时可重试', '未确认 · 可重试');
        }, 5000);
        attempt.timeout = setTimeout(() => {
          if (cancelReward(attempt)) {
            noteDiagnostic('分享','分享结果超时');
            feedback('TapTap 未回传分享结果，未扣今日次数；可重试', '未确认 · 可重试');
          }
        }, 120000);
        activeReward = attempt;
        return openShareboard(sdk, rewardTemplate, REWARD_SCENE, {
          opened: () => {
            if (attempt !== activeReward) return;
            clearTimeout(attempt.openTimeout);
            feedback('发出卡片后回到游戏，等 TapTap 确认', '等待分享结果');
          },
          failed: result => {
            if (cancelReward(attempt)) feedback('TapTap 未能打开领抽分享面板' + errorCode(result) + '；可重试', '未打开 · 可重试');
          },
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
        title,
        status: scene === 'battle' && context.profile?.cleared >= 5 ? reward?.title || '' : '',
        run() {
          if (!openPoster || typeof story !== 'function') return share();
          return openPoster(story(), {
            footer: 'TapTap 搜「微光守望」', share, reward: rewardAction(request)?.run,
            save,
          }).catch(() => share());
        },
      };
    },
    rewardAction(request) {
      return request.scene === 'progress' ? rewardAction(request) : null;
    },
  };
}
