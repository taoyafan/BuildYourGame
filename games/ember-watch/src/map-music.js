// 《山脊上的微光》: [time in ms, instrument, MIDI note, hold in ms, dynamics, playing style].
// Original notes only; no sample assets or pre-rendered soundtrack.
const cycle=68.064;
const notes=[
  [420,0,62,1756,49,3],[508,0,50,2195,32,1],[640,0,57,1580,25,1],[1307,2,38,2485,25,2],[1553,0,69,1536,62,3],
  [2466,0,72,1141,57,3],[3194,0,76,1185,58,3],[4072,2,38,3209,30,2],[4499,0,74,1788,68,3],[4996,2,53,2424,21,0],
  [5746,3,57,1482,24,0],[7621,2,48,3020,31,2],[7714,0,67,1074,45,3],[7965,3,60,2517,27,0],[8444,2,45,2332,21,0],
  [8578,3,55,2223,21,0],[9685,1,74,1535,27,0],[9736,0,72,1678,56,3],[10915,4,67,3234,20,3],[10932,3,58,3303,34,0],
  [11088,2,38,3017,33,2],[11383,3,62,2549,25,0],[14211,2,38,3232,40,2],[14261,0,50,2082,32,1],[14527,3,60,3074,34,0],
  [14627,0,53,1499,25,1],[15177,0,69,1250,57,3],[15260,2,45,2316,27,0],[15510,3,64,2058,30,0],[16018,0,72,1274,64,3],
  [17592,2,46,3121,41,2],[17739,3,57,3227,35,0],[17805,4,65,3007,23,3],[17829,0,77,1552,70,3],[18295,3,62,2606,27,0],
  [18573,2,53,2271,28,0],[19096,1,72,1944,31,0],[20974,2,45,2988,40,2],[20982,3,60,3021,34,0],[21388,3,65,2152,27,0],
  [21940,0,72,1153,53,3],[24109,0,55,2135,32,1],[24220,3,58,3015,38,0],[24237,2,43,3134,42,2],[24365,4,69,2314,25,3],
  [24485,0,62,1537,25,1],[25031,3,65,2425,34,0],[25134,2,50,2374,28,0],[27476,2,43,3143,42,2],[27532,3,64,3329,39,0],
  [28472,2,60,1774,43,0],[28496,2,52,2252,28,0],[28561,3,62,2074,27,0],[30270,2,58,842,40,0],[30812,4,65,1750,24,3],
  [30852,2,46,2964,44,2],[30916,3,65,2685,37,0],[31052,2,57,2325,47,0],[31371,3,62,2501,32,0],[32458,1,81,1710,29,0],
  [32785,0,69,1318,47,3],[34033,2,45,3025,48,2],[34171,3,64,2838,37,0],[34252,2,55,1054,39,0],[34536,2,53,2255,32,0],
  [35315,3,65,1736,29,0],[35388,2,57,2157,45,0],[37240,2,45,3270,48,2],[37335,3,62,1886,39,0],[37335,4,69,2180,31,3],
  [37413,2,62,1669,51,0],[37716,3,67,2483,33,0],[37768,0,77,1211,63,3],[39186,2,61,1479,47,0],[39515,3,61,1133,37,0],
  [40617,2,41,3054,50,2],[40672,3,60,3132,53,0],[40727,0,53,1968,32,1],[40750,0,53,1558,45,3],[40845,0,57,1417,25,1],
  [40845,3,57,2888,43,0],[40931,1,65,1818,35,0],[41144,1,72,1739,30,0],[42096,3,67,1747,41,0],[43812,3,55,3284,51,0],
  [43876,2,40,2988,49,2],[43972,3,60,3156,44,0],[44379,2,43,2317,37,0],[46561,0,74,975,49,3],[47090,2,43,3036,49,2],
  [47106,3,58,3011,49,0],[47531,3,65,2603,44,0],[47588,2,50,2366,37,0],[47751,4,72,857,38,3],[48551,4,70,865,38,3],
  [50273,3,57,3471,45,0],[50282,2,46,3258,44,2],[50572,3,65,3146,43,0],[50701,1,74,1607,32,0],[50735,4,65,1744,46,3],
  [52402,0,76,1248,54,3],[52590,1,81,1821,29,0],[53816,2,38,3209,34,2],[53999,3,57,3078,37,0],[54016,0,69,1552,53,3],
  [54269,3,64,2773,34,0],[54313,2,45,2529,26,0],[55385,0,72,1247,49,3],[56475,0,76,1212,48,3],[57182,0,50,2220,32,1],
  [57217,3,58,3623,37,0],[57297,2,38,3277,30,2],[57493,4,65,2939,23,3],[57546,3,65,2771,27,0],[57572,0,58,1598,25,1],
  [57688,0,77,2202,48,3],[57812,2,53,2575,23,0],[60806,2,38,3377,27,2],[60824,3,58,3269,34,0],[61953,3,57,2285,29,0],
  [64477,2,38,3430,29,2],[64691,3,53,3085,26,0],[64822,4,64,3672,18,3],[65008,2,45,2703,22,0],[65055,3,57,2768,23,0],
  [65884,1,76,1771,20,0],[65922,0,64,1323,36,3],[66500,0,62,2097,36,3],
];
const tau=2*Math.PI, size=2048, mask=size-1;
const sine=Float32Array.from({length:size+1},(_,i)=>Math.sin(i*tau/size));
function osc(p) {
  p*=size;
  const i=Math.floor(p), n=i&mask;
  return sine[n]+(sine[n+1]-sine[n])*(p-i);
}
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const volume=[.083,.047,.051,.041,.044];
const attack=[.009,.012,.29,.28,.14];
const release=[1.08,1.35,.54,.61,.48];
const pans=[-.09,.30,.17,.05,-.26];

function buildTone(ctx,kind,pitch) {
  const rate=Math.min(16000,ctx.sampleRate), bowed=kind>=2;
  const buf=ctx.createBuffer(1,Math.ceil(rate*5),rate), out=buf.getChannelData(0);
  const hz=440*2**((pitch-69)/12), harmonics=Math.min(24,Math.floor(rate*.44/hz));
  let rng=(369+pitch+kind*787)>>>0;
  const rand=()=>((rng=(Math.imul(rng,1664525)+1013904223)>>>0)/4294967296);
  if (bowed) {
    const pos=[.24,.205,.155][kind-2];
    const waves=[];
    for(let v=0;v<4;v++){
      const wave=new Float32Array(size+1);
      for(let k=1;k<=harmonics;k++){
        const a=(.62+.38*Math.sin(Math.PI*pos*k)**2)*Math.exp(-k/9)/k**.86
          *(.75+.30*Math.exp(-(((hz*k-540)/255)**2)));
        const p=rand();
        for(let i=0;i<size;i++) wave[i]+=a*osc(k*i/size+p);
      }
      wave[size]=wave[0];
      waves.push([wave,hz*2**(((v-1.5)*3+rand()*3.6-1.8)/1200),4+rand()*1.3,rand(),2+rand()*3,rand()]);
    }
    for(let i=0;i<out.length;i++){
      const t=i/rate, bloom=Math.min(1,t*1.8);
      let n=0;
      for(const [wave,f,speed,phase,swing,offset] of waves){
        const p=(t*f+f*.00032*bloom*osc(t*speed+phase))*size, x=Math.floor(p), j=x&mask;
        n+=(wave[j]+(wave[j+1]-wave[j])*(p-x))*(.82+.18*osc(t*swing/tau+offset));
      }
      out[i]=n;
    }
  } else {
    const width=kind===0?.00011:.000013;
    for(let v=0;v<2;v++) for(let k=1;k<=harmonics;k++){
      const f=hz*k*Math.sqrt(1+width*k*k)*2**(((v-1.5)*3+rand()*3.6-1.8)/1200);
      const decay=Math.exp(-(.47+.24*k**.84)/rate), step=f/rate;
      let amp=1.2/k**1.12*Math.exp(-k/(kind===0?8.3:6)), phase=.034*v;
      for(let i=0;i<out.length;i++){out[i]+=amp*osc(phase);phase+=step;amp*=decay;}
    }
    for(let i=0;i<Math.ceil(.011*rate);i++) out[i]+=.09*(rand()*2-1)*Math.sin(Math.PI*i/(.011*rate))*Math.exp(-160*i/rate);
  }
  const l=Math.floor(rate*(bowed?.19:.035)), r=Math.floor(rate*(bowed?.94:.81));
  let power=0;
  for(let i=l;i<r;i++) power+=out[i]*out[i];
  const rms=Math.max(.006,Math.sqrt(power/(r-l)));
  for(let i=0;i<out.length;i++) out[i]/=rms;
  return buf;
}

export function createMapMusic() {
  let ctx, gain, room, cursor=0, origin=0, running=false;
  const timbres=new Map(), voices=new Set();
  function stop(){
    if(!running) return;
    running=false;
    const now=ctx.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setTargetAtTime(.0001,now,.028);
    for(const source of voices){try{source.stop(now+.14);}catch{}}
    voices.clear();
  }
  function connect(context,bus){
    stop();
    gain?.disconnect();
    room?.disconnect();
    room=null;
    timbres.clear();
    ctx=context;
    gain=ctx.createGain();gain.connect(bus);
    // Quiet scattering and a damp tail; platforms without a convolver use the dry mix.
    if(typeof ctx.createConvolver==='function'){
      try {
        room=ctx.createConvolver();
        const rate=Math.min(16000,ctx.sampleRate), decay=ctx.createBuffer(2,Math.ceil(rate*2.45),rate);
        let r=5813;
        for(let ch=0;ch<2;ch++){
          const y=decay.getChannelData(ch);let lp=0;
          for(let i=Math.floor(rate*.032);i<y.length;i++){
            r=(Math.imul(r,1664525)+1013904223)>>>0; lp+=(r/2147483648-1-lp)*.32;
            y[i]=.012*lp*Math.exp(-3*i/rate)*Math.min(1,i/(rate*.18));
          }
          y[Math.floor(rate*(ch?.052:.038))]+=.12;
          y[Math.floor(rate*(ch?.095:.084))]+=.058;
        }
        room.normalize=false;
        room.buffer=decay;
        const wet=ctx.createGain();wet.gain.value=.24;
        gain.connect(room);room.connect(wet);wet.connect(bus);
      } catch {room?.disconnect();room=null;}
    }
  }
  function play(event,at){
    const [,kind,pitch,d,vel,style]=event, bowed=kind>=2;
    const key=kind*128+pitch;
    if(!timbres.has(key)){
      if(timbres.size>=56)timbres.delete(timbres.keys().next().value);
      timbres.set(key,buildTone(ctx,kind,pitch));
    }
    const src=ctx.createBufferSource(), env=ctx.createGain();
    src.buffer=timbres.get(key);
    const filter=ctx.createBiquadFilter(), v=vel/100;
    filter.type='lowpass';
    filter.frequency.value=[2700+2600*v,4100+3650*v,1750+3700*v,2600+3700*v,3050+3500*v][kind];
    filter.Q.value=.3;
    const len=d/1000, a=attack[kind]*(style===2?1.15:1), end=at+len+release[kind];
    const level=volume[kind]*v**1.03*(style===1?.71:1);
    env.gain.setValueAtTime(.0001,at);
    env.gain.linearRampToValueAtTime(level,at+a);
    env.gain.linearRampToValueAtTime(level*(bowed?1.035:.88),at+Math.max(a,len*.60));
    env.gain.linearRampToValueAtTime(level*.86,at+len);
    env.gain.exponentialRampToValueAtTime(.0001,end);
    src.connect(filter);filter.connect(env);
    let pan;
    if(typeof ctx.createStereoPanner==='function'){
      pan=ctx.createStereoPanner();pan.pan.value=pans[kind];env.connect(pan);pan.connect(gain);
    }else env.connect(gain);
    voices.add(src);
    src.onended=()=>{voices.delete(src);src.disconnect();filter.disconnect();env.disconnect();pan?.disconnect();};
    src.start(at);
    src.stop(end+.01);
  }
  function update(context,bus,now) {
    if(ctx!==context)connect(context,bus);
    if(!running){
      running=true;cursor=0;origin=now+.06;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(.0001,now);
      gain.gain.linearRampToValueAtTime(.96,now+.29);
    }
    // After a long background pause, skip elapsed notes rather than releasing them together.
    if(now-origin>cycle) origin+=Math.floor((now-origin)/cycle)*cycle;
    const time=()=>origin+notes[cursor][0]/1000;
    const advance=()=>{if(++cursor===notes.length){cursor=0;origin+=cycle;}};
    while(time()<now-.08) advance();
    while(time()<now+.25){play(notes[cursor],Math.max(context.currentTime+.005,time()));advance();}
  }
  return {update,stop};
}
