import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseHTML } from 'linkedom';
import { createTapTapIntegration } from '../src/taptap-bridge.js';
import { initProfile, getProfileSnapshot, unlockAchievement } from '../src/achievements.js';
import { bindMenuPanels } from '../src/canvas-menus.js';

const config = {
  achievementIds: { wave_1: 'mock-first-night', perfect_fence: 'mock-perfect-fence' },
  weeklyChallengeLeaderboardId: 'mock-public-week',
  resultShareTemplateId: 'mock-approved-template',
};

function fixture() {
  const calls = { scores: [], opened: [], achievements: [], shares: [], managers: [] };
  let listener;
  const sdk = {
    getLeaderboardManager() {
      calls.managers.push('leaderboard');
      return {
        submitScores: opts => calls.scores.push(opts),
        openLeaderboard: opts => calls.opened.push(opts),
      };
    },
    createAchievementManager(options) {
      calls.managers.push('achievements');
      assert.deepEqual(options, { toastEnable: false });
      return {
        registerListener: value => { listener = value; },
        unlockAchievement: opts => calls.achievements.push(opts.achievementId),
      };
    },
    showShareboard: opts => calls.shares.push(opts),
  };
  return { sdk, calls, listener: () => listener };
}

test('a normal browser, unavailable methods and blank IDs do not call or expose TapTap features', () => {
  assert.equal(createTapTapIntegration(undefined, config, 10), null);
  const host = createTapTapIntegration({}, config, 10);
  assert.equal(host.canOpenChallengeLeaderboard, false);
  assert.equal(host.resultShareAction(), null);
  assert.equal(host.submitChallengeResult({ isChallenge: true, cleared: 4 }), false);
  assert.doesNotThrow(() => host.syncAchievements({ wave_1: true }));

  const { sdk, calls } = fixture();
  const unconfigured = createTapTapIntegration(sdk, {
    achievementIds: { wave_1: '' },
    weeklyChallengeLeaderboardId: '',
    resultShareTemplateId: '  ',
  }, 10);
  unconfigured.syncAchievements({ wave_1: true });
  assert.equal(unconfigured.canOpenChallengeLeaderboard, false);
  assert.equal(unconfigured.submitChallengeResult({ isChallenge: true, cleared: 4 }), false);
  assert.equal(unconfigured.resultShareAction(), null);
  assert.ok(Object.values(calls).every(list => list.length === 0));
});

test('old and new local achievements stay intact; eligible mapped IDs sync without repeats in flight', async () => {
  const saved = JSON.stringify({schema: 1, bestWave: 1, unlocked: { wave_1: true, unknown_old_id: true }});
  const { sdk, calls, listener } = fixture();
  const oldWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const oldStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  let written;
  Object.defineProperty(globalThis, 'window', { value: {}, configurable:true });
  Object.defineProperty(globalThis, 'localStorage', {
    value: { getItem: () => saved, setItem: (_key, value) => { written = value; } },
    configurable:true,
  });
  try {
    await initProfile();
    const feature = createTapTapIntegration(sdk, config, 10);
    feature.syncAchievements(getProfileSnapshot().unlocked);
    feature.syncAchievements(getProfileSnapshot().unlocked);
    assert.deepEqual(calls.achievements, ['mock-first-night']);
    listener().onAchievementSuccess(0, { achievementId: 'mock-first-night' });
    assert.equal(unlockAchievement('perfect_fence'), true);
    feature.syncAchievements(getProfileSnapshot().unlocked);
    listener().onAchievementFailure('mock-perfect-fence', 80030, 'temporary failure');
    assert.deepEqual(JSON.parse(written).unlocked, {
      wave_1: true, unknown_old_id: true, perfect_fence: true,
    });
    feature.syncAchievements(getProfileSnapshot().unlocked);
    listener().onAchievementSuccess(0, { achievementId: 'mock-perfect-fence' });
    feature.syncAchievements(getProfileSnapshot().unlocked);
    assert.deepEqual(calls.achievements, ['mock-first-night', 'mock-perfect-fence', 'mock-perfect-fence']);
    assert.deepEqual(calls.managers, ['achievements']);
  } finally {
    if (oldWindow) Object.defineProperty(globalThis, 'window', oldWindow);
    else delete globalThis.window;
    if (oldStorage) Object.defineProperty(globalThis, 'localStorage', oldStorage);
    else delete globalThis.localStorage;
  }
});

test('the public challenge board receives the fresh settlement, never a historical best', () => {
  const { sdk, calls } = fixture();
  const feature = createTapTapIntegration(sdk, config, 10);
  for (const invalid of [
    { isChallenge: false, cleared:8 },
    { isChallenge: true, withdrawn:true, cleared:8 },
    { isChallenge: true, cleared:0 },
    { isChallenge: true, cleared:11 },
    { isChallenge: true, cleared:2.5 },
  ]) assert.equal(feature.submitChallengeResult(invalid), false);
  assert.equal(calls.managers.length, 0);
  feature.submitChallengeResult({ isChallenge:true, cleared:4, bestEndlessNight:10 });
  feature.submitChallengeResult({ isChallenge:true, cleared:2, bestEndlessNight:10 });
  assert.deepEqual(calls.scores.map(x => x.scores), [
    [{ leaderboardId:'mock-public-week', score:4 }],
    [{ leaderboardId:'mock-public-week', score:2 }],
  ]);
  assert.equal(feature.canOpenChallengeLeaderboard, true);
  let failed = 0;
  assert.equal(feature.openChallengeLeaderboard(() => failed++), true);
  assert.equal(calls.opened[0].leaderboardId, 'mock-public-week');
  assert.equal(calls.opened[0].collection, 'public');
  calls.opened[0].callback.onFailure(500001);
  assert.equal(failed, 1);
  assert.deepEqual(calls.managers, ['leaderboard']);
});

test('SDK failures are non-blocking, and opening a share panel is not a share reward', () => {
  const { sdk, calls } = fixture();
  const feature = createTapTapIntegration(sdk, config, 10);
  let failed = 0;
  const action = feature.resultShareAction(() => failed++);
  assert.equal(action.title, '分享守夜');
  assert.equal(calls.shares.length, 0);
  action.run();
  assert.equal(calls.shares.length, 1);
  assert.equal(calls.shares[0].templateId, 'mock-approved-template');
  assert.equal(calls.shares[0].sceneParam, 'source=settlement');
  calls.shares[0].fail({errno:100});
  assert.equal(failed, 1);

  const unavailable = createTapTapIntegration({
    getLeaderboardManager() { throw new Error('host unavailable'); },
    createAchievementManager() { throw new Error('offline'); },
    showShareboard() { throw new Error('host unavailable'); },
  }, config, 10);
  assert.equal(unavailable.openChallengeLeaderboard(() => failed++), false);
  assert.equal(unavailable.submitChallengeResult({ isChallenge:true, cleared:1 }), false);
  assert.doesNotThrow(() => unavailable.syncAchievements({wave_1: true}));
  assert.equal(unavailable.resultShareAction(() => failed++).run(), false);
  assert.equal(failed, 3);
});

test('the local achievement panel exposes only the configured TapTap challenge entry', () => {
  const { document } = parseHTML(readFileSync(new URL('../index.html', import.meta.url), 'utf8'));
  const oldWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const oldDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const host = { MutationObserver: class { observe() {} } };
  Object.defineProperty(globalThis, 'window', { value: host, configurable:true });
  Object.defineProperty(globalThis, 'document', { value: document, configurable:true });
  try {
    document.getElementById('rank-modal').classList.remove('hidden');
    document.getElementById('rank-view').classList.add('hidden');
    document.getElementById('tab-ach').classList.add('active');
    let model, opened = 0;
    const panels = { overlay: next => { model = next; } };
    bindMenuPanels(panels);
    assert.deepEqual(model.rank.tabs, []);
    bindMenuPanels(panels, { openChallengeWeekRank: () => opened++ });
    assert.equal(model.rank.achievement, true);
    assert.deepEqual(model.rank.tabs.map(tab=>tab.title), ['成就', '挑战周榜']);
    assert.equal(opened, 0);
    model.rank.tabs[1].run();
    assert.equal(opened, 1);
    host.xhs = {};
    bindMenuPanels(panels, { openChallengeWeekRank: () => opened++ });
    assert.deepEqual(model.rank.tabs.map(tab=>tab.title), ['排行榜', '成就']);
    assert.equal(opened, 1);
  } finally {
    if (oldWindow) Object.defineProperty(globalThis, 'window', oldWindow);
    else delete globalThis.window;
    if (oldDocument) Object.defineProperty(globalThis, 'document', oldDocument);
    else delete globalThis.document;
  }
});
