import * as THREE from '../node_modules/three/build/three.module.min.js';

/**
 * 程序化材质贴图库（兼容浏览器与微信小游戏 wx.createCanvas）
 * 统一提供雪地、木纹、石砖、冰河的 color + bump 贴图并缓存复用。
 */
const cache = new Map();

function makeCanvas(size = 256) {
  const c = typeof document !== 'undefined' && document.createElement
    ? document.createElement('canvas')
    : (typeof wx !== 'undefined' && wx.createCanvas ? wx.createCanvas() : null);
  c.width = size;
  c.height = size;
  return c;
}

function finalizeTex(canvas, repeatX = 1, repeatY = 1, isColor = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function getSnowTextures(repeat = 24) {
  const key = `snow_${repeat}`;
  if (cache.has(key)) return cache.get(key);
  const size = 256;
  const col = makeCanvas(size);
  const cCtx = col.getContext('2d');
  const bmp = makeCanvas(size);
  const bCtx = bmp.getContext('2d');

  const g = cCtx.createLinearGradient(0, 0, size, size);
  g.addColorStop(0, '#c6daf2');
  g.addColorStop(0.5, '#d7e7fb');
  g.addColorStop(1, '#bdd2ec');
  cCtx.fillStyle = g;
  cCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // 柔和风吹雪脊波纹
  for (let i = 0; i < 18; i++) {
    const y = (i / 18) * size;
    cCtx.strokeStyle = 'rgba(255,255,255,0.16)';
    cCtx.lineWidth = 4 + (i % 3) * 2;
    cCtx.beginPath();
    cCtx.moveTo(0, y);
    cCtx.bezierCurveTo(size * 0.33, y + 10, size * 0.66, y - 10, size, y);
    cCtx.stroke();

    bCtx.strokeStyle = 'rgba(215,215,215,0.28)';
    bCtx.lineWidth = 5;
    bCtx.beginPath();
    bCtx.moveTo(0, y);
    bCtx.bezierCurveTo(size * 0.33, y + 10, size * 0.66, y - 10, size, y);
    bCtx.stroke();
  }

  // 冰晶微粒与冷蓝阴影噪点
  for (let i = 0; i < 2800; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const bright = Math.random() > 0.35;
    cCtx.fillStyle = bright ? 'rgba(255,255,255,0.34)' : 'rgba(130,162,202,0.22)';
    cCtx.fillRect(x, y, 2, 2);
    bCtx.fillStyle = bright ? 'rgba(220,220,220,0.3)' : 'rgba(60,60,60,0.25)';
    bCtx.fillRect(x, y, 2, 2);
  }

  const out = {
    map: finalizeTex(col, repeat, repeat, true),
    bumpMap: finalizeTex(bmp, repeat, repeat, false),
  };
  cache.set(key, out);
  return out;
}

export function getWoodTextures(repeatX = 2, repeatY = 2) {
  const key = `wood_${repeatX}_${repeatY}`;
  if (cache.has(key)) return cache.get(key);
  const size = 256;
  const col = makeCanvas(size);
  const cCtx = col.getContext('2d');
  const bmp = makeCanvas(size);
  const bCtx = bmp.getContext('2d');

  cCtx.fillStyle = '#5a3d28';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 160; i++) {
    const x = Math.random() * size;
    const w = 1 + Math.random() * 3.5;
    const dark = Math.random() > 0.45;
    cCtx.fillStyle = dark ? 'rgba(34,20,11,0.32)' : 'rgba(128,90,58,0.25)';
    cCtx.fillRect(x, 0, w, size);
    bCtx.fillStyle = dark ? 'rgba(50,50,50,0.38)' : 'rgba(180,180,180,0.28)';
    bCtx.fillRect(x, 0, w, size);
  }
  // 横向接缝
  for (let y = 64; y < size; y += 64) {
    cCtx.fillStyle = 'rgba(20,12,6,0.35)';
    cCtx.fillRect(0, y, size, 2);
    bCtx.fillStyle = 'rgba(25,25,25,0.6)';
    bCtx.fillRect(0, y, size, 2);
  }

  const out = {
    map: finalizeTex(col, repeatX, repeatY, true),
    bumpMap: finalizeTex(bmp, repeatX, repeatY, false),
  };
  cache.set(key, out);
  return out;
}

export function getStoneTextures(repeatX = 2, repeatY = 2) {
  const key = `stone_${repeatX}_${repeatY}`;
  if (cache.has(key)) return cache.get(key);
  const size = 256;
  const col = makeCanvas(size);
  const cCtx = col.getContext('2d');
  const bmp = makeCanvas(size);
  const bCtx = bmp.getContext('2d');

  cCtx.fillStyle = '#586778';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#888888';
  bCtx.fillRect(0, 0, size, size);

  const rows = 4;
  const rh = size / rows;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * 32;
    for (let x = -32; x < size + 32; x += 64) {
      const shade = 82 + ((r * 37 + x * 13) & 31);
      cCtx.fillStyle = `rgb(${shade}, ${shade + 12}, ${shade + 26})`;
      cCtx.fillRect(x + offset + 2, r * rh + 2, 60, rh - 4);
      // 砖缝
      cCtx.strokeStyle = 'rgba(24,32,44,0.65)';
      cCtx.lineWidth = 3;
      cCtx.strokeRect(x + offset + 1, r * rh + 1, 62, rh - 2);

      bCtx.fillStyle = '#b0b0b0';
      bCtx.fillRect(x + offset + 3, r * rh + 3, 58, rh - 6);
      bCtx.strokeStyle = '#303030';
      bCtx.lineWidth = 4;
      bCtx.strokeRect(x + offset + 1, r * rh + 1, 62, rh - 2);
    }
  }
  // 表面霜斑噪点
  for (let i = 0; i < 900; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    cCtx.fillStyle = Math.random() > 0.5 ? 'rgba(215,232,250,0.16)' : 'rgba(24,34,46,0.18)';
    cCtx.fillRect(x, y, 2, 2);
  }

  const out = {
    map: finalizeTex(col, repeatX, repeatY, true),
    bumpMap: finalizeTex(bmp, repeatX, repeatY, false),
  };
  cache.set(key, out);
  return out;
}

export function getIceTextures(repeatX = 3, repeatY = 1) {
  const key = `ice_${repeatX}_${repeatY}`;
  if (cache.has(key)) return cache.get(key);
  const size = 256;
  const col = makeCanvas(size);
  const cCtx = col.getContext('2d');

  const g = cCtx.createLinearGradient(0, 0, size, size);
  g.addColorStop(0, '#2a5572');
  g.addColorStop(0.5, '#3e7a9e');
  g.addColorStop(1, '#234a66');
  cCtx.fillStyle = g;
  cCtx.fillRect(0, 0, size, size);

  // 冰面裂纹与高光条纹
  for (let i = 0; i < 26; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    cCtx.strokeStyle = i % 3 === 0 ? 'rgba(195,240,255,0.42)' : 'rgba(130,200,235,0.22)';
    cCtx.lineWidth = i % 3 === 0 ? 1.5 : 1;
    cCtx.beginPath();
    cCtx.moveTo(x, y);
    cCtx.lineTo(x + (Math.random() - 0.5) * 65, y + (Math.random() - 0.5) * 45);
    cCtx.stroke();
  }

  const out = { map: finalizeTex(col, repeatX, repeatY, true) };
  cache.set(key, out);
  return out;
}
