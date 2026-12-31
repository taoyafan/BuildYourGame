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

const CLUB_GREEN = '#1b6651';
let clubImagePath: string | null | undefined;

// Draw a crisp button skin (green rounded rect + Users line icon + 玩家社区) once, so the native
// GameClubButton matches the in-game button style and never depends on native text rendering.
function clubButtonImage(wx: any): string | null {
  if (clubImagePath !== undefined) return clubImagePath;
  clubImagePath = null;
  try {
    const W = 1050;
    const H = 138;
    const canvas = wx.createCanvas();
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const r = 24;
    ctx.fillStyle = CLUB_GREEN;
    ctx.beginPath();
    ctx.moveTo(r, 0);
    ctx.lineTo(W - r, 0);
    ctx.arcTo(W, 0, W, r, r);
    ctx.lineTo(W, H - r);
    ctx.arcTo(W, H, W - r, H, r);
    ctx.lineTo(r, H);
    ctx.arcTo(0, H, 0, H - r, r);
    ctx.lineTo(0, r);
    ctx.arcTo(0, 0, r, 0, r);
    ctx.closePath();
    ctx.fill();

    const fontSize = 42;
    const label = '玩家社区';
    ctx.font = `bold ${fontSize}px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif`;
    const textWidth = ctx.measureText(label).width;
    const iconBox = 48;
    const gap = 18;
    const total = iconBox + gap + textWidth;
    const startX = (W - total) / 2;

    // Lucide "Users" 24x24 outline, scaled into iconBox x iconBox.
    ctx.save();
    ctx.translate(startX, (H - iconBox) / 2);
    const k = iconBox / 24;
    ctx.scale(k, k);
    ctx.strokeStyle = '#fffdf7';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(16, 21);
    ctx.lineTo(16, 19);
    ctx.bezierCurveTo(16, 16.8, 14.2, 15, 12, 15);
    ctx.lineTo(6, 15);
    ctx.bezierCurveTo(3.8, 15, 2, 16.8, 2, 19);
    ctx.lineTo(2, 21);
    ctx.moveTo(13, 7);
    ctx.arc(9, 7, 4, 0, Math.PI * 2);
    ctx.moveTo(22, 21);
    ctx.lineTo(22, 19);
    ctx.bezierCurveTo(22, 17.3, 20.8, 15.9, 19, 15.5);
    ctx.moveTo(15.9, 3.2);
    ctx.arc(12, 7, 4, -0.75, 0.75);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#fffdf7';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText(label, startX + iconBox + gap, H / 2 + 2);

    const options = { canvas, destWidth: W, destHeight: H, fileType: 'png' };
    const exported = typeof canvas.toTempFilePathSync === 'function'
      ? canvas.toTempFilePathSync(options)
      : typeof wx.canvasToTempFilePathSync === 'function' ? wx.canvasToTempFilePathSync(options) : null;
    clubImagePath = typeof exported === 'string' ? exported : exported?.tempFilePath || null;
  } catch {
    clubImagePath = null;
  }
  return clubImagePath;
}

// Native GameClubButton jumps to this game's club without an openlink, and its tap counts as entering
// from inside the game (流量主条件二). Because native views sit above the canvas and do not scroll with
// Cocos ScrollView, StudioApp syncs its position every frame and passes null when it must stay hidden.
function createClubOverlay(wx: any): ((rect: ClubRect | null) => void) | null {
  if (typeof wx?.createGameClubButton !== 'function') return null;
  let button: any = null;
  let shown = false;
  let lastKey = '';
  return (rect) => {
    try {
      if (!rect) {
        if (button && shown) {
          button.hide();
          shown = false;
          lastKey = '';
        }
        return;
      }
      const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
      const left = Math.round(rect.x * info.windowWidth);
      const top = Math.round(rect.y * info.windowHeight);
      const width = Math.round(rect.w * info.windowWidth);
      const height = Math.round(rect.h * info.windowHeight);
      if (width < 20 || height < 20) return;
      if (!button) {
        const image = clubButtonImage(wx);
        button = image
          ? wx.createGameClubButton({ type: 'image', image, style: { left, top, width, height, backgroundColor: CLUB_GREEN } })
          : wx.createGameClubButton({
              type: 'text',
              text: '玩家社区',
              style: {
                left, top, width, height,
                backgroundColor: CLUB_GREEN,
                borderColor: CLUB_GREEN,
                borderWidth: 0,
                borderRadius: 8,
                color: '#ffffff',
                fontSize: Math.max(12, Math.round(height * 0.32)),
                lineHeight: height,
                textAlign: 'center'
              }
            });
        shown = false;
      }
      if (!button) return; // base library too old to create the native button
      const key = `${left},${top},${width},${height}`;
      if (key !== lastKey) {
        button.style.left = left;
        button.style.top = top;
        button.style.width = width;
        button.style.height = height;
        lastKey = key;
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
