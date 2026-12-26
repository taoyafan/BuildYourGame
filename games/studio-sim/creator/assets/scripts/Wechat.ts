import type { StudioServices, StudioShare } from './Platform';
import { drawForwardCard } from './ShareCard';
import type { ShareCard } from './ShareCard';

const STUDIO_HEADLINE = '开一家自己的游戏工作室';
// MP「游戏圈 → 基础设置」复制的游戏圈首页 openlink（需与线上版本匹配）
const GAME_CLUB_OPENLINK = '';

export function openGameClub(wx: any): boolean {
  if (typeof wx?.createPageManager !== 'function' || !GAME_CLUB_OPENLINK) return false;
  try {
    const manager = wx.createPageManager();
    manager.load({ openlink: GAME_CLUB_OPENLINK }).then(() => manager.show()).catch(() => {});
    return true;
  } catch {
    return false;
  }
}

export function createWechatServices(wx: any, studioCard: () => ShareCard): Promise<StudioServices> {
  const options = (card: ShareCard, headline = STUDIO_HEADLINE) => {
    const imageUrl = drawForwardCard(card);
    const title = headline + '｜造游工坊';
    return imageUrl ? { title, imageUrl } : { title };
  };
  const share: StudioShare = {
    async share(card, title) {
      try {
        wx.shareAppMessage(options(card, title || STUDIO_HEADLINE));
      } catch {
        throw new Error('转发未调起');
      }
    }
  };
  try {
    wx.showShareMenu({ withShareTicket: false });
    wx.onShareAppMessage(() => options(studioCard()));
  } catch { /* older base libraries may not expose the share menu */ }
  return Promise.resolve({ rankings: null, share, achievements: null, club: () => openGameClub(wx) });
}
