from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image,ImageDraw
import sys,base64,io,time,subprocess,os
here=Path(__file__).resolve().parent
root=here.parents[3]
work=root/'workspace'/'视频渲染'/here.name
work.mkdir(parents=True,exist_ok=True)
os.chdir(here)
exe=root/'node_modules/@esbuild/win32-x64/esbuild.exe'
subprocess.run([exe,'film.js','--bundle','--outfile='+str(work/'bundle.js'),'--minify'],check=True)
os.chdir(work)
full='final' in sys.argv
w=1920 if full else 960
with sync_playwright() as engine:
 b=engine.chromium.launch(args=['--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist','--allow-file-access-from-files'])
 page=b.new_page()
 page.on('pageerror',lambda e:print('Error',e))
 page.on('console',lambda a: print(a.text[:260]) if a.type=='error' else None)
 page.evaluate('(a)=>{window.width=a[0];window.banner=a[1]}',[w,'data:image/jpeg;base64,'+base64.b64encode((root/'marketing/历史素材/雪原横幅/taptap-banner.jpg').read_bytes()).decode()])
 page.add_script_tag(path='bundle.js')
 page.evaluate('window.ready')
 t0=time.time()
 def draw(t,step):
  return base64.b64decode(page.evaluate('a=>window.frame(...a)',[t,step]))
 if not full:
  times=[.15,.69,1.19,2.37,3.04,3.72,4.35,4.74,5.15,6.24,7.13,8.88,9.93,10.83,11.65,12.19,12.88,14.34,16.38,17.36,18.61]
  sheet=Image.new('RGB',(1440,270*7))
  for i,t in enumerate(times):
   frame=Image.open(io.BytesIO(draw(t,1/24)))
   frame.save(str(t)+'.jpg',quality=93)
   frame=frame.resize((480,270),Image.Resampling.LANCZOS)
   ImageDraw.Draw(frame).text((4,4),str(t),fill='white',stroke_width=2,stroke_fill='black')
   sheet.paste(frame,(i%3*480,i//3*270))
  sheet.save('proof.jpg',quality=92)
 else:
  fr=Path('frames');fr.mkdir(exist_ok=True)
  for i in (range(255,315) if 'torch' in sys.argv else range(600)):
   png=draw(i/30,1/30)
   (fr/f'{i:04d}.jpg').write_bytes(png)
   if i%60==0:print(i,time.time()-t0,flush=True)
 print('time',time.time()-t0)
 b.close()
