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
    { id: 'revenge_empty', pods: 0, tier: 'revenge', title: '空气榴莲', desc: '风一吹，连榴莲味都没留下。' },
    { id: 'revenge_tiny', pods: 1, tier: 'revenge', title: '一房独苗', desc: '这么大的壳，就住了这么一小口。' },
    { id: 'n_two', pods: 2, title: '双黄小甜心', desc: '一人一房，分你一半。' },
    { id: 'r_three', pods: 3, title: '三房软糯糯', desc: '三团绵密奶油，入口就化。' },
    { id: 'sr_four', pods: 4, tier: 'sr', title: '四房奶油厚肉', desc: '每一房都胖得快要弹出来！' },
    { id: 'ssr_five', pods: 5, tier: 'ssr', title: '五房爆浆金枕', desc: '满满五大房，今天是报恩榴莲！' },
    { id: 'legend_lava', pods: 5, tier: 'legend', title: '焦糖流心榴莲', desc: '烤到金灿灿，满壳都是流心。' }
  ];
  const random = n => Math.floor(Math.random() * n);
  const clamp = n => Math.max(0, Math.min(1, n));
  function rollOutcome(quality = 0) {
    const n = random(100);
    const index = n < 22 ? random(4) : n < 36 ? 4 + random(2) : n < 94 ? 6 + random(4) : 10;
    const item = results[index >= 4 && index < 10 ? Math.min(10,index + quality) : index];
    return Object.assign({ tier: item.egg ? 'egg' : 'regular', serial: 'NO.' + (1000 + random(9000)) }, item);
  }

  function appraise(out, quality, mult) {
    const base = Math.max(60, out.cost);
    const bonus = mult || 1;
    out.lots = [];
    for (let i = 0; i < (out.egg ? 1 : out.pods); i++) {
      const grams = Math.round((65 + random(165)) * (quality >= 3 ? 1.35 : 1));
      const roll = random(100) + quality * 6;
      const grade = roll >= 96 ? 3 : roll >= 88 ? 2 : roll >= 56 ? 1 : 0;
      const name = out.egg ? '隐藏彩蛋' : ['软糯','奶油','黄金','钻石'][grade];
      const value = Math.round(base * bonus * (out.egg ? 1.8 + random(4) : grams / 620 * [1,1.45,3.2,10.5][grade]));
      out.lots.push({ name, grams, grade, value });
    }
    out.value = out.lots.reduce((sum,p) => sum + p.value, 0);
  }
  function rank(foundCount) {
    if (foundCount >= results.length) return { title: '传奇榴莲大亨', bonusPct: 60, mult: 1.6 };
    if (foundCount >= 8) return { title: '榴莲鉴宝王', bonusPct: 35, mult: 1.35 };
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
      img.onerror = reject;
      img.src = urls[key];
    })));
  }

  // 果身半径为 1 时，图集里带果梗的参照尺寸
  const STEM = { x: 765, y: 4, w: 350, h: 148, cx: 934, cy: 352, r: 226 };
  const DONE = 0.84;

  function surface(w, h) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    return canvas;
  }

  // 只取果梗与叶子，避开原图里的果刺。
  function drawStem(ctx, r, sway) {
    const k = r / STEM.r;
    ctx.save();
    ctx.rotate(sway);
    ctx.scale(k, k);
    ctx.translate(-STEM.cx, -STEM.cy);
    ctx.beginPath();
    [[765, 4], [1115, 4], [1115, 152], [1040, 152], [990, 112], [974, 142], [912, 142], [908, 104], [850, 120], [765, 120]]
      .forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.clip();
    ctx.drawImage(art.fruit, STEM.x, STEM.y, STEM.w, STEM.h, STEM.x, STEM.y, STEM.w, STEM.h);
    ctx.restore();
  }

  function Engine(canvas, onChange, replay) {
    this.replay = replay;
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.sim = new Squish((amount, force, contact) => this.onCrack(amount, force, contact));
    this.onChange = onChange;
    this.quality = 1;
    this.pointers = new Map();
    this.time = 0;
    this.resize();
    this.reset();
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
    this.path = [];
    this.cursor = 0;
    this.playT = 0;
    this.idle = 1;
    if (this.replay) this.flavor = this.replay.flavor;
    if (offer && offer.flavor) this.flavor = offer.flavor;
    const q = (offer ? offer.quality : 0) + (this.flavor.qualityBoost || 0);
    if (this.replay) {
      this.outcome = this.replay.outcome;
    } else if (offer && offer.presetOutcome) {
      this.outcome = Object.assign({}, offer.presetOutcome);
    } else {
      this.outcome = rollOutcome(q);
    }
    if (!this.replay) {
      this.outcome.serial = this.outcome.serial + '-' + Date.now().toString(36);
      this.outcome.cost = offer ? offer.cost : 0;
      const mult = (offer && offer.albumMult ? offer.albumMult : 1) * (this.flavor.premium || 1);
      appraise(this.outcome, q, mult);
    }
    this.sim.reset(this.flavor.layers || 1);
    this.sim.golden = !!this.outcome.pods;
    this.pointers.clear();
    this.auto = 0;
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
    return { path: this.path, phase: this.phase, flavorId: this.flavor.id, outcome: this.outcome };
  };
  Engine.prototype.restoreResult = function (saved) {
    if (!saved || saved.phase !== 'revealed' || !saved.outcome || this.hits) return;
    const result = results.find(r => r.id === saved.outcome.id);
    if (!result) return;
    this.flavor = flavors.concat([berry, aurora, blackgold]).find(f => f.id === saved.flavorId) || flavors[0];
    this.outcome = Object.assign({ tier: result.egg ? 'egg' : 'regular', serial: saved.outcome.serial }, result);
    if (Array.isArray(saved.path)) {
      this.path = saved.path.slice(0, 480).filter(p => Array.isArray(p) && p.length === 4 && p.every(Number.isFinite));
    }
    this.outcome.cost = saved.outcome.cost || 0;
    this.outcome.value = Number.isFinite(saved.outcome.value) ? saved.outcome.value : 60;
    this.outcome.lots = saved.outcome.lots || [];
    this.outcome.doubled = !!saved.outcome.doubled;
    this.reveal(true);
  };
  Engine.prototype.notify = function () {
    const pct = this.phase === 'crack' ? Math.min(100, Math.round(100 * this.sim.fraction() / DONE)) :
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
    this.idle = 0;
  };
  Engine.prototype.touchMove = function (slot, p) {
    const c = this.sim.contacts.get(slot);
    if (!c || c.released) return;
    if (Math.hypot(c.goal[0] - p[0], c.goal[1] - p[1]) < 0.035) return;
    this.record(1, slot, p[0], p[1]);
    this.sim.move(slot, p);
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
      Sound.playDough(force);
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
    this.aim(slot);
  };

  Engine.prototype.beginPinch = function () {
    const [a, b] = Array.from(this.pointers.values());
    for (const p of [a, b]) { p.x0 = p.x; p.y0 = p.y; }
    this.pinchFrom = this.pinchLast = Math.hypot(a.x - b.x, a.y - b.y);
  };

  // 手指落在果身附近才算接触；从空白处滑进来也会在碰到果身时按下。
  Engine.prototype.aim = function (slot) {
    const p = this.pointers.get(slot);
    if (!p || this.waitRelease) return;
    const pinching = this.pointers.size > 1;
    let [x, y] = this.local(p.x, p.y);
    if (pinching && p.live) {
      const [hx, hy] = this.local(p.x0, p.y0);
      x = hx + (x - hx) * 0.35;
      y = hy + (y - hy) * 0.35;
    }
    const near = Math.hypot(x, y) < (pinching ? 1.7 : 1.22);
    if (!p.live) {
      if (!near) return;
      p.live = true;
      this.pressDown = true;
      this.touchDown(slot, this.sim.pick(x, y));
      if (this.phase === 'squeeze') this.charge(0.16);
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
    p.x = x;
    p.y = y;
    this.aim(slot);
    if (this.pointers.size > 1) {
      const [a, b] = Array.from(this.pointers.values());
      const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      this.sim.axis = [(b.x - a.x) / dist, (a.y - b.y) / dist];
      this.sim.pinchGoal = clamp((this.pinchFrom - dist) / (this.radius * 1.1));
      if (this.phase === 'squeeze' && dist < this.pinchLast) this.charge((this.pinchLast - dist) / this.radius * 0.5);
      this.pinchLast = dist;
    } else if (this.phase === 'squeeze' && p.live && d > 3) this.charge(Math.min(0.045, d / this.size * 0.25));
  };

  Engine.prototype.onPointerUp = function (slot) {
    if (slot === undefined) {
      for (const key of Array.from(this.sim.contacts.keys())) this.touchUp(key);
      this.pointers.clear();
      this.auto = 0;
    } else {
      this.touchUp(slot);
      this.pointers.delete(slot);
    }
    this.sim.pinchGoal = 0;
    if (this.pointers.size) return;
    this.pressDown = false;
    if (this.grab) this.grab.poke = 0.84;
    this.grab = null;
    if (this.waitRelease) {
      this.waitRelease = false;
      this.lastPct = -1;
      this.notify();
    }
  };

  // 底部按钮：自动换位置捏碎；挤肉阶段从左右两侧合力挤。
  Engine.prototype.startAuto = function () {
    Sound.unlock();
    if (this.phase === 'revealed' || this.waitRelease) return;
    this.auto = 1;
    this.autoAt = 0;
    this.pressDown = true;
  };
  Engine.prototype.autoStep = function (dt) {
    if (this.phase === 'squeeze') {
      if (!this.sim.contacts.has(8)) {
        this.sim.axis = [1, 0];
        this.sim.press(8, [-0.8, -0.04, 0.6]);
        this.sim.press(9, [0.8, 0.04, 0.6]);
        this.charge(0.16);
      }
      this.sim.pinchGoal = 0.35 + 0.5 * this.squeeze;
      return;
    }
    this.autoAt -= dt;
    if (this.autoAt > 0 || this.finale) return;
    this.autoAt = 0.4;
    this.touchUp(8);
    this.auto = this.auto === 8 ? 9 : 8;
    this.touchUp(17 - this.auto);
    const left = this.sim.shards.filter(s => s.front && s.hp > 0 && !s.loose);
    let best = null, score = -1;
    for (const s of left) {
      let n = s.c[2] * 1.5 + s.key;
      for (const o of left) if (Math.hypot(o.c[0] - s.c[0], o.c[1] - s.c[1], o.c[2] - s.c[2]) < 0.36) n++;
      if (n > score) { score = n; best = s; }
    }
    if (best) this.touchDown(this.auto, this.sim.pick(best.n0[0], best.n0[1]));
  };

  Engine.prototype.shellBroken = function () {
    this.sim.crackAll();
    this.phase = 'squeeze';
    this.finale = null;
    if (!this.replay) Sound.playAllCracked();
    this.notify();
  };

  Engine.prototype.charge = function (amount) {
    if (this.waitRelease || this.phase !== 'squeeze') return;
    this.squeeze = clamp(this.squeeze + amount);
    if (this.squeeze >= 1) {
      const index = this.podsOut.length;
      if (index + 1 >= (this.outcome.pods || 1)) {
        this.reveal(false);
        return;
      }
      this.podsOut.push({ at: this.time, x: [-0.34, 0.34, -0.115, 0.115][index] });
      this.sparkle(this.cx, this.by, 9);
      this.sim.kick();
      this.sim.glow = 0.35;
      this.sim.releaseAll();
      this.squeeze = 0;
      this.waitRelease = true;
      this.pressDown = false;
      this.auto = 0;
      this.lastPct = -1;
      Sound.playSquishPop(1 + index * 0.12);
      this.notify();
    } else {
      Sound.playSqueezeCreak(this.squeeze);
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
    this.auto = 0;
    this.pointers.clear();
    const slots = this.outcome.egg ? [[0, -0.065, 0.68, 0]] : positions[this.outcome.pods];
    this.items = slots.map(([x, y, w, angle]) => ({ x, y, w, angle, poke: 0 }));
    if (!instant) {
      this.sim.burst();
      this.sparkle(this.cx, this.by, 26);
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
      this.enter = Math.min(1, this.enter + dt / 0.36);
      if (this.enter === 1) sim.squashV += 3.4;
    }
    if (this.phase === 'crack') {
      if (sim.touching()) this.idle = 0; else this.idle += dt;
      if (this.idle < 0.22) this.playT += dt;
      if (this.replay) this.feed();
      if (this.auto) this.autoStep(dt);
      if (!this.finale && sim.fraction() >= DONE) {
        const c = Array.from(sim.contacts.values())[0];
        this.finale = { p: c ? c.p.slice() : [0, 0, 1], t: 0, next: 0 };
      }
      if (this.finale) {
        // 残壳从最后的落点向外连环裂开，不让玩家追着零星小片按。
        const f = this.finale;
        f.t += dt;
        if (f.t >= f.next) {
          f.next += 0.05;
          sim.crack(f.p, 0.4 + f.t * 5, 0.9);
        }
        if (f.t > 0.4) this.shellBroken();
      }
    } else if (this.phase === 'squeeze') {
      if (this.auto) this.autoStep(dt);
      if (this.pressDown && !this.waitRelease) this.charge(dt * (this.auto ? 1.3 : 1.05));
      else if (!this.replay && this.squeeze > 0) {
        this.squeeze = Math.max(0, this.squeeze - dt * 0.64);
        this.notify();
      }
    }
    const squeezing = this.phase === 'squeeze';
    sim.squeeze = squeezing ? this.squeeze : 0;
    sim.slitGoal = squeezing ? 0.035 + (this.podsOut.length ? 0.03 : 0) + 0.2 * this.squeeze : 0;
    sim.bloom += ((squeezing ? this.squeeze : 0) - sim.bloom) * Math.min(1, dt * 16);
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
    if (this.phase === 'revealed') this.opened += dt;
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

  function drawReward(ctx, outcome, items, t, time, tray) {
    const opening = clamp(t / 0.27);
    const pop = 1 + Math.sin(Math.PI * opening) * 0.13;
    ctx.save();
    ctx.scale(pop, pop * (0.74 + 0.26 * opening));
    ctx.drawImage(art.fruit, 28, 641, 578, 609, -0.47, -0.49, 0.94, 0.95);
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
        ctx.shadowColor = lot.grade === 3 ? '#04eafa' : '#ff9800';
        ctx.shadowBlur = 26;
        star(ctx, 0.35, -0.3, 0.19);
        star(ctx, -0.28, 0.25, 0.11);
      }
      if (outcome.egg) {
        const cell = ['cat', 'gold', 'mini', 'banana'].indexOf(outcome.egg);
        ctx.drawImage(art.surprises, (cell % 2) * 627, Math.floor(cell / 2) * 627, 627, 627, -0.5, -0.54, 1, 1);
      } else {
        ctx.drawImage(art.fruit, 639, 665, 591, 531, -0.5, -0.45, 1, 0.9);
        if (outcome.tier === 'legend') {
          ctx.shadowColor = 'transparent';
          const glaze = ctx.createRadialGradient(0, 0, 0, 0, 0, 0.33);
          glaze.addColorStop(0, '#f98a00');
          glaze.addColorStop(1, 'rgba(255,146,0,0)');
          ctx.fillStyle = glaze;
          ctx.fillRect(-0.33, -0.33, 0.66, 0.66);
          star(ctx, 0.1, -0.12, 0.09);
        }
      }
      ctx.restore();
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
    ctx.restore();
  }

  function drawBody(ctx, sim, view) {
    const body = DurianBody.get();
    if (sim.coreVisible) {
      ctx.save();
      ctx.translate(view.x, view.y);
      ctx.translate(sim.leanX * view.r * 0.5, (sim.squash * 1.9 + sim.sample(sim.net, 0, 0.93) * 0.7 + 0.03) * view.r - sim.leanY * view.r * 0.1);
      drawStem(ctx, view.r, sim.leanX * 0.7);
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
    const drop = (1 - this.enter) * (1 - this.enter) * 1.5;
    if (this.phase === 'revealed') {
      shadow(ctx, this.cx, this.floor - s * 0.02, s * 0.53, s * 0.094);
      ctx.save();
      ctx.translate(this.cx, this.cy);
      ctx.scale(s, s);
      if (this.opened < 0.55) {
        const k = this.opened / 0.55;
        ctx.save();
        ctx.fillStyle = 'rgba(255,255,228,' + (1 - k) + ')';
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
      drawReward(ctx, this.outcome, this.items, this.opened, t, this.replay ? null : this.podsOut);
      glints(ctx, t);
      ctx.restore();
    } else {
      const wide = 1 + sim.squash * 0.9;
      const fade = 1 - drop * 0.5;
      shadow(ctx, this.cx, this.floor - s * 0.012, s * 0.55 * wide * fade, s * 0.105 * fade);
      shadow(ctx, this.cx, this.floor - s * 0.018, s * 0.34 * wide * fade, s * 0.05 * fade);
    }
    if (this.phase !== 'revealed' || this.opened < 3.4) {
      drawBody(ctx, sim, {
        w: this.w, h: this.h, x: this.cx, y: this.by - drop * this.radius, r: this.radius,
        scale: Math.min(2, this.dpr) * this.quality, look: this.flavor.look
      });
    }
    if (this.phase === 'squeeze') {
      ctx.save();
      ctx.translate(this.cx, this.cy);
      ctx.scale(s,s);
      this.podsOut.forEach((p,i) => {
        const k = clamp((t-p.at)/0.43);
        const r = 0.29 + Math.sin(k*Math.PI)*0.16;
        ctx.save();
        if (k > 0.7) shadow(ctx,p.x,0.5,0.17,0.046);
        ctx.translate(p.x*k, 0.42*k*k - 0.20*Math.sin(k*Math.PI));
        ctx.rotate(0.45 + (i%2 ? -1 : 1)*Math.sin(k*Math.PI));
        ctx.drawImage(art.fruit,639,665,591,531,-r/2,-r*0.45,r,r*0.9);
        ctx.restore();
      });
      ctx.restore();
    }
    for (const p of this.sparks) star(ctx, p.x, p.y, p.r * s * clamp((0.9 - p.age) * 2.3));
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
    ctx.fillText('脆皮榴莲  ·  ' + this.flavor.name + '  /  ' + this.outcome.serial, 540, 1330);
    return poster.toDataURL(mime, quality);
  };
  function thumbnail(canvas, result) {
    const ctx = canvas.getContext('2d');
    ctx.setTransform(150, 0, 0, 150, 80, 80);
    const slots = result.egg ? [[0, -0.065, 0.68, 0]] : positions[result.pods];
    drawReward(ctx, result, slots.map(([x,y,w,angle]) => ({x,y,w,angle,poke:0})), 2, 0);
  }
  const berry = { id:'berry', name:'碎钻蓝莓釉', look:{ deep:[52,22,150], mid:[126,84,236], lite:[214,196,255], spark:0.9 }, premium:1.15 };
  const aurora = { id:'aurora', name:'极光双层脆', look:{ deep:[36,92,190], mid:[104,190,246], lite:[226,246,255], spark:1 }, layers:2, premium:1.5, qualityBoost:2 };
  const blackgold = { id:'blackgold', name:'黑金猫山王', look:{ deep:[14,9,7], mid:[64,44,28], lite:[236,178,70], spark:0.8 }, layers:2, premium:1.8, qualityBoost:3 };

  function scanHint(out) {
    if (out.egg) return '✨ 透视：疑似稀有彩蛋！';
    if (out.pods >= 5) return '🔥 透视：5房满肉大货！';
    if (out.pods === 4) return '✨ 透视：4房厚肉稳赚';
    if (out.pods === 0) return '⚠ 透视：空壳预警！';
    if (out.pods === 1) return '⚠ 透视：独苗刺客';
    return '透视：约 ' + out.pods + ' 房果肉';
  }

  function offers(vipUnlocked) {
    return [100, 300, 680].map((cost, i) => {
      const isVipSlot = i === 2;
      const vipFlavor = Math.random() < 0.5 ? aurora : blackgold;
      const flavor = isVipSlot ? vipFlavor : flavors[random(4)];
      const quality = isVipSlot ? 3 : (random(3) === 0 ? 0 : i);
      const presetOutcome = rollOutcome(quality + (flavor.qualityBoost || 0));
      return {
        cost,
        quality,
        flavor,
        vipOnly: isVipSlot && !vipUnlocked,
        isVip: isVipSlot,
        round: isVipSlot || Math.random() < 0.36 + quality * 0.23,
        presetOutcome,
        scanText: scanHint(presetOutcome)
      };
    });
  }
  let still;
  function displayOffer(tile, offer) {
    still = still || new Squish();
    const ctx = tile.getContext('2d');
    ctx.clearRect(0, 0, tile.width, tile.height);
    shadow(ctx, 80, 160, 62, 11);
    drawBody(ctx, still, {
      w: tile.width, h: tile.height, x: 80, y: 100, r: offer.round ? 61 : 57, wide: offer.round ? 1.06 : 0.9, scale: 1.5, look: offer.flavor.look
    });
    if (offer.isVip) {
      ctx.fillStyle = offer.vipOnly ? 'rgba(42, 24, 12, 0.72)' : '#ffcf48';
      ctx.fillRect(14, 8, 132, 26);
      ctx.fillStyle = offer.vipOnly ? '#ffe58f' : '#4a2606';
      ctx.font = 'bold 15px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(offer.vipOnly ? '🔒 关注解锁珍品' : '✦ 双层珍品 1.8×', 80, 26);
    }
  }
  // 仅用于视频导出回放：左右手分治的 3D 奶油风美甲食指（指宽锁定约果径 21%，掌心捏捏比例）
  function drawFinger(ctx, tipX, tipY, side, press, size, alpha) {
    if (!art.finger || alpha <= 0.01) return;
    const scale = size * 0.72;
    const isLeft = side === 'left';
    const dip = press * size * 0.025;
    ctx.save();
    ctx.globalAlpha = clamp(alpha);
    ctx.translate(tipX, tipY + dip);
    // 接触微阴影，强化指腹真正压进脆皮凹坑的立体感
    if (press > 0.1) {
      const sh = ctx.createRadialGradient(0, 0, 2, 0, 0, size * 0.11);
      sh.addColorStop(0, 'rgba(72, 32, 8, ' + (0.28 * press).toFixed(2) + ')');
      sh.addColorStop(1, 'rgba(72, 32, 8, 0)');
      ctx.fillStyle = sh;
      ctx.beginPath();
      ctx.arc(0, 0, size * 0.11, 0, Math.PI * 2);
      ctx.fill();
    }
    if (isLeft) ctx.scale(-1, 1);
    ctx.rotate(press * 0.065);
    // 原图指尖位于归一化 (0.27, 0.15) 处，使指尖精准落到 (0, 0) 凹坑中心
    ctx.drawImage(art.finger, -scale * 0.27, -scale * 0.15, scale, scale);
    ctx.restore();
  }
  return { Engine, loadArt, profit, rank, results, thumbnail, drawFinger, berry, aurora, blackgold, offers, displayOffer };
})();
