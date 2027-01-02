// 软芯使用单声道颗粒采样，和实时脆响共用音频总线。
function createSound(offline) {
  var ctx = offline || null;
  var cursor = 0;
  function clock(c) { return offline ? cursor : c.currentTime; }
  var noiseBuf = null;
  var enabled = true;

  function ensureContext() {
    if (!enabled) return null;
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        ctx = new AC();
      } catch (e) {
        return null;
      }
    }
    if (!offline && ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      ctx.resume().catch(function () {});
    }
    if (!noiseBuf && ctx) {
      var rate = ctx.sampleRate || 44100;
      var len = Math.floor(rate * 1.2);
      noiseBuf = ctx.createBuffer(1, len, rate);
      var data = noiseBuf.getChannelData(0);
      for (var i = 0; i < len; i++) {
        // 带一点尖锐脉冲感的高频白噪声，更像焦糖/冰糖脆壳
        var n = Math.random() * 2 - 1;
        data[i] = n * (0.75 + 0.25 * Math.abs(n));
      }
    }
    return ctx;
  }

  // 总线：短促的小空间混响加限幅，密集碎裂时不破音。
  var bus = null;
  function output(c) {
    if (bus) return bus;
    var limiter = c.createDynamicsCompressor();
    limiter.threshold.value = -9;
    limiter.knee.value = 8;
    limiter.ratio.value = 8;
    limiter.attack.value = 0.001;
    limiter.release.value = 0.08;
    limiter.connect(c.destination);
    bus = c.createGain();
    bus.connect(limiter);
    var len = Math.floor(c.sampleRate * 0.16);
    var impulse = c.createBuffer(1, len, c.sampleRate);
    var tail = impulse.getChannelData(0);
    for (var i = 0; i < len; i++) tail[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
    var room = c.createConvolver();
    room.buffer = impulse;
    var wet = c.createGain();
    wet.gain.value = 0.13;
    bus.connect(room);
    room.connect(wet);
    wet.connect(limiter);
    return bus;
  }

  var lastBuzz = 0;
  function haptic(ms) {
    if (offline) return;
    var now = Date.now();
    if (now - lastBuzz < (ms < 20 ? 90 : 60)) return;
    lastBuzz = now;
    try {
      var mt = window.xhs && window.xhs.miniTool;
      if (mt && typeof mt.vibrateShort === 'function') {
        var type = ms >= 25 ? 'heavy' : ms >= 16 ? 'medium' : 'light';
        Promise.resolve(mt.vibrateShort({ type: type })).catch(function () {});
      } else if (typeof navigator.vibrate === 'function') {
        navigator.vibrate(ms);
      }
    } catch (e) {}
  }

  function spawnNoiseSnap(c, when, dur, freq, q, gainPeak, highpassFreq) {
    var src = c.createBufferSource();
    src.buffer = noiseBuf;
    var offset = Math.random() * Math.max(0.05, noiseBuf.duration - dur - 0.05);

    var bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(freq, when);
    bp.Q.setValueAtTime(q, when);

    var hp = c.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(highpassFreq || 1400, when);

    var g = c.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(gainPeak, when + 0.0022);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);

    src.connect(bp);
    bp.connect(hp);
    hp.connect(g);
    g.connect(output(c));
    src.start(when, offset, dur + 0.01);
  }

  function spawnTone(c, when, dur, startFreq, endFreq, type, gainPeak) {
    var osc = c.createOscillator();
    osc.type = type || 'triangle';
    osc.frequency.setValueAtTime(startFreq, when);
    if (endFreq && endFreq !== startFreq) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, when + dur);
    }
    var g = c.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(gainPeak, when + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);

    osc.connect(g);
    g.connect(output(c));
    osc.start(when);
    osc.stop(when + dur + 0.015);
  }

  // 破壳：主裂一声，随后一串越来越细的碎粒，底下垫一记软芯受压的闷响。
  function playCrunch(strength) {
    var c = ensureContext();
    var p = Math.max(0.2, Math.min(1, strength || 0.6));
    haptic(p > 0.75 ? 26 : p > 0.45 ? 17 : 10);
    if (!c || !noiseBuf) return;
    var now = clock(c);
    spawnNoiseSnap(c, now, 0.03 + p * 0.014, 2300 + Math.random() * 900, 1.1, 0.95 * p, 900);
    spawnNoiseSnap(c, now, 0.012, 7200 + Math.random() * 1800, 0.9, 0.62 * p, 4200);
    var grains = Math.round(5 + p * 9);
    var at = 0.006;
    for (var i = 0; i < grains; i++) {
      at += 0.0035 + Math.random() * Math.random() * 0.02;
      var fade = 1 - i / (grains + 2);
      spawnNoiseSnap(c, now + at, 0.005 + Math.random() * 0.012, 2600 + Math.random() * 5600, 2 + Math.random() * 4,
        (0.22 + Math.random() * 0.42) * p * fade, 1500);
    }
    spawnTone(c, now, 0.03, 1250 + Math.random() * 500, 620, 'triangle', 0.13 * p);
    spawnTone(c, now + 0.006, 0.085, 165 + Math.random() * 30, 68, 'sine', 0.42 * p);
    spawnSoft(c, now + 0.012, 0.11, 420, 0.3 * p);
  }

  function spawnSoft(c, when, dur, cutoff, peak) {
    var src = c.createBufferSource();
    src.buffer = noiseBuf;
    var low = c.createBiquadFilter();
    low.type = 'lowpass';
    low.Q.value = 1.4;
    low.frequency.setValueAtTime(cutoff, when);
    low.frequency.exponentialRampToValueAtTime(cutoff * 0.45, when + dur);
    var g = c.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(peak, when + dur * 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    src.connect(low);
    low.connect(g);
    g.connect(output(c));
    src.start(when, Math.random() * 0.8, dur + 0.02);
  }

  // 揉到已经碎过的地方：软闷的陷入声，夹几粒碎壳摩擦。
  let core, lastPress=-1, grains=[];
  function stopDough(){
    if(!ctx||offline)return;
    const t=ctx.currentTime;
    for(const {gain,end} of grains)if(end>t){
      gain.cancelScheduledValues(t);
      gain.setTargetAtTime(.0001,t,.009);
    }
    grains=[];
    lastPress=-1;
  }
  // 揉捏胶泥和面团的实录，每片 200 ms。对数压缩的单声道采样在首次触发时解码。
  let knead,clayAt=-1,lastClip=-1;
  function playClay(force){
    const c=ensureContext();
    if(!c)return;
    const now=clock(c),p=Math.min(1,Math.max(.18,force));
    if(now-clayAt<.205-.065*p)return;
    if(!knead){
      const bytes=atob('KNEAD_BANK');
      const table=Float32Array.from({length:256},(_,i)=>
        Math.sign(i-128)*(256**(Math.abs(i-128)/127)-1)/255);
      knead=c.createBuffer(1,bytes.length,24000);
      const data=knead.getChannelData(0);
      for(let i=0;i<data.length;i++)data[i]=table[bytes.charCodeAt(i)];
    }
    const count=knead.length/4800;
    const clip=(lastClip+1+Math.floor(Math.random()*(count-1)))%count;
    const src=c.createBufferSource(),env=c.createGain();
    src.buffer=knead;
    src.playbackRate.value= .9+.13*p+Math.random()*.11;
    env.gain.value=.29+.56*p;
    src.connect(env);env.connect(output(c));
    src.start(now,clip*.2,.2);
    if(!offline){
      grains=grains.filter(g=>g.end>now);
      grains.push({gain:env.gain,end:now+.28});
      if(now-clayAt>.28)haptic(8);
    }
    lastClip=clip;
    clayAt=now;
  }
  function playDough(strength=.6){
    const c=ensureContext();
    if(!c)return;
    const now=clock(c);
    if(now-lastPress<.076)return;
    if(!core){
      const bytes=atob('PRESS_PCM');
      core=c.createBuffer(1,bytes.length/2,16000);
      const samples=core.getChannelData(0);
      for(let i=0;i<samples.length;i++){
        const n=bytes.charCodeAt(2*i)+256*bytes.charCodeAt(2*i+1);
        samples[i]=(n>=32768?n-65536:n)/32768;
      }
    }
    const p=Math.min(1,strength);
    const src=c.createBufferSource(),env=c.createGain(),gain=env.gain;
    src.buffer=core;
    src.playbackRate.value=.83+.18*p+Math.random()*.14;
    gain.setValueAtTime(.0001,now);
    gain.linearRampToValueAtTime(.6+.52*p,now+.012);
    gain.setTargetAtTime(.0001,now+.07,.038);
    src.connect(env);env.connect(output(c));
    src.start(now,Math.random()*(core.duration-.32),.26);
    if(now-lastPress>.24){
      haptic(9);
      spawnTone(c,now,.09,170,86,'sine',.14);
    }
    lastPress=now;
    if(!offline)grains=grains.filter(g=>g.end>now).concat({gain,end:now+.33});
  }
  function playSqueezeCreak(progress){playDough(.44+progress*.48);}

  function playAllCracked() {
    var c = ensureContext();
    haptic(18);
    if (!c || !noiseBuf) return;
    var now = clock(c);
    for (var i = 0; i < 8; i++) {
      var d = i * 0.018 + Math.random() * 0.01;
      spawnNoiseSnap(c, now + d, 0.025 + Math.random() * 0.02, 2400 + Math.random() * 6000, 1.8, 0.36 - i * 0.03, 1500);
    }
    spawnTone(c, now + 0.12, 0.18, 660, 880, 'triangle', 0.12);
    spawnTone(c, now + 0.17, 0.22, 990, 1320, 'sine', 0.1);
  }

  // 软糯 Q 弹「噗叽 / 啵」音效（挤爆弹出 & 戳果肉）
  function playSquishPop(pitchShift) {
    var c = ensureContext();
    haptic(12);
    if (!c) return;
    var now = clock(c);
    var base = pitchShift || 1;
    spawnSoft(c,now,.055,1250,.45);
    spawnTone(c, now, 0.11, 220 * base, 520 * base, 'sine', 0.26);
    spawnTone(c, now + 0.03, 0.07, 460 * base, 280 * base, 'triangle', 0.12);
  }

  // 小猫彩蛋「喵~」
  function playMeow() {
    var c = ensureContext();
    haptic(12);
    if (!c) return;
    var now = clock(c);
    var osc = c.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(580, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.11);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.32);
    var g = c.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.22, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
    osc.connect(g);
    g.connect(output(c));
    osc.start(now);
    osc.stop(now + 0.36);
  }

  // 金砖彩蛋「叮当！」
  function playGoldClink() {
    var c = ensureContext();
    haptic(14);
    if (!c) return;
    var now = clock(c);
    spawnTone(c, now, 0.26, 1568, 1560, 'sine', 0.18);
    spawnTone(c, now + 0.06, 0.34, 2093, 2085, 'sine', 0.16);
  }

  // 空壳空气包漏气「噗嗤——」
  function playBreakthrough(){
    const c=ensureContext();
    haptic(15);
    if(!c||!noiseBuf)return;
    const t=clock(c);
    spawnSoft(c,t,.12,790,.63);
    spawnTone(c,t,.085,304,78,'sine',.43);
    spawnNoiseSnap(c,t,.037,1850,1.2,.27,680);
  }
  function playAirPuff() {
    var c = ensureContext();
    haptic(16);
    if (!c || !noiseBuf) return;
    var now = clock(c);
    spawnNoiseSnap(c, now, 0.24, 1600, 0.9, 0.34, 600);
    spawnTone(c, now + 0.06, 0.36, 360, 130, 'triangle', 0.14);
  }

  // 挤爆揭晓总音效
  // 短促金属撞击，随金币入账从单枚到密集散落。实时和导出共用。
  function playPayout(tier){
    if(!tier)return;
    const c=ensureContext();
    if(!c)return;
    const start=clock(c);
    const count=[0,1,4,6,9,14][tier];
    if(tier>=4)haptic(tier===5?32:18);
    for(let i=0;i<count;i++){
      const at=start+.11+i*.052+(i%3)*.014,peak=.104/(1+i*.085);
      const freq=2120+(i*739%950);
      spawnNoiseSnap(c,at,.029,4100,1.4,peak*1.3,1700);
      spawnTone(c,at,.115,freq,freq*.976,'sine',peak);
      spawnTone(c,at+.003,.066,freq*1.53,freq*1.51,'sine',peak*.55);
    }
  }

  function playReveal(outcome) {
    var c = ensureContext();
    haptic(outcome.tier === 'revenge' ? 20 : 30);
    if (!c) return;
    var now = clock(c);
    if (outcome.id === 'revenge_empty') {
      playAirPuff();
      return;
    }
    if(outcome.egg==='mini'){
      playSquishPop(1.22);
      spawnNoiseSnap(c,now+.23,.12,5200,1.6,.09,2800);
      spawnTone(c,now+.43,.48,1570,1660,'sine',.11);
      spawnTone(c,now+.10,.25,790,820,'sine',.21);
      spawnTone(c,now+.19,.34,1210,1250,'sine',.16);
      return;
    }
    if (outcome.egg === 'cat') {
      playSquishPop(1.1);
      if (offline) { cursor += 0.12; playMeow(); }
      else window.setTimeout(playMeow, 120);
      return;
    }
    if (outcome.egg === 'gold') {
      playSquishPop(1.15);
      if (offline) { cursor += 0.09; playGoldClink(); }
      else window.setTimeout(playGoldClink, 90);
      return;
    }
    var count = offline ? (outcome.pods || 1) : 1;
    for (var p = 0; p < count; p++) {
      var d = p * 0.26;
      spawnTone(c, now + d, 0.08, 240 + p * 45, 520 + p * 65, 'sine', 0.22);
    }
    if (outcome.tier === 'legend' || outcome.tier === 'ssr' || outcome.tier === 'sr' || outcome.tier === 'egg') {
      var notes = [523, 659, 784, 1046];
      for (var i = 0; i < notes.length; i++) {
        spawnTone(c, now + 0.14 + i * 0.06, 0.3, notes[i], notes[i] * 1.005, 'triangle', 0.12);
      }
    } else if (outcome.tier === 'revenge') {
      spawnTone(c, now + 0.14, 0.22, 410, 270, 'triangle', 0.15);
      spawnTone(c, now + 0.32, 0.36, 260, 138, 'sawtooth', 0.08);
    }
  }

  function setEnabled(v) {
    enabled = !!v;
    if(!enabled)stopDough();
    if (enabled) ensureContext();
  }

  function isEnabled() {
    return enabled;
  }

  return {
    at: function (seconds) { cursor = seconds; },
    unlock: ensureContext,
    setEnabled: setEnabled,
    isEnabled: isEnabled,
    playCrunch: playCrunch,
    playDough,playClay,stopDough,
    playSqueezeCreak: playSqueezeCreak,
    playAllCracked: playAllCracked,
    playSquishPop: playSquishPop,
    playMeow: playMeow,
    playGoldClink: playGoldClink,
    playBreakthrough,
    playAirPuff: playAirPuff,
    playPayout,
    playReveal: playReveal
  };
}
var Sound = createSound();
