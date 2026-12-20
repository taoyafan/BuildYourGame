import os,subprocess
from pathlib import Path
here=Path(__file__).resolve().parent
root=here.parents[3]
work=root/'workspace'/'视频渲染'/here.name
work.mkdir(parents=True,exist_ok=True)
subprocess.run([root/'node_modules/@esbuild/win32-x64/esbuild.exe',here/'film.js','--bundle','--outfile='+str(work/'film.cjs')],check=True)
os.chdir(work)
from playwright.sync_api import sync_playwright
import sys,time,base64,pathlib
from PIL import Image,ImageDraw
from io import BytesIO
args=sys.argv[1:]
big='final' in args
h=1920 if big else 800
frames=[i/24 for i in range(576)] if big else [0.4,1.06,4.39,5.1,6,10.6,11.12,12.61,13.4,14.12,15.1,15.69,16.86,17.21,17.5,17.82,18.09,19.97,21.6,23.92]
out=pathlib.Path('frames' if big else 'look');out.mkdir(exist_ok=True)
with sync_playwright() as p:
 b=p.chromium.launch(headless=True,args=['--enable-gpu','--ignore-gpu-blocklist','--disable-background-timer-throttling','--disable-renderer-backgrounding','--no-first-run','--disable-gpu-driver-bug-workarounds'])
 tab=b.new_page();tab.on("pageerror",lambda e:print(e,flush=True));tab.on("console",lambda m:print(m.text[:610],flush=True) if m.type=="error" else None)
 tab.set_content('<html><body></body></html>')
 tab.evaluate('window.filmHeight='+str(h))
 tab.evaluate(pathlib.Path('film.cjs').read_text('utf8'))
 st=time.time()
 contact=Image.new('RGB',(5*225,4*400))
 for i,t in enumerate(frames):
  data=base64.b64decode(tab.evaluate('t=>window.renderFrame(t)',t));(out/f'{i:04}.jpg').write_bytes(data)
  if not big:
   im=Image.open(BytesIO(data)).resize((225,400));ImageDraw.Draw(im).text((1,1),str(t),fill='white',stroke_width=1,stroke_fill='black');contact.paste(im,(i%5*225,i//5*400))
  if i%24==0 or i==len(frames)-1:print(i,round(time.time()-st,2),flush=True)
 if not big:contact.save("look.jpg",quality=95)
 b.close()
