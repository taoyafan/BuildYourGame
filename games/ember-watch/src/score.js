// One eight-bar melody, reharmonised in the shelter. Steps are eighth notes.
// The conductor schedules against the audio clock, independent of hit-stop.
const theme=[
  [69,0,76,0,74,72,0,0], [67,0,72,0,71,0,67,0],
  [65,0,69,72,0,76,0,0], [74,0,0,0,71,0,67,0],
  [69,0,76,0,79,76,0,72], [74,0,77,0,76,0,72,0],
  [71,0,67,0,69,71,0,0], [69,0,0,0,0,0,64,67],
];
const march=[[45,52,60],[40,47,55],[41,48,57],[43,50,59],[45,52,60],[38,45,53],[40,47,56],[45,52,60]];
const hearth=[[48,55,64],[43,50,59],[41,48,57],[43,50,59],[48,55,64],[41,48,57],[43,50,59],[48,55,64]];
const tau=Math.PI*2;

// Five mono instruments sampled once, then transposed and enveloped per voice.
function instrument(ctx,kind) {
  const rate=Math.min(24000,ctx.sampleRate), n=Math.ceil(rate*(kind==='drum' ? .55:2.8));
  const buffer=ctx.createBuffer(1,n,rate), data=buffer.getChannelData(0);
  let noise=0;
  for(let i=0;i<n;i++){
    const t=i/rate, a=t*tau*220;
    const sin=Math.sin, exp=Math.exp;
    noise=.84*noise+.16*(Math.random()*2-1);
    let v;
    if(kind==='bell') v=sin(a)+.39*sin(a*2.005)*exp(-t*2)+.18*sin(a*4.17)*exp(-t*7);
    if(kind==='lute') v=sin(a)+.45*sin(a*2)*exp(-t*3)+.25*sin(a*3)*exp(-t*6)+noise*exp(-t*32);
    if(kind==='bow') v=.48*(sin(a)+sin(a*1.006))+.24*sin(2*a)+.12*sin(3.01*a)+noise*.11;
    if(kind==='choir') v=.48*(sin(a)+sin(a*.995))+.2*sin(3*a)+.16*sin(4*a);
    if(kind==='drum') v=(sin(tau*(71*t+2*(1-exp(-t*31))))+noise*exp(-t*17))*exp(-t*7);
    data[i]=.53*v*Math.min(1,t*420,(n-i)/300);
  }
  return buffer;
}

export function createScore() {
  let bus,ctx,next=0,step=0,mode='',paused=true;
  const samples=new Map(), voices=new Set();
  function stop(){
    if(paused) return;
    paused=true;
    for(const source of voices) source.stop(ctx.currentTime);
    voices.clear();
  }
  function play(kind,note,at,length,level,attack=.012){
    if(!note || voices.size>=32) return;
    if(!samples.has(kind)) samples.set(kind,instrument(ctx,kind));
    const source=ctx.createBufferSource(), env=ctx.createGain();
    source.buffer=samples.get(kind);
    source.playbackRate.value=2**((note-57)/12);
    const end=at+Math.min(length,source.buffer.duration/source.playbackRate.value);
    env.gain.setValueAtTime(.0001,at);
    env.gain.linearRampToValueAtTime(level,at+Math.min(attack,(end-at)*.4));
    env.gain.exponentialRampToValueAtTime(.0001,end);
    source.connect(env); env.connect(bus);
    voices.add(source);
    source.onended=()=>{voices.delete(source);source.disconnect();env.disconnect();};
    source.start(at); source.stop(end+.01);
  }
  function beat(at,beatSec,pressure){
    const bar=Math.floor(step/8)%8, i=step%8;
    const rest=mode==='camp', fight=mode==='battle'||mode==='boss', boss=mode==='boss';
    const chord=(rest?hearth:march)[bar];
    const lead=theme[bar][i];
    if(step>=64 && i===4){
      play(rest?'bell':'choir',chord[1]+12,at,beatSec*3,.082,.1);
    }
    if(i===0){
      play('bow',chord[0]-12,at,beatSec*10,.26,.22);
      play('choir',chord[2],at,beatSec*8,rest ? .125:.084,.28);
    }
    if(!fight || i%2===0) play(rest?'lute':'bell',lead,at,1.75,fight ? .078:.155);
    if(rest || fight || i%4===2){
      const pick=[0,1,2,1,0,2,1,2][i];
      play('lute',chord[pick]+(fight?0:12),at,beatSec*2,rest ? .15:.095);
    }
    if(fight){
      if(i===0 || i===4 || (pressure && (i===3||i===6))) play('drum',i%4?64:57,at,.5,i%4 ? .14:.32);
      if(pressure) play('bow',chord[i%2],at,beatSec*1.4,.112,.028);
      if(boss){
        if(i===0||i===4) play('choir',chord[1],at,beatSec*5,.2,.11);
        if(i%2) play('drum',71,at,.19,.125);
      }
    }
    step=(step+1)%128;
  }
  function update(context,scene,pressure){
    if(!context || !scene){stop();return;}
    ctx=context;
    if(!bus){bus=ctx.createGain();bus.connect(ctx.destination);}
    const now=ctx.currentTime;
    if(scene==='victory'||scene==='defeat'){
      if(!paused && mode===scene) return;
      stop();
      mode=scene; paused=false; next=0; step=0;
      bus.gain.setValueAtTime(.62,now);
      const won=scene==='victory';
      const notes=won?[69,76,74,72,76,81]:[69,64,60,57];
      notes.forEach((note,i)=>play(won?'bell':'lute',note,now+.22+i*(won ? .19:.35),1.65,.18));
      play('bow',won?45:38,now+.16,2.6,.29,.15);
      return;
    }
    if(paused || mode!==scene){
      if(paused || mode==='victory' || mode==='defeat'){
        next=now+.05;
        bus.gain.setValueAtTime(.001,now);
      }
      paused=false;
      mode=scene;
      bus.gain.linearRampToValueAtTime(mode==='map' ? .66:.54,now+.36);
    }
    const interval=mode==='boss' ? .26:mode==='battle' ? .31:.405;
    if(next<now) next=now+.026;
    while(next<now+.19){beat(next,interval,pressure||mode==='boss');next+=interval;}
  }
  return {update,stop};
}
