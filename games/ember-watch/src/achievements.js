import {devSaveKey} from './dev-save-case.js';
import { noteDiagnostic } from './diagnostics.js';
import { loadContainerData, saveContainerData, hasFollowFeature } from './platform.js';

const STORAGE_KEY = devSaveKey('ember_watch_profile_v1');
const PROFILE_SCHEMA = 2;

// 已发布的成就 ID 只增不删
const ACHIEVEMENTS = [
  { id: 'wave_1', icon: '🔥', name: '初燃微光', desc: '成功守住第 1 夜' },
  { id: 'wave_3', icon: '⚔️', name: '中流砥柱', desc: '通过第 3 夜赤眸突袭' },
  { id: 'clear_5', icon: '👑', name: '永夜守望者', desc: '通过第 5 夜' },
  { id: 'perfect_fence', icon: '🛡️', name: '铜墙铁壁', desc: '生命满格（3/3）通关' },
  { id: 'headshot_5', icon: '🎯', name: '穿云神射', desc: '单局精准爆头达到 5 次' },
  { id: 'air_kill', icon: '🦅', name: '凌空截杀', desc: '空中拦截扑击影狼触发绝杀' },
  { id: 'multi_pierce', icon: '⚡', name: '一矛多杀', desc: '1 根贯穿矛同时击碎 ≥ 2 只影狼' },
  { id: 'flame_boom', icon: '💥', name: '烈焰附魔师', desc: '穿过附魔烈焰门引爆范围火海' },
  { id: 'clear_10', icon: '🏔️', name: '雪原前哨之主', desc: '主线推进至第 10 夜' },
  { id: 'boss_kill', icon: '🐺', name: '狼王终结者', desc: '击败暗影狼王' },
  { id: 'endless_5', icon: '🌙', name: '漫夜行者', desc: '守住挑战模式第 5 关' },
  { id: 'endless_10', icon: '🔥', name: '永夜不灭', desc: '通关挑战模式' },
  { id: 'first_kill', icon: '🗡️', name: '初试锋芒', desc: '首次击退暗影影狼' },
  { id: 'first_recruit', icon: '✉️', name: '烽火征召', desc: '完成首次每日招募' },
  { id: 'endless_15', icon: '🌌', name: '破晓守望', desc: '旧版无尽守夜撑过第 15 夜', legacy: true },
];

export const RANK_BOARDS = [
  { id: 1, name: '主线进度', unit: '夜' },
  { id: 2, name: '成就数', unit: '项' },
  { id: 3, name: '挑战', unit: '关' },
  { id: 4, name: '守夜时长', unit: '秒', format: 'duration' },
  { id: 5, name: '主线总星数', unit: '星' },
];

// 读写保留不认识的字段，兼容新旧版本交替运行
let profile = {
  schema: PROFILE_SCHEMA,
  bestWave: 0,
  unlocked: {},
};

let onUnlockCallback = null;
let beforeSave = null;
let realProfile=null;

// Keep simulated unlocks out of both the cloud profile and later real saves.
export function setDevAchievements(ids=null) {
  if(ids===null){
    if(realProfile) profile=realProfile;
    realProfile=null;
    return;
  }
  if(!realProfile) realProfile=profile;
  const unlocked={};
  for(const id of ids) unlocked[id]=true;
  profile={schema:PROFILE_SCHEMA,bestWave:0,unlocked};
}

export function setAchievementUnlockListener(cb) {
  onUnlockCallback = cb;
}

function saveProfile() {
  if(realProfile || (beforeSave && !beforeSave())) return;
  if (hasFollowFeature()) return saveContainerData(STORAGE_KEY, profile);
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(profile)); } catch { noteDiagnostic('存档','写入成就档失败'); }
}

export async function initProfile(ensureMainSave) {
  beforeSave = ensureMainSave;
  const res = await loadContainerData(STORAGE_KEY);
  if (!hasFollowFeature()) {
    try { res.data = JSON.parse(localStorage.getItem(STORAGE_KEY)); res.available = true; } catch { noteDiagnostic('存档','读取成就档失败'); }
  }
  if (res.available && res.data && typeof res.data === 'object') {
    const saved = res.data;
    const unlocked = Object.assign({}, saved.unlocked && typeof saved.unlocked === 'object' ? saved.unlocked : {}, profile.unlocked);
    const bestWave = Math.max(profile.bestWave, Number.isFinite(saved.bestWave) ? saved.bestWave : 0);
    profile = Object.assign({}, saved, profile, {
      schema: Math.max(PROFILE_SCHEMA, Number.isFinite(saved.schema) ? saved.schema : 0),
      bestWave,
      unlocked,
    });
  }
  return profile;
}

export function mergeCloudAchievements(saved) {
  if(!saved || realProfile)return;
  if(Number.isSafeInteger(saved.bestWave))profile.bestWave=Math.max(profile.bestWave,saved.bestWave);
  for(const {id} of ACHIEVEMENTS)if(saved.unlocked?.[id]===true)profile.unlocked[id]=true;
  saveProfile();
}

export function getProfileSnapshot() {
  const count = ACHIEVEMENTS.reduce((n, a) => n + (profile.unlocked[a.id] ? 1 : 0), 0);
  const visibleAchievements = ACHIEVEMENTS.filter((a) => !a.legacy || profile.unlocked[a.id]);
  return {
    bestWave: profile.bestWave,
    unlocked: Object.assign({}, profile.unlocked),
    unlockedCount: count,
    totalCount: visibleAchievements.length,
    visibleAchievements,
  };
}

export function unlockAchievement(id) {
  if (profile.unlocked[id]) return false;
  const meta = ACHIEVEMENTS.find((a) => a.id === id);
  if (!meta) return false;
  profile.unlocked[id] = true;
  saveProfile();
  if (typeof onUnlockCallback === 'function') {
    onUnlockCallback(meta);
  }
  return true;
}

export function recordWaveCleared(waveNum) {
  let changed = false;
  if (waveNum > profile.bestWave) {
    profile.bestWave = waveNum;
    changed = true;
  }
  if (waveNum >= 1) unlockAchievement('wave_1');
  if (waveNum >= 3) unlockAchievement('wave_3');
  if (waveNum >= 5) unlockAchievement('clear_5');
  if (waveNum >= 10) unlockAchievement('clear_10');
  if (changed) saveProfile();
}
