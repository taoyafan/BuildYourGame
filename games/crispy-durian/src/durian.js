// 糖衣与裸果使用同一坐标系。仅在受击时重绘糖衣缓存。
var DurianEngine = (function () {
  const art = {};
  const urls = ART_URLS;
  const flavors = [
    { id: 'caramel', name: '焦糖琥珀脆', shardFill: '#ee8b15' },
    { id: 'strawberry', name: '草莓冰糖脆', shardFill: '#fa537b', tint: [244, 49, 94] },
    { id: 'matcha', name: '宇治抹茶脆', shardFill: '#82bf23', tint: [120, 174, 20] },
    { id: 'milk', name: '奶油白霜脆', shardFill: '#ffe6be', tint: [234, 207, 154] }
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

  function createTiles() {
    var rows = 6;
    var cols = 5;
    var grid = [];
    for (var r = 0; r <= rows; r++) {
      var row = [];
      var baseY = -1.06 + (r / rows) * 2.12;
      for (var c = 0; c <= cols; c++) {
        var baseX = -1.06 + (c / cols) * 2.12;
        var isEdge = (r === 0 || r === rows || c === 0 || c === cols);
        var jx = isEdge ? 0 : (((r * 19 + c * 31) % 11) / 10 - 0.5) * 0.24;
        var jy = isEdge ? 0 : (((r * 23 + c * 17) % 11) / 10 - 0.5) * 0.22;
        row.push({ x: baseX + jx, y: baseY + jy });
      }
      grid.push(row);
    }
    var tiles = [];

    for (var rr = 0; rr < rows; rr++) {
      for (var cc = 0; cc < cols; cc++) {
        var tl = grid[rr][cc];
        var tr = grid[rr][cc + 1];
        var br = grid[rr + 1][cc + 1];
        var bl = grid[rr + 1][cc];
        var flip = (rr + cc) % 2 === 0;
        var tris = flip
          ? [[tl, tr, br], [tl, br, bl]]
          : [[tl, tr, bl], [tr, br, bl]];
        for (var k = 0; k < tris.length; k++) {
          var pts = tris[k];
          var cx = (pts[0].x + pts[1].x + pts[2].x) / 3;
          var cy = (pts[0].y + pts[1].y + pts[2].y) / 3;
          if (cx * cx + cy * cy > 1.32) continue;
          tiles.push({ pts: pts, cx: cx, cy: cy, hp: 2, cracks: [] });
        }
      }
    }
    return tiles;
  }

  function generateTileCracks(tile, hitX, hitY) {
    var list = [];
    var ox = hitX !== undefined ? hitX : tile.cx;
    var oy = hitY !== undefined ? hitY : tile.cy;
    var branches = 3 + Math.floor(Math.random() * 3);
    for (var i = 0; i < branches; i++) {
      var ang = (Math.PI * 2 * i) / branches + (Math.random() - 0.5) * 0.7;
      var len = 0.22 + Math.random() * 0.24;
      list.push({
        x0: ox,
        y0: oy,
        x1: ox + Math.cos(ang) * len * 0.55 + (Math.random() - 0.5) * 0.06,
        y1: oy + Math.sin(ang) * len * 0.55 + (Math.random() - 0.5) * 0.06,
        x2: ox + Math.cos(ang) * len,
        y2: oy + Math.sin(ang) * len
      });
    }
    return list;
  }

  function drawShardPoly(ctx, x, y, size, rot, sides, flavor, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.beginPath();
    for (var i = 0; i < sides; i++) {
      var a = (i / sides) * Math.PI * 2;
      var rad = size * (i % 2 === 0 ? 1 : 0.72);
      var px = Math.cos(a) * rad;
      var py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    const edge = ctx.createLinearGradient(-size, -size, size, size);
    edge.addColorStop(0, '#fff7b5');
    edge.addColorStop(0.46, flavor.shardFill);
    edge.addColorStop(0.55, '#fff6c9');
    edge.addColorStop(1, flavor.shardFill);
    ctx.fillStyle = edge;
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = '#fff8d3';
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-size * 0.35, -size * 0.25);
    ctx.lineTo(size * 0.2, -size * 0.35);
    ctx.lineTo(-size * 0.1, size * 0.1);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,255,255,0.48)';
    ctx.fill();
    ctx.restore();
  }

  function surface(w, h) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    return canvas;
  }

  function glaze(canvas, flavor) {
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 540, 600);
    ctx.drawImage(art.fruit, 44, 9, 540, 610, 0, 0, 540, 600);
    if (!flavor.tint) return;
    // 每颗只调色一次，保留白色反光、阴影和果梗。
    let pixels;
    try {
      pixels = ctx.getImageData(0, 0, 540, 600);
    } catch (err) {
      // 部分离线容器限制像素读取，保留可交互的糖衣。
      ctx.save();
      ctx.globalCompositeOperation = 'source-atop';
      ctx.globalAlpha = 0.48;
      ctx.fillStyle = flavor.shardFill;
      ctx.fillRect(0, 118, 540, 482);
      ctx.restore();
      return;
    }
    const data = pixels.data;
    for (let y = 100; y < 600; y++) {
      for (let x = 0; x < 540; x++) {
        const i = 4 * (y * 540 + x);
        if (!data[i + 3]) continue;
        const weight = 0.92 * clamp((y - 100 - 0.0013 * (x - 270) ** 2) / 32);
        const light = (data[i] * 0.36 + data[i + 1] * 0.52 + data[i + 2] * 0.12) / 255;
        for (let c = 0; c < 3; c++) {
          const mid = flavor.tint[c];
          const v = light < 0.53 ? mid * light / 0.53 : mid + (255 - mid) * (light - 0.53) / 0.47;
          data[i + c] += weight * (v - data[i + c]);
        }
      }
    }
    ctx.putImageData(pixels, 0, 0);
  }

  // 裂口按三角网格切去，描边消除共边细缝。
  function paintShell(engine) {
    const ctx = engine.shell.getContext('2d');
    ctx.clearRect(0, 0, 540, 600);
    ctx.drawImage(engine.coat, 0, 0);
    ctx.save();
    ctx.translate(270, 362);
    ctx.scale(270, 246);
    ctx.globalCompositeOperation = 'destination-out';
    ctx.lineWidth = 0.009;
    ctx.beginPath();
    for (const tile of engine.tiles) {
      if (tile.hp) continue;
      const pts = tile.pts;
      ctx.moveTo(pts[0].x, pts[0].y);
      ctx.lineTo(pts[1].x, pts[1].y);
      ctx.lineTo(pts[2].x, pts[2].y);
      ctx.closePath();
    }
    ctx.fill();
    ctx.stroke();
    ctx.globalCompositeOperation = 'source-atop';
    ctx.beginPath();
    for (const tile of engine.tiles) {
      if (tile.hp !== 1) continue;
      for (const crack of tile.cracks) {
        ctx.moveTo(crack.x0, crack.y0);
        ctx.lineTo(crack.x1, crack.y1);
        ctx.lineTo(crack.x2, crack.y2);
      }
    }
    ctx.strokeStyle = '#783b1da8';
    ctx.lineWidth = 0.018;
    ctx.stroke();
    ctx.strokeStyle = '#fffbe9';
    ctx.lineWidth = 0.009;
    ctx.stroke();
    ctx.restore();
    if (engine.mesh) engine.mesh.markShellDirty();
  }

  function Engine(canvas, onChange, replay) {
    this.replay = replay;
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.bare = surface(540, 600);
    this.bare.getContext('2d').drawImage(art.fruit, 665, 9, 538, 610, 8, 0, 524, 594);
    this.coat = surface(540, 600);
    this.shell = surface(540, 600);
    this.mesh = typeof DoughMesh !== 'undefined' ? new DoughMesh.Field() : null;
    this.onChange = onChange;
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
    this.size = Math.min(this.w * 0.84, this.h * 0.362);
    this.cx = this.w / 2;
    this.floor = this.h * 0.671;
    this.cy = this.floor - this.size * 0.44;
  };

  Engine.prototype.reset = function (offer) {
    this.phase = 'crack';
    this.flavor = this.flavor ? flavors[(flavors.indexOf(this.flavor) + 1 + random(3)) % 4] : flavors[0];
    this.dent = this.speed = this.dx = this.dy = 0;
    this.grab = null;
    this.podsOut = [];
    this.waitRelease = false;
    this.path = [];
    if (this.mesh) this.mesh.reset();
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
    this.tiles = createTiles();
    if (this.flavor.layers === 2) {
      for (const t of this.tiles) t.hp = 3; // 双层厚脆皮：多一层酥裂爽感
    }
    this.remaining = this.tiles.length;
    this.pressDown = false;
    this.shards = [];
    this.items = [];
    this.squeeze = this.pulse = this.hitTimer = this.hits = 0;
    this.opened = 0;
    this.lastPct = -1;
    glaze(this.coat, this.flavor);
    paintShell(this);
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
      this.path = saved.path.slice(0, this.tiles.length).filter(p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite));
    }
    this.outcome.cost = saved.outcome.cost || 0;
    this.outcome.value = Number.isFinite(saved.outcome.value) ? saved.outcome.value : 60;
    this.outcome.lots = saved.outcome.lots || [];
    this.reveal(true);
  };
  Engine.prototype.notify = function () {
    const pct = this.phase === 'crack' ? Math.round(100 * (1 - this.remaining / this.tiles.length)) :
      this.phase === 'squeeze' ? Math.floor(100 * this.squeeze) : 100;
    if (this.lastPct === pct && this.lastPhase === this.phase) return;
    this.lastPct = pct;
    this.lastPhase = this.phase;
    this.onChange(this.getStatus(), pct);
  };

  Engine.prototype.scatter = function (x, y, count, burst) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const speed = (burst ? 0.75 : 0.38) + Math.random() * 0.87;
      this.shards.push({
        x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed - 0.62,
        r: 0.009 + Math.random() * (burst ? 0.046 : 0.029),
        rot: a, spin: Math.random() * 22 - 11, age: 0, bounce: 0, star: burst && i % 2 === 0
      });
    }
  };

  Engine.prototype.impact = function () {
    const x = 2 * (this.x - this.cx) / this.size;
    const y = (this.y - this.cy) / (this.size * 0.46);
    if (!this.replay) this.path.push([+x.toFixed(3), +y.toFixed(3)]);
    // 同步往持久塑性面团网格压出深坑、把受压体积向四周挤出（松手不回弹）
    if (this.mesh) {
      const nx = clamp((x + 1) * 0.5);
      const ny = clamp((y + 1.15) * 0.44);
      this.mesh.press(nx, ny, 0.24, 0.28);
    }
    const nearby = this.tiles.filter(t => t.hp);
    const distance = t => (t.cx - x) ** 2 + (t.cy - y) ** 2;
    nearby.sort((a, b) => distance(a) - distance(b));
    // 真实脆皮捏捏物理：优先在凹坑周围震出大面积贴附龟裂（hp=1 留在软泥上一起变形），
    // 继续深揉同一处才剥落掉渣露软芯。
    const peelCount = this.hits < 3 ? 1 : (this.hits < 10 ? 2 : 3);
    const crackCount = peelCount + 5;
    for (let i = 0; i < Math.min(nearby.length, crackCount); i++) {
      const t = nearby[i];
      if (i < peelCount || nearby.length <= peelCount + 2) {
        if (t.hp > 1 && this.hits < 5) {
          t.hp = 1;
          t.cracks = generateTileCracks(t, x, y);
        } else {
          t.hp--;
          if (t.hp <= 0) {
            t.hp = 0;
            this.remaining--;
            this.scatter(this.cx + t.cx * this.size * 0.5, this.cy + t.cy * this.size * 0.46, this.flavor.sparkle ? 4 : 3, !!this.flavor.sparkle);
          } else {
            t.cracks = generateTileCracks(t, x, y);
          }
        }
      } else if (t.hp >= 2) {
        t.hp = 1;
        t.cracks = generateTileCracks(t, t.cx, t.cy);
      }
    }
    this.hits++;
    this.hitTimer = 0;
    this.pulse = 1;
    if (this.remaining) {
      paintShell(this);
      if (this.replay) return;
      if (this.hits % 3 === 1) Sound.playShellShatter(0.85 + 0.012 * this.hits);
      else Sound.playTapCrack(0.8 + 0.01 * this.hits);
    } else {
      this.phase = 'squeeze';
      this.scatter(this.cx, this.cy, 30, true);
      if (!this.replay) Sound.playAllCracked();
    }
    this.notify();
  };

  Engine.prototype.onPointerDown = function (x, y) {
    Sound.unlock();
    this.touchX = x;
    this.touchY = y;
    this.speed = 8;
    if (this.phase === 'revealed') {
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
    this.pressDown = true;
    this.x = x;
    this.y = y;
    if (this.phase === 'crack') this.impact();
    else this.charge(0.18);
  };
  Engine.prototype.onPointerMove = function (x, y) {
    this.touchX = x;
    this.touchY = y;
    if (this.grab) return;
    if (this.phase === 'revealed') {
      const item = this.items.find(p => Math.hypot(x - this.cx - p.x * this.size, y - this.cy - p.y * this.size) < p.w * this.size / 2);
      if (item && item.poke < 0.55) { item.poke = 1; Sound.playSquishPop(1); }
      return;
    }
    if (!this.pressDown) return;
    const prevX = this.x, prevY = this.y;
    const d = Math.hypot(x - this.x, y - this.y);
    if (this.mesh && d > 3 && (this.phase === 'crack' || this.phase === 'squeeze')) {
      const nx = clamp((x - this.cx) / this.size + 0.5);
      const ny = clamp((y - this.cy) / (this.size * 1.11) + 0.6);
      this.mesh.drag(nx, ny, (x - prevX) / this.size, (y - prevY) / (this.size * 1.11), 0.22);
    }
    if (this.phase === 'squeeze' && d > 5) {
      this.x = x;
      this.y = y;
      this.charge(Math.min(0.048, d / this.size * 0.27));
    }
    if (d > 12 && this.hitTimer >= 0.05 && this.phase === 'crack') {
      this.x = x;
      this.y = y;
      this.impact();
    }
  };
  Engine.prototype.onPinchMove = function (x1, y1, x2, y2, deltaDist) {
    if (this.phase === 'revealed') return;
    Sound.unlock();
    const mx = (x1 + x2) * 0.5;
    const my = (y1 + y2) * 0.5;
    this.touchX = mx;
    this.touchY = my;
    this.pressDown = true;
    // deltaDist > 0 表示两指正在往中间捏合
    const pinchAmt = Math.max(0, deltaDist) / Math.max(120, this.size);
    if (this.mesh && pinchAmt > 0.004) {
      const nx1 = clamp((x1 - this.cx) / this.size + 0.5);
      const ny1 = clamp((y1 - this.cy) / (this.size * 1.11) + 0.6);
      const nx2 = clamp((x2 - this.cx) / this.size + 0.5);
      const ny2 = clamp((y2 - this.cy) / (this.size * 1.11) + 0.6);
      this.mesh.pinch(nx1, ny1, nx2, ny2, Math.min(0.36, 0.12 + pinchAmt * 2.2));
    }
    if (this.phase === 'crack') {
      if (pinchAmt > 0.018 && this.hitTimer >= 0.045) {
        // 双指对称同时触发两处脆壳裂纹对撞，效率翻倍
        this.x = x1; this.y = y1; this.impact();
        if (this.phase === 'crack') {
          this.x = x2; this.y = y2; this.impact();
        }
      }
    } else if (this.phase === 'squeeze') {
      if (pinchAmt > 0.005) {
        this.charge(Math.min(0.14, pinchAmt * 1.85));
      }
    }
  };

  Engine.prototype.onPointerUp = function () {
    this.pressDown = false;
    if (this.grab) this.grab.poke = 0.84;
    this.grab = null;
    if (this.waitRelease) {
      this.waitRelease = false;
      this.lastPct = -1;
      this.notify();
    }
  };
  Engine.prototype.charge = function (amount) {
    if (this.waitRelease) return;
    this.squeeze = clamp(this.squeeze + amount);
    if (this.squeeze >= 1) {
      const index = this.podsOut.length;
      if (index + 1 >= (this.outcome.pods || 1)) {
        this.reveal(false);
        return;
      }
      this.podsOut.push({ at: this.time, x: [-0.34, 0.34, -0.115, 0.115][index] });
      this.scatter(this.cx, this.cy, 14, true);
      this.squeeze = 0;
      this.waitRelease = true;
      this.pressDown = false;
      this.lastPct = -1;
      Sound.playSquishPop(1 + index * 0.12);
      this.notify();
    }
    else {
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
    this.opened = instant ? 2 : 0;
    this.pressDown = false;
    const slots = this.outcome.egg ? [[0, -0.065, 0.68, 0]] : positions[this.outcome.pods];
    this.items = slots.map(([x, y, w, angle]) => ({ x, y, w, angle, poke: 0 }));
    if (!instant) {
      this.scatter(this.cx, this.cy, 58, true);
      if (!this.replay) Sound.playReveal(this.outcome);
    }
    this.notify();
  };

  Engine.prototype.update = function (dt) {
    this.time += dt;
    // 小步长阻尼弹簧让快速点按也会下陷并产生余震。
    const drive = this.pressDown ? (this.phase === 'crack' ? 0.62 : 1) : 0;
    for (let left = dt; left > 0; left -= 0.01) {
      const step = Math.min(left, 0.01);
      this.speed += (340 * (drive - this.dent) - 18 * this.speed) * step;
      this.dent += this.speed * step;
    }
    if (this.pressDown) {
      this.dx = clamp((this.touchX - this.cx) / this.size + 0.5) - 0.5;
      this.dy = clamp((this.touchY - this.cy) / this.size + 0.5) - 0.5;
    }
    for (const item of this.items) {
      const held = item === this.grab;
      const k = Math.min(1, dt * 21);
      item.flatten = (item.flatten || 0) * (1-k) + (held ? 0.38*k : 0);
      for (const axis of ['x','y']) {
        const offset = held ? this['touch' + axis.toUpperCase()] - this.origin[axis] : 0;
        const field = 'drag' + axis;
        item[field] = (item[field] || 0) * (1-k) + 0.22 * Math.tanh(offset / (this.size * 0.22)) * k;
      }
    }
    this.pulse = Math.max(0, this.pulse - dt * 10);
    if (this.phase === 'revealed') {
      this.opened += dt;

      for (const item of this.items) item.poke = Math.max(0, item.poke - dt * 2.3);
    } else if (this.pressDown) {
      if (this.phase === 'crack') {
        this.hitTimer += dt;
        if (this.hitTimer >= 0.115 - this.hits * 0.0018) this.impact();
      } else this.charge(dt * 1.78);
    } else if (!this.replay && this.squeeze > 0) {
      this.squeeze = Math.max(0, this.squeeze - dt * 0.64);
      this.notify();
    }
    for (const p of this.shards) {
      p.age += dt;
      p.x += p.vx * dt * this.size;
      p.vy += dt * 4.8;
      p.y += p.vy * dt * this.size;
      p.rot += p.spin * dt;
      if (p.y > this.floor && p.vy > 0 && Math.abs(p.x - this.cx) < this.size * 0.55) {
        p.y = this.floor;
        p.vy *= -0.42;
        p.vx *= 0.67;
        p.bounce++;
      }
    }
    this.shards = this.shards.filter(p => p.age < 0.94 && p.bounce < 4);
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

  // 持久塑性高度场/位移场渲染（WebGL 实时 3D 法线指印光影 + 脆皮贴附变形，自动降级 Canvas 2D）
  function drawBody(engine, ctx) {
    if (engine.mesh) {
      if (engine.pressDown && engine.phase === 'squeeze') {
        const nx = clamp(engine.dx + 0.5);
        const ny = clamp((engine.dy + 0.67) / 1.11);
        engine.mesh.press(nx, ny, 0.26, 0.04);
      }
      const frame = engine.mesh.renderToCanvas(
        engine.bare,
        engine.shell,
        engine.phase === 'crack',
        !!engine.flavor.sparkle,
        engine.time
      );
      // 抵消 mesh 内部 8% 防裁切边距，保持原坐标完全一致
      ctx.drawImage(frame, -0.595, -0.775, 1.19, 1.32);
      return;
    }
    if (engine.hits) ctx.drawImage(art.fruit, 665, 9, 538, 610, -0.485, -0.67, 0.97, 1.10);
    if (engine.phase === 'crack') ctx.drawImage(engine.shell, -0.5, -0.67, 1, 1.11);
  }

  Engine.prototype.render = function () {
    const ctx = this.ctx;
    const t = this.time;
    const s = this.size;
    ctx.drawImage(art.table, 0, 0, this.w, this.h);
    shadow(ctx, this.cx, this.floor - s * 0.02, s * 0.53, s * 0.094);
    ctx.save();
    ctx.translate(this.cx, this.cy);
    ctx.scale(s, s);
    if (this.phase === 'revealed') {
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
    } else {
      const push = this.squeeze * 0.105 + this.pulse * 0.048 + (this.pressDown ? 0.045 : 0);
      const breathe = this.pressDown ? 0 : Math.sin(t * 2.9) * 0.009;
      ctx.translate(this.squeeze * Math.sin(t * 59) * 0.018, (push - breathe) * 0.44);
      ctx.rotate(Math.sin(t * 2.2) * 0.013 + this.pulse * (this.hits % 2 ? -0.025 : 0.025));
      ctx.scale(1 + push * 0.72 - breathe, 1 - push + breathe);
      drawBody(this,ctx);
    }
    if (this.phase === 'squeeze' && this.squeeze > 0.08) {
      const k = this.squeeze;
      ctx.save();
      ctx.rotate(-0.18 + Math.sin(t * 26) * 0.035);
      ctx.beginPath();
      ctx.ellipse(0, 0.03, k * 0.19, k * 0.36, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#714316';
      ctx.fill();
      ctx.lineWidth = 0.024;
      ctx.strokeStyle = '#fff0b0';
      ctx.stroke();
      if (this.outcome.pods || this.outcome.egg) {
        ctx.drawImage(art.fruit, 639,665,591,531, -0.26*k, -0.26*k, 0.52*k, 0.48*k);
      }
      ctx.restore();
    }
    glints(ctx, t);
    ctx.restore();
    ctx.save();
    if (this.phase === 'squeeze') {
      ctx.translate(this.cx, this.cy);
      ctx.scale(s,s);
      this.podsOut.forEach((p,i) => {
        const k = clamp((t-p.at)/0.43);
        const r = 0.29 + Math.sin(k*Math.PI)*0.16;
        ctx.save();
        shadow(ctx,p.x,0.5,0.17,0.046);
        ctx.translate(p.x*k, 0.42*k*k - 0.20*Math.sin(k*Math.PI));
        ctx.rotate(0.45 + (i%2 ? -1 : 1)*Math.sin(k*Math.PI));
        ctx.drawImage(art.fruit,639,665,591,531,-r/2,-r*0.45,r,r*0.9);
        ctx.restore();
      });
    }
    ctx.restore();
    for (const p of this.shards) {
      const alpha = clamp((0.94 - p.age) * 2.3);
      if (p.star) star(ctx, p.x, p.y, p.r * s * alpha);
      else drawShardPoly(ctx, p.x, p.y, p.r * s, p.rot, 3, this.flavor, alpha);
    }
    if (this.phase === 'revealed' && this.opened < 0.16) {
      ctx.fillStyle = 'rgba(255,249,192,' + 0.6 * (1 - this.opened / 0.16) + ')';
      ctx.fillRect(0, 0, this.w, this.h);
    }
  };

  Engine.prototype.start = function () {
    let last = performance.now();
    const tick = now => {
      if (this.paused) { last = now; window.requestAnimationFrame(tick); return; }
      const dt = Math.min(0.05, (now - last) / 1000);
      if (dt >= 0.014) {
        this.update(dt);
        this.render();
        last = now;
      }
      window.requestAnimationFrame(tick);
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
  const berry = { id:'berry', name:'碎钻蓝莓釉', shardFill:'#9166ff', tint:[114,72,218], sparkle:true, premium:1.15 };
  const aurora = { id:'aurora', name:'极光双层脆', shardFill:'#7fd8ff', tint:[106,172,255], sparkle:true, layers:2, premium:1.5, qualityBoost:2 };
  const blackgold = { id:'blackgold', name:'黑金猫山王', shardFill:'#f5c249', tint:[56,42,32], sparkle:true, layers:2, premium:1.8, qualityBoost:3 };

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
  function displayOffer(tile, offer) {
    const coat = surface(540,600);
    glaze(coat, offer.flavor);
    const ctx = tile.getContext('2d');
    ctx.clearRect(0, 0, tile.width, tile.height);
    ctx.drawImage(coat, offer.round ? 4 : 20, 6, offer.round ? 152 : 120, 158);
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
