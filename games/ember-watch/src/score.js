import { createMapMusic } from './map-music.js';

// 《雪下有火》: 24 bars, four beats each. The same phrasing stays in time as the scenery changes.
const stepSeconds=.375;
const harmony={
  dm:[38,45,50,53,57,64], bb:[34,41,46,50,53,57], f:[41,48,53,57,60,67],
  c:[36,43,48,52,55,62], gm:[43,50,55,58,62,69], am:[45,52,57,60,64,67],
  a:[45,52,57,61,64,69], dadd:[38,45,50,54,57,64],
};
// [eighth-note offset, pitch, length in eighths]. Space between phrases is part of the piece.
const score=[
  ['dm',[[1,69,1.8],[3,72,1.2],[5,74,3.2]]],
  ['bb',[[1,72,1.0],[3,69,2.4],[6,65,1.6]]],
  ['f', [[0,67,1.3],[2,69,1.0],[4,72,1.8],[6,77,2.8]]],
  ['c', [[1,76,2.4],[4,74,1.3],[6,67,1.7]]],
  ['dm',[[0,69,2.0],[3,72,1.3],[5,74,1.2],[7,76,2.0]]],
  ['bb',[[1,77,2.8],[4,76,1.0],[6,72,1.5]]],
  ['gm',[[1,74,1.7],[3,70,1.8],[6,69,1.5]]],
  ['a', [[0,67,1.8],[3,64,2.0],[6,69,2.8]]],
  ['f', [[0,72,1.9],[3,74,1.0],[5,77,3.3]]],
  ['c', [[1,76,1.4],[3,74,1.4],[5,72,2.7]]],
  ['dm',[[0,74,2.1],[3,77,1.1],[5,81,1.9],[7,79,1.3]]],
  ['bb',[[1,77,2.4],[4,74,1.8],[6,72,1.3]]],
  ['f', [[0,69,1.7],[2,72,1.2],[4,77,3.0]]],
  ['gm',[[1,79,1.9],[4,77,1.3],[6,74,1.8]]],
  ['bb',[[1,72,2.9],[5,70,1.3],[7,69,1.4]]],
  ['c', [[2,67,2.7],[6,72,1.9]]],
  ['gm',[[0,70,2.6],[4,74,2.3]]],
  ['dm',[[1,77,2.0],[4,76,1.3],[6,74,1.7]]],
  ['bb',[[0,69,2.0],[3,72,1.8],[6,74,1.5]]],
  ['am',[[1,76,2.6],[5,72,1.2],[7,69,1.3]]],
  ['dm',[[0,74,2.8],[4,72,1.4],[6,69,1.8]]],
  ['gm',[[2,67,1.7],[5,70,2.0]]],
  ['a', [[0,69,1.5],[2,64,2.6],[6,67,1.4]]],
  ['dadd',[[0,66,2.1],[3,64,1.25],[5,62,3.1]]],
];
const tau=Math.PI*2;
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));

// Sample small, original acoustic-like timbres once; no downloaded music or audio assets.
function instrument(ctx,kind) {
  const rate=Math.min(24000,ctx.sampleRate);
  const duration=kind==='frame'?.68:kind==='wind'||kind==='cello'?4.4:3.2;
  const n=Math.ceil(rate*duration), b=ctx.createBuffer(1,n,rate), data=b.getChannelData(0);
  let rng=93263101, noise=0;
  const sin=Math.sin, exp=Math.exp;
  for(let i=0;i<n;i++){
    rng=(Math.imul(rng,1664525)+1013904223)>>>0;
    const t=i/rate, a=t*tau*220;
    noise=.84*noise+.16*(2*rng/4294967296-1);
    let v=0;
    if(kind==='felt') v=.71*sin(a)+.24*sin(a*2.002)*exp(-t*3)+.095*sin(a*3.007)*exp(-t*5.8)+.11*noise*exp(-t*31);
    if(kind==='strings') v=.69*sin(a)+.26*sin(a*2+.31)*exp(-t*2.1)+.14*sin(a*3)*exp(-t*5.7)+.076*sin(a*5.04)*exp(-t*9);
    if(kind==='cello') v=.58*sin(a+.18*sin(t*4.7))+.235*sin(a*2.008)+.095*sin(a*3.006)+.055*sin(a*4.012)+noise*.075;
    if(kind==='wind') v=.54*sin(a+.18*sin(t*6.2))+.29*sin(a*.997)+.1*sin(a*3.0)+noise*.13;
    if(kind==='glass') v=.69*sin(a)+.22*sin(a*2.008)*exp(-t*3)+.15*sin(a*3.99)*exp(-t*6);
    if(kind==='frame') v=(.8*sin(tau*(57*t+1.65*(1-exp(-t*27))))+.44*noise*exp(-t*19))*exp(-t*7.6);
    data[i]=.61*v*Math.min(1,t*(kind==='frame'?220:310),(n-i)/850);
  }
  return b;
}

export function createScore() {
  let musicBus,ctx,next=0,step=0,mode='',sleeping=true,rush=0;
  const samples=new Map(), active=new Set(), map=createMapMusic();
  function stop(){
    map.stop();
    if(sleeping) return;
    sleeping=true;
    for(const source of active) {
      try {source.stop(ctx.currentTime+.018);} catch {}
    }
    active.clear();
  }
  function voice(kind,note,at,length,level,attack=.036,sustain=.41){
    if(active.size>=40 || !(level>.001)) return;
    if(!samples.has(kind)) samples.set(kind,instrument(ctx,kind));
    const source=ctx.createBufferSource(), env=ctx.createGain();
    source.buffer=samples.get(kind);
    source.playbackRate.value=2**((note-57)/12);
    const actual=Math.min(length,source.buffer.duration/source.playbackRate.value);
    const end=at+actual, peak=at+Math.min(attack,actual*.38), tail=at+actual*.70;
    env.gain.setValueAtTime(.0001,at);
    env.gain.linearRampToValueAtTime(level,peak);
    env.gain.exponentialRampToValueAtTime(level*sustain,tail);
    env.gain.exponentialRampToValueAtTime(.0001,end);
    source.connect(env);env.connect(musicBus);
    active.add(source);
    source.onended=()=>{active.delete(source);source.disconnect();env.disconnect();};
    source.start(at);source.stop(end+.014);
  }
  function melody(at,note,length,intensity,camp){
    const seconds=length*stepSeconds+.57;
    voice(camp?'strings':'felt',note,at,seconds,intensity,.018,.32);
    voice('felt',note,at+.19,seconds+.19,intensity*.115,.029,.32);
  }
  function beat(at,hot){
    const bar=(step>>3)%score.length, i=step%8, [key,phrase]=score[bar], chord=harmony[key];
    const camp=mode==='camp', combat=mode==='battle'||mode==='boss', boss=mode==='boss';
    rush+=(Number(hot)*.85+Number(boss)*.15-rush)*.22;
    for(const [when,note,length] of phrase){
      if(when!==i) continue;
      melody(at,note,length,(i===0||i===1?.231:.185)*(combat?.90:1),camp);
      if(bar>=8&&bar<16&&i<=3 && note>=72) voice('wind',note-12,at+.04,length*stepSeconds+.85,.055,.19,.61);
    }
    if(i===0){
      voice('cello',chord[0]+12,at,3.6,combat?.17:.126,.30,.73);
      voice('wind',chord[4],at+.06,2.96,combat?.054:.091,.44,.64);
      voice('wind',chord[3],at+.12,3.16,.052,.58,.65);
    }
    const pattern=camp?[2,3,1,4,-1,2,4,5]:combat?[1,-1,3,2,1,4,3,2]:[2,-1,3,4,-1,2,-1,5];
    if(pattern[i]>=0 && (bar<16||i%2===0||combat)){
      const level=(camp?.103:combat?.102:.078)*(i===0||i===4?1:.78);
      voice('strings',chord[pattern[i]],at+.017,1.38,level,.013,.24);
    }
    if((bar===7||bar===15||bar===23) && i===5) voice('glass',chord[4]+12,at,1.85,.073,.02,.29);
    if(combat){
      if(i===0 || i===4 || (rush>.5&&i===6))
        voice('frame',i===0?55:67,at,.55,(i===0?.192:.084)+rush*.055,.008,.22);
      if((i===2||i===6)&&rush>.36)
        voice('cello',chord[1]+12,at,.60,.067+rush*.09,.068,.57);
      if(boss && i===7) voice('frame',72,at,.27,.073,.010,.22);
    }
    step=(step+1)%(score.length*8);
  }
  function update(context,scene,pressure=false){
    if(!context || !scene || context.state==='suspended' || context.state==='interrupted' || context.state==='closed'){stop();return;}
    if(context!==ctx){
      stop();musicBus?.disconnect();samples.clear();ctx=context;mode='';
      musicBus=ctx.createGain();musicBus.connect(ctx.destination);
    }
    const now=ctx.currentTime;
    if(scene==='map'){
      if(mode!=='map'||!sleeping){
        stop();mode='map';
        musicBus.gain.cancelScheduledValues(now);
        musicBus.gain.setValueAtTime(.80,now);
      }
      map.update(ctx,musicBus,now);
      return;
    }
    map.stop();
    if(scene==='victory'||scene==='defeat'){
      if(!sleeping && mode===scene) return;
      stop();sleeping=false;mode=scene;next=0;
      musicBus.gain.setValueAtTime(.65,now);
      const won=scene==='victory';
      (won?[69,72,74,77,76,81]:[69,67,65,62]).forEach((note,i)=>
        melody(now+.15+i*(won?.21:.38),note,2.4,won?.194:.17,!won));
      voice('cello',won?50:45,now+.13,2.65,.18,.26,.71);
      voice('wind',won?69:65,now+.27,2.65,.08,.39,.67);
      return;
    }
    if(sleeping||mode==='victory'||mode==='defeat'){
      next=now+.06; sleeping=false;
      musicBus.gain.setValueAtTime(.001,now);
      musicBus.gain.linearRampToValueAtTime(.80,now+.52);
    }
    mode=scene;
    if(next<now) next=now+.028;
    while(next<now+.22){beat(next,pressure);next+=stepSeconds;}
  }
  return {update,stop};
}
