import type { StudioServices, StudioShare } from './Platform';
import { drawForwardCard } from './ShareCard';

// A packaged 5:4 gameplay image is always available, including before the art resources have loaded.
const STUDIO_IMAGE = 'studio-share.jpg';
const STUDIO_HEADLINE = '开一家自己的游戏工作室';

export function createWechatServices(wx: any): Promise<StudioServices> {
  const options = (headline = STUDIO_HEADLINE, imageUrl = STUDIO_IMAGE) => ({
    title: headline + '｜造游工坊',
    imageUrl
  });
  const share: StudioShare = {
    async share(card, title) {
      // Published books supply an RGBA work preview. Office moments use the representative studio image.
      const workImage = card.picture?.kind === 'rgba' ? drawForwardCard(card) : null;
      try {
        wx.shareAppMessage(options(title || STUDIO_HEADLINE, workImage || STUDIO_IMAGE));
      } catch {
        throw new Error('转发未调起');
      }
    }
  };
  try {
    wx.showShareMenu({ withShareTicket: false });
    wx.onShareAppMessage(() => options());
  } catch { /* older base libraries may not expose the share menu */ }
  return Promise.resolve({ rankings: null, share, achievements: null });
}
