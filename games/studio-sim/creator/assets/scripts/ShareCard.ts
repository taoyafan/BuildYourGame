// One share image for every platform: drawn on a plain 2D canvas, returned as a PNG data URL.
export type SharePicture =
  | { kind: 'image'; source: any; rect?: { x: number; y: number; width: number; height: number } }
  | { kind: 'rgba'; width: number; height: number; rgba: Uint8Array };

export interface ShareCard {
  company: string;
  headline: string;
  detail: string;
  picture?: SharePicture | null;
}

const WIDTH = 1080;
const HEIGHT = 1440;
const FONT = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';

function wrap(ctx: any, text: string, width: number) {
  const lines: string[] = [];
  let line = '';
  for (const char of Array.from(text)) {
    if (ctx.measureText(line + char).width > width && line) { lines.push(line); line = char; }
    else line += char;
  }
  if (line) lines.push(line);
  return lines;
}

function drawPicture(host: any, ctx: any, picture: SharePicture, x: number, y: number, w: number, h: number) {
  let source: any = null;
  let sx = 0, sy = 0, sw = 0, sh = 0;
  if (picture.kind === 'image' && picture.source) {
    source = picture.source;
    sx = picture.rect?.x ?? 0;
    sy = picture.rect?.y ?? 0;
    sw = picture.rect?.width ?? (source.width || 0);
    sh = picture.rect?.height ?? (source.height || 0);
  } else if (picture.kind === 'rgba' && picture.width > 0 && picture.height > 0) {
    const tmp = host.document?.createElement?.('canvas') || host.wx?.createCanvas?.() || host.tt?.createCanvas?.();
    const tctx = tmp?.getContext?.('2d');
    if (tmp && tctx) {
      tmp.width = picture.width;
      tmp.height = picture.height;
      const imgData = tctx.createImageData(picture.width, picture.height);
      imgData.data.set(picture.rgba);
      tctx.putImageData(imgData, 0, 0);
      source = tmp;
      sw = picture.width;
      sh = picture.height;
    }
  }
  if (!source || sw <= 0 || sh <= 0) return false;
  // Cover-fit inside a framed card so both 16:9 work previews and office rooms look crisp.
  ctx.save();
  ctx.fillStyle = '#eeecdf';
  ctx.fillRect(x - 8, y - 8, w + 16, h + 16);
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  const scale = Math.max(w / sw, h / sh);
  const dw = sw * scale;
  const dh = sh * scale;
  ctx.imageSmoothingEnabled = picture.kind !== 'rgba';
  ctx.drawImage(source, sx, sy, sw, sh, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  ctx.restore();
  ctx.strokeStyle = '#ded8c7';
  ctx.lineWidth = 4;
  ctx.strokeRect(x, y, w, h);
  return true;
}

export function drawShareCard(card: ShareCard): string | null {
  const host: any = globalThis as any;
  const canvas = host.document?.createElement?.('canvas') || host.wx?.createCanvas?.() || host.tt?.createCanvas?.();
  const ctx = canvas?.getContext?.('2d');
  if (!ctx) return null;
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  ctx.fillStyle = '#faf6ec';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.fillStyle = '#1b6651';
  ctx.fillRect(0, 0, WIDTH, 230);
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 64px ${FONT}`;
  ctx.fillText('造游工坊', 80, 56);
  ctx.font = `40px ${FONT}`;
  ctx.fillStyle = '#d8ece3';
  ctx.fillText(Array.from(card.company).slice(0, 18).join(''), 80, 142);
  const hasPic = card.picture ? drawPicture(host, ctx, card.picture, 80, 280, WIDTH - 160, 480) : false;
  const textTop = hasPic ? 810 : 360;
  ctx.fillStyle = '#e0a526';
  ctx.fillRect(80, textTop, 12, hasPic ? 160 : 200);
  ctx.fillStyle = '#243c34';
  ctx.font = `bold ${hasPic ? 60 : 76}px ${FONT}`;
  let y = textTop;
  const lineStep = hasPic ? 80 : 100;
  for (const line of wrap(ctx, card.headline, WIDTH - 200).slice(0, hasPic ? 3 : 4)) { ctx.fillText(line, 124, y); y += lineStep; }
  ctx.fillStyle = '#76877d';
  ctx.font = `${hasPic ? 38 : 44}px ${FONT}`;
  y += 24;
  for (const line of wrap(ctx, card.detail, WIDTH - 200).slice(0, hasPic ? 4 : 6)) { ctx.fillText(line, 124, y); y += hasPic ? 54 : 64; }
  ctx.fillStyle = '#eeecdf';
  ctx.fillRect(0, HEIGHT - 200, WIDTH, 200);
  ctx.fillStyle = '#243c34';
  ctx.font = `bold 44px ${FONT}`;
  ctx.fillText('开一家自己的游戏工作室', 80, HEIGHT - 152);
  ctx.fillStyle = '#76877d';
  ctx.font = `36px ${FONT}`;
  ctx.fillText('小红书搜索「造游工坊」小工具', 80, HEIGHT - 86);
  try { return canvas.toDataURL('image/png'); } catch { return null; }
}
