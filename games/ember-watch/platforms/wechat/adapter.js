import { gameInsets } from '../../src/viewport.js';
import { createWechatShare, defaultCard } from './share.js';

export const PLATFORM_ID = 'wechat';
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
export function triggerHaptic(type = 'light') {
  if (!hapticsEnabled) return;
  if (typeof window.emberHost?.vibrateShort === 'function') {
    try { window.emberHost.vibrateShort({ type })?.catch?.(() => {}); } catch {}
  }
}
export function supportsHaptics() {
  return typeof window.emberHost?.vibrateShort === 'function';
}
export async function setKeepScreenOn(enabled) {
  if (typeof window.emberHost?.setKeepScreenOn === 'function') {
    try { await window.emberHost.setKeepScreenOn({ keepScreenOn: Boolean(enabled) }); } catch {}
  }
}

export async function loadContainerData() { return { ok: false, data: null }; }
export async function saveContainerData() { return false; }
export async function submitRankScore() { return false; }
export async function fetchRankBoard() { return { ok: false, list: [], mine: null }; }

export function getKnownShareCapabilities() { return { note: false, card: typeof wx.shareAppMessage === 'function', comment: false, album: false }; }
export async function getShareCapabilities() { return getKnownShareCapabilities(); }
export async function shareWithFriends() {
  if (!getKnownShareCapabilities().card) return { ok: false, reason: 'unsupported' };
  try { wx.shareAppMessage(defaultCard()); return { ok: true }; }
  catch { return { ok: false, reason: 'unavailable' }; }
}
export async function postNoteWithImage() { return { ok: false, reason: 'unsupported' }; }
export async function shareToComment() { return { ok: false, reason: 'unsupported' }; }
export async function preparePosterAlbumSave() { return null; }

export function createPlatformServices({ isShareBlocked } = {}) {
  return {
    tapTap: null, tapRanks: null, shareAdapter: createWechatShare(wx, isShareBlocked),
    dailyRecruitBonus: true,
  };
}
