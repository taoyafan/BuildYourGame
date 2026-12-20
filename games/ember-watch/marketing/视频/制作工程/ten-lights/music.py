import os
from pathlib import Path
here=Path(__file__).resolve().parent
root=here.parents[3]
work=root/'workspace'/'视频渲染'/here.name
work.mkdir(parents=True,exist_ok=True)
os.chdir(work)
import numpy as np, math, wave
from scipy.signal import butter,sosfilt
S=48000
A=np.zeros((S*24,2),float)
rng=np.random.default_rng(893)
pi=np.pi
si=np.sin
def ts(d): return np.arange(round(S*d))/S
def add(t,v,pan=0):
 start=round(t*S);k=max(0,-start);j=min(len(v),len(A)-start)
 if j<=k:return
 A[start+k:start+j,0]+=v[k:j]*np.sqrt(1-pan)
 A[start+k:start+j,1]+=v[k:j]*np.sqrt(1+pan)
def noise(d,lo,hi):
 v=sosfilt(butter(2,[lo,hi],fs=S,output="sos",btype="bandpass"),rng.normal(size=len(ts(d))))
 return v/(v.std()+.0001)
def fr(n):return 440*2**((n-69)/12)
def pad(t,n,d,vol):
 s=ts(d);f=fr(n);env=np.clip(s/.48,0,1)**1.6*np.clip((d-s)/.71,0,1)**1.4
 for p in [-.76,.63]:
  a=2*pi*f*s*(1+.0025*p)+.18*si(31*s+n)+.018*si(5*s)
  tone=sum(si(i*a+i*p)*i**-1.3 for i in range(1,9))
  add(t,tone*env*vol*(.83+.13*si(s*4+p)),p)
def bell(t,n,vol,p=.1):
 s=ts(3.4);f=fr(n);a=2*pi*f*s
 v=sum(si(a*r)*k*np.exp(-s*l) for r,k,l in [(1,.89,1.5),(2.004,.39,3.6),(3.01,.18,5),(5.42,.07,8),(7.6,.05,12)])*vol*np.minimum(1,s*240)
 for dt,w,x in [(0,1,p),(.23,.22,-.62),(.46,.13,.56),(.73,.07,-.8)]:add(t+dt,v*w,x)
def pulse(t,n,v,d=.21,p=0):
 s=ts(d);a=2*pi*fr(n)*s
 m=si(a)+.36*si(a*2)+.25*si(a*3)+.11*si(a*5)
 add(t,v*m*np.minimum(1,s*60)*np.exp(-s*8)*np.minimum(1,(d-s)*14),p)
def drum(t,vol,high=0):
 s=ts(1.6);f=53+high
 a=2*pi*(f*s+2.63*(1-np.exp(-s*51))+.96*(1-np.exp(-s*6)))
 add(t,(si(a)+.35*si(1.51*a)+.19*si(2.29*a))*vol*np.exp(-4.9*s)*np.minimum(1,s*420))
 add(t,noise(1.6,85,660)*vol*.42*np.exp(-12*s))
 add(t,noise(1.6,1200,6700)*vol*.11*np.exp(-44*s))
def whoosh(t,d,vol,ice=False,pan=0):
 s=ts(d);env=si(pi*s/d)**2.1
 v=noise(d,110,700)*.57+noise(d,820,6300)*.13+noise(d,3200,8800)*.06
 if ice:v+=.25*si(2*pi*(840*s+550*s**2))
 add(t-d*.67,vol*v*env,pan)
def crash(t,vol,ice=False):
 drum(t,vol)
 s=ts(1.05)
 add(t,vol*(noise(1.05,2400,11600)*.19*np.exp(-7*s)+noise(1.05,130,1350)*.53*np.exp(-5*s)))
 for i in range(9):
  a=rng.uniform(.008,.22);r=rng.uniform(1300,5300) if ice else rng.uniform(520,3200)
  add(t+a,vol*.12*si(2*pi*r*s)*np.exp(-s*(rng.uniform(13,24) if ice else 37)),rng.uniform(-.82,.82))
def howl(t,d,v):
 s=ts(d);m=s/d;env=(si(pi*m)**1.17)
 phase=2*pi*np.cumsum(147+102*np.sin(np.minimum(m*1.92,1)*pi*.7)-102*m**3+2*si(31*s))/S
 for i in range(4):
  add(t+i*.17,v*env*(si(phase)+.49*si(2*phase)+.2*si(3*phase)+.1*noise(d,610,1590))*.54**i,i*.31-.58)
def breath(t,d,vol):
 s=ts(d);a=2*pi*(90*s+2*si(9*s)+.34*si(27*s))
 add(t,(noise(d,55,560)*(.59+.28*si(a))+.36*si(a)*si(2.1*a)+.18*noise(d,760,1400))*vol*si(pi*s/d)**1.2)
for p in [-.7,.7]:
 s=ts(24);add(0,(noise(24,97,206)*.65+noise(24,740,2650)*.25)*.034*(1+.32*si(s*1.7+p)),p)
howl(.06,1.36,.058);breath(0,1.54,.195)
pad(-.6,38,3.08,.119);pad(-.41,57,2.72,.061)
bell(.05,74,.151);bell(.85,81,.085)
for i in range(3):drum(.24+i*.395,.16,45)
for i in range(6):bell(1.16+i*.081,[62,69,74,76,81,86][i],.057,-.4+.14*i)
whoosh(1.76,1.01,.245,True);whoosh(1.93,.38,.38)
beat=.375
chords=[[38,45,53,57,64],[34,41,50,57,65],[41,48,53,57,60],[36,43,52,55,62],[34,41,50,53,60],[33,40,49,55,64]]
for j,ch in enumerate(chords):
 t=2+3*j
 for k,n in enumerate(ch):pad(t-.26,n,3.73,[.16,.101,.082,.064,.045][k])
 pad(t-.1,ch[0]-12,3.5,.105)
 for i in range(8):
  b=t+i*beat
  if b>=19.55:continue
  pulse(b,ch[[0,1,2,1,0,1,2,3][i]],.114+(.063 if i%2==0 else 0),.34,.31)
  if j>0:
   pulse(b+beat*.5,ch[1]+12,.055,.16,-.47)
   s=ts(.114);add(b+.18,noise(.114,4400,11750)*np.exp(-s*37)*(.032 if j<3 else .047),.5)
  if i in [0,3,4,6] or j>=4:drum(b,.32 if i%4==0 else .155,21 if i%4 else 0)
  if i in (2,6):
   s=ts(.32);add(b,noise(.32,160,6300)*.084*np.exp(-17*s))
   drum(b,.168,107)
 for k,n in enumerate([[74,81,77,76],[74,69,72,74],[77,81,84,81],[79,76,74,72],[74,81,86,89],[88,85,81,76]][j]):
  b=t+k*.75
  if b<19.3:bell(b,n,.125 if k%2==0 else .086,.35-k*.24)
for k,t in enumerate([2,2.43,5.06,7.36,9.62,11.75,13.4,14.83,16.5,18.21]):
 icy=k in (4,9)
 whoosh(t-.14,.62,.244,icy,(-1)**k*.52)
 crash(t,.53 if k in (0,2,4,9) else .365,icy)
 if k in (0,1,2,5,7):
  for j in range(3):bell(t+.18+.076*j,[86,89,93][j],.058,.58-.4*j)
for t in (3.36,6.23,8.12,10.51,12.35,14.1,15.5,17.36,18.87):whoosh(t,.89,.164,False,-.49 if t%2>1 else .49)
for k in range(5):drum(6.44+.094*k,.22,146-18*k)
howl(17.29,2.09,.086);breath(18.6,2.05,.31)
drum(19.47,.52);drum(19.69,.29,13)
drum(20.28,.57);drum(20.49,.25,11)
whoosh(21.08,1.04,.44);breath(20.65,.82,.32)
crash(21.34,.68);bell(21.47,74,.24);bell(21.6,81,.095)
for n in [38,45,53,62,64]:pad(21.11,n,2.83,.101)
s=ts(24);env=np.minimum(1,s*16)*np.clip((24-s)/.7,0,1)
A=A*np.expand_dims(env,1);A=np.tanh(A*1.44)*.921
with wave.open('score.wav','wb') as f:f.setparams((2,2,S,0,'NONE',''));f.writeframes((A*32767).astype('<i2').tobytes())
