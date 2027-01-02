// 玩法、果肉与成品画面。榴莲本体的形变见 squish.js，渲染见 body.js。
var DurianEngine = (function () {
  const art = {};
  const urls = ART_URLS;
  const flavors = [
    { id: 'caramel', name: '焦糖琥珀脆', look: { deep: [196, 66, 0], mid: [255, 142, 0], lite: [255, 210, 78] } },
    { id: 'strawberry', name: '草莓冰糖脆', look: { deep: [176, 14, 52], mid: [250, 78, 112], lite: [255, 190, 200] } },
    { id: 'matcha', name: '宇治抹茶脆', look: { deep: [58, 98, 12], mid: [138, 186, 42], lite: [222, 240, 150] } },
    { id: 'milk', name: '奶油白霜脆', look: { deep: [206, 142, 84], mid: [250, 222, 182], lite: [255, 250, 236] } }
  ];
  const results = [
    { id: 'egg_cat', egg: 'cat', title: '猫山王本猫', desc: '别戳啦，再戳就要喵了！' },
    { id: 'egg_gold', egg: 'gold', title: '暴富大金砖', desc: '这颗榴莲，含金量有点高。' },
    { id: 'egg_matryoshka', egg: 'mini', title: '榴莲套娃', desc: '大榴莲生了一颗小榴莲！' },
    { id: 'egg_banana', egg: 'banana', title: '卧底香蕉', desc: '藏得这么好，还是被你发现了。' },
    { id: 'revenge_empty', pods: 0, tier: 'revenge', title: '空壳', desc: '风一吹，连榴莲味都没留下。' },
    { id: 'revenge_tiny', pods: 1, tier: 'revenge', title: '独苗', desc: '这么大的壳，就住了这么一小口。' },
    { id: 'n_two', pods: 2, title: '双胞胎', desc: '一人一房，分你一半。' },
    { id: 'r_three', pods: 3, title: '三房', desc: '三团绵密奶油，入口就化。' },
    { id: 'sr_four', pods: 4, tier: 'sr', title: '四房', desc: '每一房都胖得快要弹出来！' },
    { id: 'ssr_five', pods: 5, tier: 'ssr', title: '五房满仓', desc: '满满五大房，今天是报恩榴莲！' },
    { id: 'legend_lava', pods: 5, tier: 'legend', title: '流心', desc: '烤到金灿灿，满壳都是流心。' }
  ];
  const nightItems=['月光海螺','星愿皇冠','水晶蝴蝶','极光宝石','银河行星','星夜独角兽'].map((title,i)=>({
    id:'night'+i,egg:'night'+i,title,night:true,glyph:['🐚','👑','🦋','💎','🪐','🦄'][i],desc:'极光夜市限定'
  }));
  const charms=['奶油小布丁','草莓兔兔','星空独角兽','招财金猫','水晶小龙'].map((title,i)=>({
    id:'charm'+i,egg:'charm'+i,title,exclusive:true,artIndex:i,
    chance:[15,10,6,3,1][i],unit:[620,840,1280,2200,5200][i],desc:'星愿小榴莲限定'
  }));
  results.push(...nightItems,...charms);
  function drawCharm(first){
    let roll=random(first?charms.reduce((n,r)=>n+r.chance,0):100);
    for(const r of charms){
      if(roll<r.chance)return r;
      roll-=r.chance;
    }
    return null;
  }
  const random = n => Math.floor(Math.random() * n);
  const clamp = n => Math.max(0, Math.min(1, n));
  const grades = ['普通','稀有','史诗','传说'];
  const edges = ['#c1c5ce','#70ef98','#76c8ff','#ffcf39'];
  function describe(out) {
    if (!out.pods || !out.lots.length) return;
    out.top = Math.max(...out.lots.map(p => p.grade));
    out.full = out.pods > 1 && out.lots.every(p => p.grade === 3);
    out.title = (out.full ? '全传说' : grades[out.top]) + ' · ' + results.find(r=>r.id===out.id).title;
    for (const p of out.lots) p.name = grades[p.grade];
  }
  // 在照果前确定结果，首次套娃最迟第五颗出现。
  function rollOutcome(q=0, rounds=0, market=0, night=false, lower=false, state={}) {
    const rate=state.reducedRate ? .014 : state.found===false && rounds>=4 ? 1 :
      rounds===1 ? .10 : rounds===2 ? .25 : .12;
    const mini=!state.bonus && rounds>0 && Math.random()<rate;
    const n=random(1000)/(lower?1.4:1);
    const item=mini ? results[2] : state.bonus ? (drawCharm(state.first) || results[7+random(4)]) :
      rounds===0 ? results[8+random(2)] : rounds<3 ? results[6+random(4)] :
      n<3 ? results[1] : n<12 ? results[0] : n<34 ? results[3] :
      night && n<82 ? nightItems[random(6)] :
      n<(night?114:66) ? results[4] : results[5+random(6)];
    const out = { tier:item.egg ? 'egg' : 'regular', serial:'NO.' + (1000 + random(9000)), ...item, lots:[] };
    // 最高档与款式独立。其余房可同级，顶级连中单独限频。
    const draw = random(100)-market;
    const elite = lower && rounds>=3 ? (draw+market)/1.5-market : draw;
    const top = state.bonus ? (draw<16?3:draw<67?2:1) : rounds===0 ? 0 : rounds===1 ? (draw<47 ? 1 : 0) : rounds<5 ? (elite<18 ? 2 : draw<56 ? 1 : 0) : elite < [5,10,16][q] ? 3 : elite < [19,32,45][q] ? 2 : draw < [55,68,78][q] ? 1 : 0;
    const winner = random(item.pods || 1);
    const mixed = random(100)<[0,18,30,100][top];
    for (let i=0; i<(item.egg ? 1 : item.pods); i++) {
      const grade = item.egg ? 0 : i===winner || !mixed || random(100)<14 ? top : top===3 ? random(3) : top-1;
      out.lots.push({grade, grams:item.egg ? 100+random(101) : item.pods===1 ? 330+random(51) :
        item.pods===2 ? 215+random(47) : 145+random(60), name:'隐藏彩蛋'});
    }
    describe(out);
    return out;
  }

  const units=[25,42,95,320];
  const oddPrices={banana:280,mini:500,cat:900,gold:4800};
  function appraise(out, q, mult, rounds=0) {
    const market=markets[out.market||0];
    const factor=markets[out.priceTier??market.id].factor;
    const boost=mult||1;
    out.pricing={factor,boost};
    for(const p of out.lots) {
      p.unit=out.exclusive ? out.unit : out.night ? 520 : out.egg ? oddPrices[out.egg] : units[p.grade];
      p.raw=p.grams*p.unit/100*factor*boost;
      p.value=Math.round(p.raw);
      if(out.pods===1 && p.grade===0 && out.cost){
        // 独苗按小果收购上限结算，常驻加成也计入上限。
        p.cap=Math.floor(94*factor);
        p.value=Math.min(p.value,p.cap);
      }
    }
    out.value=out.lots.length ? out.lots.reduce((sum,p)=>sum+p.value,0) : Math.round(68*factor);
    if(out.egg)out.desc=out.lots[0].grams+'g · 估值 '+out.value+' 币';
  }
  const markets = [
    ['街边水果摊',100,0,'#ad4823','#fff1ce'],
    ['热带果园',500,1400,'#23704c','#e0f8bd'],
    ['榴莲批发市场',3000,8500,'#a34615','#ffdeb6'],
    ['海岛种植园',20000,58000,'#036d86','#c3f7fa'],
    ['皇家榴莲庄园',100000,310000,'#805111','#ffdf92'],
    ['传奇拍卖场',1000000,2800000,'#463184','#dedaff'],
    ['极光夜市',300,0,'#175272','#b9ffef']
  ].map(([name,price,unlock,ink,tint],id)=>({id,name,price,unlock,ink,tint,exclusive:id===6,
    variety:['金枕','青尼','苏丹王','猫山王','黑刺','御藏金枕','极光猫山王'][id],
    factor:[1,5,30,200,1000,10000,3][id]}));
  function level(peak) {
    return markets.filter(m=>!m.exclusive && peak>=m.unlock).length-1;
  }
  function rank(foundCount) {
    if (foundCount >= 29) return { title: '传奇榴莲大亨', bonusPct: 60, mult: 1.6 };
    if (foundCount >= 15) return { title: '榴莲鉴宝王', bonusPct: 35, mult: 1.35 };
    if (foundCount >= 4) return { title: '资深挑果师', bonusPct: 15, mult: 1.15 };
    return { title: '见习小摊主', bonusPct: 0, mult: 1 };
  }
  function profit(out) {
    const net = out.value - out.cost;
    return net > 0 ? '净赚 ' + net + ' 币' : net < 0 ? '亏了 ' + (-net) + ' 币' : '刚好回本';
  }
  function loadArt() {
    return Promise.all(Object.keys(urls).map(key => new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => { art[key] = img; resolve(); };
      let retried=false;
      img.onerror=()=>{
        if(retried){reject(new Error(key));return;}
        retried=true;
        setTimeout(()=>{img.src=urls[key];},300);
      };
      img.src = urls[key];
    })));
  }

  // 果身半径为 1 时，图集里带果梗的参照尺寸
  const STEM = { x: 765, y: 4, w: 350, h: 148, cx: 934, cy: 352, r: 226 };
  const DONE = 0.81;
  // 单点深按也能开壳，扫过表面时两款共用破壳进度。
  const KNEAD_SECONDS=7.8;
  const PEEL_SECONDS=8;

  function surface(w, h) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    return canvas;
  }

  // 只取果梗与叶子，避开原图里的果刺。
  function drawStem(ctx, r) {
    const k = r / STEM.r;
    ctx.save();
    ctx.scale(k, k);
    ctx.translate(-STEM.cx, -STEM.cy);
    ctx.beginPath();
    [[765, 4], [1115, 4], [1115, 152], [1040, 152], [990, 112], [974, 142], [912, 142], [908, 104], [850, 120], [765, 120]]
      .forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.clip();
    ctx.drawImage(art.fruit, STEM.x, STEM.y, STEM.w, STEM.h, STEM.x, STEM.y, STEM.w, STEM.h);
    ctx.restore();
  }

  function Engine(canvas, onChange, replay, initialOffer) {
    this.replay = replay;
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.sim = new Squish((amount, force, contact) => this.onCrack(amount, force, contact));
    this.onChange = onChange;
    this.quality = 1;
    this.pointers = new Map();
    this.time = 0;
    this.resize();
    this.reset(initialOffer);
  }

  Engine.prototype.resize = function () {
    const dpr = this.replay ? 1 : Math.min(2.5, window.devicePixelRatio || 1);
    this.w = this.replay ? this.canvas.width : this.canvas.clientWidth;
    this.h = this.replay ? this.canvas.height : this.canvas.clientHeight;
    this.canvas.width = Math.round(this.w * dpr);
    this.canvas.height = Math.round(this.h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.dpr = dpr;
    this.size = Math.min(this.w * 0.84, this.h * 0.362);
    this.cx = this.w / 2;
    this.floor = this.h * 0.671;
    this.cy = this.floor - this.size * 0.44;
    this.radius = this.size * 0.43;
    this.by = this.floor - this.radius * 1.04;
  };

  Engine.prototype.reset = function (offer) {
    this.phase = 'crack';
    this.flavor = this.flavor ? flavors[(flavors.indexOf(this.flavor) + 1 + random(3)) % 4] : flavors[0];
    this.grab = null;
    this.podsOut = [];
    this.waitRelease = false;
    this.openProgress=0;
    this.peelSince=null;
    this.peelFinish=null;
    this.nextPeelRipple=.6;
    this.peelCracked=0;
    this.lastCrackAt=-1;
    this.path = [];
    this.grips=[];this.gripClock=0;this.gripIdle=0;this.lastGrip=0;
    this.cursor = 0;
    this.playT = 0;
    this.idle = 1;
    if (this.replay) this.flavor = this.replay.flavor;
    if (offer && offer.flavor) this.flavor = offer.flavor;
    const q = (offer ? offer.quality : 0);
    if (this.replay) {
      this.outcome = this.replay.outcome;
    } else if (offer && offer.presetOutcome) {
      this.outcome = Object.assign({}, offer.presetOutcome);
    } else {
      this.outcome = rollOutcome(q, offer?.rounds ?? 0,0,false,false,offer?.state);
    }
    if (!this.replay) {
      this.outcome.serial = this.outcome.serial + '-' + Date.now().toString(36);
      this.outcome.peel=!!offer?.peel;
      this.outcome.cost = offer ? offer.cost : 0;
      const mult = (offer && offer.albumMult ? offer.albumMult : 1) * (offer?.bonus || 1) * (this.outcome.market===6?1:this.flavor.premium || 1);
      appraise(this.outcome, q, mult, offer && offer.rounds || 0);
    }
    if(!this.replay) describe(this.outcome);
    this.sim.reset(this.flavor.layers || 1);
    this.sim.peel=!!this.outcome.peel;
    this.sim.golden = !!this.outcome.pods;
    this.pointers.clear();
    this.pressDown = false;
    this.finale = null;
    this.sparks = [];
    this.items = [];
    this.squeeze = this.hits = 0;
    this.opened = 0;
    this.enter = this.replay ? 1 : 0;
    this.lastPct = -1;
    this.notify();
  };

  Engine.prototype.getStatus = function () {
    return { count: this.podsOut.length, waitRelease: this.waitRelease, phase: this.phase, flavor: this.flavor, outcome: this.outcome };
  };
  Engine.prototype.getSnapshot = function () {
    return { grips:this.grips,path: this.path, phase: this.phase, flavorId: this.flavor.id, outcome: this.outcome };
  };
  Engine.prototype.restoreResult = function (saved) {
    if (!saved || saved.phase !== 'revealed' || !saved.outcome || this.hits) return;
    const result = results.find(r => r.id === saved.outcome.id);
    if (!result) return;
    this.flavor = flavors.concat([berry, aurora, blackgold,honey,mystery,galaxy,...specials,...gifts,...stars]).find(f => f.id === saved.flavorId) || flavors[0];
    this.outcome = Object.assign({ tier: result.egg ? 'egg' : 'regular', serial: saved.outcome.serial }, result);
    this.grips=Array.isArray(saved.grips)?saved.grips:[];
    if (Array.isArray(saved.path)) {
      this.path = saved.path.slice(0, 480).filter(p => Array.isArray(p) && p.length === 4 && p.every(Number.isFinite));
    }
    Object.assign(this.outcome,{peel:!!saved.outcome.peel,firstCharm:saved.outcome.firstCharm,pricing:saved.outcome.pricing,record:saved.outcome.record});
    this.outcome.market = saved.outcome.market || 0;
    if(!this.outcome.peel && saved.outcome.pierce)this.outcome.pierce=saved.outcome.pierce;
    this.outcome.priceTier=saved.outcome.priceTier;
    this.outcome.cost = saved.outcome.cost || 0;
    this.outcome.value = Number.isFinite(saved.outcome.value) ? saved.outcome.value : 60;
    this.outcome.lots = saved.outcome.lots || [];
    this.outcome.doubled = !!saved.outcome.doubled;
    if(saved.outcome.desc)this.outcome.desc=saved.outcome.desc;
    describe(this.outcome);
    this.reveal(true);
  };
  Engine.prototype.notify = function () {
    if(this.phase==='revealed' && this.opened<.48)return;
    const pct = this.phase === 'crack' ? Math.min(100, (this.sim.peel ? Math.floor : Math.round)(100 * Math.max(this.sim.fraction()/DONE,this.openProgress))) :
      this.phase === 'squeeze' ? Math.floor(100 * this.squeeze) : 100;
    if (this.lastPct === pct && this.lastPhase === this.phase) return;
    this.lastPct = pct;
    this.lastPhase = this.phase;
    this.onChange(this.getStatus(), pct);
  };

  Engine.prototype.sparkle = function (x, y, count) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const speed = 0.5 + Math.random() * 0.9;
      this.sparks.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed - 0.5, r: 0.014 + Math.random() * 0.04, age: 0 });
    }
  };

  // 轨迹：[x, y, 时刻, 类型 + 4 × 手指序号]，类型 0 按下、1 移动、2 抬起、3 声音。
  Engine.prototype.record = function (kind, slot, x, y) {
    if (this.replay || this.phase !== 'crack' || this.path.length >= 480) return;
    this.path.push([+x.toFixed(3), +y.toFixed(3), +this.playT.toFixed(3), kind + 4 * slot]);
  };
  Engine.prototype.touchDown = function (slot, p) {
    this.record(0, slot, p[0], p[1]);
    this.sim.press(slot, p);
    this.peelGesture(slot,p);
    this.idle = 0;
  };
  Engine.prototype.touchMove = function (slot, p) {
    const c = this.sim.contacts.get(slot);
    if (!c || c.released) return;
    if (Math.hypot(c.goal[0] - p[0], c.goal[1] - p[1]) < 0.035) return;
    this.record(1, slot, p[0], p[1]);
    this.sim.move(slot, p);
    this.peelGesture(slot,p);
  };
  Engine.prototype.touchUp = function (slot) {
    if (!this.sim.contacts.has(slot)) return;
    this.record(2, slot, 0, 0);
    this.sim.release(slot);
  };

  Engine.prototype.onCrack = function (amount, force) {
    this.hits++;
    if (this.replay) return;
    const strength = clamp(0.45 + amount * 0.09) * force + 0.12;
    if (amount > 0) {
      Sound.playCrunch(strength);
      this.record(3, 0, strength, 0);
    } else {
      Sound.playClay(force);
      this.record(3, 0, -force, 0);
    }
    this.notify();
  };

  Engine.prototype.local = function (x, y) {
    return [(x - this.cx) / this.radius, (this.by - y) / this.radius];
  };

  Engine.prototype.onPointerDown = function (x, y, slot = 0) {
    Sound.unlock();
    if (this.phase === 'revealed') {
      this.touchX = x;
      this.touchY = y;
      const item = this.items.slice().reverse().find(p =>
        Math.hypot(x - this.cx - p.x * this.size, y - this.cy - p.y * this.size) < p.w * this.size * 0.56);
      if (item) {
        this.grab = item;
        this.origin = {x,y};
        item.poke = 1;
        if (this.outcome.egg === 'cat') Sound.playMeow();
        else if (this.outcome.egg === 'gold') Sound.playGoldClink();
        else Sound.playSquishPop(0.9 + Math.random() * 0.4);
      } else if (!this.items.length) Sound.playAirPuff();
      return;
    }
    this.pointers.set(slot, { x, y, x0: x, y0: y, live: false });
    if (this.pointers.size === 2) this.beginPinch();
    if(this.waitRelease){this.resumeGrip();return;}
    this.aim(slot);
    this.trackPeel();
  };

  Engine.prototype.resumeGrip = function(){
    this.waitRelease=false;
    this.lastPct=-1;
    this.pressWork=0;
    for(const [slot,p] of this.pointers){
      p.live=false;
      p.x0=p.x;p.y0=p.y;
      this.aim(slot);
    }
    this.notify();
  };
  Engine.prototype.beginPinch = function () {
    const [a, b] = Array.from(this.pointers.values());
    for (const p of [a, b]) { p.x0 = p.x; p.y0 = p.y; }
    this.pinchLast = Math.hypot(a.x - b.x, a.y - b.y);
  };

  // 手指落在果身附近才算接触；从空白处滑进来也会在碰到果身时按下。
  Engine.prototype.aim = function (slot) {
    const p = this.pointers.get(slot);
    if (!p || this.waitRelease) return;
    const pinching = this.pointers.size > 1;
    let [x, y] = this.local(p.x, p.y);
    if (this.sim.peel && pinching && p.live) {
      const [hx,hy]=this.local(p.x0,p.y0);
      x=hx+(x-hx)*.87;
      y=hy+(y-hy)*.87;
    }
    const near = Math.hypot(x, y) < (this.sim.peel ? (pinching ? 1.7 : 1.22) : 1.08);
    if (!p.live) {
      if (!near) return;
      p.live = true;
      this.pressDown = true;
      const start=this.local(p.x0,p.y0),distance=Math.hypot(...start);
      if(!this.sim.peel&&distance>1.04&&Math.hypot(x,y)<.98){
        // 快速从外部划入时，补上两次触摸采样之间越过的侧壁接触。
        this.touchDown(slot,this.sim.pick(...start));
        this.touchMove(slot,this.sim.pick(x,y));
      }else this.touchDown(slot,this.sim.pick(x,y));
      if (this.phase === 'squeeze') { if(this.sim.peel)Sound.playDough(.8); this.pressWork = 0; }
    } else this.touchMove(slot, this.sim.pick(x, y));
  };

  Engine.prototype.onPointerMove = function (x, y, slot = 0) {
    if (this.phase === 'revealed') {
      this.touchX = x;
      this.touchY = y;
      if (this.grab) return;
      const item = this.items.find(p => Math.hypot(x - this.cx - p.x * this.size, y - this.cy - p.y * this.size) < p.w * this.size / 2);
      if (item && item.poke < 0.55) { item.poke = 1; Sound.playSquishPop(1); }
      return;
    }
    const p = this.pointers.get(slot);
    if (!p) return;
    const d = Math.hypot(x - p.x, y - p.y);
    const inward = Math.hypot(p.x-this.cx,p.y-this.by) - Math.hypot(x-this.cx,y-this.by);
    p.x = x;
    p.y = y;
    this.aim(slot);
    this.trackPeel();
    if (this.pointers.size > 1) {
      const [a, b] = Array.from(this.pointers.values());
      const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      if(this.waitRelease){
        this.gripMin=Math.min(this.gripMin,dist);
        if(dist-this.gripMin>this.radius*.22)this.resumeGrip();
      }else if (this.phase === 'squeeze' && a.live && b.live && dist < this.pinchLast) this.charge(Math.min(.18,(this.pinchLast - dist) / this.radius * .84));
      this.pinchLast = dist;
    } else if (this.phase === 'squeeze' && p.live && d>0 && Math.hypot(...this.local(x,y))<1.13) {
      this.charge(Math.min(.14,(d*.34+Math.max(0,inward)*.85)/this.radius));
    }
  };

  Engine.prototype.onPointerUp = function (slot) {
    if (slot === undefined) {
      for (const key of Array.from(this.sim.contacts.keys())) this.touchUp(key);
      this.pointers.clear();
    } else {
      this.touchUp(slot);
      this.pointers.delete(slot);
    }
    this.trackPeel();
    if(this.phase==='squeeze')this.captureGrip(true);
    if (this.pointers.size) return;
    if(!this.replay)Sound.stopDough();
    this.pressDown = false;
    if (this.grab) this.grab.poke = 0.84;
    this.grab = null;
    if (this.waitRelease) {
      this.waitRelease = false;
      this.lastPct = -1;
      this.notify();
    }
  };

  // 仅在重新按下或明显滑动时传递外圈裂纹。静止和触屏微抖不带走残壳。
  Engine.prototype.peelGesture = function (slot, hit) {
    if (!this.sim.peel || this.replay || this.phase !== 'crack' || this.finale) return;
    const finger=this.pointers.get(slot);
    if (!finger || Math.hypot(...this.local(finger.x,finger.y))>1.05) return;
    if (finger.peelAnchor && Math.hypot(finger.x-finger.peelAnchor.x,finger.y-finger.peelAnchor.y)<this.radius*.075) return;
    finger.peelAnchor={x:finger.x,y:finger.y};
    this.trackPeel();
    if(this.openProgress>=1){
      this.peelFinish=hit.slice();
      return;
    }
    const held=this.openProgress*PEEL_SECONDS;
    if(held>=this.nextPeelRipple){
      if(this.sim.peelRipple(hit,this.openProgress))this.onCrack(1,.34);
      this.nextPeelRipple=held+.42;
    }
  };

  // 双指共用接触计时，低帧率下不受物理步长上限影响。
  Engine.prototype.trackPeel = function () {
    if (!this.sim.peel || this.replay || this.phase !== 'crack' || this.finale) return;
    const now = performance.now();
    if (this.peelSince !== null) this.openProgress = Math.min(1,this.openProgress+(now-this.peelSince)/(PEEL_SECONDS*1000));
    this.peelSince = null;
    for (const p of this.pointers.values()) {
      if (p.live && Math.hypot(...this.local(p.x,p.y)) <= 1.05) {
        this.peelSince = now;
        break;
      }
    }
  };

  Engine.prototype.shellBroken = function () {
    const hit=this.sim.peel?null:this.outcome.pierce;
    if(hit){
      if(this.replay)this.sim.crackAll();
      this.sim.puncture(hit);
      this.sim.crack(hit,.36);
      if(!this.replay)this.sparkle(this.cx+hit[0]*this.radius,this.by-hit[1]*this.radius,15);
    }else this.sim.crackAll();
    this.phase = 'squeeze';
    this.pressWork=0;
    this.finale = null;
    if (!this.replay && !hit) Sound.playAllCracked();
    this.notify();
  };

  Engine.prototype.captureGrip=function(force){
    if(this.replay)return;
    const last=this.grips[this.grips.length-1];
    if(!force && last && this.gripClock-last[0]<.035)return;
    const frame=[+this.gripClock.toFixed(3),this.podsOut.length,+this.squeeze.toFixed(3)];
    for(const [slot,c] of this.sim.contacts)if(!c.released)frame.push(slot,+c.p[0].toFixed(3),+c.p[1].toFixed(3),+c.p[2].toFixed(3));
    this.grips.push(frame);
    if(this.grips.length>1200)this.grips=this.grips.filter((v,i,a)=>i%2===0||v[2]===1||v[1]!==a[i-1][1]);
  };
  Engine.prototype.charge = function (amount) {
    if (this.waitRelease || this.phase !== 'squeeze') return;
    this.squeeze = clamp(this.squeeze + amount);
    if (this.squeeze >= 1) {
      this.captureGrip(true);
      const index = this.podsOut.length;
      if (this.outcome.lots[index]?.grade>=2) {
        Sound.playGoldClink();
        this.sparkle(this.cx,this.by,22);
      }
      Sound.stopDough();
      if (index + 1 >= (this.outcome.pods || 1)) {
        this.reveal(false);
        return;
      }
      this.podsOut.push({ at: this.time, x: [-0.34, 0.34, -0.115, 0.115][index] });
      this.sparkle(this.cx, this.by, 9);
      this.sim.glow = 0.35;
      this.squeeze = 0;
      this.sim.releaseAll();
      this.waitRelease = true;
      const [a,b]=this.pointers.values();
      this.gripMin=b?Math.hypot(a.x-b.x,a.y-b.y):Infinity;
      this.pressDown = false;
      this.captureGrip(true);
      this.lastPct = -1;
      Sound.playSquishPop(1 + index * 0.12);
      this.notify();
    } else {
      if(this.sim.peel)Sound.playSqueezeCreak(this.squeeze);
      this.notify();
    }
  };
  // 相对于果心的落点、宽度、倾角。出肉依次错开，落地后仍可单独戳动。
  const positions = [
    [],
    [[0, 0.02, 0.21, 0]],
    [[-0.15, 0, 0.42, -0.5], [0.15, 0, 0.42, 2.7]],
    [[0, -0.16, 0.44, 0.5], [-0.17, 0.06, 0.39, -0.8], [0.13, 0.12, 0.45, 0.1]],
    [[-0.15, -0.15, 0.38, -0.25], [0.15, -0.13, 0.38, 1.7], [-0.15, 0.13, 0.39, -0.95], [0.14, 0.14, 0.39, 0.15]],
    [[0, -0.23, 0.35, 0.56], [-0.21, -0.07, 0.35, -0.44], [0.21, -0.06, 0.35, 2.15],
      [-0.13, 0.16, 0.38, -1.1], [0.14, 0.16, 0.38, 0.07]]
  ];
  Engine.prototype.reveal = function (instant) {
    this.phase = 'revealed';
    this.opened = instant ? 6 : 0;
    this.pressDown = false;
    this.pointers.clear();
    const slots = this.outcome.egg ? [[0, -0.065, 0.68, 0]] : positions[this.outcome.pods];
    this.items = slots.map(([x, y, w, angle]) => ({ x, y, w, angle, poke: 0 }));
    if (!instant) {
      this.sim.burst();
      this.sparkle(this.cx, this.by, this.outcome.full ? 96 : this.outcome.egg==='mini' ? 68 : 26);
      if (!this.replay) Sound.playReveal(this.outcome);
    }
    this.notify();
  };

  // 回放时按录制时刻送入同一套手势，碎裂位置与玩家实际按压一致。
  Engine.prototype.feed = function () {
    const path = this.replay.path;
    while (this.cursor < path.length && path[this.cursor][2] <= this.playT) {
      const [x, y, , code] = path[this.cursor++];
      const kind = code % 4, slot = (code - kind) / 4;
      const p = [x, y, Math.sqrt(Math.max(0, 1 - x * x - y * y))];
      if (kind === 0) this.touchDown(slot, p);
      else if (kind === 1) this.sim.move(slot, p);
      else if (kind === 2) this.sim.release(slot);
    }
  };

  Engine.prototype.update = function (dt) {
    for (let left = dt; left > 1e-6; left -= 1 / 60) this.tick(Math.min(left, 1 / 60));
  };
  Engine.prototype.tick = function (dt) {
    this.time += dt;
    const sim = this.sim;
    if (this.enter < 1) {
      this.enter = Math.min(1, this.enter + dt / 0.3);
    }
    if (this.phase === 'crack') {
      if (sim.touching()) this.idle = 0; else this.idle += dt;
      if (this.replay || this.idle < 0.22) this.playT += dt;
      if(this.replay)this.feed();
      if(!this.replay && !this.finale){
        const touches=[...sim.contacts.values()].filter(c=>!c.released);
        const broken=sim.fraction()/DONE;
        if(sim.peel){
          this.trackPeel();
          const held=this.openProgress*PEEL_SECONDS;
          if(sim.cracked!==this.peelCracked){
            this.peelCracked=sim.cracked;
            this.nextPeelRipple=held+.6;
          }
          this.notify();
        }else{
          // 扫新壳以破壳比例为准。进入旧区域后，从当前进度接着算，避免两条进度互相遮挡。
          if(broken>this.openProgress)this.lastCrackAt=this.time;
          this.openProgress=Math.max(this.openProgress,broken);
          if(this.time-this.lastCrackAt>.09)this.openProgress+=sim.knead/KNEAD_SECONDS;
          sim.knead=0;
          this.notify();
        }
        if(broken>=1 || (sim.peel ? this.peelFinish : this.openProgress>=1)){
          const p=this.peelFinish || touches[0]?.p.slice() || [0,0,1];
          this.finale={p,t:0,next:0};
          if(!sim.peel){
            // 外沿夹压时出口靠近受力区内侧，避免果肉浮到轮廓外。
            const mid=touches.length>1?p.map((v,i)=>(v+touches[1].p[i])*.5):p;
            const scale=Math.min(1,.58/(Math.hypot(mid[0],mid[1])||1));
            const x=mid[0]*scale,y=mid[1]*scale;
            this.outcome.pierce=[x,y,Math.sqrt(1-x*x-y*y)];
          }
        }
      }
      if (this.finale) {
        // 残壳从最后的落点向外连环裂开，不让玩家追着零星小片按。
        const f = this.finale;
        f.t += dt;
        if (f.t >= f.next) {
          f.next += 0.05;
          sim.crack(f.p, 0.4 + f.t * 5);
        }
        if(f.t>.4){
          if(!sim.peel){Sound.playBreakthrough();this.record(3,0,-2,0);}
          this.shellBroken();
        }
      }
    } else if (this.phase === 'squeeze') {
      const shifted=[...sim.contacts.values()].some(c=>Math.hypot(c.goal[0]-c.p[0],c.goal[1]-c.p[1])>.005);
      this.gripIdle=shifted||this.squeeze!==this.lastGrip ? 0 : this.gripIdle+dt;
      this.lastGrip=this.squeeze;
      if(this.gripIdle<.24)this.gripClock+=dt;
      this.captureGrip(false);
      if(!this.replay && this.pressDown && !this.waitRelease && this.pressWork<.44){
        // 静压能把肉顶到裂缝，继续揉、向内推或换位置按才能挤出。
        const effort = Math.min(.44-this.pressWork,dt*.52);
        this.pressWork+=effort;
        this.charge(effort);
      }
    }
    const squeezing = this.phase === 'squeeze';
    sim.squashGoal = squeezing && !sim.peel ? 0.033 * this.podsOut.length : 0;
    sim.slitGoal = squeezing ? 0.01 + 0.24 * this.squeeze ** 1.6 : 0;
    sim.bloom += ((squeezing ? (sim.pierce ? .06+.94*this.squeeze:this.squeeze) : 0) - sim.bloom) * Math.min(1, dt * 16);
    sim.advance(dt);

    for (const item of this.items) {
      const held = item === this.grab;
      const k = Math.min(1, dt * 21);
      item.flatten = (item.flatten || 0) * (1-k) + (held ? 0.38*k : 0);
      for (const axis of ['x','y']) {
        const offset = held ? this['touch' + axis.toUpperCase()] - this.origin[axis] : 0;
        const field = 'drag' + axis;
        item[field] = (item[field] || 0) * (1-k) + 0.22 * Math.tanh(offset / (this.size * 0.22)) * k;
      }
      item.poke = Math.max(0, item.poke - dt * 2.3);
    }
    if (this.phase === 'revealed') {
      const before=this.opened;
      this.opened+=dt*(this.outcome.top>=2 && before<.32 ? .62 : 1);
      if(before<.48 && this.opened>=.48){
        this.notify();
        if(!this.replay)Sound.playPayout(payoutTier(this.outcome));
      }
    }
    for (const p of this.sparks) {
      p.age += dt;
      p.x += p.vx * dt * this.size;
      p.vy += dt * 2.2;
      p.y += p.vy * dt * this.size;
    }
    this.sparks = this.sparks.filter(p => p.age < 0.9);
  };

  function star(ctx, x, y, r) {
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.quadraticCurveTo(x + r * 0.08, y - r * 0.08, x + r * 0.78, y);
    ctx.quadraticCurveTo(x + r * 0.08, y + r * 0.08, x, y + r);
    ctx.quadraticCurveTo(x - r * 0.08, y + r * 0.08, x - r * 0.78, y);
    ctx.quadraticCurveTo(x - r * 0.08, y - r * 0.08, x, y - r);
    ctx.fillStyle = '#fffef2';
    ctx.fill();
  }

  // 游戏、回放和导出共用本局结算值及演出时钟，只有游戏逻辑负责入账。
  function payoutTier(out){
    if(out.value<=out.cost)return 0;
    const multiple=out.cost?out.value/out.cost:0;
    return multiple>=50?5:multiple>=10?4:multiple>=5?3:multiple>=2?2:1;
  }
  function payoutCoin(ctx,x,y,r,angle){
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(Math.sin(angle)*.5);
    ctx.scale(r*(.25+.75*Math.abs(Math.cos(angle))),r);
    ctx.beginPath();ctx.arc(0,0,1,0,7);
    ctx.lineWidth=.15;ctx.strokeStyle='#a84d0a';ctx.stroke();
    ctx.fillStyle='#ffbe19';ctx.fill();
    ctx.beginPath();ctx.arc(0,0,.76,0,7);
    ctx.strokeStyle='#fff78c';ctx.stroke();
    star(ctx,0,0,.56);
    ctx.restore();
  }
  function drawPayout(ctx,engine){
    const {outcome:out,w,h,cx,replay}=engine;
    const t=engine.opened-.48;
    if(t<0)return;
    const net=out.value-out.cost,tier=payoutTier(out);
    const y=h*(replay ? .263 : .287),unit=Math.min(w/360,h/690);
    const enter=clamp(t/.31),pop=Math.sin(enter*Math.PI);
    const roll=tier>=2?1-(1-clamp(t/.63))**3:1;
    const amount=Math.round(Math.abs(net)*roll).toLocaleString('en-US');
    const shake=tier===5?clamp(1-t/.29)*unit:0;
    ctx.save();
    ctx.translate(cx+shake*4*Math.sin(92*t),y+shake*3*Math.cos(73*t));
    ctx.scale(unit,unit);
    if(tier>=3 && t<1.1){
      ctx.save();
      ctx.globalAlpha=.84*clamp(t/.11)*clamp((1.1-t)/.73);
      const glow=ctx.createRadialGradient(0,0,5,0,0,170);
      glow.addColorStop(0,'#fffcec');glow.addColorStop(.34,'#ffdc63');glow.addColorStop(1,'rgba(255,191,42,0)');
      ctx.scale(1,.6);
      ctx.rotate(t*.35);
      ctx.fillStyle=glow;
      for(let i=0;i<24;i++){
        ctx.rotate(Math.PI/12);
        ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(175,-9);ctx.lineTo(175,9);ctx.fill();
      }
      ctx.restore();
    }
    if(tier>=4&&t<2.15){
      const count=tier===5?42:20;
      for(let i=0;i<count;i++){
        const k=(t-(i*.137%1)*.92)/1.18;
        if(k<0||k>1)continue;
        const x=(i%2?-1:1)*(102+(i*31%85)+Math.sin(k*6+i)*12);
        payoutCoin(ctx,x,-88+455*k*k,5+i%6,k*13+i);
      }
    }
    if(tier>=2&&t<1.4){
      const target=engine.coinTarget;
      const tx=target?(target.x-cx)/unit:0,ty=target?(target.y-y)/unit:-104;
      for(let i=0;i<4+tier;i++){
        const k=clamp((t-.12-i*.064)/.65);
        if(k===0||k===1)continue;
        const arc=Math.sin(k*Math.PI);
        const x=tx*k+(i%2?1:-1)*(62+i*7)*arc;
        if(replay)star(ctx,x,ty*k,arc*8);
        else payoutCoin(ctx,x,ty*k-arc*(14+i*3),arc*9,k*10+i);
      }
    }
    ctx.translate(0,(1-enter)**3*31);
    const scale=.65+.35*enter+(tier ? .26 : .09)*pop;
    ctx.scale(scale,scale);
    ctx.lineJoin='round';
    ctx.textAlign='center';
    ctx.textBaseline='middle';
    const label=net<0?'亏了':!net?'刚好回本':out.cost?'净赚':'获得';
    const digits=net?(net>0?'+':'')+amount:'';
    const size=tier>=3?43:tier?39:30;
    ctx.font='1000 '+size+'px sans-serif';
    const width=ctx.measureText(digits).width;
    const prefix=net?47:0,suffix=net?24:0;
    const row=width+prefix+suffix;
    ctx.save();
    const fit=Math.min(1,302/Math.max(row,1));
    ctx.scale(fit,fit);
    function ink(value,x,font,fill){
      ctx.font='1000 '+font+'px sans-serif';
      ctx.strokeStyle=tier?'#70300b':'#553925';
      ctx.lineWidth=font*.18;
      ctx.strokeText(value,x,2);
      ctx.strokeText(value,x,0);
      ctx.fillStyle=fill;ctx.fillText(value,x,0);
    }
    const gold=ctx.createLinearGradient(0,-19,0,18);
    gold.addColorStop(0,'#fffde4');gold.addColorStop(.45,'#fff589');gold.addColorStop(1,'#ffb119');
    ink(label,net?(-row+prefix)/2:0,net?19:25,'#fff6dd');
    if(net){
      ink(digits,(prefix-suffix)/2,size,tier?gold:'#fff2d7');
      ink('币',(row-suffix)/2,19,'#fff6dd');
    }
    ctx.restore();
    if(tier && (out.record||tier>=2||out.doubled)){
      const multiple=out.cost?out.value/out.cost:0;
      const tags=[];
      if(out.doubled)tags.push('已翻倍');
      else if(out.record)tags.push('新纪录');
      if(tier>=2){
        const text=Number(multiple.toFixed(2)).toLocaleString('en-US');
        tags.push((tier===5?'超级大奖  ':tier>=4?'大赚  ':'')+text+' 倍回报');
      }
      const tag=tags.join(' · ');
      ctx.font='900 '+(tier>=3?17:14)+'px sans-serif';
      const half=Math.min(137,ctx.measureText(tag).width*.5+14);
      ctx.beginPath();ctx.moveTo(half-10,-45);
      ctx.arc(half-10,-34,11,-Math.PI/2,Math.PI/2);
      ctx.arc(-half+10,-34,11,Math.PI/2,Math.PI*1.5);ctx.closePath();
      ctx.strokeStyle='#fff1a9';ctx.lineWidth=2.5;ctx.stroke();
      ctx.fillStyle=tier>=3?'#bc3114':'#783611';ctx.fill();
      ctx.fillStyle='#fff6c1';ctx.fillText(tag,0,-33,half*2-19);
    }
    if(tier&&t<1.2){
      const x=Math.min(150,row/2+4);
      star(ctx,-x,-10,Math.sin(clamp(t/.72)*Math.PI)*11);
      star(ctx,x,9,Math.sin(clamp((t-.31)/.87)*Math.PI)*9);
    }
    ctx.restore();
  }

  function shadow(ctx, x, y, w, h) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(w, h);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, 'rgba(99,43,1,.6)');
    g.addColorStop(1, 'rgba(129,61,1,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }

  const pulpColors=[
    ['#fff1ae','#ffcf50','#f2a428','#ffdf76','#c97212'],
    ['#f6ffbd','#9df579','#55bd75','#deffae','#55a568'],
    ['#f2dfff','#b792ff','#8458ee','#e6d4ff','#8651cc'],
    ['#ffe3ed','#ff82b3','#ee266d','#ffcde7','#d92766']
  ];
  // 三维果肉也按落盘贴图的透明度叠色，保留奶黄底色。
  const pulpAlpha=[0,.72,.72,.78];
  const pulpMaterials=pulpColors.map((colors,g)=>{
    const channel=(hex,i)=>parseInt(hex.slice(i,i+2),16);
    const tint=j=>[1,3,5].map(i=>channel(pulpColors[0][j],i)*(1-pulpAlpha[g])+channel(colors[j],i)*pulpAlpha[g]);
    return {deep:tint(4),mid:tint(2),lite:tint(1),cream:tint(3)};
  });
  const skins=[];
  function pulp(ctx,g=0) {
    if(!skins[g]){
      const tile=surface(256,230), c=tile.getContext('2d');
      c.drawImage(art.fruit,639,665,591,531,0,0,256,230);
      if(g>=1){
        // 保留原果肉纤维，用不同果色与星斑区分品质。
        c.globalCompositeOperation='source-atop';
        const tint=c.createLinearGradient(38,0,160,220);
        const palette=pulpColors[g];
        palette.forEach((color,j)=>tint.addColorStop(j/4,color));
        c.globalAlpha=pulpAlpha[g];
        c.fillStyle=tint;c.fillRect(0,0,256,230);
        c.globalAlpha=1;
        if(g===3){
          c.fillStyle='#fff5b4';
          for(let j=0;j<48;j++){
            c.beginPath();c.arc(24+(j*73)%205,18+(j*43)%192,.7+j%4*.43,0,7);c.fill();
          }
          star(c,126,114,12);star(c,160,76,7);
        }
      }
      {
        const rim=surface(256,230),mask=rim.getContext('2d');
        mask.drawImage(tile,0,0);
        mask.globalCompositeOperation='source-in';
        mask.fillStyle=edges[g];mask.fillRect(0,0,256,230);
        c.globalCompositeOperation='destination-over';
        for(let j=0;j<14;j++) c.drawImage(rim,6*Math.cos(j*.45),6*Math.sin(j*.45));
      }
      skins[g]=tile;
    }
    ctx.drawImage(skins[g],-.5,-.45,1,.9);
  }
  function badge(ctx,g,y) {
    ctx.save();
    ctx.shadowColor='transparent';
    ctx.fillStyle=['#404653','#145935','#154f95','#724006'][g];
    ctx.beginPath();
    if(ctx.roundRect)ctx.roundRect(-.073,y-.029,.146,.058,.028);
    else ctx.rect(-.073,y-.029,.146,.058);
    ctx.fill();
    ctx.fillStyle=edges[g]==='transparent'?'#ffe6b9':edges[g];
    ctx.scale(.001,.001);ctx.font='bold 40px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillText(grades[g],0,y*1000);
    ctx.restore();
  }
  // 套娃专属图案共用透明画布，图鉴、开果和录制使用同一份缓存。
  const charmArt=new Map();
  function charmTile(kind){
    if(charmArt.has(kind))return charmArt.get(kind);
    const tile=surface(480,480), c=tile.getContext('2d');
    c.scale(4,4);c.translate(60,60);c.lineJoin='round';c.lineCap='round';
    const [light,body,edge]=[
      ['#fffbd8','#ffcc56','#aa481e'],['#fffaf5','#ffb3c4','#bd4165'],
      ['#fffaff','#beabff','#6438a7'],['#fff7a3','#ffae19','#aa4515'],
      ['#dcffff','#51dfed','#394ba5']
    ][kind];
    function grad(a,b,y=-35,z=38){
      const g=c.createLinearGradient(0,y,0,z);g.addColorStop(0,a);g.addColorStop(1,b);return g;
    }
    function paint(fill,line=edge,w=2){
      if(fill){c.fillStyle=fill;c.fill();}
      if(line){c.lineWidth=w;c.strokeStyle=line;c.stroke();}
    }
    function oval(x,y,w,h,color,line=null,angle=0){
      c.beginPath();c.ellipse(x,y,w,h,angle,0,7);paint(color,line);
    }
    function path(points,color,line=edge,w=2){
      c.beginPath();for(const p of points){
        if(p.length===2)c.lineTo(...p);else c.quadraticCurveTo(...p);
      }
      if(color)c.closePath();paint(color,line,w);
    }
    function gem(x,y,r){
      path([[x,y-r],[x+r*.62,y],[x,y+r],[x-r*.62,y]],'#7fedff',edge,1.4);
      path([[x,y-r+1],[x,y+2],[x-r*.55,y]],'white',null);
      path([[x,y+2],[x+r*.55,y],[x,y+r-1]],'#557de6',null);
    }
    const coat=grad(light,body);
    if(kind===0){
      oval(0,37,51,12,'#e8fcff','#987453');
      oval(0,36,44,7,'#e58224');
      path([[-32,-20],[-34,-32,0,-32],[34,-32,32,-20],[43,27],[45,40,0,40],[-45,40,-43,27]],coat);
      path([[-34,-18],[-33,-32,0,-32],[33,-32,34,-18],[37,-4],[29,6,25,-7],[21,-16,9,-10],[-7,-4,-14,-11],[-21,-16,-21,-3],[-27,7,-36,-3]],grad('#ffb336','#ad3316',-32,0));
      oval(0,-24,30,6,'#ffc054');
      oval(0,-30,17,7,'#fff9dc');oval(1,-36,12,6,'white');
      path([[2,-43],[3,-54,16,-56]],null,'#397343',2.6);
      oval(0,-43,9,9,'#ee3354','#9d2647');oval(-3,-46,3,2,'white');
    }else{
      for(const side of [-1,1]){
        c.save();c.scale(side,1);
        if(kind===1){
          oval(21,-29,13,27,coat,edge,.23);
          oval(21,-29,7,21,'#ff879c',null,.23);
        }else if(kind===4){
          path([[30,3],[57,-17],[51,3],[57,9],[39,23]],'#6595ff');
          path([[14,-17],[30,-54],[33,-34],[45,-38],[28,-11]],grad('#ffe880','#ff9a54',-50,-20));
          gem(42,-12,11);
        }else{
          path([[11,-24],[47,-57,39,0],[22,0]],coat);
          path([[23,-23],[38,-39,34,-10]],'#ff879e',null);
        }
        c.restore();
      }
      oval(0,30,30,21,coat,edge);
      oval(0,6,43,35,coat,edge);
      oval(0,14,37,23,kind===4?'#cbffff':light);
      if(kind===1){
        path([[-14,-24],[-17,-39,0,-34],[19,-39,14,-24],[0,0,-14,-24]],'#ff4162');
        path([[-15,-39],[-5,-38],[0,-46],[4,-38],[15,-40],[7,-30],[-7,-30]],'#66bf66','#397943',1.5);
        for(const [x,y] of [[-7,-26],[6,-25],[0,-19]])oval(x,y,1.5,2,'#ffe3a1');
      }
      if(kind===2){
        path([[-10,-19],[0,-56],[10,-19]],grad('#fffdb0','#ffab35',-54,-18));
        for(let j=0;j<4;j++)oval(23-j*13,-20+j%2*3,12,8,['#70dedf','#b397fa','#ff9ec9','#ffc572'][j],edge,-.55);
      }
      if(kind===3){
        for(const x of [-9,0,9])oval(x,-21,2.5,6,'#d86b1b');
        oval(0,37,24,14,'#f74435',edge);
        oval(0,40,13,13,'#ffdf52',edge);star(c,0,40,9);
      }
      if(kind===4)gem(0,-19,16);
      for(const side of [-1,1]){
        oval(side*26,38,11,9,light,edge);
        oval(side*27,40,5,3,'#ffacac');
      }
    }
    const y=kind===0?12:7;
    for(const s of [-1,1]){
      oval(s*27,y+10,8,4,'#ff9393');
      oval(s*16,y,6.8,8.4,'#492137');
      oval(s*16-2,y-3,2.8,2.8,'#fff');
      oval(s*16+2,y+3,1.4,1.4,'#ffd692');
    }
    path([[-6,y+7],[0,y+10,6,y+7],[0,y+24,-6,y+7]],'#fc607a','#5e2633',1.5);
    star(c,-43,-20,6);star(c,44,21,5);
    charmArt.set(kind,tile);return tile;
  }
  function drawSurprise(ctx,outcome){
    if(outcome.exclusive){
      ctx.drawImage(charmTile(outcome.artIndex),-.5,-.5,1,1);
      return;
    }
    if(outcome.night){
      ctx.scale(.01,.01);ctx.font='72px "Apple Color Emoji","Segoe UI Emoji",sans-serif';
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.shadowColor='#91faff';ctx.shadowBlur=16;
      ctx.fillText(outcome.glyph,0,0);
    }else{
      const cell=['cat','gold','mini','banana'].indexOf(outcome.egg);
      ctx.drawImage(art.surprises,(cell%2)*627,Math.floor(cell/2)*627,627,627,-.5,-.54,1,1);
    }
  }

  // 软芯保持封闭。出口、内壁和果肉共用同一个二维坐标，不裁掉底层模型。
  function drawOpening(ctx,engine){
    const {sim,outcome,podsOut,squeeze:rise}=engine;
    const lot=outcome.lots[podsOut.length];
    const px=sim.pierce[0]*.94,py=sim.pierce[1]*(1-sim.squash)-sim.squash;
    const k=clamp((sim.time-sim.piercedAt)/.18);
    if(!k)return [px,py];
    const size=(.184+rise*.092)*k;
    ctx.save();
    ctx.translate(engine.cx+px*engine.radius,engine.by-py*engine.radius);
    ctx.scale(engine.radius,engine.radius);
    ctx.beginPath();
    for(let i=0;i<48;i++){
      const a=i*Math.PI/24,r=size*(1+.052*Math.sin(7*a+px*17)+.035*Math.sin(11*a+py*11));
      ctx.lineTo(Math.cos(a)*r,Math.sin(a)*r*1.1);
    }
    ctx.closePath();
    const wall=ctx.createRadialGradient(0,py*.06*k,0,0,0,size*1.1);
    wall.addColorStop(0,'#693413');wall.addColorStop(.59,'#85441d');
    wall.addColorStop(.88,'#cc813a');wall.addColorStop(1,'#ffdd88');
    ctx.fillStyle=wall;ctx.fill();
    ctx.lineWidth=.016*k;ctx.strokeStyle='#ffdc92';ctx.stroke();
    if(lot){
      const lift=clamp((rise-.24)/.76);
      if(lift>0){
        ctx.moveTo(size*(1+lift*.6),-lift*.09);
        ctx.ellipse(0,-lift*.09,size*(1+lift*.6),size*(1.1+lift),0,0,Math.PI*2);
      }
      ctx.clip();
      ctx.translate(0,size*1.13*(1-rise));
      ctx.rotate(-.36+.81*rise);
      const width=size*(1.46+lift*.96);
      ctx.scale(width,width);
      if(lot.grade){
        ctx.shadowBlur=10+8*rise;
        ctx.shadowColor=['#ffda72','#95ee91','#c6a0ff','#ff659b'][lot.grade];
      }
      if(outcome.egg)drawSurprise(ctx,outcome);else pulp(ctx,lot.grade);
      if(lot.grade>=2 && lift>.5)star(ctx,.31,-.2,.085);
    }
    ctx.restore();
    return [px,py];
  }
  // 限定的环绕特效使用开奖时钟，成片和游戏共用同一段演出。
  function charmHalo(ctx,dragon,t){
    ctx.save();
    const k=clamp(t/.85),r=.38+.21*k;
    ctx.globalAlpha=.9*k;
    const halo=ctx.createRadialGradient(0,0,.18,0,0,.71);
    halo.addColorStop(0,dragon?'#e3ffff':'#fff6b3');
    halo.addColorStop(.62,dragon?'#64ecffd0':'#ffc930da');
    halo.addColorStop(1,dragon?'#a955ff00':'#ff642400');
    ctx.fillStyle=halo;ctx.fillRect(-.71,-.71,1.42,1.42);
    if(dragon){
      ctx.rotate(t*.36);
      for(let n=0;n<12;n++){
        ctx.rotate(Math.PI/6);
        ctx.fillStyle=n%2?'#dafffe99':'#b9a3ffab';
        ctx.beginPath();ctx.moveTo(-.065,.23);ctx.lineTo(0,.61+.09*Math.sin(t*4+n));
        ctx.lineTo(.065,.23);ctx.fill();
      }
    }
    for(let j=0;j<9;j++){
      const a=t*.88+j*Math.PI*2/9;
      ctx.save();ctx.translate(r*Math.cos(a),r*.88*Math.sin(a));
      if(dragon)star(ctx,0,0,.05+.03*Math.cos(j+t*6));
      else{
        ctx.rotate(.25*Math.sin(a));ctx.scale(.25+.75*Math.abs(Math.cos(j+t*3)),1);
        ctx.beginPath();ctx.arc(0,0,.056,0,Math.PI*2);ctx.fillStyle='#ffb321';ctx.fill();
        ctx.lineWidth=.009;ctx.strokeStyle='#fff699';ctx.stroke();star(ctx,0,0,.037);
      }
      ctx.restore();
    }
    ctx.restore();
  }
  function drawReward(ctx, outcome, items, t, time, tray) {
    const opening = clamp(t / 0.27);
    const pop = 1 + Math.sin(Math.PI * opening) * 0.13;
    ctx.save();
    ctx.scale(pop, pop * (0.74 + 0.26 * opening));
    if(!outcome.icon || !items.length)ctx.drawImage(art.fruit, 28, 641, 578, 609, -0.47, -0.49, 0.94, 0.95);
    ctx.restore();
    items.forEach((item, i) => {
      const previous = tray && tray[i];
      const k = clamp((t - (tray ? 0 : 0.26 * i)) / 0.48);
      if (!k) return;
      const hop = Math.sin(k * Math.PI);
      const stretch = (item.flatten || 0) + 0.22 * item.poke * Math.sin(item.poke * 12);
      const size = previous ? 0.29 + (item.w - 0.29)*k : item.w * (1 - (1 - k) ** 3 + 0.22 * hop);
      ctx.save();
      ctx.translate(item.x * k + (item.dragx || 0) + (previous ? previous.x * (1-k) : 0),
        item.y * k + (item.dragy || 0) - hop * 0.29 + (previous ? 0.42*(1-k) : 0));
      ctx.rotate(item.angle + (i % 2 ? -1 : 1) * hop * 0.42 + stretch);
      ctx.scale(size * (1 + stretch), size * (1 - stretch));
      ctx.shadowColor = 'rgba(118,47,0,0.37)';
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 5;
      const lot = outcome.lots && outcome.lots[i];
      if (lot && lot.grade >= 2) {
        ctx.shadowColor = edges[lot.grade];
        ctx.shadowBlur = 26;
        star(ctx, 0.35, -0.3, 0.19);
        star(ctx, -0.28, 0.25, 0.11);
      }
      if(!outcome.icon && outcome.exclusive && outcome.artIndex>=3){
        const dragon=outcome.artIndex===4;
        ctx.shadowBlur=0;ctx.shadowOffsetY=0;
        charmHalo(ctx,dragon,t);
        if(dragon)ctx.rotate(-.32*Math.exp(-t*3)*Math.sin(t*8));
      }
      if((outcome.egg==='mini'||outcome.exclusive) && !outcome.icon){
        const pulse=Math.sin(time*4.6);
        ctx.rotate(.07*pulse);
        ctx.shadowColor=outcome.egg==='charm4'?'#75faff':'#ffd356';
        ctx.shadowBlur=19+7*pulse;
        star(ctx,.36,-.32,.11+.04*pulse);
        star(ctx,-.39,.18,.08-.03*pulse);
      }
      if(outcome.egg){
        drawSurprise(ctx,outcome);
      } else {
        pulp(ctx,lot && lot.grade);
        if(outcome.newLots?.includes(i) && t<2.2){
          ctx.save();
          ctx.beginPath();ctx.ellipse(0,0,.39,.31,-.36,0,7);ctx.clip();
          const x=((t-.48)*1.65)%1.35-.68;
          const shine=ctx.createLinearGradient(x-.14,0,x+.14,.07);
          shine.addColorStop(0,'#fff0');shine.addColorStop(.5,'#fffD');shine.addColorStop(1,'#fff0');
          ctx.fillStyle=shine;ctx.fillRect(-.5,-.5,1,1);ctx.restore();
        }
        if (outcome.tier === 'legend') {
          ctx.shadowColor = 'transparent';
          const glaze=ctx.createLinearGradient(-.12,-.08,.13,.16);
          ['#863507','#fd8308','#ffed76','#ed7502'].forEach((v,j)=>glaze.addColorStop(j/3,v));
          ctx.fillStyle=glaze;
          ctx.beginPath();ctx.ellipse(0,-.04,.24,.115,-.36,0,Math.PI*2);ctx.fill();
          const drip=.22+.05*Math.sin(time*3+i);
          ctx.beginPath();ctx.moveTo(-.13,-.03);ctx.bezierCurveTo(-.12,drip+.13,.085,drip+.12,.025,.11);
          ctx.quadraticCurveTo(.05,.03,.18,-.09);ctx.fill();
          ctx.fillStyle='#fff5b8';ctx.beginPath();ctx.ellipse(-.06,.12,.014,.066,-.17,0,Math.PI*2);ctx.fill();
          star(ctx,.10,-.1,.05);
        }
      }
      ctx.restore();
    });
    if (!outcome.egg && !outcome.icon) items.forEach((item,i)=>{
      const lot=outcome.lots[i];
      if (lot && t>(tray?0:.26*i)+.43) {
        ctx.save();
        ctx.translate(item.x+(item.dragx||0),item.y+(item.dragy||0));
        if(outcome.lots.some(p=>p.grade!==lot.grade))badge(ctx,lot.grade,item.w*.20);
        if(outcome.newLots?.includes(i) && t<3){
          star(ctx,.09,-.065,.034+.018*Math.sin(t*10));
        }
        ctx.restore();
      }
    });
    if (!items.length) {
      ctx.fillStyle = '#876335';
      ctx.font = '900 120px sans-serif';
      ctx.textAlign = 'center';
      ctx.save();
      ctx.scale(0.001, 0.001);
      ctx.fillText('…', 0, -15 + 10 * Math.sin(time * 3));
      ctx.restore();
    }
  }

  function glints(ctx, t) {
    const points = [[-0.5, -0.26], [0.48, 0.07], [0.34, -0.4], [-0.43, 0.21], [-0.23, -0.19], [0.14, 0.09]];
    points.forEach(([x, y], i) => {
      const s = Math.max(0, Math.sin(t * 3 + i * 4.2));
      star(ctx, x, y, (i < 2 ? 0.073 : 0.047) * s);
    });
  }

  // 不支持 WebGL2 的设备：用平面图加裂片轮廓保留完整玩法。
  function drawFlat(ctx, sim, look, x, y, r) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1 + sim.squash * 0.4, 1 - sim.squash);
    const k = r / 226;
    ctx.drawImage(art.fruit, 44, 9, 540, 610, -276 * k, -343 * k, 540 * k, 610 * k);
    for (const s of sim.shards) {
      if (!s.front || s.hp || s.loose) continue;
      const p = sim.place(s);
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * Math.PI * 2 + s.key * 6;
        ctx.lineTo((p[0] + Math.cos(a) * 0.13) * r, -(p[1] + Math.sin(a) * 0.13) * r);
      }
      ctx.closePath();
      const d = clamp(sim.sample(sim.net, s.c[0], s.c[1]) * 2);
      ctx.fillStyle = 'rgba(70,24,0,' + (0.1 + d * 0.45) + ')';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#fff3cf';
      ctx.stroke();
    }
    if(!sim.peel && sim.coreVisible){
      // 无 WebGL 时同样从保留的压痕绘制坑口和侧壁。
      for(const shard of sim.shards){
        if(!shard.front)continue;
        const [x,y]=shard.c,d=sim.sample(sim.net,x,y);
        if(d<.12)continue;
        const size=r*(.12+.13*d),cx=x*r,cy=-y*r;
        const wall=ctx.createRadialGradient(cx,cy+size*.28,size*.23,cx,cy,size);
        wall.addColorStop(0,'#ab5824');wall.addColorStop(.65,'#e9a34d');
        wall.addColorStop(.91,'#ffe6a2');wall.addColorStop(1,'#ffdfa000');
        ctx.fillStyle=wall;ctx.fillRect(cx-size,cy-size,size*2,size*2);
      }
    }
    ctx.restore();
  }

  function drawBody(ctx, sim, view) {
    const body = DurianBody.get();
    if (sim.coreVisible) {
      ctx.save();
      ctx.translate(view.x, view.y);
      const stem=sim.clay?.shaped?sim.clay.place([0,1,0]):[0,1];
      ctx.translate(stem[0]*view.r,(1-stem[1]+sim.squash*1.9+.03)*view.r);
      if(view.clue){
        ctx.rotate((1-view.clue.fresh)*.32);
        ctx.filter='saturate('+(.26+view.clue.fresh)+')';
      }
      drawStem(ctx, view.r);
      ctx.restore();
    }
    const frame = body && body.draw(sim, view);
    if (frame) ctx.drawImage(frame, 0, 0, view.w, view.h);
    else if (sim.coreVisible) drawFlat(ctx, sim, view.look, view.x, view.y, view.r);
  }

  Engine.prototype.render = function () {
    const ctx = this.ctx;
    const t = this.time;
    const s = this.size;
    const sim = this.sim;
    ctx.drawImage(art.table, 0, 0, this.w, this.h);
    if(this.outcome.market){
      const market=markets[this.outcome.market];
      const shade=ctx.createLinearGradient(0,0,0,this.h);
      shade.addColorStop(0,market.ink+'80');shade.addColorStop(.52,market.tint+'22');shade.addColorStop(1,market.ink+'47');
      ctx.fillStyle=shade;ctx.fillRect(0,0,this.w,this.h);
    }
    const drop = (1 - this.enter) * (1 - this.enter) * 1.5;
    if (this.phase === 'revealed') {
      shadow(ctx, this.cx, this.floor - s * 0.02, s * 0.53, s * 0.094);
      ctx.save();
      ctx.translate(this.cx, this.cy);
      ctx.scale(s, s);
      if (this.opened < 0.55) {
        const k = this.opened / 0.55;
        ctx.save();
        ctx.fillStyle = (this.outcome.full ? 'rgba(255,210,62,' : 'rgba(255,255,228,') + (1 - k) + ')';
        for (let i = 0; i < 26; i++) {
          ctx.rotate(Math.PI / 13);
          ctx.beginPath();
          ctx.moveTo(0.24 + k * 0.43, -0.028);
          ctx.lineTo(0.55 + k * 0.58 + (i % 3) * 0.083, 0);
          ctx.lineTo(0.24 + k * 0.43, 0.028);
          ctx.fill();
        }
        ctx.restore();
      }
      drawReward(ctx, this.outcome, this.items, this.opened, t, this.podsOut);
      glints(ctx, t);
      ctx.restore();
    } else {
      const wide = 1 + sim.squash * .13;
      const fade = 1 - drop * 0.5;
      shadow(ctx, this.cx, this.floor - s * 0.012, s * 0.55 * wide * fade, s * 0.105 * fade);
      shadow(ctx, this.cx, this.floor - s * 0.018, s * 0.34 * wide * fade, s * 0.05 * fade);
    }
    const next=this.phase==='squeeze' && sim.peel && this.squeeze>0
      ? this.outcome.lots[this.podsOut.length] : null;
    if (this.phase !== 'revealed' || this.opened < 2.35) {
      drawBody(ctx, sim, {
        w: this.w, h: this.h, x: this.cx, y: this.by - drop * this.radius, r: this.radius,
        scale: Math.min(2, this.dpr) * this.quality, look: this.flavor.look,
        lining: pulpMaterials[0], pulp: next && pulpMaterials[next.grade]
      });
    }
    const opening=sim.coreVisible && sim.pierce?drawOpening(ctx,this):null;
    if (this.phase === 'squeeze') {
      ctx.save();
      ctx.translate(this.cx, this.cy);
      ctx.scale(s,s);
      if(next && next.grade>=2 && this.squeeze>.4){
        const glow=ctx.createRadialGradient(0,0,0,0,0,.26);
        glow.addColorStop(0,'white');glow.addColorStop(.3,pulpColors[next.grade][2]);glow.addColorStop(1,'transparent');
        ctx.save();ctx.globalAlpha=this.squeeze*.42;ctx.scale(.42,1);ctx.fillStyle=glow;
        ctx.fillRect(-.3,-.3,.6,.6);ctx.restore();
      }
      this.podsOut.forEach((p,i) => {
        const grade=this.outcome.lots[i].grade;
        const k = clamp((t-p.at)/(grade>=2?.68:.43));
        const r = 0.29 + Math.sin(k*Math.PI)*0.16;
        ctx.save();
        if (k > 0.7) shadow(ctx,p.x,0.5,0.17,0.046);
        const origin=opening||sim.pierce,blend=origin?(1-k)*this.radius/s:0;
        ctx.translate(p.x*k+(origin?origin[0]*blend:0),
          .42*k*k-.20*Math.sin(k*Math.PI)-(origin?origin[1]*blend:0));
        ctx.rotate(0.45 + (i%2 ? -1 : 1)*Math.sin(k*Math.PI));
        ctx.save();ctx.scale(r,r);pulp(ctx,grade);ctx.restore();
        if(k>.85){ctx.rotate(-.45);badge(ctx,grade,.09);}
        ctx.restore();
      });
      ctx.restore();
    }
    for (const p of this.sparks) star(ctx, p.x, p.y, p.r * s * clamp((0.9 - p.age) * 2.3));
    if(this.phase==='revealed')drawPayout(ctx,this);
    if (this.phase === 'revealed' && this.opened < 0.16) {
      ctx.fillStyle = 'rgba(255,249,192,' + 0.6 * (1 - this.opened / 0.16) + ')';
      ctx.fillRect(0, 0, this.w, this.h);
    }
  };

  Engine.prototype.start = function () {
    let last = performance.now(), slow = 0, seen = 0;
    const tick = now => {
      window.requestAnimationFrame(tick);
      if (this.paused || document.hidden) { last = now; return; }
      const gap = now - last;
      if (gap < 6) return;
      last = now;
      this.update(Math.min(0.05, gap / 1000));
      this.render();
      // 持续掉帧时只降低果身渲染分辨率，形变与声音不变。
      if (gap < 200) {
        seen++;
        if (gap > 24) slow++;
        if (seen >= 60) {
          if (slow > 24 && this.quality > 0.55) this.quality *= 0.8;
          seen = slow = 0;
        }
      }
    };
    window.requestAnimationFrame(tick);
  };

  Engine.prototype.exportPosterDataUrl = function (mime, quality) {
    const poster = surface(1080, 1440);
    const ctx = poster.getContext('2d');
    ctx.drawImage(art.table, 0, 0, 1080, 1440);
    shadow(ctx, 540, 960, 390, 68);
    ctx.save();
    ctx.translate(540, 645);
    ctx.scale(740, 740);
    drawReward(ctx, this.outcome, this.items.map(p => Object.assign({}, p, { poke: 0, flatten: 0, dragx: 0, dragy: 0 })), 2, 0);
    glints(ctx, 0.5);
    ctx.restore();
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    ctx.font = '900 106px sans-serif';
    ctx.strokeStyle = '#563214';
    ctx.lineWidth = 22;
    ctx.strokeText(this.outcome.title, 540, 185);
    ctx.fillStyle = '#fff68a';
    ctx.fillText(this.outcome.title, 540, 185);
    ctx.fillStyle = '#613717';
    ctx.font = 'bold 49px sans-serif';
    ctx.fillText('买入 ' + this.outcome.cost + ' · 估价 ' + this.outcome.value + ' · ' + profit(this.outcome), 540, 1210, 978);
    ctx.font = 'bold 38px sans-serif';
    ctx.fillText((this.outcome.record ? '新纪录 · ' : '') + markets[this.outcome.market||0].variety + ' · ' + this.flavor.name + '  /  ' + this.outcome.serial, 540, 1330);
    return poster.toDataURL(mime, quality);
  };
  function thumbnail(canvas, result, grade=0) {
    result={...result,icon:true,lots:Array.from({length:result.pods||0},()=>({grade}))};
    const ctx = canvas.getContext('2d');
    const size=Math.min(canvas.width,canvas.height);
    ctx.setTransform(size,0,0,size,canvas.width/2,canvas.height/2);
    const slots = result.egg ? [[0,0,.98,0]] : result.pods===1 ? [[0,0,.69,.12]] : positions[result.pods];
    drawReward(ctx, result, slots.map(([x,y,w,angle]) => ({x,y,w,angle,poke:0})), 2, 0);
  }
  const specials=[
    {id:'jade',name:'翡翠荔枝脆',from:1,look:{deep:[7,92,76],mid:[13,195,147],lite:[209,255,210],spark:.3}},
    {id:'sunset',name:'落霞蜜桃脆',from:3,look:{deep:[183,29,80],mid:[255,113,83],lite:[255,230,149],spark:.55}},
    {id:'pearl',name:'月光珍珠脆',from:4,look:{deep:[85,65,180],mid:[168,172,255],lite:[255,248,254],spark:1}}
  ];
  const honey={id:'honey',name:'星蜜琉璃脆',look:{deep:[93,31,130],mid:[181,93,231],lite:[252,208,252],spark:1},premium:1.1};
  const berry = { id:'berry', name:'碎钻蓝莓釉', look:{ deep:[52,22,150], mid:[126,84,236], lite:[214,196,255], spark:0.9 }, premium:1.15 };
  const aurora = { id:'aurora', name:'极光双层脆', look:{ deep:[36,92,190], mid:[104,190,246], lite:[226,246,255], spark:1 }, layers:2, premium:1.5 };
  const blackgold = { id:'blackgold', name:'黑金猫山王', look:{ deep:[14,9,7], mid:[64,44,28], lite:[236,178,70], spark:0.8 }, layers:2, premium:1.8 };

  const gifts='玫瑰荔枝 桃花冻 西柚汽水 珊瑚蜜 柿子糖 香橙雪 芒果乳酪 柠檬塔 青提冰 海盐薄荷 翡翠糖 湖水蓝 星空泡泡 蝶豆花 葡萄冻 蓝莓奶盖 紫藤雨 薰衣草 香芋泥 梦幻兰 独角兽 樱花雾 草莓糖 红丝绒'.split(' ').map((name,i)=>{
    const n=parseInt('f34c79 ff8d94 fa6152 ec743b f49e41 ffbe36 e8d442 d8eb63 86d862 49dfa5 12bba6 39d7e5 3195fb 506cda 723ce0 7962ea a76ce3 b194f5 d2a5fe e392ef f964cf fbaed9 fd568e bc2249'.split(' ')[i],16);
    const mid=[n>>16,n>>8&255,n&255];
    return {id:'gift'+i,name,pack:i<12?'vip':'social',look:{mid,deep:mid.map(x=>x*.42),lite:mid.map(x=>180+x*.29),spark:.32+i%4*.17}};
  });
  const stars='北极星 星云糖 银河霜 月光石 天琴座 蓝星雨 星河蜜 彗星尾 星愿粉 萤火星 星芒橙 暮星紫'.split(' ').map((name,i)=>{
    const mid=[66+Math.round(60*Math.cos(i*.51)),54+Math.round(42*Math.sin(i*.51)),130+i*9];
    return {id:'star'+i,pack:'stars',name,look:{deep:[16,10,62],mid,lite:[250,209+i*4,255],spark:1.3}};
  });
  const mystery={id:'mystery',name:'星愿套娃',layers:2,look:{deep:[32,8,61],mid:[171,45,132],lite:[255,222,95],spark:1}};
  const galaxy={id:'galaxy',name:'星河琉璃脆',layers:2,look:{deep:[37,16,115],mid:[30,192,196],lite:[255,203,244],spark:1.6}};
  function bonusFruit(tier,first){
    const presetOutcome=rollOutcome(2,6,tier,false,false,{bonus:true,first});
    presetOutcome.firstCharm=!!first;
    presetOutcome.market=presetOutcome.priceTier=tier;
    return {cost:0,quality:2,flavor:mystery,presetOutcome};
  }
  function offers(vipUnlocked, marketId, rounds, social=false,tier=0,boost=false,state={}) {
    const market=markets[marketId];
    const gradeMap=market.exclusive?tier:marketId;
    const quality=gradeMap>=4?1:0;
    const pool=specials.filter(f=>market.id>=f.from);
    const chance=[0,12,22,32,44,56,0][market.id];
    const offset=random(4);
    return Array.from({length:6},(_,slot)=>{
      const lower=slot>=3, isVip=market.exclusive||lower;
      const special=chance && random(100)<chance*(lower?1.28:1);
      const flavor=market.exclusive ? (random(2)?aurora:blackgold) :
        special ? pool[random(pool.length)] :
        state.stars && random(100)<28 ? stars[random(12)] :
        lower && random(100)<78 ? gifts[random(social?24:12)] :
        social && random(100)<25 ? gifts[12+random(12)] : flavors[(offset+slot)%4];
      const presetOutcome=rollOutcome(quality,rounds,gradeMap,market.exclusive,lower,state);
      presetOutcome.market=marketId;
      presetOutcome.priceTier=gradeMap;
      const bulk=presetOutcome.egg ? .5 : presetOutcome.lots.reduce((s,p)=>s+p.grams,0)/920;
      const size=random(100);
      const band=size<(lower?20:55)?0:size<(lower?70:90)?1:2;
      const swell=clamp(band*.36+.08+Math.random()*.13+(bulk-.5)*.16);
      const fresh = clamp((presetOutcome.top||0)/4+Math.random()*.6);
      const hollow = bulk+Math.random()*.65 < .8;
      const cost=markets[gradeMap].price;
      return {bonus:market.exclusive&&boost?1.6:1,swell,fresh,hollow,cost,quality,flavor,presetOutcome,isVip,vipOnly:isVip&&!vipUnlocked};
    });
  }
  let still;
  function displayOffer(tile, offer) {
    still = still || new Squish();
    const ctx = tile.getContext('2d');
    ctx.clearRect(0, 0, tile.width, tile.height);
    shadow(ctx, 80, 160, 62, 11);
    drawBody(ctx, still, {
      w: tile.width, h: tile.height, x: 80, y: 100, r: 54+offer.swell*8, wide:.9+offer.swell*.16, clue:offer, scale: 1.5, look: offer.flavor.look
    });
    if (offer.isVip) {
      ctx.fillStyle = offer.vipOnly ? 'rgba(42, 24, 12, 0.55)' : '#ffcf48';
      ctx.beginPath();if(ctx.roundRect)ctx.roundRect(23,5,114,28,14);else ctx.rect(23,5,114,28);ctx.fill();
      ctx.fillStyle = offer.vipOnly ? '#ffe58f' : '#4a2606';
      ctx.font = 'bold 15px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(offer.vipOnly ? '🔒 关注解锁' : offer.flavor.layers?'✦ 双层脆':'✦ 珍品', 80, 26);
    }
  }
  // 以手指落点为采样中心，放大画在独立镜片上。
  function flashlight(lens,tile,offer,x,y) {
    const ctx=lens.getContext('2d');
    const out=offer.presetOutcome;
    const slots=out.egg ? [[0,0,.57,0]] : positions[out.pods];
    ctx.save();
    ctx.fillStyle='#ffe9a8';ctx.fillRect(0,0,216,216);
    ctx.translate(108,108);ctx.scale(2.4,2.4);ctx.translate(-x,-y);
    ctx.drawImage(tile,0,0);
    ctx.strokeStyle='#fff8b4';ctx.lineWidth=3;
    ctx.beginPath();ctx.arc(x,y,44,0,7);ctx.stroke();ctx.clip();
    ctx.beginPath();ctx.arc(80,100,48+offer.swell*9,0,7);ctx.clip();
    const beam=ctx.createRadialGradient(x,y,0,x,y,44);
    beam.addColorStop(0,'#fff9bc');beam.addColorStop(1,'#ffae36bc');
    ctx.fillStyle=beam;ctx.fillRect(0,0,160,174);
    slots.forEach(([dx,dy,w,a],i)=>{
      ctx.save();ctx.translate(80+dx*130,100+dy*130);ctx.rotate(a);
      ctx.filter='blur(3px)';const light=ctx.createLinearGradient(-20,0,20,0);
      ['#ff5da8','#ffe763','#6affcc','#9059ff'].forEach((v,k)=>light.addColorStop(k/3,v));
      ctx.fillStyle=out.egg?light:['#fff',...edges.slice(1)][out.lots[i].grade];
      ctx.shadowColor=out.egg?'#fc8eef':ctx.fillStyle;ctx.shadowBlur=10;ctx.beginPath();
      if(out.egg) for(let j=0;j<10;j++){
        const r=j%2?14:31;ctx.lineTo(r*Math.cos(j*.628),r*Math.sin(j*.628));
      } else ctx.ellipse(0,0,w*48,w*31,0,0,7);
      ctx.fill();ctx.filter='none';
      if(out.egg || out.lots[i].grade>=2 && Math.sin((x+y)*.17+i)>.65) star(ctx,4,-6,10);
      ctx.restore();
    });
    ctx.restore();
  }
  return { grades, edges, markets, level, art, flavors, gifts, stars, mystery, charms, galaxy, bonusFruit, specials, oddPrices, Engine, loadArt, profit, payoutTier, rank, results, thumbnail, honey, berry, aurora, blackgold, offers, flashlight, displayOffer };
})();
