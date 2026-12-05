import type { StudioServices, StudioShare } from './Platform';
import { drawForwardCard } from './ShareCard';

// WeChat has no platform achievement API, and a global leaderboard needs a paid cloud environment.
// The free, code-only capability here is forwarding: the in-game share button (wx.shareAppMessage) and
// the capsule's passive forward (wx.onShareAppMessage) both use a 5:4 card drawn on an offscreen canvas.
export function createWechatServices(wx: any): Promise<StudioServices> {
  let company = '';
  let headline = '开一家自己的游戏工作室';
  let imageUrl: string | null = null;
  let generatedFor = '';
  const options = () => {
    const key = company + '|' + headline;
    if (!imageUrl || generatedFor !== key) {
      imageUrl = drawForwardCard({ company, headline, detail: '从零经营你的游戏工作室' });
      generatedFor = key;
    }
    return { title: headline + '｜造游工坊', ...(imageUrl ? { imageUrl } : {}) };
  };
  const share: StudioShare = {
    async share(card, title) {
      company = card.company || company;
      headline = title || headline;
      imageUrl = null;
      try {
        wx.shareAppMessage(options());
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
