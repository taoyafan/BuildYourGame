// Web Audio 实时合成「脆皮 ASMR」音效引擎（零外部音频依赖，低延迟）
var Sound = (function () {
  var ctx = null;
  var noiseBuf = null;
  var enabled = true;
  var lastCreakAt = 0;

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
    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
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

  function haptic(ms) {
    try {
      if (navigator && typeof navigator.vibrate === 'function') {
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
    g.connect(c.destination);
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
    g.connect(c.destination);
    osc.start(when);
    osc.stop(when + dur + 0.015);
  }

  // 轻敲裂纹声：清脆的“咔—哒”
  function playTapCrack(intensity) {
    var c = ensureContext();
    var p = intensity || 1;
    haptic(10);
    if (!c || !noiseBuf) return;
    var now = c.currentTime;
    var baseFreq = 3200 + Math.random() * 1400;
    // 主脆响
    spawnNoiseSnap(c, now, 0.022, baseFreq, 2.2, 0.55 * p, 1800);
    spawnNoiseSnap(c, now + 0.001, 0.016, 6800 + Math.random() * 2000, 1.5, 0.38 * p, 3500);
    // 裂纹向外蔓延的 1~2 下极微弱二次“哒”
    spawnNoiseSnap(c, now + 0.014 + Math.random() * 0.01, 0.015, 4800 + Math.random() * 1800, 2.8, 0.24 * p, 2400);
    if (Math.random() > 0.35) {
      spawnNoiseSnap(c, now + 0.028 + Math.random() * 0.015, 0.012, 6200 + Math.random() * 1500, 3.0, 0.16 * p, 3000);
    }
    // 壳内低频实体轻敲感
    spawnTone(c, now, 0.038, 280 + Math.random() * 60, 130, 'sine', 0.16 * p);
  }

  // 整片脆壳崩飞碎裂声：“咔嚓—啪啦！”
  function playShellShatter(intensity) {
    var c = ensureContext();
    var p = intensity || 1;
    haptic(16);
    if (!c || !noiseBuf) return;
    var now = c.currentTime;
    var layers = 4 + Math.floor(Math.random() * 3);
    for (var i = 0; i < layers; i++) {
      var delay = i * (0.007 + Math.random() * 0.008);
      var f = 2000 + Math.random() * 6200;
      var dur = 0.018 + Math.random() * 0.026;
      var amp = (0.48 - i * 0.06) * p;
      spawnNoiseSnap(c, now + delay, dur, f, 1.7 + Math.random() * 1.4, Math.max(0.12, amp), 1400);
    }
    // 糖壳晶莹微叮声
    spawnTone(c, now + 0.004, 0.045, 2900 + Math.random() * 900, 1900, 'triangle', 0.08 * p);
    spawnTone(c, now, 0.05, 220 + Math.random() * 45, 95, 'sine', 0.2 * p);
  }

  // 按住揉捏连续吱嘎脆响（节流，不吵耳）
  function playSqueezeCreak() {
    var ts = Date.now();
    if (ts - lastCreakAt < 58) return;
    lastCreakAt = ts;
    var c = ensureContext();
    if (!c || !noiseBuf) return;
    var now = c.currentTime;
    spawnNoiseSnap(c, now, 0.014, 4200 + Math.random() * 2600, 3.2, 0.22, 2400);
    spawnNoiseSnap(c, now + 0.011, 0.012, 6400 + Math.random() * 2000, 2.5, 0.16, 3600);
  }

  // 全壳酥碎收官：“咔啦啦啦——”
  function playAllCracked() {
    var c = ensureContext();
    haptic(28);
    if (!c || !noiseBuf) return;
    var now = c.currentTime;
    for (var i = 0; i < 8; i++) {
      var d = i * 0.018 + Math.random() * 0.01;
      spawnNoiseSnap(c, now + d, 0.025 + Math.random() * 0.02, 2400 + Math.random() * 6000, 1.8, 0.36 - i * 0.03, 1500);
    }
    spawnTone(c, now + 0.12, 0.18, 660, 880, 'triangle', 0.12);
    spawnTone(c, now + 0.17, 0.22, 990, 1320, 'sine', 0.1);
  }

  // 掰开中缝时的撕裂声
  function playSplitTick(progress) {
    var c = ensureContext();
    if (!c || !noiseBuf) return;
    var now = c.currentTime;
    var f = 1400 + progress * 1600;
    spawnNoiseSnap(c, now, 0.035, f, 1.4, 0.2, 700);
    spawnTone(c, now, 0.03, 180 + progress * 90, 140, 'triangle', 0.08);
  }

  // 揭晓结果音效
  function playReveal(tier) {
    var c = ensureContext();
    haptic(tier === 'revenge' ? 20 : 30);
    if (!c) return;
    var now = c.currentTime;
    // 先来一声饱满的“啵！”
    spawnTone(c, now, 0.09, 260, 560, 'sine', 0.22);
    if (tier === 'legend' || tier === 'ssr' || tier === 'sr') {
      var notes = tier === 'legend' ? [523, 659, 784, 1046, 1318] : [523, 659, 784, 1046];
      for (var i = 0; i < notes.length; i++) {
        spawnTone(c, now + 0.06 + i * 0.065, 0.34, notes[i], notes[i] * 1.005, 'triangle', 0.14);
      }
    } else if (tier === 'revenge') {
      // 搞笑报仇榴莲：下行滑稽音
      spawnTone(c, now + 0.08, 0.22, 420, 290, 'triangle', 0.16);
      spawnTone(c, now + 0.28, 0.38, 280, 145, 'sawtooth', 0.09);
    } else {
      spawnTone(c, now + 0.07, 0.22, 440, 440, 'triangle', 0.13);
      spawnTone(c, now + 0.16, 0.26, 554, 554, 'triangle', 0.12);
    }
  }

  function setEnabled(v) {
    enabled = !!v;
    if (enabled) ensureContext();
  }

  function isEnabled() {
    return enabled;
  }

  return {
    unlock: ensureContext,
    setEnabled: setEnabled,
    isEnabled: isEnabled,
    playTapCrack: playTapCrack,
    playShellShatter: playShellShatter,
    playSqueezeCreak: playSqueezeCreak,
    playAllCracked: playAllCracked,
    playSplitTick: playSplitTick,
    playReveal: playReveal
  };
})();
