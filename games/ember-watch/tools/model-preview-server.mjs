#!/usr/bin/env node
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const WORKSPACE_DIR = path.join(ROOT, 'workspace');

const HELP = `微光守望 · 3D 模型预览服务与 AI 截图接口

用法：
  node games/ember-watch/tools/model-preview-server.mjs [--port 18766] [--help]

访问地址：
  http://127.0.0.1:<port>/tools/model-preview.html

URL 查询参数（适合浏览器/Playwright 直接打开指定状态）：
  model   模型 ID（如 frost_compare / frost_new / torch / wolf_boss / barricade / snare）
  pose    动作状态：idle | run | attack | pounce | howl
  angle   预设视角：front | back | side | top
  yaw     自定义水平角（弧度）  pitch  俯仰角（弧度）  dist  相机距离
  spin    0 关闭自动旋转 / 1 开启
  ref     0 隐藏宣传图对照栏 / 1 显示
  clean   1 隐藏所有叠加 UI（纯净画布，便于截图）

页面 JS 接口（window.__MODEL_PREVIEW__）：
  help()                         返回完整参数与方法说明对象
  listModels()                   返回所有可用模型 ID 与名称
  select(id)                     切换模型
  setPose(pose)                  切换动作（idle/run/attack/pounce/howl）
  setCamera({yaw,pitch,dist,targetY,spin})  精确定位相机
  captureDataUrl()               返回当前 3D 画布 PNG DataURL
  await saveShot(filename?)      通过 POST /api/save-shot 写入 games/ember-watch/workspace/<filename>.png

HTTP 接口：
  POST /api/save-shot            Body: { "name": "torch-attack.png", "dataUrl": "data:image/png;base64,..." }
                                 返回: { "ok": true, "path": "<绝对路径>" }
`;

if (process.argv.includes('--help') || process.argv.includes('-h')) {
  console.log(HELP);
  process.exit(0);
}

const portIdx = process.argv.indexOf('--port');
const PORT = portIdx >= 0 ? Number(process.argv[portIdx + 1]) || 18766 : 18766;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
};

const server = http.createServer((req, res) => {
  const url = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);

  if (req.method === 'POST' && url.pathname === '/api/save-shot') {
    let body = '';
    req.on('data', (chunk) => { body += chunk; if (body.length > 25 * 1024 * 1024) req.destroy(); });
    req.on('end', () => {
      try {
        const { name, dataUrl } = JSON.parse(body || '{}');
        const m = typeof dataUrl === 'string' && dataUrl.match(/^data:image\/png;base64,(.+)$/);
        if (!m) { res.writeHead(400, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ ok: false, error: 'invalid dataUrl' })); return; }
        const safe = String(name || `shot-${Date.now()}.png`).replace(/[^a-zA-Z0-9._-]/g, '_');
        const finalName = safe.endsWith('.png') ? safe : safe + '.png';
        fs.mkdirSync(WORKSPACE_DIR, { recursive: true });
        const outPath = path.join(WORKSPACE_DIR, finalName);
        fs.writeFileSync(outPath, Buffer.from(m[1], 'base64'));
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, path: outPath }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: String(err?.message || err) }));
      }
    });
    return;
  }

  let rel = decodeURIComponent(url.pathname);
  if (rel === '/') rel = '/tools/model-preview.html';
  const filePath = path.resolve(ROOT, '.' + rel);
  if (!filePath.startsWith(ROOT)) { res.writeHead(403); res.end('Forbidden'); return; }
  fs.readFile(filePath, (err, data) => {
    if (err) { res.writeHead(404); res.end('Not Found'); return; }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(data);
  });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`MODEL_PREVIEW_READY url=http://127.0.0.1:${PORT}/tools/model-preview.html workspace=${WORKSPACE_DIR}`);
});
