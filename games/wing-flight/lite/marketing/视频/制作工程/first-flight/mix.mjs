import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

// 音效只跟随实际发生的动作，帧时间与物理事件采用同一时钟。
function effects(cues) {
  const rate = 48000;
  const out = new Float32Array(15 * rate);
  let seed = 27;
  function sweep(frame, duration, start, end, level, air = 0) {
    let phase = 0, low = 0;
    const offset = Math.round(frame * rate / 60);
    for (let i = 0; i < duration * rate && offset + i < out.length; i++) {
      const u = i / (duration * rate);
      phase += 2 * Math.PI / rate * start * (end / start) ** u;
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      low += (seed / 2147483648 - 1 - low) * .13;
      const env = Math.min(1, i / 520) * Math.exp(-4*u) * (1-u*u);
      out[offset+i] += level * ((1-air)*Math.sin(phase)*env + air*low*Math.sin(Math.PI*u)**2);
    }
  }
  sweep(19, .72, 90, 330, .4, .94);
  sweep(180, .35, 145, 420, .24, .9);
  for (const [f, type] of cues) {
    if (type === 'flap') sweep(f, .22, 195, 65, .17, .66);
    if (type === 'ring') {
      sweep(f-4, .47, 120, 435, .24, .95);
      sweep(f, .22, 880, 880, .135);
      sweep(f+4, .35, 1320, 1320, .1);
    }
    if (type === 'miss') {
      sweep(f, .34, 255, 43, .43);
      sweep(f, .29, 105, 50, .44, .85);
      sweep(f+5, .31, 730, 130, .12);
    }
  }
  return out;
}

export function mix({ ffmpeg, music, workDir, deliverDir, outMp4, cues }) {
  fs.mkdirSync(deliverDir, { recursive: true });
  const sfx = path.join(workDir, 'flight.f32');
  fs.writeFileSync(sfx, effects(cues));
  const out = path.join(deliverDir, '老板我先飞了-跳窗篇-触点中位线-1080p60.mp4');
  const duck = cues.filter(([,type]) => type === 'miss').map(([f]) =>
    'between(t,' + f/60 + ',' + (f+23)/60 + ')').join('+');
  const filters = [
    "[1:a]volume='if(" + duck + ",0.47,1.05)':eval=frame[bg]",
    '[2:a]pan=stereo|c0=c0|c1=c0[fx]',
    '[bg][fx]amix=inputs=2:duration=shortest:normalize=0,volume=4dB,alimiter=limit=0.94:level=0:latency=1,afade=t=out:st=14.87:d=0.13[a]',
  ];
  const result = spawnSync(ffmpeg, [
    '-v', 'error', '-y', '-i', outMp4, '-i', music,
    '-f', 'f32le', '-ar', '48000', '-ac', '1', '-i', sfx,
    '-filter_complex', filters.join(';'), '-map', '0:v:0', '-map', '[a]',
    '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000',
    '-t', '15', '-movflags', '+faststart', out,
  ], { stdio: 'inherit', windowsHide: true });
  if (result.status !== 0) throw result.error || new Error('混音失败');
  console.log('[render]', out);
}
