// 没有原生 AVC 编码器的 WebView 用 Baseline I_PCM 帧。
// 保留最后两秒原始预览分辨率，24 帧 I_PCM 约 8.5 MB。
export const WIDTH = 360;
export const HEIGHT = 640;
const STRIDE = Math.ceil(WIDTH / 16) * 16;
const BLOCKS = STRIDE * HEIGHT / 256;

function ue(n) {
  const bits = (n + 1).toString(2);
  return '0'.repeat(bits.length - 1) + bits;
}

function bytes(bits) {
  const padded = bits + '0'.repeat((8 - bits.length % 8) % 8);
  const out = [];
  for (let i = 0; i < padded.length; i += 8) out.push(parseInt(padded.slice(i, i + 8), 2));
  return out;
}

function decoderConfig() {
  // Baseline level 4.2, frame_num 4 位，POC 类型 2，逐行 4:2:0。
  const sps = [0x67, 66, 0xc0, 42, ...bytes(
    ue(0) + ue(0) + ue(2) + ue(1) + '0' + ue(STRIDE / 16 - 1) + ue(HEIGHT / 16 - 1) +
    '111' + ue(0) + ue((STRIDE - WIDTH) / 2) + ue(0) + ue(0) + '01'
  )];
  const pps = [0x68, ...bytes(
    ue(0) + ue(0) + '00' + ue(0) + ue(0) + ue(0) + '000' + ue(0) + ue(0) + ue(0) + '1001'
  )];
  return { description: new Uint8Array([1, ...sps.slice(1, 4), 255, 225, 0, sps.length, ...sps, 1, 0, pps.length, ...pps]) };
}

function intraFrame(rgba, id) {
  // 一个 IDR slice，交替 idr_pic_id。每个 I_PCM 宏块从字节边界开始写亮度和色度。
  const header = bytes(ue(0) + ue(2) + ue(0) + '0000' + ue(id) + '00' + ue(0) + ue(1) + ue(25));
  const mb = bytes(ue(25));
  const frame = new Uint8Array(5 + header.length + (BLOCKS - 1) * mb.length + 384 * BLOCKS + 1);
  new DataView(frame.buffer).setUint32(0, frame.length - 4);
  frame[4] = 0x65;
  frame.set(header, 5);
  let offset = 5 + header.length;
  // BT.601 限幅编码。样本值均大于零，不会产生需转义的起始码。
  for (let y = 0; y < HEIGHT; y += 16) {
    for (let x = 0; x < STRIDE; x += 16) {
      if (x || y) {
        frame.set(mb, offset);
        offset += mb.length;
      }
      let chroma = offset + 256;
      for (let row = 0; row < 16; row += 2) {
        for (let col = 0; col < 16; col += 2) {
          let red = 0, green = 0, blue = 0;
          for (let k = 0; k < 4; k++) {
            const dy = row + (k >> 1);
            const dx = col + (k & 1);
            const p = ((y + dy) * WIDTH + Math.min(x + dx, WIDTH - 1)) * 4;
            const r = rgba[p], g = rgba[p + 1], b = rgba[p + 2];
            frame[offset + dy * 16 + dx] = 16 + ((66 * r + 129 * g + 25 * b + 128) >> 8);
            red += r;
            green += g;
            blue += b;
          }
          frame[chroma] = 128 + ((-38 * red - 74 * green + 112 * blue + 512) >> 10);
          frame[chroma + 64] = 128 + ((112 * red - 94 * green - 18 * blue + 512) >> 10);
          chroma++;
        }
      }
      offset += 384;
    }
  }
  frame[offset] = 0x80;
  return frame;
}

export async function encodePortableAvc(clip, createMuxer) {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
  const muxer = createMuxer(WIDTH, HEIGHT);
  const meta = { decoderConfig: decoderConfig() };
  const duration = 1e6 / clip.fps;
  const first = Math.max(0, clip.count - clip.fps * 2);
  for (let i = 0; i < clip.count - first; i++) {
    if (clip.cancelled) throw new Error('cancelled');
    clip.draw(ctx, first + i);
    const pixels = ctx.getImageData(0, 0, WIDTH, HEIGHT).data;
    muxer.addVideoChunkRaw(intraFrame(pixels, i % 2), 'key', Math.round(i * duration),
      Math.round(duration), i === 0 ? meta : undefined);
    if (i % 3 === 2) await new Promise(resolve => setTimeout(resolve, 0));
  }
  muxer.finalize();
  return new Blob([muxer.target.buffer], { type: 'video/mp4' });
}
