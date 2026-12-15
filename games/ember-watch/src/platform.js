import { gameInsets } from './viewport.js';

// 默认 Web 平台实现（直接打开 index.html 本地调试用）。
// 各渠道构建时由 esbuild 插件将本模块替换为 platforms/<target>/adapter.js。
export const PLATFORM_ID = 'web';
export const hasFollowFeature = () => false;
export const hasRankFeature = () => false;
export const getSafeTopMin = () => 0;
export const getFollowAnchor = () => null;

export async function applySafeAreaLayout() {
  const { top, bottom } = gameInsets();
  const root = document.documentElement;
  root.style.setProperty('--safe-top', `${top}px`);
  root.style.setProperty('--content-top', `${Math.max(12, top)}px`);
  root.style.setProperty('--safe-bottom', `${bottom}px`);
}

let hapticsEnabled = true;
export function setHapticsEnabled(enabled) { hapticsEnabled = Boolean(enabled); }
export function isHapticsEnabled() { return hapticsEnabled; }
export function triggerHaptic() {}
export function supportsHaptics() { return false; }
export async function setKeepScreenOn() {}

export async function loadContainerData() { return { ok: false, data: null }; }
export async function saveContainerData() { return false; }
export async function submitRankScore() { return false; }
export async function fetchRankBoard() { return { ok: false, list: [], mine: null }; }

export function getKnownShareCapabilities() { return { note: false, card: false, comment: false, album: false }; }
export async function getShareCapabilities() { return getKnownShareCapabilities(); }
export async function shareWithFriends() { return { ok: false, reason: 'unsupported' }; }
export async function postNoteWithImage() { return { ok: false, reason: 'unsupported' }; }
export async function shareToComment() { return { ok: false, reason: 'unsupported' }; }
export async function preparePosterAlbumSave() { return null; }

export function createPlatformServices() {
  return { tapTap: null, tapRanks: null, shareAdapter: null };
}
