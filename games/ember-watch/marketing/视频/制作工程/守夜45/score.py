import numpy as n,wave,os
from pathlib import Path
from scipy.signal import butter,sosfilt,fftconvolve
here=Path(__file__).resolve().parent
root=here.parents[3]
work=root/'workspace'/'视频渲染'/here.name
work.mkdir(parents=True,exist_ok=True)
os.chdir(work)
rng=n.random.default_rng(7603)
sr=48000
N=45*sr
music=n.zeros((N,2))
fx=music.copy()
t=lambda s:n.arange(round(sr*s))/sr
freq=lambda m:440*2**((m-69)/12)
sin=lambda x:n.sin(n.pi*2*x)
e=n.exp
def put(at,x,vol,pan=0,mus=False):
 a=max(0,int(at*sr));end=min(a+len(x),N)
 if end<=a:return
 target=music if mus else fx
 target[a:end]+=x[:end-a,None]*n.sqrt([1-pan,1+pan])*vol
def noise(u,l,h):
 y=sosfilt(butter(2,[l,h],btype='bandpass',fs=sr,output='sos'),rng.normal(size=len(u)))
 return y/n.std(y)
def env(x,a,r):return (1-e(-x/a))*(1-e(-(x[-1]-x)/r))
def horn(a,m,d,v,pan):
 x=t(d);f=freq(m)
 y=sum(sin(f*x*j*(1+k*.002)+.016*sin(x*4.6)*j+.2*k)/(j**1.35) for j in range(1,10) for k in [-1,0,1])/3
 put(a,y*env(x,.07,.21)*(.85+.15*sin(x*2)),v,pan,True)
def string(a,m,d,v,pan):
 x=t(d);q=x*freq(m)
 y=sum((sin(k*q*1.003)+sin(k*q*.997+.14))*.5/k**1.08 for k in range(1,10))+.04*noise(x,1400,6200)
 put(a,y*env(x,.019,.049)*e(-x*3.6),v,pan,True)
def bell(a,m,v,pan=0,mus=True):
 x=t(1.84);f=freq(m)
 y=sum(sin(k*f*x)*e(-x*(2+k*.62))*k**(-1.04) for k in [1,2.005,3.017,4.11,6.21])
 put(a,y*env(x,.002,.21),v,pan,mus)
def drum(a,v=1,f=55,p=0,mus=True):
 x=t(1.38)
 q=f*x-4.6*e(-x*25)-.3*e(-x*190)
 y=(sin(q)+.43*sin(q*1.52))*e(-x*5.6)+.32*noise(x,125,590)*e(-x*9.2)+.31*noise(x,890,4600)*e(-x*62)
 put(a,y*env(x,.001,.16),v,p,mus)
def air(a,d,v,p=0,up=1):
 x=t(d);u=x/d;w=n.sin(n.pi*u)**2
 y=noise(x,150,880)*.56+noise(x,770,5200)*u*.32+.36*sin(230*x+up*340*x*x/d)
 put(a,y*w,v,p)
def blow(a,v=1,p=0):
 drum(a,.65*v,44,p,False)
 x=t(.78)
 y=noise(x,160,1750)*e(-x*11)*.62+noise(x,3700,10600)*e(-x*43)*.51+.42*sin(162*x-4.8*e(-x*61))*e(-x*15)
 put(a,y*env(x,.0007,.06),v,p)
 for j in range(10):
  q=t(.135)
  put(a+.014+rng.random()*.32,sin(q*rng.uniform(800,5900))*e(-q*44)*env(q,.0006,.026),.082*v,rng.uniform(-.8,.8))

# 120 BPM / D minor, three variations: solo, rounds, ensemble
dm=(38,45,53,57);bb=(34,41,50,53);c=(36,43,52,55);f=(41,48,53,57);gm=(31,38,46,53);a=(33,40,49,55)
def flute(at,m,d,v,p):
 x=t(d);freq0=freq(m);q=x*freq0+.032*sin(5.2*x)-.11*(1-e(-28*x))
 y=sin(q)+.23*sin(q*2)+.18*sin(3*q)+.079*noise(x,760,2450)
 put(at,y*env(x,.063,.092),v,p,True)
def roll(a0,nt,L,vol):
 for i in range(L):drum(a0+.112*i,vol*(i+1)/L,nt+3*i,.16*(-1)**i)
def chord(at,c,d,v):
 for j,m in enumerate(c):horn(at+.012*j,m,d,v*[.18,.118,.08,.063][j],[0,.31,-.31,.53][j])
def rise(at,d,v):
 x=t(d);q=100*x+70*x**2/d;w=n.minimum(x/d,1)**1.55
 put(at,(.42*noise(x,470,4100)+.47*sin(2*q)+.42*sin(3*q))*w*env(x,.22,.048),v)
def sparkle(at,v=.1,p=0):
 for j in range(3):bell(at+j*.082,[74,81,86][j],v*(1-.19*j),p,False)
def charge(at,d):
 x=t(d);y=sin(x*220+192*x*x/d)+.29*sin(x*440+384*x*x/d)+noise(x,1700,4200)*.17
 put(at,y*env(x,.29,.047),.199)
def scorch(at,d,v):
 x=t(d);put(at,(noise(x,83,829)*(.81+.13*sin(13*x))+.155*noise(x,2200,6000))*env(x,.09,.21),v)
 for i in range(int(d*14)):
  q=t(.036);put(at+rng.uniform(0,d),noise(q,1450,6800)*env(q,.001,.007)*e(-q*102),v*rng.uniform(.3,1.16),rng.uniform(-.7,.7))
def snare(at,v):
 x=t(.32);put(at,(noise(x,310,5450)+.84*sin(182*x))*env(x,.001,.08)*e(-x*16),v,-.13,True)
for j,ch in enumerate([dm,bb,a,dm,bb,f,c,dm,bb,c,dm,bb,gm,dm,bb,c,a,dm,bb,gm,a,dm]):
 at=j*2
 if j==13:at+=.94
 chord(at,ch,(1.23 if j in (12,13) else 3 if j==21 else 2.32),1.25 if j in [10,16,17,19,20] else .86)
 if j in (0,1,2,3,12,13,19,20,21):continue
 for i in range(8):
  q=at+i*.25
  m=ch[[0,1,0,2,0,1,3,2][i]]
  amp=1.08 if 14<q<25 or 31<q<36 else .69
  string(q,m+12,.268,amp*(.169 if i%2==0 else .114),-.56)
  string(q+.013,m,.29,.153*amp,.48)
  if 18<=q<24 or 32<=q<36:string(q+.125,m+12,.127,.058,.5)
  if i in (0,3,4,6):drum(q,amp*[.51,.19,.35,.205][[0,3,4,6].index(i)],47 if i%4==0 else 84,.18 if i%4 else 0)
  if i in (2,6):snare(q,.106*amp)
for a0,mel in [(4,[74,81,77,76,74,69,72,74]),(8,[77,81,84,81,79,76,72,69]),(12,[74,77,76,72,74,81,77,76]),(16,[74,77,74,69,72,76,79,81]),(20,[86,84,81,77,79,76,77,74]),(28,[77,74,69,74,76,79,81,85]),(32,[86,81,84,81,77,74,76,77])]:
 for i,m in enumerate(mel):
  if i%4==3:continue
  bell(a0+i*.5,m,.115,.34*(-1)**i)
  if i%2==0:flute(a0+i*.5,m-12,.82,.103,-.31)
for i in range(8):drum(18.08+i*.59,.36,92,.42)
for i in range(4):horn(33.03+i*.5,[50,57,62,65][i],2.35-i*.3,.105,-.31+i*.2)
# Hero sound effects with distinct short motific chimes
for at,d in [(0,.68),(34,.33),(41.05,.74)]:charge(at,d)
for at,d,v,p in [(.44,.49,.54,-.12),(.81,.55,.3,-.47),(.86,.52,.3,.48),(2.38,.59,.53,.49),(2.76,1.47,.22,-.24),(4.72,.4,.3,.1),(8.61,1.23,.31,.57),(9.68,.79,.36,-.31),(10.63,.49,.26,-.13),(11.07,.38,.32,.28),(12.35,.57,.32,-.68),(13,1.44,.173,.26),(18.78,.63,.44,-.4),(20.81,.57,.37,.52),(22.57,.65,.49,-.36),(26.68,.72,.51,.56),(28.69,.5,.39,.24),(31.22,.65,.57,.0),(32.58,.58,.68,.0),(33,1,.37,.3),(34.07,.83,.45,-.52),(35,1.41,.36,.4),(41.5,.54,.64,0)]:
 air(at,d,v,p,-.24 if at<1 or at>38 else 1)
for at in [0,3,5,8.5,13,15,19.2,21,23,25.37,26.8,29,31.67,33,38]:drum(at,.6,48)
for at in [1.01,2.18,5.02,5.53,6.26,11.19,11.8,13.64,14.21,15.04,15.78,16.85,18.03,19.23,21.13,27.1,29.04,30.21,31.69,32.01]:
 sparkle(at,.139 if at in [2.18,5.02,11.8,30.21,31.69] else .092,.52*sin(at*.71))
for at in [2.7,4.35,10.64,12.8,15.02,17.02,21.04,23.52,27.02,31.69,33,34.72,36.52,42]:
 blow(at,1.09 if at in [4.35,10.64,27.02,36.52,42] else .69)
for at in (2.8,10.74,34.16,41.74):
 for i in range(3):air(at+i*.044,.39,.24,(i-1)*.76,-.31)
for i in range(5):
 at=19.54+.298*i;blow(at,.43+.067*i,.31);bell(at+.015,[62,65,69,72,74][i],.16,-.2,False)
for i in range(4):blow(23.31+i*.5,.63,-.61)
for i in range(12):
 at=13.53+i*.626
 air(at,.38,.17,(-1)**i*.72)
 blow(at+.36,.24,.43*sin(i*.34))
for at in [12.77,17.02,31.82,36.54]:
 for j in range(11):bell(at+j*.038,[86,89,93,96][j%4],.079,rng.uniform(-.8,.8),False)
for at,d,v in [(5,3.8,.059),(9.19,1.85,.105),(23.54,1.9,.102),(26.8,2.02,.136),(36.31,1.7,.146)]:scorch(at,d,v)
for at,d in [(1.53,1.21),(3.39,.96),(17.6,1.6),(22,1),(30.33,1.37),(31.94,1.06),(35.3,1.11)]:rise(at,d,.205)
roll(2.44,88,5,.29);roll(12.1,74,8,.33);roll(22.47,83,5,.32);roll(32,68,9,.31)
drum(25.68,.32);drum(26.13,.25)
blow(36.6,1,-.5);blow(36.69,.72,.55)
for i in range(11):
 at=38.09+i*.313;drum(at,.31+.023*i,67-i*1.28,(-1)**i*.35,False)
x=t(3.65);q=62*x-4.25*x*x+sin(4.3*x)*.076+.031*noise(x,20,69)
put(38.1,(sum(sin(j*q)/j**.46 for j in range(1,14))*.21+.18*noise(x,76,460))*env(x,1.12,.22),.55)
for at,m in [(42,62),(42.14,69),(42.28,74),(42.56,77),(43,81),(43.5,86)]:bell(at,m,.212,.32*sin(at*1.75))
for ch in (0,1):
 x=t(1.9)
 ir=noise(x,129,6200)*e(-x*3.86)*(1-e(-x*16))
 ir/=n.linalg.norm(ir)
 music[:,ch]+=fftconvolve(music[:,ch],ir)[:N]*.3
 fx[:,ch]+=fftconvolve(fx[:,ch],ir)[:N]*.21
time=t(45)
wind=t(9)
for j in range(5):put(j*9,(noise(wind,95,430)+.24*noise(wind,760,4000))*(1+.32*sin(.37*wind))*env(wind,.26,.78),.023)
def duck(x,a,b,p,d):
 return 1-p*n.clip((x-a)/d,0,1)*n.clip((b-x)/d,0,1)
music*= (duck(time,25.03,26.98,.99,.16)*duck(time,35.99,36.57,.94,.12)*duck(time,37.1,38.72,.81,.31)*duck(time,41.44,42.07,.89,.12))[:,None]
track=n.tanh((music*.84+fx*.79)*1.09)*.918
track*=env(time,.006,.41)[:,None]
print('RMS',20*n.log10(n.mean(track**2)**.5))
with wave.open('soundtrack.wav','wb') as w:
 w.setparams((2,2,sr,N,'NONE',''))
 w.writeframes((track*32767).astype('<i2').tobytes())
