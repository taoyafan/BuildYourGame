import { achievementStory, battleStory, progressStory, recruitStory } from './share-content.js';

// Screens supply game results; the platform decides whether there is an action.
// A share action and a rewarded-share action are deliberately separate.
const SCENES = new Map([
  ['battle', ['分享战绩', '分享守夜战绩', ({ result }) => battleStory(result)]],
  ['achievement', ['分享成就', '分享成就', ({ result }) => achievementStory(result)]],
  ['ranking', ['分享榜单', '分享榜单', ({ profile, rank }) => progressStory(profile, rank)]],
  ['recruit', ['分享招募', '分享招募结果', ({ result }) => recruitStory(result)]],
  ['progress', ['分享进度', '分享守夜记录', ({ profile }) => progressStory(profile)]],
]);

export function createShareActions(platform, onFailure) {
  function resolve(method, scene, context, presentation) {
    const spec = SCENES.get(scene);
    if (!spec || typeof platform?.[method] !== 'function') return null;
    const [defaultTitle, defaultModalTitle, makeStory] = spec;
    const { title = defaultTitle, modalTitle = defaultModalTitle } = presentation || {};
    return platform[method]({
      scene, title, context, onFailure,
      story: () => ({ ...makeStory(context), modalTitle }),
    }) || null;
  }
  return {
    action: (scene, context, presentation) => resolve('action', scene, context, presentation),
    rewardAction: (scene, context) => resolve('rewardAction', scene, context),
  };
}
