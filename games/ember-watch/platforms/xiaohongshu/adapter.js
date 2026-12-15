import {
  getFollowAnchor,
  applySafeAreaLayout,
  getKnownShareCapabilities,
  getShareCapabilities,
  shareWithFriends,
  postNoteWithImage,
  shareToComment,
  preparePosterAlbumSave,
  setKeepScreenOn,
  setHapticsEnabled,
  isHapticsEnabled,
  triggerHaptic,
  supportsHaptics,
  loadContainerData,
  saveContainerData,
  submitRankScore,
  fetchRankBoard,
} from './bridge.js';
import { createXiaohongshuShareAdapter } from '../../src/share-follow.js';

export const PLATFORM_ID = 'xiaohongshu';
export const hasFollowFeature = () => Boolean(window.xhs);
export const hasRankFeature = () => Boolean(window.xhs);
export const getSafeTopMin = () => 0;

export {
  getFollowAnchor,
  applySafeAreaLayout,
  getKnownShareCapabilities,
  getShareCapabilities,
  shareWithFriends,
  postNoteWithImage,
  shareToComment,
  preparePosterAlbumSave,
  setKeepScreenOn,
  setHapticsEnabled,
  isHapticsEnabled,
  triggerHaptic,
  supportsHaptics,
  loadContainerData,
  saveContainerData,
  submitRankScore,
  fetchRankBoard,
};

export function createPlatformServices() {
  return {
    tapTap: null,
    tapRanks: null,
    shareAdapter: createXiaohongshuShareAdapter(),
  };
}
