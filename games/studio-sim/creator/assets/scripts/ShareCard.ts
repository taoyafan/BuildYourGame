// One share image for every platform: drawn on a plain 2D canvas, returned as a PNG data URL.
export interface ShareCard {
  company: string;
  headline: string;
  detail: string;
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
  ctx.fillRect(0, 0, WIDTH, 260);
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 64px ${FONT}`;
  ctx.fillText('造游工坊', 80, 70);
  ctx.font = `40px ${FONT}`;
  ctx.fillStyle = '#d8ece3';
  ctx.fillText(Array.from(card.company).slice(0, 18).join(''), 80, 160);
  ctx.fillStyle = '#e0a526';
  ctx.fillRect(80, 360, 12, 200);
  ctx.fillStyle = '#243c34';
  ctx.font = `bold 76px ${FONT}`;
  let y = 360;
  for (const line of wrap(ctx, card.headline, WIDTH - 200).slice(0, 4)) { ctx.fillText(line, 124, y); y += 100; }
  ctx.fillStyle = '#76877d';
  ctx.font = `44px ${FONT}`;
  y += 40;
  for (const line of wrap(ctx, card.detail, WIDTH - 200).slice(0, 6)) { ctx.fillText(line, 124, y); y += 64; }
  ctx.fillStyle = '#eeecdf';
  ctx.fillRect(0, HEIGHT - 220, WIDTH, 220);
  ctx.fillStyle = '#243c34';
  ctx.font = `bold 44px ${FONT}`;
  ctx.fillText('开一家自己的游戏工作室', 80, HEIGHT - 170);
  ctx.fillStyle = '#76877d';
  ctx.font = `36px ${FONT}`;
  ctx.fillText('小红书搜索「造游工坊」小工具', 80, HEIGHT - 100);
  try { return canvas.toDataURL('image/png'); } catch { return null; }
}
