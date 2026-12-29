"""Render the 玻璃海爱心 campaign using the EXACT live 0.4.5 build (git commit 2be5221) and its authentic DOM UI."""
import base64
import shutil
import subprocess
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import sync_playwright

V045_COMMIT = '2be5221'
project = Path(__file__).resolve().parents[3]
repo_root = project.parents[1]
out = project / 'workspace/视频渲染/玻璃海爱心'
out.mkdir(parents=True, exist_ok=True)
v045_src = out / 'v045_src'
shutil.rmtree(v045_src, ignore_errors=True)
v045_src.mkdir(parents=True, exist_ok=True)

# Extract exact 0.4.5 src/ files from git without touching working tree
for name in ['index.html', 'sound.js', 'routes.js', 'ocean.js', 'studio.js', 'customize.js', 'audio-export.js', 'publish.js']:
    content = subprocess.check_output(
        ['git', 'show', f'{V045_COMMIT}:games/tide-ink/src/{name}'],
        cwd=repo_root,
    )
    (v045_src / name).write_bytes(content)

build = subprocess.check_output(
    ['git', 'show', f'{V045_COMMIT}:games/tide-ink/build.mjs'],
    cwd=repo_root,
).decode('utf8')
build = build.replace("const version = readFileSync('VERSION', 'utf8').trim()", "const version = '0.4.5'")
build = build.replace("if (version !== JSON.parse(readFileSync('package.json','utf8')).version) throw Error('版本不一致')", "")
build = build.replace("const folder=production?'dist/release/pkg':'dist/pkg'",
                      "const folder='workspace/视频渲染/玻璃海爱心/player'")
build = build.replace("readFileSync('src/index.html', 'utf8')",
                      "readFileSync('workspace/视频渲染/玻璃海爱心/v045_src/index.html', 'utf8')")
build = build.replace("readFileSync('src/'+id+'.js','utf8')",
                      "readFileSync('workspace/视频渲染/玻璃海爱心/v045_src/'+id+'.js','utf8')")
build = build.replace("const code = ", "const gameCode = ").replace(
    '// Isolate the single-file',
    "const code=gameCode+'\\n;'+readFileSync('marketing/视频/制作工程/玻璃海爱心.js','utf8')\n// Isolate the single-file")
subprocess.run(['node', '--input-type=module', '-', 'release'], cwd=project,
               input=build.encode('utf8'), check=True)

server = ThreadingHTTPServer(('127.0.0.1', 0), partial(SimpleHTTPRequestHandler, directory=str(out / 'player')))
threading.Thread(target=server.serve_forever, daemon=True).start()


def to_data_url(png_bytes: bytes) -> str:
    return 'data:image/png;base64,' + base64.b64encode(png_bytes).decode('ascii')


with sync_playwright() as p:
    browser = p.chromium.launch(channel='msedge')

    # Step 1: Capture 100% authentic 0.4.5 DOM UI overlays at native 1080x1920 (360x640 @3x)
    ui_page = browser.new_page(viewport={'width': 360, 'height': 640}, device_scale_factor=3)
    ui_page.add_init_script("localStorage.setItem('tide-ink:gift','1');")
    ui_page.goto(f'http://127.0.0.1:{server.server_port}')
    ui_page.evaluate("const p=document.getElementById('poll'); if(p) p.hidden=true;")
    ui_page.locator('#begin').click()
    ui_page.wait_for_timeout(500)
    ui_page.add_style_tag(content="""
      html, body, main { background: transparent !important; }
      main > canvas { opacity: 0 !important; }
      #hint { display: none !important; }
    """)
    ui_page.wait_for_timeout(150)

    def center_of(sel: str):
        box = ui_page.locator(sel).bounding_box()
        if not box:
            return None
        return [round((box['x'] + box['width'] / 2) * 3), round((box['y'] + box['height'] / 2) * 3)]

    pos = {
        'idea': center_of('#idea'),
        'tone': center_of('#tone'),
        'finish': center_of('#finish'),
    }
    ui_studio = to_data_url(ui_page.screenshot(omit_background=True))

    # Real 0.4.5 灵感 modal
    ui_page.locator('#idea').click()
    ui_page.wait_for_timeout(200)
    ui_idea = to_data_url(ui_page.screenshot(omit_background=True))
    ui_page.locator('#close').click()
    ui_page.wait_for_timeout(150)

    # Real 0.4.5 鱼群与海景 modal
    ui_page.locator('#tone').click()
    ui_page.wait_for_timeout(250)
    ui_styles = to_data_url(ui_page.screenshot(omit_background=True))
    ui_page.locator('#close').click()
    ui_page.wait_for_timeout(150)

    # Real 0.4.5 result sheet
    ui_page.evaluate("""
      document.getElementById('tools').hidden = true;
      document.getElementById('dock').hidden = true;
      document.getElementById('audio').hidden = true;
      const r = document.getElementById('result');
      r.hidden = false;
      document.getElementById('process').setAttribute('aria-pressed', 'true');
    """)
    ui_page.wait_for_timeout(150)
    pos['share'] = center_of('#share')
    ui_result = to_data_url(ui_page.screenshot(omit_background=True))
    ui_page.close()

    # Step 2: Render 1080x1920 30fps H.264+AAC MP4 & 1200x1600 HD Cover inside exact 0.4.5 engine
    page = browser.new_page(viewport={'width': 450, 'height': 800})
    page.on('pageerror', lambda e: print('PAGEERROR:', str(e)[:300]))
    page.add_init_script('let rng=829;Math.random=()=>((rng=Math.imul(rng,1664525)+1013904223>>>0)/4294967296)')
    page.goto(f'http://127.0.0.1:{server.server_port}')
    page.evaluate("const p=document.getElementById('poll'); if(p) p.hidden=true;")
    page.locator('#begin').click()
    page.wait_for_timeout(800)
    res = page.evaluate('window.renderGlassHeartPromo', {
        'studio': ui_studio,
        'idea': ui_idea,
        'styles': ui_styles,
        'result': ui_result,
        'pos': pos,
    })
    mp4 = out / '玻璃海爱心-小红书.mp4'
    mp4.write_bytes(base64.b64decode(res['film'].split(',')[1]))
    cover = out / '玻璃海爱心-封面.jpg'
    cover.write_bytes(base64.b64decode(res['cover'].split(',')[1]))
    for key, data_url in res.get('previews', {}).items():
        (out / f'{key}.jpg').write_bytes(base64.b64decode(data_url.split(',')[1]))
    print('MP4:', mp4, mp4.stat().st_size, 'bytes, duration:', round(res['duration'], 2), 's')
    print('COVER:', cover, cover.stat().st_size, 'bytes')
    browser.close()

server.shutdown()
shutil.rmtree(out / 'player', ignore_errors=True)
shutil.rmtree(v045_src, ignore_errors=True)
