// 导出竖屏重放。按录制的手势轨迹重跑同一套形变，音画共用时间轴。
var DurianVideo = (function () {
  const startAt = 0.35;
  let seconds = 11, breakAt, openAt, pokeAt, speed;

  // 旧存档没有轨迹时，用一组从中心向外的落点。
  function sampleTouches() {
    const path = [];
    [[0, 0.05], [-0.42, 0.2], [0.42, 0.12], [0.05, -0.5], [-0.5, -0.36], [0.52, -0.38], [0.02, 0.62], [-0.72, 0.05], [0.74, 0.05]].forEach(([x, y], i) => {
      const t = i * 0.55;
      path.push([x, y, t, 0], [0.75, 0, t + 0.02, 3], [0.45, 0, t + 0.3, 3], [0, 0, t + 0.45, 2]);
    });
    return path;
  }

  function plan(round) {
    const length = round.path[round.path.length - 1][2] + 0.15;
    speed = Math.max(1, length / 4.8);
    breakAt = startAt + length / speed + 0.3;
    openAt = breakAt + 1.25;
    pokeAt = openAt + 2.1;
    seconds = Math.round((openAt + 4) * 10) / 10;
  }

  function loadEncoder() {
    if (window.encodeDurianMovie) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = './encoder.js';
      script.onload = () => window.encodeDurianMovie ? resolve() : reject(Error('编码器初始化失败'));
      script.onerror = reject;
      document.head.appendChild(script);
    });
  }

  async function soundtrack(round) {
    if (!Sound.isEnabled()) return null;
    const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!Offline) throw Error('此设备无法混音，请关闭声音后重试');
    const offline = new Offline(1, 44100 * seconds, 44100);
    const sound = createSound(offline);
    for (const [level, , t, code] of round.path) {
      if (code % 4 !== 3) continue;
      sound.at(startAt + t / speed);
      if (level > 0) sound.playCrunch(level);
      else sound.playDough(-level);
    }
    sound.at(breakAt);
    sound.playAllCracked();
    for (let t = breakAt + 0.12; t < openAt; t += 0.085) {
      sound.at(t);
      sound.playSqueezeCreak((t - breakAt) / (openAt - breakAt));
    }
    sound.at(openAt);
    sound.playReveal(round.outcome);
    sound.at(pokeAt);
    if (round.outcome.egg === 'cat') sound.playMeow();
    else if (round.outcome.egg === 'gold') sound.playGoldClink();
    else if (round.outcome.pods === 0) sound.playAirPuff();
    else sound.playSquishPop(1.1);
    const result = await offline.startRendering();
    const pcm = result.getChannelData(0);
    let peak = 0;
    for (const sample of pcm) peak = Math.max(peak, Math.abs(sample));
    const gain = Math.min(1.8, 0.8 / Math.max(0.01, peak));
    for (let i = 0; i < pcm.length; i++) pcm[i] *= gain;
    return pcm;
  }

  function drawText(ctx, round, t) {
    const opened = t >= openAt;
    const title = opened ? round.outcome.title : '脆皮捏捏开榴莲';
    const line = opened ? round.outcome.desc : round.flavor.name;
    ctx.save();
    ctx.scale(ctx.canvas.width / 360, ctx.canvas.height / 640);
    ctx.translate(180, 98);
    const bounce = opened ? Math.sin(Math.min(1, (t - openAt) / 0.35) * Math.PI) : 0;
    ctx.scale(1 + bounce * 0.12, 1 + bounce * 0.12);
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    ctx.font = '900 ' + (opened ? 34 : 38) + 'px sans-serif';
    ctx.strokeStyle = '#603116';
    ctx.lineWidth = 8;
    ctx.strokeText(title, 0, 0);
    ctx.fillStyle = '#ffed79';
    ctx.fillText(title, 0, 0);
    ctx.fillStyle = '#134e3e';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText(line, 0, 32, 310);
    ctx.restore();
    ctx.save();
    ctx.scale(ctx.canvas.width / 360, ctx.canvas.height / 640);
    ctx.textAlign = 'center';
    ctx.font = '900 22px sans-serif';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#fffbe3';
    ctx.lineWidth = 6;
    ctx.fillStyle = '#633314';
    const out = round.outcome;
    const n = Math.floor((t - openAt) / 0.26) + 1;
    const subtotal = out.lots.slice(0, n).reduce((sum, lot) => sum + lot.value, 0);
    let caption = out.cost ? '买入 ' + out.cost + ' 币，能回本吗？' : '免费榴莲能值多少币？';
    if (t >= breakAt) caption = '再用力一挤！';
    if (opened) caption = '估价 ' + subtotal + ' 币';
    if (t >= openAt + 1.55) caption = '估值 ' + out.value + ' · ' + DurianEngine.profit(out);
    ctx.strokeText(caption, 180, 543);
    ctx.fillText(caption, 180, 543);
    ctx.restore();
  }

  function makeRenderer(round) {
    let scene, previous = 0, poked = false;
    const cues = [];
    function follow(ctx, dt) {
      const live = new Set();
      for (const [slot, c] of scene.sim.contacts) {
        if (c.released) continue;
        let cue = cues.find(q => q.slot === slot);
        if (!cue) {
          cue = cues.find(q => q.alpha < 0.05) || cues[cues.push({ alpha: 0 }) - 1];
          cue.slot = slot;
        }
        live.add(cue);
        cue.x = scene.cx + c.p[0] * scene.radius;
        cue.y = scene.by - c.p[1] * scene.radius;
        cue.press = Math.min(1, c.f / 0.3);
        cue.side = c.p[0] < 0 ? 'left' : 'right';
      }
      for (const cue of cues) {
        const on = live.has(cue);
        cue.alpha += ((on ? 1 : 0) - cue.alpha) * Math.min(1, dt * (on ? 30 : 12));
        if (!on) cue.press *= 0.7;
        DurianEngine.drawFinger(ctx, cue.x, cue.y, cue.side, cue.press, scene.size, cue.alpha);
      }
    }
    return (ctx, fraction) => {
      if (!scene) scene = new DurianEngine.Engine(ctx.canvas, function () {}, round);
      const t = fraction * seconds;
      const dt = t - previous;
      previous = t;
      if (t >= breakAt && scene.phase === 'crack') scene.shellBroken();
      if (t >= openAt && scene.phase === 'squeeze') scene.reveal(false);
      if (scene.phase === 'squeeze') {
        const k = Math.max(0, Math.min(1, (t - breakAt) / (openAt - breakAt)));
        if (!scene.sim.contacts.has(8)) {
          scene.sim.releaseAll();
          scene.sim.axis = [1, 0];
          scene.sim.press(8, [-0.8, -0.04, 0.6]);
          scene.sim.press(9, [0.8, 0.04, 0.6]);
        }
        scene.sim.pinchGoal = 0.3 + 0.6 * k;
        scene.squeeze = k;
      }
      if (t >= pokeAt && !poked) {
        for (const item of scene.items) item.poke = 1;
        poked = true;
      }
      // 按压段按录制时长压缩播放，手感与玩家实际操作同源。
      if (t >= startAt) scene.update(dt * (scene.phase === 'crack' ? speed : 1));
      scene.render();
      if (scene.phase !== 'revealed') follow(ctx, dt);
      else if (t >= pokeAt - 0.22 && t <= pokeAt + 0.48 && scene.items.length) {
        const it = scene.items[0];
        const u = (t - (pokeAt - 0.22)) / 0.7;
        const env = Math.sin(Math.min(1, Math.max(0, u)) * Math.PI);
        const press = Math.max(0, 1 - Math.abs(t - pokeAt) / 0.14);
        DurianEngine.drawFinger(ctx, scene.cx + it.x * scene.size + (1 - env) * scene.size * 0.22,
          scene.cy + it.y * scene.size + (1 - env) * scene.size * 0.18, 'right', press, scene.size, env);
      }
      drawText(ctx, round, t);
    };
  }

  async function render(engine, report, check) {
    const round = engine.getStatus();
    round.path = engine.path.length > 3 ? engine.path : sampleTouches();
    plan(round);
    await loadEncoder();
    check();
    const pcm = await soundtrack(round);
    check();
    return window.encodeDurianMovie(() => makeRenderer(round), seconds, pcm, report, check);
  }
  return { render, get seconds() { return seconds; } };
})();
