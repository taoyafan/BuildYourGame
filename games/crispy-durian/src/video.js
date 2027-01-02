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
    const duration=round.grips?.[round.grips.length-1]?.[0]||0;
    round.gripSpeed=Math.max(1,duration/6);
    openAt=breakAt+(duration?duration/round.gripSpeed+.12:1.05+.43*((round.outcome.pods||1)-1));
    pokeAt = openAt + 2.1;
    seconds = Math.round((openAt + 4) * 10) / 10;
  }

  let loading, cached;
  function loadEncoder() {
    if (window.encodeDurianMovie) return Promise.resolve();
    if (loading) return loading;
    return loading = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = './encoder.js';
      script.onload = () => window.encodeDurianMovie ? resolve() : reject(Error('编码器初始化失败'));
      script.onerror = reject;
      document.head.appendChild(script);
    }).catch(err=>{loading=null;throw err;});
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
      if(level===-2)sound.playBreakthrough();
      else if (level > 0) sound.playCrunch(level);
      else if(round.outcome.peel)sound.playDough(-level);
      else sound.playClay(-level);
    }
    sound.at(breakAt);
    if(round.outcome.peel)sound.playAllCracked();
    if(round.grips.length){
      for(const f of round.grips){
        if(f.length<=3)continue;
        sound.at(breakAt+f[0]/round.gripSpeed);
        if(round.outcome.peel)sound.playSqueezeCreak(f[2]);
        else sound.playClay(.38+.42*f[2]);
      }
    }else for(let t=breakAt+.12;t<openAt;t+=.085){
      sound.at(t);
      if(round.outcome.peel)sound.playSqueezeCreak((t-breakAt)/(openAt-breakAt));
      else sound.playClay(.52);
    }
    const count=round.outcome.pods || 1;
    round.outcome.lots.forEach((lot,i)=>{
      const pop=round.grips.find(f=>f[1]===i&&f[2]===1);
      sound.at(pop?breakAt+pop[0]/round.gripSpeed:breakAt+(openAt-breakAt)*(i+1)/count);
      if(lot.grade>=2) sound.playGoldClink();
      else if(i<count-1) sound.playSquishPop(1);
    });
    sound.at(openAt);
    sound.playReveal(round.outcome);
    sound.at(openAt+.48+(round.outcome.top>=2 ? .32*(1/.62-1):0));
    sound.playPayout(DurianEngine.payoutTier(round.outcome));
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
    ctx.strokeText(title, 0, 0, 320);
    ctx.fillStyle = '#ffed79';
    ctx.fillText(title, 0, 0, 320);
    ctx.fillStyle = '#134e3e';
    ctx.font = 'bold 15px sans-serif';
    if(!opened)ctx.fillText(round.flavor.name, 0, 32, 310);
    else if(round.outcome.exclusive){
      const line=round.outcome.firstCharm?'套娃限定 · 首次发现':'套娃限定 · 抽中概率 '+round.outcome.chance+'%';
      ctx.strokeStyle='#fff5db';ctx.lineWidth=4;ctx.strokeText(line,0,30,310);ctx.fillText(line,0,30,310);
    }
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
    let caption = out.cost ? '买入 ' + out.cost + ' 币，能回本吗？' : '免费榴莲能值多少币？';
    if (t >= breakAt) caption = '再用力一挤！';
    if(opened)caption=(out.cost?'买入 '+out.cost.toLocaleString('en-US'):'免费领果')+
      (out.doubled?'  ·  翻倍后 ':'  ·  卖出 ')+out.value.toLocaleString('en-US')+' 币';
    ctx.strokeText(caption, 180, 543,330);
    ctx.fillText(caption, 180, 543,330);
    ctx.restore();
  }

  // 只保留最高分的实际回放帧。特殊果优先抓取对应房即将挤出的时刻。
  function makeRenderer(round, pick) {
    const out=round.outcome;
    const rare=out.egg?0:out.lots.findIndex(l=>l.grade===3);
    let bestScore=-1;
    function remember(ctx){
      if(!pick || !tip || alpha<.6)return;
      let score;
      if(scene.phase==='crack'){
        const ratio=scene.sim.fraction();
        if(!ratio)return;
        const centered=Math.abs(tip.x/ctx.canvas.width-.5)<.34;
        score=1-Math.abs(ratio-.34)+(thumb ? .38 : 0)+(centered ? .14 : 0);
      }else{
        const special=rare>=0 && scene.podsOut.length===rare;
        score=(special?3:.68)-Math.abs(scene.squeeze-.82);
      }
      if(score<bestScore+.025)return;
      bestScore=score;
      const best=pick.frame;
      pick.pose={tip,thumb,size:scene.size,cx:scene.cx,cy:scene.by};
      if(best.width!==ctx.canvas.width || best.height!==ctx.canvas.height){
        best.width=ctx.canvas.width;best.height=ctx.canvas.height;
      }
      best.getContext('2d').drawImage(ctx.canvas,0,0);
    }
    let scene, previous = 0, poked = false, cursor=0;
    function playGrip(t){
      const sim=scene.sim;
      if(!cursor)sim.contacts.clear();
      while(cursor<round.grips.length && round.grips[cursor][0]<=(t-breakAt)*round.gripSpeed){
        const f=round.grips[cursor++];
        scene.squeeze=f[2];
        while(scene.podsOut.length<f[1])scene.podsOut.push({at:scene.time,x:[-.34,.34,-.115,.115][scene.podsOut.length]});
        const active=new Set();
        for(let j=3;j<f.length;j+=4){
          const key=f[j],p=f.slice(j+1,j+4);
          active.add(key);
          if(sim.contacts.has(key))sim.move(key,p);else sim.press(key,p);
        }
        for(const key of sim.contacts.keys())if(!active.has(key))sim.contacts.delete(key);
      }
    }
    let tip,thumb,alpha=0;
    function follow(ctx,dt){
      const live=[];
      for(const c of scene.sim.contacts.values()){
        if(!c.released)live.push({x:scene.cx+c.p[0]*scene.radius,
          y:scene.by+(scene.sim.squash-c.p[1])*scene.radius,press:Math.min(1,c.f/.3)});
      }
      live.sort((a,b)=>b.x-a.x);
      if(live.length) [tip,thumb]=live;
      alpha=Math.max(0,Math.min(1,alpha+(live.length?9:-6)*dt));
      if(pick)remember(ctx);
      if(tip) ReplayHand(ctx,scene.size,tip,thumb,alpha);
    }
    return (ctx, fraction) => {
      if (!scene) scene = new DurianEngine.Engine(ctx.canvas, function () {}, round);
      else if(scene.w!==ctx.canvas.width)scene.resize();
      const t = fraction * seconds;
      const dt = t - previous;
      previous = t;
      if (t >= breakAt && scene.phase === 'crack') scene.shellBroken();
      if (t >= openAt && scene.phase === 'squeeze') scene.reveal(false);
      if(scene.phase==='squeeze' && round.grips.length)playGrip(t);
      else if (scene.phase === 'squeeze') {
        const k = Math.max(0, Math.min(1, (t - breakAt) / (openAt - breakAt)));
        const n=round.outcome.pods||1;
        const index=Math.min(n-1,Math.floor(k*n));
        while(scene.podsOut.length<index){
          scene.podsOut.push({at:scene.time,x:[-.34,.34,-.115,.115][scene.podsOut.length]});
          scene.sparkle(scene.cx,scene.by,12);
        }
        const progress=k*n-index;
        if (!scene.sim.contacts.has(8)) {
          scene.sim.releaseAll();
          scene.sim.press(8, [-0.8, -0.04, 0.6]);
          scene.sim.press(9, [0.8, 0.04, 0.6]);
        }
        const x=.55+.18*Math.cos(progress*Math.PI);
        for(const side of [-1,1])scene.sim.move(side<0?8:9,[side*x,side*.165,Math.sqrt(.973-x*x)]);
        scene.squeeze = .5-.5*Math.cos(progress*Math.PI);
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
        ReplayHand(ctx,scene.size,{x:scene.cx+it.x*scene.size,y:scene.cy+it.y*scene.size,press},null,env);
      }
      drawText(ctx, round, t);
    };
  }

  // 在封面单独合成金光，指尖最后绘制，避免高光冲淡手和美甲。
  function coverLight(c,x,y){
    c.save();
    c.translate(x,y);
    c.globalCompositeOperation='screen';
    const glow=c.createRadialGradient(0,0,0,0,0,78);
    glow.addColorStop(0,'#fffde9');glow.addColorStop(.17,'#ffca45ed');
    glow.addColorStop(.53,'#ff950654');glow.addColorStop(1,'#ff950600');
    c.fillStyle=glow;c.fillRect(-78,-78,156,156);
    for(let i=0;i<16;i++){
      c.save();
      c.rotate(i*2.4+.06*Math.sin(i*7));
      const len=42+(i*37)%67,w=1+(i*7)%10;
      const ray=c.createLinearGradient(0,0,0,-len);
      ray.addColorStop(0,'#fff9deda');ray.addColorStop(.36,'#ffd95370');ray.addColorStop(1,'#ffce4f00');
      c.fillStyle=ray;c.beginPath();c.moveTo(0,4);c.lineTo(-w,-len);c.lineTo(w,-len);c.fill();
      c.restore();
    }
    for(let i=0;i<32;i++){
      const a=i*2.4,d=24+i*29%94;
      c.save();c.translate(d*Math.cos(a),d*Math.sin(a));
      c.shadowColor='#ffae00';c.shadowBlur=8;c.fillStyle='#fffad2';
      c.beginPath();
      if(i%5===0){
        const r=5+i%6;
        for(let j=0;j<8;j++){
          const k=j%2?r*.19:r;
          c.lineTo(.77*k*Math.cos(j*Math.PI/4),k*Math.sin(j*Math.PI/4));
        }
      }else c.arc(0,0,.6+(i%4)*.35,0,Math.PI*2);
      c.fill();c.restore();
    }
    c.restore();
  }

  function makeCover({frame,pose}){
    const {tip,thumb,size,cx,cy}=pose;
    const cover=document.createElement('canvas');
    cover.width=1080;cover.height=1440;
    const c=cover.getContext('2d');
    c.scale(3,3);c.imageSmoothingQuality='high';
    const scale=Math.min(338/size,Math.max(360/frame.width,480/frame.height)*1.55);
    const dx=180-cx*scale,dy=265-cy*scale;
    c.drawImage(frame,dx,dy,frame.width*scale,frame.height*scale);
    const mx=thumb?(tip.x+thumb.x)/2:tip.x;
    const my=thumb?(tip.y+thumb.y)/2:tip.y;
    const x=180+Math.max(-78,Math.min(78,(mx-cx)*scale*.72));
    const y=265+Math.max(-68,Math.min(65,(my-cy)*scale*.74))-(thumb?7:24);
    coverLight(c,x,y);
    c.save();c.translate(dx,dy);c.scale(scale,scale);
    ReplayHand(c,size,tip,thumb,1);
    c.restore();
    c.textAlign='center';c.lineJoin='round';c.lineWidth=7;
    c.font='900 36px sans-serif';c.strokeStyle='#532509';
    const title='脆皮捏捏开榴莲';
    c.strokeText(title,180,102,318);
    const gold=c.createLinearGradient(0,70,0,103);
    gold.addColorStop(0,'#fffef1');gold.addColorStop(1,'#ffdb58');
    c.fillStyle=gold;c.fillText(title,180,102,318);
    return cover.toDataURL('image/jpeg',.95);
  }

  function warm(engine) {
    const round=engine.getStatus();
    const key=round.outcome.serial+':'+round.outcome.value+':'+Sound.isEnabled();
    if(cached && cached.key===key)return cached;
    round.grips=engine.grips.slice();
    round.path=engine.path.length>3 ? engine.path.slice() : sampleTouches();
    plan(round);
    const pcm=soundtrack(round);
    cached={round,key,pcm};
    pcm.catch(()=>{if(cached && cached.pcm===pcm)cached=null;});
    return cached;
  }
  let last;
  async function render(engine,report,check) {
    const t=performance.now();
    report(0,1,0,0,0,'准备');
    const prepared=warm(engine);
    await loadEncoder();
    check();
    const mix=performance.now();
    report(0,1,0,0,0,'混音');
    const pcm=await prepared.pcm;
    check();
    const encode=performance.now();
    let pack=encode;
    const pick={frame:document.createElement('canvas')};
    const movie=await window.encodeDurianMovie(()=>makeRenderer(prepared.round,pick),seconds,pcm,(...args)=>{
      if(args[5]==='封装')pack=performance.now();
      report(...args);
    },check);
    console.info('视频阶段耗时 ms',last===prepared.key?'再次':'首次',
      {准备:mix-t,混音:encode-mix,编码:pack-encode,封装:performance.now()-pack});
    if(pick.pose)prepared.cover=makeCover(pick);
    last=prepared.key;
    return movie;
  }
  // 用导出视频的同一条时间轴直接绘制静音回放，不启动编码器。
  function preview(engine,canvas,short,done){
    const {round,pcm}=warm(engine);
    // 只在主动点开的完整回放中播放导出用音轨。保留点击手势解锁 AudioContext。
    const audio=short?null:Sound.unlock();
    let source,stopped=false;
    function stopAudio(){
      stopped=true;
      if(source){source.stop();source.disconnect();source=null;}
    }
    if(audio)pcm.then(samples=>{
      if(stopped||!samples||!Sound.isEnabled())return;
      const buffer=audio.createBuffer(1,samples.length,44100);
      buffer.getChannelData(0).set(samples);
      const offset=start?Math.max(0,(performance.now()-start)/1000):0;
      if(offset>=buffer.duration)return;
      source=audio.createBufferSource();
      source.buffer=buffer;
      source.connect(audio.destination);
      source.start(0,offset);
    }).catch(err=>console.warn('回放音轨不可用',err));
    let paint=makeRenderer(round);
    const ctx=canvas.getContext('2d');
    let fps=short?15:30;
    const end=short?Math.min(9,seconds):seconds;
    function finish(){
      if(short){paint=makeRenderer(round);start=0;last=-1;frame=requestAnimationFrame(tick);return;}
      stopAudio();done();
    }
    let frame,start,last=-1,slow=0;
    function tick(now){
      if(document.hidden || canvas.closest('[hidden]'))return;
      if(!start)start=now;
      const t=Math.min(end,(now-start)/1000);
      if(t-last>=1/fps || t===end){
        const before=performance.now();
        // 短片略过开场，直接从本局首次触碰前开始。
        const offset=short ? startAt+round.path[0][2]/speed : 0;
        paint(ctx,Math.min(1,offset/seconds+t/end*(1-offset/seconds)));
        last=t;
        if(performance.now()-before>48 && ++slow>=3){
          fps=short?10:20;slow=0;
          if(!short && canvas.width>720 && t<end-.1){canvas.width=720;canvas.height=1280;}
        }
      }
      if(t<end)frame=requestAnimationFrame(tick);
      else finish();
    }
    frame=requestAnimationFrame(tick);
    return ()=>{cancelAnimationFrame(frame);stopAudio();};
  }
  function cover(engine){
    return (cached?.round.outcome.serial===engine.outcome.serial && cached.cover) ||
      engine.exportPosterDataUrl('image/jpeg',.92);
  }
  return { render,warm,preview,cover,preload:()=>loadEncoder().catch(()=>{}),get seconds(){return seconds;} };
})();
