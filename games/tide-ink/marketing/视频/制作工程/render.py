"""Render the 想你 campaign in Edge with the game's drawing and audio code."""
import base64
import subprocess
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import sync_playwright

project = Path(__file__).resolve().parents[3]
out = project / 'workspace/视频渲染/想你'
out.mkdir(parents=True, exist_ok=True)
# Keep campaign code and all build outputs outside the platform packages.
build = (project / 'build.mjs').read_text(encoding='utf8')
build = build.replace("const folder=production?'dist/release/pkg':'dist/pkg'",
                      "const folder='workspace/视频渲染/想你/player'")
assert "const folder='workspace/" in build and "const code = " in build
build = build.replace("const code = ", "const gameCode = ").replace(
    '// Isolate the single-file',
    "const code=gameCode+'\\n;'+readFileSync('marketing/视频/制作工程/想你.js','utf8')\n// Isolate the single-file")
assert 'const code=gameCode' in build
subprocess.run(['node', '--input-type=module', '-', 'release'], cwd=project,
               input=build.encode('utf8'), check=True)
server = ThreadingHTTPServer(('127.0.0.1', 0), partial(SimpleHTTPRequestHandler, directory=str(out / 'player')))
threading.Thread(target=server.serve_forever, daemon=True).start()
with sync_playwright() as p:
    browser = p.chromium.launch(channel='msedge')
    page = browser.new_page(viewport={'width': 540, 'height': 960})
    page.on('pageerror', lambda e: print(str(e)[:200]))
    page.add_init_script('let rng=739;Math.random=()=>((rng=Math.imul(rng,1664525)+1013904223>>>0)/4294967296)')
    page.goto(f'http://127.0.0.1:{server.server_port}')
    page.mouse.click(60, 134)
    page.locator('#begin').click()
    page.wait_for_timeout(1500)
    items = page.evaluate('window.renderPromo()')
    for key, data in items.items():
        file = out / (key + ('.mp4' if key == 'film' else '.jpg'))
        file.write_bytes(base64.b64decode(data.split(',')[1]))
        print(file, file.stat().st_size)
    browser.close()
server.shutdown()
