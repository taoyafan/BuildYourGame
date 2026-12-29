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

  // 挑榴莲试敲声：hollow=空响咚咚(熟透)，dull=实闷笃笃(厚壳)，weird=微带叮铃(容易出脑洞)
  function playKnock(kind) {
    var c = ensureContext();
    haptic(8);
    if (!c) return;
    var now = c.currentTime;
    if (kind === 'hollow') {
      spawnTone(c, now, 0.14, 235, 145, 'sine', 0.34);
      spawnTone(c, now + 0.09, 0.12, 225, 140, 'sine', 0.24);
      if (noiseBuf) spawnNoiseSnap(c, now, 0.015, 2200, 2.0, 0.18, 900);
    } else if (kind === 'weird') {
      spawnTone(c, now, 0.12, 320, 240, 'triangle', 0.26);
      spawnTone(c, now + 0.04, 0.18, 1280, 1560, 'sine', 0.12);
    } else {
      spawnTone(c, now, 0.07, 130, 78, 'triangle', 0.3);
      spawnTone(c, now + 0.08, 0.06, 125, 74, 'triangle', 0.22);
    }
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

  // 按住揉捏脆皮或蓄力挤压时的咯吱声
  function playSqueezeCreak(progress) {
    var ts = Date.now();
    if (ts - lastCreakAt < 65) return;
    lastCreakAt = ts;
    var c = ensureContext();
    if (!c || !noiseBuf) return;
    var now = c.currentTime;
    var p = progress || 0.3;
    spawnNoiseSnap(c, now, 0.018, 2800 + p * 2800 + Math.random() * 1200, 2.8, 0.22, 1600);
    spawnTone(c, now, 0.03, 170 + p * 120, 130 + p * 80, 'triangle', 0.08);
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

  // 软糯 Q 弹「噗叽 / 啵」音效（挤爆弹出 & 戳果肉）
  function playSquishPop(pitchShift) {
    var c = ensureContext();
    haptic(12);
    if (!c) return;
    var now = c.currentTime;
    var base = pitchShift || 1;
    spawnTone(c, now, 0.085, 220 * base, 520 * base, 'sine', 0.26);
    spawnTone(c, now + 0.03, 0.07, 460 * base, 280 * base, 'triangle', 0.12);
  }

  // 小猫彩蛋「喵~」
  function playMeow() {
    var c = ensureContext();
    haptic(12);
    if (!c) return;
    var now = c.currentTime;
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
    g.connect(c.destination);
    osc.start(now);
    osc.stop(now + 0.36);
  }

  // 金砖彩蛋「叮当！」
  function playGoldClink() {
    var c = ensureContext();
    haptic(14);
    if (!c) return;
    var now = c.currentTime;
    spawnTone(c, now, 0.26, 1568, 1560, 'sine', 0.18);
    spawnTone(c, now + 0.06, 0.34, 2093, 2085, 'sine', 0.16);
  }

  // 空壳空气包漏气「噗嗤——」
  function playAirPuff() {
    var c = ensureContext();
    haptic(16);
    if (!c || !noiseBuf) return;
    var now = c.currentTime;
    spawnNoiseSnap(c, now, 0.24, 1600, 0.9, 0.34, 600);
    spawnTone(c, now + 0.06, 0.36, 360, 130, 'triangle', 0.14);
  }

  // 挤爆揭晓总音效
  function playReveal(outcome) {
    var c = ensureContext();
    haptic(outcome.tier === 'revenge' ? 20 : 30);
    if (!c) return;
    var now = c.currentTime;
    if (outcome.id === 'revenge_empty') {
      playAirPuff();
      return;
    }
    if (outcome.egg === 'cat') {
      playSquishPop(1.1);
      window.setTimeout(playMeow, 120);
      return;
    }
    if (outcome.egg === 'gold') {
      playSquishPop(1.15);
      window.setTimeout(playGoldClink, 90);
      return;
    }
    var count = Math.max(1, Math.min(5, outcome.pods || 1));
    for (var p = 0; p < count; p++) {
      var d = p * 0.065;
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
    if (enabled) ensureContext();
  }

  function isEnabled() {
    return enabled;
  }

  return {
    unlock: ensureContext,
    setEnabled: setEnabled,
    isEnabled: isEnabled,
    playKnock: playKnock,
    playTapCrack: playTapCrack,
    playShellShatter: playShellShatter,
    playSqueezeCreak: playSqueezeCreak,
    playAllCracked: playAllCracked,
    playSquishPop: playSquishPop,
    playMeow: playMeow,
    playGoldClink: playGoldClink,
    playAirPuff: playAirPuff,
    playReveal: playReveal
  };
})();
