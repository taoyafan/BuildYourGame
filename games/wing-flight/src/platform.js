// 默认 Web 平台适配层（本地直接打开 index.html 调试用）。
// 各渠道构建时由构建脚本通过 esbuild 插件将本模块替换为 platforms/<target>/adapter.js。
// 所有平台适配层导出同一组接口，src/main.js 只依赖本模块。

import { encodeMainBoardScore, formatBoardScore } from './score-format.js';

export const PLATFORM_ID = 'web';
export { encodeMainBoardScore, formatBoardScore };

export function isNativeEnv() {
  return false;
}

export function getFollowAnchor() {
  return { mode: 'profile', rect: null };
}

export async function applySafeAreaLayout() {
  const top = 12;
  const bottom = 12;
  document.documentElement.style.setProperty('--content-top', top + 'px');
  document.documentElement.style.setProperty('--content-bottom', bottom + 'px');
  return { mode: 'profile', top, bottom };
}

export async function readStorage(key) {
  try {
    return window.localStorage.getItem(key);
  } catch (e) {
    return null;
  }
}

export async function writeStorage(key, value) {
  const str = typeof value === 'string' ? value : JSON.stringify(value);
  try {
    window.localStorage.setItem(key, str);
    return true;
  } catch (e) {
    return false;
  }
}

export async function keepScreenOn(on) {
  if (!on || typeof navigator.wakeLock?.request !== 'function') return;
  try {
    await navigator.wakeLock.request('screen');
  } catch (e) {}
}

export async function vibrate(type) {
  if (typeof navigator.vibrate !== 'function') return;
  try {
    navigator.vibrate(type === 'heavy' ? 24 : type === 'medium' ? 15 : 9);
  } catch (e) {}
}

export async function checkAuthorFollowed() {
  return { supported: false, followed: true };
}

export async function triggerNoteRevive() {
  return { ok: false, unsupported: true };
}

export async function triggerPhotoNote() {
  return { ok: true, preview: true };
}

export async function triggerCommentChoice() {
  return { ok: true, preview: true };
}

export async function submitBoards() {}

export async function fetchBoard(board, period) {
  const b = board === 2 || board === 3 ? board : 1;
  const p = period === 'day' || period === 'week' || period === 'month' ? period : 'all';
  return { supported: false, board: b, period: p, list: [], my: null };
}

export async function fetchBestRankBadge() {
  return null;
}
