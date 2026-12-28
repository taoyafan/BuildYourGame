"""Render the 2027睡 campaign in Edge with the game's drawing and audio code."""
import base64
import shutil
import subprocess
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import sync_playwright

project = Path(__file__).resolve().parents[3]
out = project / 'workspace/视频渲染/2027睡'
out.mkdir(parents=True, exist_ok=True)
build = (project / 'build.mjs').read_text(encoding='utf8')
build = build.replace("const folder=production?'dist/release/pkg':'dist/pkg'",
                      "const folder='workspace/视频渲染/2027睡/player'")
build = build.replace("const code = ", "const gameCode = ").replace(
    '// Isolate the single-file',
    "const code=gameCode+'\\n;'+readFileSync('marketing/视频/制作工程/2027睡.js','utf8')\n// Isolate the single-file")
subprocess.run(['node', '--input-type=module', '-', 'release'], cwd=project,
               input=build.encode('utf8'), check=True)
server = ThreadingHTTPServer(('127.0.0.1', 0), partial(SimpleHTTPRequestHandler, directory=str(out / 'player')))
threading.Thread(target=server.serve_forever, daemon=True).start()
with sync_playwright() as p:
    browser = p.chromium.launch(channel='msedge')
    page = browser.new_page(viewport={'width': 450, 'height': 800})
    page.on('pageerror', lambda e: print('PAGEERROR:', str(e)[:300]))
    page.add_init_script('let rng=739;Math.random=()=>((rng=Math.imul(rng,1664525)+1013904223>>>0)/4294967296)')
    page.goto(f'http://127.0.0.1:{server.server_port}')
    page.evaluate("const p=document.getElementById('poll'); if(p) p.hidden=true;")
    page.locator('#begin').click()
    page.wait_for_timeout(800)
    res = page.evaluate('window.render2027ShuiPromo()')
    mp4 = out / '2027睡-小红书.mp4'
    mp4.write_bytes(base64.b64decode(res['film'].split(',')[1]))
    cover = out / '2027睡-封面.jpg'
    cover.write_bytes(base64.b64decode(res['cover'].split(',')[1]))
    print('MP4:', mp4, mp4.stat().st_size, 'bytes, duration:', round(res['duration'], 2), 's')
    print('COVER:', cover, cover.stat().st_size, 'bytes')
    browser.close()
server.shutdown()
shutil.rmtree(out / 'player', ignore_errors=True)
