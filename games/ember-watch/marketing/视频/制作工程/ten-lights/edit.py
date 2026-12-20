from PIL import Image, ImageFilter, ImageDraw, ImageFont,ImageChops,ImageEnhance
from pathlib import Path
from functools import lru_cache
import numpy as np
import os,sys,subprocess,math
from math import sin,cos,pi,exp
W,H=1080,1920
here=Path(__file__).resolve().parent
root=here.parents[3]
work=root/'workspace'/'视频渲染'/here.name
work.mkdir(parents=True,exist_ok=True)
os.chdir(work)
import shutil
ff=shutil.which('ffmpeg') or next((work.parent/'守夜45/enc/imageio_ffmpeg/binaries').glob('ffmpeg*.exe'),None)
if not ff: raise RuntimeError('请安装 FFmpeg 并加入 PATH')
F=Path('C:/Windows/Fonts')
names=['雪原哨站','林缘营地','石桥南端','桥面','北岸桥头堡','峡谷入口','旧矿道','内谷关隘','山口双塔','狼王巢口']
starts=[0,3.04,5.94,8.1,10.39,12.14,13.92,15.67,17.22,18.85]
gold=(255,213,131);cream=(255,244,208);white=(243,253,255)
serif='STZHONGS.TTF';sans='msyhbd.ttc';num='georgia.ttf'
def cl(v):return min(1,max(v,0))
def ease(t,a,b):
 u=cl((t-a)/(b-a));return u*u*(3-2*u)
@lru_cache(None)
def font(f,n):return ImageFont.truetype(str(F/f),n)
def label(d,txt,x,y,f,n,col,spacing=0,sw=0):
 ft=font(f,n);ls=[ft.getlength(c) for c in txt];start=x-(sum(ls)+spacing*(len(txt)-1))/2
 for i,c in enumerate(txt):
  l,t,r,b=ft.getbbox(c);d.text((round(start),round(y-(t+b)/2)),c,font=ft,fill=col,stroke_width=sw,stroke_fill=col)
  start+=ls[i]+spacing
def diamond(d,x,y,r,c,outline=None):
 d.polygon([(x,y-r),(x+r,y),(x,y+r),(x-r,y)],fill=c,outline=outline,width=2)
def fade(im,alpha):
 if alpha>=.999:return im
 im=im.copy();im.putalpha(im.getchannel('A').point(lambda x:int(x*cl(alpha))));return im
def mask(col,m):
 im=Image.new('RGBA',m.size,col);im.putalpha(m);return im
def glow(im,r=9):
 shade=mask((2,8,25),im.getchannel('A').filter(ImageFilter.GaussianBlur(r)).point(lambda v:min(255,v*2)))
 return Image.alpha_composite(shade,im)
@lru_cache(None)
def badge(i):
 im=Image.new('RGBA',(W,230));d=ImageDraw.Draw(im)
 label(d,'%02d'%(i+1),405,111,num,42,gold,1)
 d.line((460,94,460,129),fill=gold,width=2)
 label(d,names[i],568,111,serif,39,cream,6,1)
 return glow(im)
@lru_cache(None)
def row(i):
 im=Image.new('RGBA',(W,104));d=ImageDraw.Draw(im);a=306;w=52
 d.line((a,52,a+9*w,52),fill=(203,222,244,120),width=2)
 d.line((a,52,a+i*w,52),fill=gold,width=2)
 for j in range(10):
  x=a+j*w
  if j==i:diamond(d,x,52,15,(46,37,40),gold)
  diamond(d,x,52,9 if i==j else 7,cream if i==j else gold if j<i else (26,43,65),gold if j<=i else (170,195,220))
 return glow(im,5)
def grad(w,h,values):
 ar=np.interp(np.arange(h),[p[0] for p in values],[p[1] for p in values]).astype('uint8')
 return Image.fromarray(np.broadcast_to(ar[:,None],(h,w)).copy())
upper=mask((0,7,21),grad(W,360,[(0,156),(118,101),(205,55),(359,0)]))
bottom=mask((0,7,20),grad(W,770,[(0,0),(185,92),(362,168),(769,210)]))
finalshadow=mask((1,5,19),grad(W,1110,[(0,0),(295,99),(471,213),(730,244),(1109,249)]))
@lru_cache(None)
def subtitle(s,accent):
 im=Image.new('RGBA',(W,220));d=ImageDraw.Draw(im)
 label(d,s,540,97,serif,72,cream if accent==gold else white,10,1)
 width=len(s)*41+34
 for sign in [-1,1]:
  xx=540+sign*width
  diamond(d,xx,98,8,accent)
  d.line((xx+sign*10,98,xx+sign*66,98),fill=accent,width=2)
 return glow(im)
@lru_cache(None)
def headline():
 txt=Image.new('L',(W,390));d=ImageDraw.Draw(txt)
 for j,c in enumerate('微光守望'):
  label(d,c,218+211*j,[184,192,167,170][j],'STXINGKA.TTF',[247,236,239,241][j],255,0,2)
 grad=np.array([np.interp(np.arange(390),[0,70,145,217,275,364],v) for v in [[255,255,255,253,255,198],[200,235,249,206,175,110],[105,174,220,131,68,28]]]).T
 rgb=Image.fromarray(np.tile(grad[:,None,:],(1,W,1)).astype('uint8'));rgb.putalpha(txt)
 aura=mask((255,138,38),txt.filter(ImageFilter.GaussianBlur(27)).point(lambda x:x*.53))
 return Image.alpha_composite(aura,rgb)
@lru_cache(None)
def tag():
 im=Image.new('RGBA',(W,180));d=ImageDraw.Draw(im)
 for side in [-1,1]:
  d.line((540+side*36,29,540+side*257,29),fill=(231,171,89,195),width=2)
  diamond(d,540+side*268,29,6,gold)
 diamond(d,540,29,15,None,gold);diamond(d,540,29,7,cream)
 label(d,'最后一矛，交给你',540,110,serif,50,cream,10)
 return im
def paste(im,layer,x,y,k=1):
 o=fade(layer,k);im.paste(o,(round(x),round(y)),o)
@lru_cache(None)
def spark(r):
 a=np.arange(-r,r+1);z=(a[:,None]**2+a**2)**.5/r
 return mask((255,191,77),Image.fromarray(np.uint8(225*np.exp(-5*z))))
def frame(i):
 t=i/24;im=Image.open('frames/%04d.jpg'%i).convert('RGB')
 if im.width!=W:im=im.resize((W,H))
 im=ImageEnhance.Color(im).enhance(1.19)
 # Halation around emissive facets
 small=im.resize((270,480)).point(lambda x:max(0,x-140))
 im=ImageChops.add(im,small.filter(ImageFilter.GaussianBlur(6)).resize((W,H)).point(lambda x:x*.56))
 index=max(k for k in range(10) if t>=starts[k]);age=t-starts[index]
 a=1-ease(t,20.34,20.82)
 if a>0:
  paste(im,upper,0,0,a);paste(im,row(index),0,134,a)
  if index>0:paste(im,spark(59),306+index*52-59,186-59,exp(-age*5)*a)
  k=ease(age,0,.16) if index else 1
  if index<9:k*=ease(t,starts[index+1],starts[index+1]-.14)
  paste(im,badge(index),0,8*(1-k),a*k)
 for start,end,s in [(.14,1.72,'按住蓄力'),(1.93,3.18,'一矛贯穿'),(3.52,5.74,'同伴投火'),(6.16,7.99,'拒马拦截'),(8.43,10.56,'霜晶减速')]:
  if start<=t<end:
   k=ease(t,start,start+.21)*ease(t,end,end-.22)
   paste(im,bottom,0,1150,k*.84)
   paste(im,subtitle(s,(112,231,255) if start>8 else gold),0,1342+28*(1-k),k)
 if .18<t<1.85 or 19.63<t<21.31:
  f=ease(t,.18,1.63) if t<5 else ease(t,19.63,21.13)
  k=ease(f,0,.1)*ease(t,1.85,1.71) if t<5 else ease(f,0,.1)*ease(t,21.31,21.15)
  z=Image.new('RGBA',(440,440));d=ImageDraw.Draw(z);r=205-104*f
  d.arc((220-r,220-r,220+r,220+r),-90,270,(255,246,198,73),2)
  d.arc((220-r,220-r,220+r,220+r),-90,360*f-90,gold,5)
  for j in range(4):
   b=pi*j/2;diamond(d,220+(r+7)*cos(b),220+(r+7)*sin(b),8,cream)
  paste(im,glow(z,4),320,740,k*.93)
 if t>=21.31:
  u=t-21.31;k=ease(u,0,.31)
  paste(im,finalshadow,0,860,k)
  for j in range(65):
   x=int(529+510*sin(j*394.031+u*.26));y=int(1840-((j*391+u*(73+53*cos(j)))%945));r=[7,11,14,18][j%4]
   paste(im,spark(r),x-r,y-r,k*(.53+.4*sin(j+u*3)))
  q=ease(u,.04,.36)
  paste(im,headline(),0,1166+37*(1-q),q)
  paste(im,tag(),0,1482,ease(u,.39,.74))
  if u<.2:im=Image.blend(im,Image.new('RGB',im.size,(255,222,159)),.48*exp(-u*20))
 if i>=569:im=im.point(lambda x:x*ease(i,576,569))
 return im
if 'sample' in sys.argv:
 grid=Image.new('RGB',(4*270,2*480))
 for j,i in enumerate([25,57,100,171,232,374,485,551]):
  im=frame(i);grid.paste(im.resize((270,480)),(j%4*270,j//4*480))
 grid.save('layout.jpg',quality=96)
else:
 out='微光守望-一线微光-概念片.mp4'
 cmd=[str(ff),'-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s','1080x1920','-r','24','-i','-','-i','score.wav','-c:v','libx264','-threads','6','-preset','veryfast','-crf','16','-pix_fmt','yuv420p','-movflags','+faststart','-c:a','aac','-b:a','224k','-af','loudnorm=I=-15:TP=-1.2:LRA=8','-ar','48000',out]
 p=subprocess.Popen(cmd,stdin=subprocess.PIPE)
 for i in range(576):
  im=frame(i)
  if i==555: im.save('微光守望-一线微光-封面.jpg',quality=96)
  p.stdin.write(im.tobytes())
  if i%72==0:print(i,flush=True)
 p.stdin.close()
 if p.wait()!=0:raise RuntimeError('ffmpeg')
