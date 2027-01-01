import type { ClubRect, StudioServices, StudioShare } from './Platform';
import { drawForwardCard } from './ShareCard';
import type { ShareCard } from './ShareCard';

const STUDIO_HEADLINE = '开一家自己的游戏工作室';
// 可选：MP「游戏圈 → 基础设置」的游戏圈首页 openlink。不填时使用原生 GameClubButton 直接跳圈子。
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

let transparentImagePath: string | null | undefined;

// A fully transparent PNG so the native GameClubButton can sit over our canvas-drawn row without
// rendering its own text or skin (native text rendered above the GL canvas lags behind scroll).
function clubHitImage(wx: any): string | null {
  if (transparentImagePath !== undefined) return transparentImagePath;
  transparentImagePath = null;
  try {
    const canvas = wx.createCanvas();
    canvas.width = 2;
    canvas.height = 2;
    const options = { canvas, destWidth: 2, destHeight: 2, fileType: 'png' };
    const exported = typeof canvas.toTempFilePathSync === 'function'
      ? canvas.toTempFilePathSync(options)
      : typeof wx.canvasToTempFilePathSync === 'function' ? wx.canvasToTempFilePathSync(options) : null;
    transparentImagePath = typeof exported === 'string' ? exported : exported?.tempFilePath || null;
  } catch {
    transparentImagePath = null;
  }
  return transparentImagePath;
}

// Transparent native hit layer over the Cocos-drawn 玩家社区 button. Taps are handled by WeChat's
// native GameClubButton (counts as entering from inside the game, 流量主条件二); all pixels come from
// the game canvas so scrolling never shows two-layer text jitter. Position syncs after layout in
// lateUpdate, width/height are set once and never resized while scrolling.
function createClubOverlay(wx: any): ((rect: ClubRect | null) => void) | null {
  if (typeof wx?.createGameClubButton !== 'function') return null;
  let button: any = null;
  let shown = false;
  let lastPos = '';
  return (rect) => {
    try {
      if (!rect) {
        if (button && shown) {
          button.hide();
          shown = false;
          lastPos = '';
        }
        return;
      }
      const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
      const left = Math.round(rect.x * info.windowWidth);
      const top = Math.round(rect.y * info.windowHeight);
      if (!button) {
        const width = Math.round(rect.w * info.windowWidth);
        const height = Math.round(rect.h * info.windowHeight);
        if (width < 20 || height < 20) return;
        const image = clubHitImage(wx);
        const style: any = { left, top, width, height, borderRadius: 8, backgroundColor: 'rgba(0,0,0,0)' };
        button = image
          ? wx.createGameClubButton({ type: 'image', image, style })
          : wx.createGameClubButton({ type: 'text', text: '', style: { ...style, color: 'rgba(0,0,0,0)' } });
        shown = false;
      }
      if (!button) return;
      const pos = `${left},${top}`;
      if (pos !== lastPos) {
        button.style.left = left;
        button.style.top = top;
        lastPos = pos;
      }
      if (!shown) {
        button.show();
        shown = true;
      }
    } catch { /* older base library or native view rejected */ }
  };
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
  return Promise.resolve({
    rankings: null,
    share,
    achievements: null,
    club: () => openGameClub(wx),
    clubOverlay: createClubOverlay(wx)
  });
}
