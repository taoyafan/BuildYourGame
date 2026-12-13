const ignore = () => {};
const idString = value => typeof value === 'string' ? value.trim() : '';

function invoke(action, onFailure = ignore) {
  try {
    action();
    return true;
  } catch {
    onFailure();
    return false;
  }
}

// The host supplies the SDK; absence or failure must never block the local game.
export function createTapTapFeatures(sdk, config) {
  if (!sdk) return null;
  const templateId = idString(config?.resultShareTemplateId);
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
        onAchievementFailure(id) {
          pendingAchievements.delete(id);
        },
      });
      achievementManager = manager;
    });
    return achievementManager;
  }

  return {
    syncAchievements(unlocked) {
      if (!unlocked) return;
      for (const [localId, nativeId] of achievementIds) {
        if (!Object.prototype.hasOwnProperty.call(unlocked, localId) || !unlocked[localId] ||
            pendingAchievements.has(nativeId) || syncedAchievements.has(nativeId)) continue;
        const manager = getAchievements();
        if (!manager) return;
        pendingAchievements.add(nativeId);
        invoke(() => manager.unlockAchievement({ achievementId: nativeId }),
          () => pendingAchievements.delete(nativeId));
      }
    },
    resultShareAction(onFailure = ignore) {
      if (!templateId || typeof sdk.showShareboard !== 'function') return null;
      return {
        icon: 'share',
        title: '分享守夜',
        run: () => invoke(() => sdk.showShareboard({
          templateId,
          sceneParam: 'source=settlement',
          fail: onFailure,
        }), onFailure),
      };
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
