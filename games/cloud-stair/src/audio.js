export function createSound() {
  let ctx, bus, muted=false;
  let noise;
  let chargeOsc=null, chargeGain=null;
  function activate() {
    if(muted)return;
    try {
      const Context=window.AudioContext || window.webkitAudioContext;
      if(!Context)return;
      if(!ctx){
        ctx=new Context();
        bus=ctx.createGain();
        bus.gain.value=.70;
        bus.connect(ctx.destination);
        noise=ctx.createBuffer(1,Math.round(ctx.sampleRate*.85),ctx.sampleRate);
        const data=noise.getChannelData(0);
        for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
      }
      if(ctx.state==='suspended')ctx.resume().catch(()=>{});
    } catch { /* No audio is fine; input stays playable. */ }
  }
  function stopCharge() {
    if(!chargeOsc || !chargeGain || !ctx)return;
    try {
      const t=ctx.currentTime;
      chargeGain.gain.cancelScheduledValues(t);
      chargeGain.gain.setTargetAtTime(.0001,t,.02);
      chargeOsc.stop(t+.07);
    } catch {}
    chargeOsc=null;
    chargeGain=null;
  }
  function startCharge() {
    stopCharge();
    if(!ctx||muted||ctx.state!=='running')return;
    try {
      const t=ctx.currentTime;
      chargeOsc=ctx.createOscillator();
      chargeGain=ctx.createGain();
      chargeOsc.type='sine';
      chargeOsc.frequency.setValueAtTime(260,t);
      chargeGain.gain.setValueAtTime(.0001,t);
      chargeGain.gain.exponentialRampToValueAtTime(.034,t+.06);
      chargeOsc.connect(chargeGain).connect(bus);
      chargeOsc.start(t);
    } catch {
      chargeOsc=null;
      chargeGain=null;
    }
  }
  function updateCharge(q) {
    if(!chargeOsc||!ctx||muted||ctx.state!=='running')return;
    const hz=260+Math.min(1,Math.max(0,q))*310;
    chargeOsc.frequency.setTargetAtTime(hz,ctx.currentTime,.025);
  }
  function tone(hz,start,tail,volume,type='sine',end=hz) {
    if(!ctx||muted||ctx.state!=='running')return;
    const t=ctx.currentTime+start;
    const osc=ctx.createOscillator(),env=ctx.createGain();
    osc.type=type;
    osc.frequency.setValueAtTime(hz,t);
    if(end!==hz)osc.frequency.exponentialRampToValueAtTime(end,t+tail);
    env.gain.setValueAtTime(.0001,t);
    env.gain.exponentialRampToValueAtTime(volume,t+.012);
    env.gain.exponentialRampToValueAtTime(.0001,t+tail);
    osc.connect(env).connect(bus);
    osc.start(t);osc.stop(t+tail+.02);
  }
  function breath(frequency,tail,volume){
    if(!ctx||muted||ctx.state!=='running')return;
    const t=ctx.currentTime;
    const src=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),env=ctx.createGain();
    src.buffer=noise;
    filter.type='bandpass';filter.frequency.value=frequency;filter.Q.value=.72;
    env.gain.setValueAtTime(.0001,t);
    env.gain.exponentialRampToValueAtTime(volume,t+.024);
    env.gain.exponentialRampToValueAtTime(.0001,t+tail);
    src.connect(filter).connect(env).connect(bus);
    src.start(t);src.stop(t+tail+.02);
  }
  return {
    activate, startCharge, updateCharge, stopCharge, get muted(){return muted;},
    toggle(){
      muted=!muted;
      if(muted)stopCharge();
      if(ctx)bus.gain.setTargetAtTime(muted ? 0 : .70,ctx.currentTime,.015);
      if(!muted)activate();
    },
    leap(charge){stopCharge();breath(420+charge*620,.18,.073);},
    stay(){tone(190,0,.12,.05,'sine',145);},
    land(perfect){
      tone(128,0,.19,.099,'sine',65);
      breath(362,.11,.044);
      if(perfect){
        tone(784,0,.32,.075);tone(1174,.025,.37,.040);tone(1568,.064,.40,.019);
        tone(392,0,.30,.033,'triangle');
      }
    },
    fall(kind){
      stopCharge();
      if(kind==='short')tone(166,0,.21,.105,'triangle',80);
      breath(900,.56,.17);
      tone(254,0,.39,.054,'sine',85);
    },
    revive(){
      [392,494,587,784].forEach((f,i)=>tone(f,i*.065,.34,.055));
    },
    vista(){
      [392,523,587,784].forEach((f,i)=>tone(f,i*.098,.60,.055+i*.002));
    },
  };
}
