// 导出固定时长的竖屏重放。手势按落点顺序采样，音画共用时间轴。
var DurianVideo = (function () {
  const seconds = 8;
  const breakAt = 2.7;
  const openAt = 3.55;
  const pokeAt = 5.8;
  const hitTime = (index, count) => {
    const u = index / Math.max(1, count - 1);
    return 0.32 + (breakAt - 0.32) * (1.25 * u - 0.25 * u * u);
  };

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
    for (let i = 0; i < round.path.length - 1; i++) {
      sound.at(hitTime(i, round.path.length));
      if (i % 3 === 0) sound.playShellShatter(1);
      else sound.playTapCrack(0.94);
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
    return (ctx, fraction) => {
      if (!scene) scene = new DurianEngine.Engine(ctx.canvas, function () {}, round);
      const t = fraction * seconds;
      scene.update(t - previous);
      previous = t;
      while (scene.remaining && scene.hits < round.path.length && hitTime(scene.hits, round.path.length) <= t) {
        const [x, y] = round.path[scene.hits];
        scene.x = scene.cx + x * scene.size / 2;
        scene.y = scene.cy + y * scene.size * 0.46;
        scene.impact();
      }
      if (t >= openAt && scene.phase !== 'revealed') scene.reveal(false);
      else if (t >= breakAt && t < openAt) scene.squeeze = (t - breakAt) / (openAt - breakAt);
      if (t >= pokeAt && !poked) {
        for (const item of scene.items) item.poke = 1;
        poked = true;
      }
      scene.render();
      drawText(ctx, round, t);
    };
  }

  async function render(engine, report, check) {
    const round = engine.getStatus();
    // 旧存档中只有结果时，使用从中心向外碎裂的轨迹。
    round.path = engine.path.length ? engine.path : Array.from({ length: 20 }, () => [0, 0]);
    await loadEncoder();
    check();
    const pcm = await soundtrack(round);
    check();
    return window.encodeDurianMovie(() => makeRenderer(round), seconds, pcm, report, check);
  }
  return { render, seconds };
})();
