import { diagnosticErrorCode, noteDiagnostic } from '../../src/diagnostics.js';
import { createTapTapShareAdapter } from './share.js';

const ignore = () => {};
const idString = value => typeof value === 'string' ? value.trim() : '';

function invoke(action, onFailure = ignore) {
  try {
    action();
    return true;
  } catch(error) {
    onFailure(error);
    return false;
  }
}

// The host supplies the SDK; absence or failure must never block the local game.
export function createTapTapFeatures(sdk, config, shareOptions) {
  if (!sdk) return null;
  const share = createTapTapShareAdapter(sdk, config, shareOptions);
  const achievementIds = Object.entries(config?.achievementIds || {})
    .map(([localId, nativeId]) => [localId, idString(nativeId)])
    .filter(([, nativeId]) => nativeId);
  const pendingAchievements = new Set();
  const syncedAchievements = new Set();
  let achievementManager;

  function getAchievements() {
    if (achievementManager) return achievementManager;
    if (typeof sdk.createAchievementManager !== 'function') return null;
    invoke(() => {
      const manager = sdk.createAchievementManager({ toastEnable: false });
      if (typeof manager?.registerListener !== 'function' ||
          typeof manager?.unlockAchievement !== 'function') return;
      manager.registerListener({
        onAchievementSuccess(_code, info) {
          const id = info?.achievementId;
          if (pendingAchievements.delete(id)) syncedAchievements.add(id);
        },
        onAchievementFailure(id, code) {
          pendingAchievements.delete(id);
          noteDiagnostic('平台成就','同步失败 '+diagnosticErrorCode(code));
        },
      });
      achievementManager = manager;
    }, error=>noteDiagnostic('平台成就','初始化失败 '+diagnosticErrorCode(error)));
    return achievementManager;
  }

  return {
    share,
    syncAchievements(unlocked) {
      if (!unlocked) return;
      for (const [localId, nativeId] of achievementIds) {
        if (!Object.prototype.hasOwnProperty.call(unlocked, localId) || !unlocked[localId] ||
            pendingAchievements.has(nativeId) || syncedAchievements.has(nativeId)) continue;
        const manager = getAchievements();
        if (!manager) return;
        pendingAchievements.add(nativeId);
        invoke(() => manager.unlockAchievement({ achievementId: nativeId }),
          error => { pendingAchievements.delete(nativeId); noteDiagnostic('平台成就','同步失败 '+diagnosticErrorCode(error)); });
      }
    },
    resultShareAction(onFailure = ignore) {
      return share.action({ scene: 'battle', context: {}, onFailure });
    },
  };
}

// Retain the 0.6.12 integration entry point. The game bundles only createTapTapFeatures.
export function createTapTapIntegration(sdk, config, challengeStageCount) {
  const features = createTapTapFeatures(sdk, config);
  if (!features) return null;
  const boardId = idString(config?.weeklyChallengeLeaderboardId);
  let leaderboardManager;

  function getLeaderboard() {
    if (leaderboardManager) return leaderboardManager;
    if (!boardId || typeof sdk.getLeaderboardManager !== 'function') return null;
    invoke(() => { leaderboardManager = sdk.getLeaderboardManager(); });
    return leaderboardManager;
  }

  return {
    ...features,
    get canOpenChallengeLeaderboard() {
      return Boolean(boardId && typeof sdk.getLeaderboardManager === 'function');
    },
    submitChallengeResult({ isChallenge, withdrawn, cleared }) {
      // Submit this settlement only. TapTap determines the active week and keeps its best score.
      if (!isChallenge || withdrawn || !Number.isInteger(cleared) ||
          !Number.isInteger(challengeStageCount) || cleared < 1 || cleared > challengeStageCount) return false;
      const manager = getLeaderboard();
      if (typeof manager?.submitScores !== 'function') return false;
      return invoke(() => manager.submitScores({
        scores: [{ leaderboardId: boardId, score: cleared }],
        callback: { onSuccess: ignore, onFailure: ignore },
      }));
    },
    openChallengeLeaderboard(onFailure = ignore) {
      const manager = getLeaderboard();
      if (typeof manager?.openLeaderboard !== 'function') {
        onFailure();
        return false;
      }
      return invoke(() => manager.openLeaderboard({
        leaderboardId: boardId,
        collection: 'public',
        callback: { onSuccess: ignore, onFailure },
      }), onFailure);
    },
  };
}
