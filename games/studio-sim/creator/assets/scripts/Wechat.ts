import type { StudioServices, StudioShare } from './Platform';
import { drawForwardCard } from './ShareCard';
import type { ShareCard } from './ShareCard';

const STUDIO_HEADLINE = '开一家自己的游戏工作室';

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
  return Promise.resolve({ rankings: null, share, achievements: null });
}
