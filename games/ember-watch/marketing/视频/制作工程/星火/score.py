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
N=20*sr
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
# D minor, bowed pulse with brass and glass above.
chords=[(38,45,53,57),(34,41,50,53),(41,48,52,57),(36,43,52,55),(38,45,53,57),(34,41,50,53),(33,40,52,57),(31,38,46,53),(33,40,49,55),(38,45,53,57)]
for j,c in enumerate(chords):
 a=j*2-.5
 if j==0:a=.01
 for k,m in enumerate(c):
  horn(a,m,1.59 if j==0 else 2.4,[.19,.105,.082,.064][k],[0,.26,-.42,.6][k])
 if j in [7,8,9]:
  for k in [0,1]:horn(a,c[k]+12,1.68,.116,(-1)**k*.54)
 if j in [0,9]:continue
 for i in range(8):
  z=a+i*.25
  if 16.84<=z<17.5:continue
  m=c[[0,1,2,1,0,2,1,3][i]]
  string(z,m+12,.265,.192 if i%2==0 else .122,-.52)
  string(z+.013,m,.28,.16,.48)
  if 4<z<14:string(z+.125,m+12,.127,.06,.51)
  if i in (0,3,4,6):drum(z,[.41,.17,.28,.19][[0,3,4,6].index(i)],49 if i%4==0 else 89,.18 if i%4 else 0)
  if i in (2,6):
   x=t(.38);put(z,noise(x,480,6100)*env(x,.001,.07)*e(-x*17),.131,-.2,True)
for i,m in enumerate([74,81,77,76,69,72,76,77,74,81,84,81,79,76,74,69,74,81,77,76,79,77,74,72,69,76,81,84]):
 if i%4!=3 or i>7:bell(.04+.5*i,m,.106,(-1)**i*.48)
for a,m in [(1.52,74),(1.7,77),(1.9,81),(17.5,62),(17.64,69),(17.78,74),(18,77),(18.48,81),(18.96,86)]:bell(a,m,.189,.33*sin(a*1.75))
# Snow wind, drawn spear and transient impacts.
x=t(20);put(0,(noise(x,95,430)+.22*noise(x,760,4000))*(1+.32*sin(.37*x))*env(x,.26,.78),.029)
x=t(.78);put(0,(sin(x*235+188*x*x)+.36*sin(x*470+375*x*x))*env(x,.4,.053),.226)
drum(.025,.56);air(.45,.51,.49,-.25);air(.72,.36,.27,.5,-.19)
blow(1.08,1.28);air(1.25,.53,.45);air(1.61,.44,.31,.66)
for i in range(3):air(2.57+i*.093,.6,.41,(i-1)*.73,-.23)
air(3.12,1.56,.22,0,-.25)
for i in range(3):blow(4.58+i*.039,.88,(i-1)*.66)
air(5.22,.57,.38,-.41)
for i in range(5):
 a=6.04+.48*i;air(a-.22,.26,.31,-.33);blow(a,.68+.06*i,.35);bell(a+.013,[62,65,69,72,74][i],.188,.38,False)
x=t(3.71);put(8.47,noise(x,65,1160)*env(x,.28,.24)*(.81+.17*sin(14*x)+.17*sin(27*x)),.11)
air(9.36,.58,.61,.33);air(10.12,.86,.33,-.54);air(11.26,1.04,.53)
for j in range(10):bell(10.55+j*.068,86+j%4,.061,-.78+j*.156,False)
blow(12.15,1.4);blow(12.24,.87,-.52);blow(12.32,.72,.48)
for j in range(12):bell(12.16+j*.037,[86,89,93,96][j%4],.094,rng.uniform(-.77,.77),False)
air(13.12,.64,.39);blow(13.53,.96)
# Low snarling timbre, footfalls and end sting
for i in range(11):
 a=13.61+i*.315;drum(a,.33+.021*i,67-i*1.3,(-1)**i*.37,False)
x=t(3.38);q=62*x-5*x*x+sin(4.3*x)*.076+.031*noise(x,20,69)
put(13.94,(sum(sin(j*q)/j**.46 for j in range(1,14))*.2+.18*noise(x,76,460))*env(x,1.45,.13),.55)
air(16.6,.97,.67,0,-.26);blow(17.51,1.19)
for ch in (0,1):
 q=t(2.15)
 ir=noise(q,130,5900)*e(-q*3.68)*(1-e(-q*16))
 ir/=n.linalg.norm(ir)
 music[:,ch]+=fftconvolve(music[:,ch],ir)[:N]*.35
 fx[:,ch]+=fftconvolve(fx[:,ch],ir)[:N]*.24
track=(music*.96+fx*.86)*1.125
track=n.tanh(track)*.91
track*=env(t(20),.008,.32)[:,None]
print('RMS',20*n.log10(n.mean(track**2)**.5))
with wave.open('soundtrack.wav','wb') as w:
 w.setparams((2,2,sr,N,'NONE',''))
 w.writeframes((track*32767).astype('<i2').tobytes())
