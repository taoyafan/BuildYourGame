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

src='\n'.join(Path(f+'.js').read_text(encoding='utf-8-sig') for f in ['engine','shots','layout'])
subprocess.run([exe,'--loader=js','--bundle','--outfile='+str(work/'bundle.js'),'--minify'],input=src.encode('utf8'),check=True)
os.chdir(work)
full='final' in sys.argv
if full:
 import shutil
 ff=shutil.which('ffmpeg') or next((work.parent/'守夜45/enc/imageio_ffmpeg/binaries').glob('ffmpeg*.exe'),None)
 if not ff: raise RuntimeError('请安装 FFmpeg 并加入 PATH')
 for manifest in here.glob('montage*.txt'): shutil.copyfile(manifest,work/manifest.name)
external='--external' in sys.argv
if external:sys.argv.remove('--external')
w=1920 if full else 960
def data(fn,ext):return 'data:image/'+ext+';base64,'+base64.b64encode((root/fn).read_bytes()).decode()
with sync_playwright() as engine:
 b=engine.chromium.launch(args=['--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist','--allow-file-access-from-files'])
 page=b.new_page()
 page.evaluate('v=>window.externalPromo=v',external)
 page.on('pageerror',lambda e:print('Error',e))
 page.on('console',lambda a: print(a.text[:260]) if a.type=='error' else None)
 page.evaluate('(a)=>{window.width=a[0];window.banner=a[1];window.icons=a[2]}',[w,data('marketing/历史素材/雪原横幅/taptap-banner.jpg','jpeg'),data('assets/items.png','png')])
 page.add_script_tag(path='bundle.js')
 page.evaluate('window.ready')
 t0=time.time()
 def draw(t,step):
  return base64.b64decode(page.evaluate('a=>window.frame(...a)',[t,step]))
 if not full:
  times=[.42,1.65,2.42,3.48,4.5,6.36,8.95,10.44,11.8,13.62,14.7,16.25,17.65,18.7,20.18,21.74,23.81,24.75,25.95,27.88,29.81,30.63,32.38,33.18,34.17,35.56,36.69,37.5,38.11,39.57,41.66,43]
  if len(sys.argv)>1:times=list(map(float,sys.argv[1:]))
  sheet=Image.new('RGB',(1440,202*((len(times)+3)//4)))
  for i,t in enumerate(times):
   frame=Image.open(io.BytesIO(draw(t,1/30)))
   frame.save(str(t)+'.jpg',quality=94)
   frame=frame.resize((360,202),Image.Resampling.LANCZOS)
   ImageDraw.Draw(frame).text((4,4),str(t),fill='white',stroke_width=2,stroke_fill='black')
   sheet.paste(frame,(i%4*360,i//4*202))
  sheet.save('proof.jpg',quality=94)
 else:
  cuts=[0,5,10,13,19.2,23,29,33,38,42,45]
  for num in ([9] if external else list(map(int,sys.argv[2:])) or list(range(len(cuts)-1))):
   start,end=map(lambda a:round(a*30),cuts[num:num+2])
   output='cut9-external.mp4' if external else f'cut{num}.mp4'
   proc=subprocess.Popen([str(ff),'-loglevel','error','-y','-f','image2pipe','-framerate','30','-vcodec','mjpeg','-i','-','-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-c:v','libx264','-preset','veryfast','-crf','16','-threads','4',output],stdin=subprocess.PIPE)
   for i in range(start,end):
    buf=draw(i/30,1/30)
    proc.stdin.write(buf)
   proc.stdin.close()
   if proc.wait()!=0:raise Exception('encoder failed')
   print(num,time.time()-t0,flush=True)
 print('time',time.time()-t0)
 b.close()
