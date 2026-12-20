import {createCloudSync} from './cloud-save.js';
import {devSaveCase,devSaveKey,devSaveSdk} from '../../src/dev-save-case.js';
import {createNativeSaves} from './native-save.js';
import { gameInsets } from '../../src/viewport.js';
import { createTapTapFeatures } from './bridge.js';
import { createTapTapLeaderboards } from './leaderboard.js';

export const PLATFORM_ID = 'taptap';
export const hasFollowFeature = () => false;
export const getSafeTopMin = () => 96;
export const getFollowAnchor = () => null;

const tapSdk = () => window.tap || null;
let cachedTapRanks = null;
export const hasRankFeature = () => Boolean(cachedTapRanks);

export async function applySafeAreaLayout() {
  const { top, bottom } = gameInsets();
  const root = document.documentElement;
  root.style.setProperty('--safe-top', `${top}px`);
  root.style.setProperty('--content-top', `${Math.max(96, top)}px`);
  root.style.setProperty('--safe-bottom', `${bottom}px`);
}

let wakeRequested = false, wakePending = false, screenLock = null, watchVisibility = false;
async function keepWebScreenOn() {
  if (!wakeRequested || wakePending || screenLock || document.visibilityState === 'hidden') return;
  wakePending = true;
  try {
    const lock = await navigator.wakeLock.request('screen');
    if (!wakeRequested || document.visibilityState === 'hidden') await lock.release();
    else {
      screenLock = lock;
      lock.addEventListener('release', () => { if (screenLock === lock) screenLock = null; });
    }
  } catch {} finally { wakePending = false; }
}

export async function setKeepScreenOn(enabled) {
  const sdk = tapSdk();
  if (typeof sdk?.setKeepScreenOn === 'function') {
    try { await sdk.setKeepScreenOn({ keepScreenOn: Boolean(enabled) }); return; } catch {}
  }
  if (!sdk || typeof navigator.wakeLock?.request !== 'function') return;
  wakeRequested = Boolean(enabled);
  if (!watchVisibility) {
    watchVisibility = true;
    document.addEventListener('visibilitychange', keepWebScreenOn);
  }
  if (wakeRequested) return keepWebScreenOn();
  const lock = screenLock;
  screenLock = null;
  if (lock) try { await lock.release(); } catch {}
}

let hapticsEnabled = true;
export function setHapticsEnabled(enabled) { hapticsEnabled = Boolean(enabled); }
export function isHapticsEnabled() { return hapticsEnabled; }
export function triggerHaptic(type = 'light') {
  if (!hapticsEnabled) return;
  const sdk = tapSdk();
  if (typeof sdk?.vibrateShort === 'function') {
    try { sdk.vibrateShort({ type })?.catch?.(() => {}); return; } catch {}
  }
  if (sdk && typeof navigator.vibrate === 'function') {
    try { navigator.vibrate(type === 'heavy' ? 24 : type === 'medium' ? 15 : 9); } catch {}
  }
}
export function supportsHaptics() {
  const sdk = tapSdk();
  return Boolean(typeof sdk?.vibrateShort === 'function' || (sdk && typeof navigator.vibrate === 'function'));
}

const nativeSaves=createNativeSaves(devSaveCase?devSaveSdk:tapSdk,devSaveKey('ember_watch_expedition_1'));
export const loadContainerData=nativeSaves.load;
export const saveContainerData=nativeSaves.save;
export async function submitRankScore() { return false; }
export async function fetchRankBoard() { return { ok: false, list: [], mine: null }; }

export function getKnownShareCapabilities() { return { note: false, card: false, comment: false, album: false }; }
export async function getShareCapabilities() { return getKnownShareCapabilities(); }
export async function shareWithFriends() { return { ok: false, reason: 'unsupported' }; }
export async function postNoteWithImage() { return { ok: false, reason: 'unsupported' }; }
export async function shareToComment() { return { ok: false, reason: 'unsupported' }; }
export async function preparePosterAlbumSave() { return null; }

export function createPlatformServices({ isShareBlocked, openPoster } = {}) {
  if(devSaveCase)return {};
  const sdk = tapSdk();
  const config = globalThis.__EMBER_TAPTAP_CONFIG__;
  const tapTap = createTapTapFeatures(sdk, config, { isShareBlocked, openPoster });
  const tapRanks = createTapTapLeaderboards(sdk, config?.leaderboardIds);
  cachedTapRanks = tapRanks;
  return {
    tapTap,
    tapRanks,
    shareAdapter: tapTap?.share || null,
    cloudSync: globalThis.__EMBER_CLOUD_SAVE_LAB__===true&&typeof sdk?.getCloudSaveManager==='function'?createCloudSync(tapSdk):null,
  };
}
