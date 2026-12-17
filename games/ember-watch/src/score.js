import { createMapMusic } from './map-music.js';

// One motif (D–A–C–E–D), three arrangements. Neither notes nor dynamics depend on frame rate.
const quarter={camp:.83,battle:.534,boss:.50};
const campHarmony=[
 [38,57,60,64,65],[34,53,57,62,65],[41,55,57,60,64],[36,55,59,62,64],
 [38,53,57,60,64],[43,55,58,62,65],[34,53,57,60,64],[36,55,60,62,64],
 [41,53,57,60,67],[40,55,60,62,64],[43,53,58,62,69],[34,53,57,62,64],
 [38,53,57,60,64],[36,52,55,60,62],[43,55,58,62,65],[38,53,57,62,64],
];
const campLead=[
 [[0,62,1.8],[5,69,1.35],[9,72,1.3],[13,76,.9]], [[3,74,2.25]],
 [], [[5,69,1.3],[10,67,1.7]],
 [[1,65,1.8],[8,69,1.3]], [[5,74,1.9]], [], [[6,67,2]],
 [[0,69,1.5],[5,72,1.1],[10,76,1.8]], [[2,79,1.8],[10,76,1.35]],
 [],[[5,74,2.5]], [[2,69,1.6],[10,72,1.2]], [[4,67,2]],
 [], [[5,65,1.7],[11,62,1.2]],
];
const combat=[
 [38,45,53,62,65],[38,45,52,60,64],[34,41,53,58,65],[36,43,55,60,67],
 [38,45,53,60,69],[38,45,52,60,64],[43,50,58,62,65],[45,52,55,61,67],
 [38,45,53,65,69],[41,48,57,65,72],[34,41,53,62,65],[36,43,52,60,67],
 [43,50,58,62,69],[34,41,53,60,65],[45,52,55,62,64],[45,52,55,61,64],
];
const siege=[
 [38,45,53,57,65],[38,44,53,56,62],[34,41,53,58,65],[36,43,52,55,64],
 [38,45,53,60,69],[41,48,57,60,65],[43,50,58,62,67],[45,52,55,61,64],
 [38,45,53,62,69],[38,44,53,62,68],[34,41,53,62,65],[35,42,57,62,66],
 [43,50,58,62,65],[34,41,53,62,69],[45,52,55,62,64],[45,52,55,61,64],
];
const signals={0:[62,69],2:[65,67],4:[60,64],6:[62,70],8:[65,72],10:[69,65],12:[67,74],14:[64,61]};
const patches={
 // seconds, balance, pan, reverb send. Synthetic resonators, not baked PCM.
 cedar:[4,.060,-.21,.38], glass:[4,.043,.30,.50], reed:[5,.052,.11,.47],
 bow:[5,.060,-.15,.24], brass:[5,.071,.13,.36], choir:[5,.056,-.07,.52],
 skin:[1.25,.126,.06,.20], wood:[.7,.067,-.27,.20], air:[1.8,.049,.27,.48],
};
const tau=2*Math.PI;
function timbre(ctx,kind) {
 const rate=Math.min(16000,ctx.sampleRate), count=Math.ceil(rate*patches[kind][0]);
 const buffer=ctx.createBuffer(1,count,rate), y=buffer.getChannelData(0);
 let seed=93263101+kind.charCodeAt(0), lo=0, slow=0;
 const s=Math.sin,e=Math.exp;
 for(let i=0;i<count;i++){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  const n=seed/2147483648-1;lo+=.19*(n-lo);slow+=.037*(lo-slow);
  const t=i/rate,a=t*tau*220,vib=.16*s(t*27)*(1-e(-3*t));let v=0;
  switch(kind){
   case 'cedar':
    v=(.70*s(a)*e(-1.4*t)+.26*s(a*2.006+.2)*e(-3.0*t)+.19*s(a*3.014)*e(-5*t)+.08*s(a*5.023)*e(-9*t))+.13*lo*e(-76*t);
    break;
   case 'glass':
    v=.64*s(a)*e(-1.26*t)+.23*s(a*2.76)*e(-3.4*t)+.12*s(a*5.39)*e(-7.7*t)+.09*s(a*1.998)*e(-1.9*t);
    break;
   case 'reed':
    v=(.63*s(a+vib)+.23*s(a*3+vib*1.3)+.07*s(a*5)+.04*s(a*7)+.135*lo)*(.86+.14*s(2.8*t));
    break;
   case 'bow':
    v=(.44*s(a+vib)+.22*s(a*2+.24)+.12*s(a*3.006)+.10*s(a*4.002)+.062*s(a*5+.28)+.037*s(a*7)+.055*lo)*(.91+.09*s(t*7.1));
    break;
   case 'brass':
    v=.46*s(a+vib)+.23*s(a*2+.18)+.16*s(a*3+vib)+.11*s(a*4+.32)+.08*s(a*5)+.06*s(a*6)*e(-1.6*t)+.04*s(a*8)*e(-3*t);
    break;
   case 'choir': {
    const aa=a+.14*s(t*26), ab=a*1.003+.13*s(t*29+.8);
    v=.36*s(aa)+.23*s(ab)+.16*s(aa*2)+.11*s(ab*3+.4)+.092*s(aa*4)+.047*s(ab*6)+.042*slow;
    break;
   }
   case 'skin':
    v=(.79*s(tau*(55*t+1.72*(1-e(-36*t))))+.27*s(tau*(91*t+.62*(1-e(-30*t))))*e(-8*t)+.52*lo*e(-24*t)+.14*n*e(-60*t))*e(-5.5*t);
    break;
   case 'wood':
    v=(.49*s(tau*487*t)+.24*s(tau*852*t)*e(-38*t)+.22*s(tau*1211*t)*e(-51*t)+.29*lo)*e(-28*t)+.07*slow*e(-8*t);
    break;
   case 'air':
    v=(.47*slow+.32*lo+.08*n)*(1-e(-8*t))*e(-2.9*t)+.16*s(tau*79*t)*e(-3.9*t);
    break;
  }
  y[i]=v*Math.min(1,t*360,(count-i)/Math.max(30,rate*.027));
 }
 return buffer;
}

export function createScore() {
 let ctx,output,dry,space,activeRoom,mode='',next=0,step=0,cycle=0,heat=0,played=false;
 const active=new Set(),buf=new Map(),map=createMapMusic(),offsets=new Map();
 function fade(param,value,at,t){
  param.cancelScheduledValues(at);
  param.setTargetAtTime(value,at,t);
 }
 function hush(){
  if(!ctx||!played)return;
  played=false;
  const now=ctx.currentTime;
  fade(dry.gain,.0001,now,.035);fade(space.gain,.0001,now,.038);
  for(const src of active){try{src.stop(now+.17);}catch{}}
  active.clear();
 }
 function stop(){
  map.stop();hush();mode='';
 }
 function setup(context){
  stop();output?.disconnect();dry?.disconnect();space?.disconnect();activeRoom?.disconnect();
  ctx=context;buf.clear();offsets.clear();mode='';activeRoom=null;
  output=ctx.createGain();output.gain.value=1.22;output.connect(ctx.destination);
  dry=ctx.createGain();space=ctx.createGain();dry.gain.value=.0001;space.gain.value=.0001;dry.connect(output);
  if(typeof ctx.createConvolver==='function'){
   try{
    const sr=Math.min(14000,ctx.sampleRate), b=ctx.createBuffer(2,Math.ceil(2.3*sr),sr);
    let r=20051;
    for(let c=0;c<2;c++){
     const x=b.getChannelData(c);let lp=0;
     for(let j=Math.floor(sr*.033);j<x.length;j++){
      r=(Math.imul(r,1664525)+1013904223)>>>0;
      lp+=(r/2147483648-1-lp)*.31;
      x[j]=.018*lp*Math.exp(-j/sr*3.5)*Math.min(1,j/(sr*.17));
     }
     x[Math.floor(sr*(c?.054:.039))]+=.13;x[Math.floor(sr*(c?.087:.101))]+=.078;
    }
    activeRoom=ctx.createConvolver();activeRoom.normalize=false;activeRoom.buffer=b;
    space.connect(activeRoom);activeRoom.connect(output);
   }catch{activeRoom?.disconnect();activeRoom=null;}
  }
 }
 function note(kind,pitch,at,hold,gain=1,attack=.038,release=.37){
  if(active.size>=42||gain<=.012)return;
  if(!buf.has(kind))buf.set(kind,timbre(ctx,kind));
  const [_,level,pan,send]=patches[kind],duration=buf.get(kind).duration;
  const s=ctx.createBufferSource(),e=ctx.createGain(),f=ctx.createBiquadFilter();
  s.buffer=buf.get(kind);
  const perc=kind==='skin'||kind==='wood'||kind==='air';
  const rate=2**((pitch-(perc?60:57))/12);
  const len=Math.min(hold+release,duration/rate-.008);
  if(len<=.02)return;
  const crest=at+Math.min(attack,len*.34), fall=at+Math.min(hold,len*.78), end=at+len;
  const v=level*gain;
  s.playbackRate.value=rate;
  e.gain.setValueAtTime(.0001,at);e.gain.linearRampToValueAtTime(v,crest);
  e.gain.linearRampToValueAtTime(v*(perc?.62:.74),Math.max(crest+.001,fall));
  e.gain.exponentialRampToValueAtTime(.0001,end);
  f.type='lowpass';f.Q.value=.25;
  f.frequency.value=kind==='wood'?3400:kind==='air'?2950:kind==='brass'?2600:kind==='skin'?2300:5300;
  s.connect(f);f.connect(e);
  let out=e,p,w;
  if(typeof ctx.createStereoPanner==='function'){p=ctx.createStereoPanner();p.pan.value=pan;e.connect(p);out=p;}
  out.connect(dry);
  if(activeRoom){w=ctx.createGain();w.gain.value=send;out.connect(w);w.connect(space);}
  active.add(s);s.onended=()=>{active.delete(s);s.disconnect();f.disconnect();e.disconnect();p?.disconnect();w?.disconnect();};
  s.start(at);s.stop(end+.006);
 }
 function camp(at,bar,i){
  const h=campHarmony[bar];
  if(i===0){
   note('bow',h[0],at,2.60,.55,.44,.64);
   if(bar%4!==2)note('choir',h[1],at+.11,2.72,.29,.52,.7);
  }
  if(i===3||i===9||(i===14&&bar%2===0)){
   note('cedar',h[(i===3?1:i===9?2:3)]+(i===14?12:0),at+.02,.86,i===3?.64:.48,.009,.57);
  }
  if(i===12&&bar%4!==3)note('cedar',h[3],at+.032,1.1,.36,.01,.59);
  for(const [beat,p,d] of campLead[bar]){
   if(beat===i)note(bar===8||bar===9||bar===11?'reed':'cedar',p,at+.015,d*quarter.camp,.69,bar>=8?.11:.012,.66);
  }
  if((bar===3||bar===11||bar===15)&&i===12)note('glass',h[4]+12,at,.67,.43,.008,1.04);
 }
 function action(at,bar,i,boss,hot){
  const h=(boss?siege:combat)[bar];
  heat+=(Number(hot)-heat)*.10;
  if(i===0){
   note('bow',h[0],at,1.55,boss?.88:.70,.22,.52);
   note('choir',h[3],at+.08,1.62,boss?.76:.29,.29,.60);
   if(bar%4===0)note('air',boss?56:60,at,.72,boss?.62:.33,.08,.43);
  }
  if(i===0||i===6||i===12||(boss&&i===10&&bar%2===1)){
   note('skin',i===0?(boss?56:58):63,at,.28,(i===0?.91:.60)+(boss?.19:.15*heat),.006,.45);
  }
  if(i===4||i===10||(heat>.55&&(i===7||i===15))){
   note('wood',i===4?65:61,at,.08,(i===4?.60:.48)+(boss?.14:.06),.009,.13);
  }
  if([0,3,6,8,11,12,14].includes(i)){
   if(i===11&&bar%2===0&&heat<.42&&!boss)return;
   const accents=i===0||i===6||i===12;
   const p=h[i===8||i===14?2:i===3||i===11?0:1];
   note('bow',p,at,accents?.24:.14,(accents?.71:.47)+heat*.21,.034,.17);
  }
  const phrase=signals[bar];
  if((i===1||i===8)&&phrase&&(boss||bar%4===0||heat>.38)){
   note(boss?'brass':'reed',phrase[i===1?0:1]-(boss?12:0),at,.63,boss?.86:.60,.13,.41);
   if(boss&&i===8)note('choir',h[4],at+.06,.63,.57,.21,.66);
  }
  if(i===14&&bar===15)note('air',boss?58:60,at,.73,.44,.08,.44);
 }
 function result(scene,now){
  const won=scene==='victory';
  const melody=won?[[.06,62],[.29,69],[.61,72],[.92,76],[1.36,77]]:
    [[.10,69],[.48,67],[.92,64],[1.43,62]];
  for(const [a,p] of melody)note(won?'cedar':'reed',p,now+a,won?.68:.91,won?.91:.61,won?.018:.16,.65);
  note('bow',won?41:38,now+.10,2.24,won?.68:.52,.28,.63);
  note('choir',won?57:53,now+.31,2.06,won?.68:.45,.35,.78);
  note('choir',won?64:57,now+.55,1.80,won?.53:.31,.42,.78);
  if(won){note('brass',60,now+1.04,.92,.53,.23,.66);note('glass',77,now+1.38,.94,.52,.014,1.13);}
  else note('cedar',50,now+1.29,.92,.59,.018,.92);
 }
 function update(context,scene,pressure=false){
  if(!context||!scene||['suspended','interrupted','closed'].includes(context.state)){stop();return;}
  if(context!==ctx)setup(context);
  const now=ctx.currentTime;
  if(scene==='map'){
   if(mode!=='map')hush();
   mode=scene;map.update(ctx,output,now);return;
  }
  map.stop();
  if(mode!==scene){
   if(quarter[mode])offsets.set(mode,step);
   const follow=(mode==='battle'&&scene==='boss')||(mode==='boss'&&scene==='battle');
   const entry=follow?Math.ceil(step/4)*4%256:offsets.get(scene)??0;
   hush();mode=scene;played=true;step=entry;
   // Give the old cue a short release, then open the new palette without boosting SFX.
   dry.gain.cancelScheduledValues(now);space.gain.cancelScheduledValues(now);
   dry.gain.setTargetAtTime(.16,now,.025);
   space.gain.setTargetAtTime(.028,now,.040);
   const sceneGain=scene==='camp'?1.48:scene==='battle'?1.28:scene==='boss'?1.18:1.29;
   dry.gain.setTargetAtTime(sceneGain,now+.11,.055);
   space.gain.setTargetAtTime(.46*sceneGain,now+.11,.11);
   if(scene==='victory'||scene==='defeat'){result(scene,now+.10);return;}
   next=now+.17;
   if(!follow){cycle=0;heat=0;}
  }
  if(!quarter[scene])return;
  const beat=quarter[scene]/4;
  if(next<now-.08){
   const skip=Math.ceil((now-next)/beat);
   step=(step+skip)%256;next+=beat*skip;
  }
  while(next<now+.21){
   const i=step%16,bar=step>>4,at=Math.max(ctx.currentTime+.005,next);
   if(scene==='camp')camp(at,bar,i);
   else action(at,bar,i,scene==='boss',pressure||(scene==='battle'&&cycle%2===1&&bar>=12));
   if(++step===256){step=0;cycle++;}
   next+=beat;
  }
 }
 return {update,stop};
}
