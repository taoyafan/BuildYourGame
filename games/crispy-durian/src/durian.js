// 脆皮榴莲核心渲染、分区脆壳物理、裂纹蔓延与盲盒果肉引擎
var DurianEngine = (function () {
  var FLAVORS = {
    caramel: {
      id: 'caramel',
      name: '焦糖琥珀脆',
      shortName: '焦糖脆',
      dot: '#d9822b',
      coatLight: 'rgba(255, 224, 148, 0.78)',
      coatMid: 'rgba(227, 134, 34, 0.74)',
      coatDark: 'rgba(154, 71, 14, 0.82)',
      shardFill: '#e89835',
      shardEdge: '#fff1c7',
      crackLight: 'rgba(255, 249, 232, 0.94)',
      crackDark: 'rgba(116, 48, 6, 0.62)',
      bgTop: '#fffaf0',
      bgBot: '#ecd6b1'
    },
    strawberry: {
      id: 'strawberry',
      name: '草莓冰糖脆',
      shortName: '草莓冰',
      dot: '#e35c86',
      coatLight: 'rgba(255, 214, 226, 0.8)',
      coatMid: 'rgba(238, 108, 146, 0.72)',
      coatDark: 'rgba(176, 46, 86, 0.8)',
      shardFill: '#f07ea1',
      shardEdge: '#ffe8ef',
      crackLight: 'rgba(255, 245, 249, 0.95)',
      crackDark: 'rgba(148, 32, 68, 0.58)',
      bgTop: '#fff7fa',
      bgBot: '#f3d5df'
    },
    matcha: {
      id: 'matcha',
      name: '宇治抹茶脆',
      shortName: '抹茶釉',
      dot: '#5c913a',
      coatLight: 'rgba(218, 240, 174, 0.8)',
      coatMid: 'rgba(126, 174, 72, 0.76)',
      coatDark: 'rgba(65, 106, 36, 0.84)',
      shardFill: '#8bb956',
      shardEdge: '#eefad8',
      crackLight: 'rgba(246, 255, 232, 0.95)',
      crackDark: 'rgba(46, 78, 22, 0.6)',
      bgTop: '#f8fbf2',
      bgBot: '#dce7c9'
    },
    cocoa: {
      id: 'cocoa',
      name: '生巧黑脆壳',
      shortName: '生巧脆',
      dot: '#5c3322',
      coatLight: 'rgba(164, 114, 86, 0.82)',
      coatMid: 'rgba(98, 56, 36, 0.84)',
      coatDark: 'rgba(49, 25, 15, 0.9)',
      shardFill: '#6b3e28',
      shardEdge: '#d7b29c',
      crackLight: 'rgba(252, 236, 224, 0.88)',
      crackDark: 'rgba(28, 12, 6, 0.78)',
      bgTop: '#fbf5ef',
      bgBot: '#e3d0bf'
    }
  };

  var OUTCOMES = [
    {
      id: 'legend_lava',
      tier: 'legend',
      badge: '隐藏彩蛋',
      title: '双黄融心烤榴莲',
      pods: 5,
      yieldMin: 84,
      yieldMax: 90,
      weight: 6,
      lava: true,
      desc: '焦糖热气把果肉烤出了绵密流心，今天的运气可以直接去买彩票。'
    },
    {
      id: 'ssr_five',
      tier: 'ssr',
      badge: '报恩天花板',
      title: '五房爆浆金枕',
      pods: 5,
      yieldMin: 74,
      yieldMax: 83,
      weight: 18,
      desc: '每一房都沉甸甸挤到溢出来，壳薄得像纸，今天的脆皮没白敲。'
    },
    {
      id: 'sr_four',
      tier: 'sr',
      badge: '梦中情榴',
      title: '四房奶油厚肉',
      pods: 4,
      yieldMin: 58,
      yieldMax: 69,
      weight: 24,
      desc: '圆润饱满的四房奶油金黄果肉，挖一勺全是满足感。'
    },
    {
      id: 'r_three',
      tier: 'r',
      badge: '稳健不亏',
      title: '三房标准金枕',
      pods: 3,
      yieldMin: 41,
      yieldMax: 52,
      weight: 20,
      desc: '中规中矩的三房甜肉，虽然没爆浆，但至少对得起敲碎的脆壳。'
    },
    {
      id: 'n_two',
      tier: 'n',
      badge: '略显清瘦',
      title: '两房含蓄榴莲',
      pods: 2,
      yieldMin: 22,
      yieldMax: 33,
      weight: 12,
      desc: '白壳比肉厚了一圈，不过那两块小肉闻着还挺香，算打平吧。'
    },
    {
      id: 'revenge_tiny',
      tier: 'revenge',
      badge: '报仇榴莲',
      title: '一房独苗刺客',
      pods: 1,
      yieldMin: 4,
      yieldMax: 9,
      weight: 13,
      tiny: true,
      desc: '辛辛苦苦敲完一整层脆皮，掰开就给我看一颗指甲盖大的独苗？'
    },
    {
      id: 'revenge_empty',
      tier: 'revenge',
      badge: '终极报仇',
      title: '全壳无肉空气包',
      pods: 0,
      yieldMin: 0,
      yieldMax: 0,
      weight: 7,
      desc: '外壳有多脆，内心就有多空。今天的报仇榴莲我先替大家认了。'
    }
  ];

  function pickOutcome() {
    var total = 0;
    for (var i = 0; i < OUTCOMES.length; i++) total += OUTCOMES[i].weight;
    var r = Math.random() * total;
    var chosen = OUTCOMES[2];
    for (var j = 0; j < OUTCOMES.length; j++) {
      r -= OUTCOMES[j].weight;
      if (r <= 0) {
        chosen = OUTCOMES[j];
        break;
      }
    }
    var y = chosen.yieldMin;
    if (chosen.yieldMax > chosen.yieldMin) {
      y = chosen.yieldMin + Math.floor(Math.random() * (chosen.yieldMax - chosen.yieldMin + 1));
    }
    var serial = 1000 + Math.floor(Math.random() * 8999);
    return {
      id: chosen.id,
      tier: chosen.tier,
      badge: chosen.badge,
      title: chosen.title,
      pods: chosen.pods,
      yieldPct: y,
      tiny: !!chosen.tiny,
      lava: !!chosen.lava,
      desc: chosen.desc,
      serial: 'NO.' + serial
    };
  }

  function createTiles() {
    // 共享扰动顶点网格 + 随机对角线斜切为有机三角形脆壳碎片：
    // 完整态无缝如厚玻璃糖衣，剥落后露出真实尖角斜切糖壳断口
    var rows = 5;
    var cols = 4;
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
    var id = 0;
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
          // 仅保留落在榴莲轮廓覆盖区内的有效碎片
          if (cx * cx + cy * cy > 1.32) continue;
          tiles.push({
            id: id++,
            pts: pts,
            cx: cx,
            cy: cy,
            hp: 2,
            cracks: [],
            flash: 0
          });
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
      var mx = ox + Math.cos(ang) * len * 0.55 + (Math.random() - 0.5) * 0.07;
      var my = oy + Math.sin(ang) * len * 0.55 + (Math.random() - 0.5) * 0.07;
      var ex = ox + Math.cos(ang) * len;
      var ey = oy + Math.sin(ang) * len;
      list.push({ x0: ox, y0: oy, x1: mx, y1: my, x2: ex, y2: ey });
    }
    return list;
  }

  function Engine(canvas, callbacks) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.cb = callbacks || {};
    this.width = 390;
    this.height = 844;
    this.dpr = 1;
    this.flavorKey = 'caramel';
    this.flavor = FLAVORS.caramel;

    this.phase = 'crack'; // crack | split | revealed
    this.tiles = [];
    this.shards = [];     // 飞行中的脆壳碎片
    this.settled = [];    // 落在桌面上的碎糖渣（留给成品图增加真实脆皮感）
    this.sparkles = [];   // 揭晓时的金粉/粒子
    this.surfaceCracks = []; // 全局冲击裂纹线

    this.squashX = 1;
    this.squashY = 1;
    this.velSX = 0;
    this.velSY = 0;
    this.shake = 0;
    this.pressDown = false;
    this.lastDragX = 0;
    this.lastDragY = 0;
    this.tapCount = 0;

    this.splitProgress = 0;   // 0..1
    this.splitTarget = 0;
    this.splitStartY = 0;
    this.splitStartProg = 0;
    this.lastSplitSoundStep = 0;
    this.outcome = null;
    this.revealAnim = 0;

    this.time = 0;
    this.rafId = 0;
    this.lastTs = 0;

    this.reset(this.flavorKey);
  }

  Engine.prototype.getMetrics = function () {
    var w = this.width;
    var h = this.height;
    var rx = Math.min(w * 0.3, h * 0.165, 130);
    var ry = rx * 1.18;
    var cy = this.phase === 'revealed' ? h * 0.335 : h * 0.45;
    return { cx: w * 0.5, cy: cy, rx: rx, ry: ry };
  };

  Engine.prototype.resize = function () {
    var rect = this.canvas.parentNode.getBoundingClientRect();
    this.width = Math.max(300, rect.width || window.innerWidth);
    this.height = Math.max(480, rect.height || window.innerHeight);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  };

  Engine.prototype.setFlavor = function (key) {
    if (!FLAVORS[key]) return;
    this.flavorKey = key;
    this.flavor = FLAVORS[key];
    if (this.cb.onStatus) this.cb.onStatus(this.getStatus());
  };

  Engine.prototype.reset = function (flavorKey) {
    if (flavorKey && FLAVORS[flavorKey]) {
      this.flavorKey = flavorKey;
      this.flavor = FLAVORS[flavorKey];
    }
    this.phase = 'crack';
    this.tiles = createTiles();
    this.shards = [];
    this.settled = [];
    this.sparkles = [];
    this.surfaceCracks = [];
    this.squashX = 1;
    this.squashY = 1;
    this.velSX = 0;
    this.velSY = 0;
    this.shake = 0;
    this.tapCount = 0;
    this.splitProgress = 0;
    this.splitTarget = 0;
    this.lastSplitSoundStep = 0;
    this.outcome = pickOutcome();
    this.revealAnim = 0;
    if (this.cb.onPhaseChange) this.cb.onPhaseChange('crack', this.outcome);
    if (this.cb.onStatus) this.cb.onStatus(this.getStatus());
  };

  Engine.prototype.restoreResult = function (saved) {
    if (!saved || !saved.outcome) return;
    if (saved.flavorKey && FLAVORS[saved.flavorKey]) {
      this.flavorKey = saved.flavorKey;
      this.flavor = FLAVORS[saved.flavorKey];
    }
    this.outcome = saved.outcome;
    this.tapCount = saved.tapCount || 18;
    this.phase = 'revealed';
    this.splitProgress = 1;
    this.splitTarget = 1;
    this.revealAnim = 1;
    this.tiles = createTiles();
    for (var i = 0; i < this.tiles.length; i++) this.tiles[i].hp = 0;
    this.settled = [];
    var m = this.getMetrics();
    for (var k = 0; k < 28; k++) {
      var ang = Math.random() * Math.PI * 2;
      var dist = m.rx * (0.65 + Math.random() * 0.72);
      this.settled.push({
        x: m.cx + Math.cos(ang) * dist,
        y: m.cy + m.ry * 0.62 + Math.sin(ang) * (m.ry * 0.24),
        size: 5 + Math.random() * 9,
        rot: Math.random() * Math.PI * 2,
        sides: 3 + Math.floor(Math.random() * 3)
      });
    }
    if (this.cb.onPhaseChange) this.cb.onPhaseChange('revealed', this.outcome);
    if (this.cb.onStatus) this.cb.onStatus(this.getStatus());
  };

  Engine.prototype.getSnapshot = function () {
    return {
      flavorKey: this.flavorKey,
      phase: this.phase,
      tapCount: this.tapCount,
      outcome: this.outcome
    };
  };

  Engine.prototype.getShellRemainRatio = function () {
    var intact = 0;
    for (var i = 0; i < this.tiles.length; i++) {
      intact += this.tiles[i].hp;
    }
    return intact / (this.tiles.length * 2);
  };

  Engine.prototype.getStatus = function () {
    return {
      phase: this.phase,
      flavor: this.flavor,
      remainPct: Math.round(this.getShellRemainRatio() * 100),
      tapCount: this.tapCount,
      outcome: this.outcome
    };
  };

  Engine.prototype.spawnShardParticles = function (wx, wy, count, bigPiece) {
    var m = this.getMetrics();
    for (var i = 0; i < count; i++) {
      var ang = Math.random() * Math.PI * 2;
      var spd = (bigPiece ? 90 : 120) + Math.random() * (bigPiece ? 180 : 210);
      this.shards.push({
        x: wx + (Math.random() - 0.5) * 14,
        y: wy + (Math.random() - 0.5) * 14,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - (bigPiece ? 110 : 85),
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 14,
        size: bigPiece ? (11 + Math.random() * 10) : (4 + Math.random() * 6),
        sides: bigPiece ? 4 : 3,
        alpha: 1,
        floorY: m.cy + m.ry * (0.68 + Math.random() * 0.42),
        bounced: false
      });
    }
  };

  Engine.prototype.impactAt = function (x, y, isDrag) {
    if (this.phase !== 'crack') return;
    var m = this.getMetrics();
    var lx = (x - m.cx) / m.rx;
    var ly = (y - m.cy) / m.ry;
    if (lx * lx + ly * ly > 1.25) return;

    // 找距离落点最近的未脱落脆壳瓦片
    var best = null;
    var bestDist = 999;
    var nearby = [];
    for (var i = 0; i < this.tiles.length; i++) {
      var t = this.tiles[i];
      if (t.hp <= 0) continue;
      var dx = t.cx - lx;
      var dy = t.cy - ly;
      var d = Math.sqrt(dx * dx + dy * dy);
      if (d < bestDist) {
        bestDist = d;
        best = t;
      }
      if (d < 0.52) nearby.push({ tile: t, d: d });
    }
    if (!best) return;

    this.tapCount++;
    // 按压挤压弹簧回弹
    this.velSX += isDrag ? 1.8 : 3.2;
    this.velSY -= isDrag ? 1.8 : 3.2;
    this.shake = Math.min(8, this.shake + (isDrag ? 2.4 : 4.2));

    var shatteredAny = false;
    var crackedAny = false;

    // 主命中瓦片降级
    best.hp--;
    best.flash = 1;
    if (best.hp === 1) {
      best.cracks = generateTileCracks(best, lx, ly);
      crackedAny = true;
      this.spawnShardParticles(x, y, isDrag ? 4 : 6, false);
    } else if (best.hp === 0) {
      shatteredAny = true;
      this.spawnShardParticles(m.cx + best.cx * m.rx, m.cy + best.cy * m.ry, 3, true);
      this.spawnShardParticles(x, y, 7, false);
    }

    // 连锁裂纹：让邻近一块完整瓦片也顺带裂开，强化“咔嚓一片”的爽感
    nearby.sort(function (a, b) { return a.d - b.d; });
    for (var k = 0; k < nearby.length && k < 2; k++) {
      var nb = nearby[k].tile;
      if (nb === best) continue;
      if (nb.hp === 2 && Math.random() < (isDrag ? 0.55 : 0.72)) {
        nb.hp = 1;
        nb.flash = 0.8;
        nb.cracks = generateTileCracks(nb, nb.cx, nb.cy);
        crackedAny = true;
      } else if (nb.hp === 1 && !isDrag && Math.random() < 0.45) {
        nb.hp = 0;
        shatteredAny = true;
        this.spawnShardParticles(m.cx + nb.cx * m.rx, m.cy + nb.cy * m.ry, 2, true);
      }
    }

    // 全局视觉微裂线
    this.surfaceCracks.push({
      x: lx,
      y: ly,
      ang: Math.random() * Math.PI * 2,
      life: 1
    });
    if (this.surfaceCracks.length > 16) this.surfaceCracks.shift();

    if (shatteredAny) {
      Sound.playShellShatter(isDrag ? 0.82 : 1.0);
    } else if (crackedAny) {
      Sound.playTapCrack(isDrag ? 0.75 : 1.0);
    }

    // 检查是否已碎掉绝大部分脆壳（<=12% 时自动全壳酥碎收官）
    var remain = this.getShellRemainRatio();
    if (remain <= 0.14) {
      for (var n = 0; n < this.tiles.length; n++) {
        if (this.tiles[n].hp > 0) {
          this.tiles[n].hp = 0;
          this.spawnShardParticles(m.cx + this.tiles[n].cx * m.rx, m.cy + this.tiles[n].cy * m.ry, 2, true);
        }
      }
      this.phase = 'split';
      this.shake = 7;
      Sound.playAllCracked();
      if (this.cb.onPhaseChange) this.cb.onPhaseChange('split', this.outcome);
    }

    if (this.cb.onStatus) this.cb.onStatus(this.getStatus());
  };

  Engine.prototype.finishReveal = function () {
    if (this.phase === 'revealed') return;
    this.phase = 'revealed';
    this.splitTarget = 1;
    this.revealAnim = 0;
    this.shake = 5;
    Sound.playReveal(this.outcome.tier);

    // 撒出金粉或尘埃粒子
    var m = this.getMetrics();
    var isGood = this.outcome.tier !== 'revenge';
    for (var i = 0; i < (isGood ? 26 : 12); i++) {
      var ang = Math.random() * Math.PI * 2;
      var spd = 40 + Math.random() * 140;
      this.sparkles.push({
        x: m.cx + (Math.random() - 0.5) * 40,
        y: m.cy + (Math.random() - 0.5) * 40,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 40,
        size: isGood ? (3 + Math.random() * 4.5) : (2.5 + Math.random() * 3),
        color: isGood ? (Math.random() > 0.4 ? '#ffdf6b' : '#fff7cf') : '#b5a290',
        alpha: 1,
        life: 0.9 + Math.random() * 0.7
      });
    }

    if (this.cb.onPhaseChange) this.cb.onPhaseChange('revealed', this.outcome);
    if (this.cb.onStatus) this.cb.onStatus(this.getStatus());
  };

  Engine.prototype.onPointerDown = function (x, y) {
    Sound.unlock();
    this.pressDown = true;
    this.lastDragX = x;
    this.lastDragY = y;

    if (this.phase === 'crack') {
      this.impactAt(x, y, false);
    } else if (this.phase === 'split') {
      this.splitStartY = y;
      this.splitStartProg = this.splitTarget;
      // 支持轻点也能一点点掰开，避免部分用户不习惯下滑
      this.splitTarget = Math.min(1, this.splitTarget + 0.24);
      Sound.playSplitTick(this.splitTarget);
      if (this.splitTarget >= 0.72) {
        this.finishReveal();
      }
    }
  };

  Engine.prototype.onPointerMove = function (x, y) {
    if (!this.pressDown) return;
    var dx = x - this.lastDragX;
    var dy = y - this.lastDragY;
    var dist = Math.sqrt(dx * dx + dy * dy);

    if (this.phase === 'crack') {
      if (dist > 26) {
        this.lastDragX = x;
        this.lastDragY = y;
        Sound.playSqueezeCreak();
        this.impactAt(x, y, true);
      }
    } else if (this.phase === 'split') {
      var pull = Math.max(0, y - this.splitStartY) / 160;
      var side = Math.abs(x - this.lastDragX) / 180;
      var next = Math.max(this.splitTarget, Math.min(1, this.splitStartProg + pull + side));
      if (next > this.splitTarget + 0.01) {
        this.splitTarget = next;
        var step = Math.floor(this.splitTarget * 6);
        if (step > this.lastSplitSoundStep) {
          this.lastSplitSoundStep = step;
          Sound.playSplitTick(this.splitTarget);
        }
        if (this.splitTarget >= 0.7) {
          this.finishReveal();
        }
      }
    }
  };

  Engine.prototype.onPointerUp = function () {
    this.pressDown = false;
  };

  Engine.prototype.update = function (dt) {
    this.time += dt;

    // 弹性阻尼回弹
    var k = 150;
    var damp = 14;
    this.velSX += (1 - this.squashX) * k * dt;
    this.velSY += (1 - this.squashY) * k * dt;
    this.velSX *= Math.max(0, 1 - damp * dt);
    this.velSY *= Math.max(0, 1 - damp * dt);
    this.squashX += this.velSX * dt;
    this.squashY += this.velSY * dt;

    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 28);
    }

    for (var i = 0; i < this.tiles.length; i++) {
      if (this.tiles[i].flash > 0) {
        this.tiles[i].flash = Math.max(0, this.tiles[i].flash - dt * 4.5);
      }
    }

    // 掰开平滑插值
    if (this.phase === 'split' || this.phase === 'revealed') {
      this.splitProgress += (this.splitTarget - this.splitProgress) * Math.min(1, dt * 11);
    }
    if (this.phase === 'revealed' && this.revealAnim < 1) {
      this.revealAnim = Math.min(1, this.revealAnim + dt * 2.4);
    }

    // 碎片物理
    for (var s = this.shards.length - 1; s >= 0; s--) {
      var p = this.shards[s];
      p.vy += 680 * dt;
      p.vx *= 0.99;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vrot * dt;

      if (p.y >= p.floorY) {
        if (!p.bounced && Math.abs(p.vy) > 90) {
          p.y = p.floorY;
          p.vy = -p.vy * 0.28;
          p.vx *= 0.52;
          p.vrot *= 0.4;
          p.bounced = true;
        } else {
          // 落定在瓷碟/桌面
          if (this.settled.length < 44) {
            this.settled.push({
              x: p.x,
              y: p.floorY,
              size: p.size * 0.85,
              rot: p.rot,
              sides: p.sides
            });
          }
          this.shards.splice(s, 1);
          continue;
        }
      }
      if (p.y > this.height + 60) {
        this.shards.splice(s, 1);
      }
    }

    // 金粉/粒子
    for (var g = this.sparkles.length - 1; g >= 0; g--) {
      var sp = this.sparkles[g];
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.vy += 120 * dt;
      sp.life -= dt;
      sp.alpha = Math.max(0, sp.life);
      if (sp.life <= 0) this.sparkles.splice(g, 1);
    }
  };

  function drawDurianSilhouette(ctx, rx, ry) {
    // 饱满带温和棱刺轮廓的榴莲外型
    var spikes = 22;
    ctx.beginPath();
    for (var i = 0; i <= spikes * 2; i++) {
      var a = (i / (spikes * 2)) * Math.PI * 2 - Math.PI * 0.5;
      var isTip = i % 2 === 1;
      var scale = isTip ? 1.065 : 0.985;
      var x = Math.cos(a) * rx * scale;
      var y = Math.sin(a) * ry * scale;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  function drawHalfShell(ctx, rx, ry, side, outcome, revealScale) {
    // side: -1 左半, +1 右半
    ctx.save();
    // 1. 外层带刺绿金果壳
    ctx.beginPath();
    var steps = 14;
    for (var i = 0; i <= steps; i++) {
      var t = i / steps;
      var ang = side < 0
        ? (Math.PI * 0.5 + t * Math.PI)
        : (-Math.PI * 0.5 + t * Math.PI);
      var bump = (i % 2 === 1) ? 1.07 : 0.99;
      var x = Math.cos(ang) * rx * bump;
      var y = Math.sin(ang) * ry * bump;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();

    var outerGrad = ctx.createLinearGradient(side * rx, -ry, 0, ry);
    outerGrad.addColorStop(0, '#c6b458');
    outerGrad.addColorStop(0.55, '#998c37');
    outerGrad.addColorStop(1, '#6d6223');
    ctx.fillStyle = outerGrad;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(72, 62, 18, 0.35)';
    ctx.stroke();

    // 2. 内部雪白厚实果囊
    ctx.beginPath();
    ctx.ellipse(side * rx * 0.08, 0, rx * 0.8, ry * 0.86, 0, side < 0 ? Math.PI * 0.5 : -Math.PI * 0.5, side < 0 ? Math.PI * 1.5 : Math.PI * 0.5);
    ctx.closePath();
    var pithGrad = ctx.createRadialGradient(side * rx * 0.25, -ry * 0.1, rx * 0.1, side * rx * 0.2, 0, ry * 0.9);
    pithGrad.addColorStop(0, '#fffdf5');
    pithGrad.addColorStop(0.75, '#f6edd8');
    pithGrad.addColorStop(1, '#e4d5b2');
    ctx.fillStyle = pithGrad;
    ctx.fill();

    // 3. 内部果肉房槽与奶油果肉
    var podsTotal = outcome ? outcome.pods : 3;
    var leftCount = Math.ceil(podsTotal / 2);
    var rightCount = Math.floor(podsTotal / 2);
    var myPods = side < 0 ? leftCount : rightCount;

    // 先画空果槽阴影（报仇空壳时尤为扎心好笑）
    var slotCount = Math.max(2, myPods);
    for (var s = 0; s < slotCount; s++) {
      var sy = ((s + 0.5) / slotCount - 0.5) * ry * 1.25;
      ctx.beginPath();
      ctx.ellipse(side * rx * 0.36, sy, rx * 0.34, ry * 0.22, side * 0.1, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(216, 198, 160, 0.45)';
      ctx.fill();
    }

    // 再画真实果肉
    for (var p = 0; p < myPods; p++) {
      var py = myPods === 1 ? 0 : ((p + 0.5) / myPods - 0.5) * ry * 1.22;
      var px = side * rx * 0.36;
      var pw = rx * (outcome && outcome.tiny ? 0.16 : (podsTotal >= 4 ? 0.43 : 0.36)) * revealScale;
      var ph = ry * (outcome && outcome.tiny ? 0.12 : (myPods >= 3 ? 0.25 : 0.31)) * revealScale;

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(side * (p % 2 === 0 ? -0.1 : 0.08));

      // 饱满腰果形榴莲肉瓣路径（带顶部微鼓与中部柔和收腰，比圆球更像真实金枕果肉）
      function traceDurianPod(ox, oy) {
        ctx.beginPath();
        ctx.moveTo(ox, oy - ph);
        ctx.bezierCurveTo(ox + pw * 1.15, oy - ph * 0.92, ox + pw * 1.08, oy + ph * 0.9, ox + pw * 0.06, oy + ph);
        ctx.bezierCurveTo(ox - pw * 0.88, oy + ph * 0.95, ox - pw * 0.98, oy + ph * 0.25, ox - pw * 0.72, oy - ph * 0.06);
        ctx.bezierCurveTo(ox - pw * 0.95, oy - ph * 0.45, ox - pw * 0.72, oy - ph * 0.98, ox, oy - ph);
        ctx.closePath();
      }

      // 果肉投影
      traceDurianPod(2, 5);
      ctx.fillStyle = 'rgba(138, 92, 24, 0.2)';
      ctx.fill();

      // 奶油金黄果肉本体
      traceDurianPod(0, 0);
      var fleshGrad = ctx.createRadialGradient(-pw * 0.22, -ph * 0.28, pw * 0.08, 0, 0, Math.max(pw, ph) * 1.15);
      if (outcome && outcome.lava) {
        fleshGrad.addColorStop(0, '#fff9d6');
        fleshGrad.addColorStop(0.48, '#ffcd48');
        fleshGrad.addColorStop(1, '#d97814');
      } else {
        fleshGrad.addColorStop(0, '#fffbe0');
        fleshGrad.addColorStop(0.56, '#ffe278');
        fleshGrad.addColorStop(1, '#e0a92d');
      }
      ctx.fillStyle = fleshGrad;
      ctx.fill();
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = 'rgba(186, 130, 26, 0.32)';
      ctx.stroke();

      // 果肉中部柔和奶油褶皱与湿润高光
      ctx.beginPath();
      ctx.ellipse(-pw * 0.14, -ph * 0.34, pw * 0.36, ph * 0.18, -0.25, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(-pw * 0.4, ph * 0.02);
      ctx.quadraticCurveTo(0, ph * 0.14, pw * 0.38, -ph * 0.04);
      ctx.strokeStyle = 'rgba(198, 142, 32, 0.26)';
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      ctx.stroke();

      // 流心烤榴莲的焦糖拉丝高光
      if (outcome && outcome.lava) {
        ctx.beginPath();
        ctx.arc(pw * 0.12, ph * 0.1, pw * 0.24, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(232, 122, 18, 0.34)';
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.restore();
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
    ctx.fillStyle = flavor.shardFill;
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = flavor.shardEdge;
    ctx.stroke();

    // 碎片晶莹反光小三角
    ctx.beginPath();
    ctx.moveTo(-size * 0.35, -size * 0.25);
    ctx.lineTo(size * 0.2, -size * 0.35);
    ctx.lineTo(-size * 0.1, size * 0.1);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,255,255,0.48)';
    ctx.fill();
    ctx.restore();
  }

  Engine.prototype.drawScene = function (ctx, w, h, m) {
    var fl = this.flavor;

    // 1. 甜品台暖光背景
    var bg = ctx.createRadialGradient(w * 0.5, m.cy - 20, 20, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
    bg.addColorStop(0, fl.bgTop);
    bg.addColorStop(1, fl.bgBot);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // 2. 奶油白瓷甜品碟
    ctx.save();
    var plateY = m.cy + m.ry * 0.76;
    var plateRx = m.rx * 1.38;
    var plateRy = m.ry * 0.36;
    // 碟底投影
    ctx.beginPath();
    ctx.ellipse(m.cx, plateY + 14, plateRx * 1.03, plateRy * 1.04, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(116, 78, 38, 0.13)';
    ctx.fill();
    // 瓷碟本体
    ctx.beginPath();
    ctx.ellipse(m.cx, plateY, plateRx, plateRy, 0, 0, Math.PI * 2);
    var plateGrad = ctx.createLinearGradient(m.cx, plateY - plateRy, m.cx, plateY + plateRy);
    plateGrad.addColorStop(0, '#fffefb');
    plateGrad.addColorStop(1, '#efe4d0');
    ctx.fillStyle = plateGrad;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(182, 146, 100, 0.28)';
    ctx.stroke();
    // 内圈浅凹
    ctx.beginPath();
    ctx.ellipse(m.cx, plateY + 2, plateRx * 0.76, plateRy * 0.68, 0, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(182, 146, 100, 0.18)';
    ctx.stroke();
    ctx.restore();

    // 3. 落在瓷碟/桌面上的碎脆皮残片
    for (var st = 0; st < this.settled.length; st++) {
      var sp = this.settled[st];
      drawShardPoly(ctx, sp.x, sp.y, sp.size, sp.rot, sp.sides, fl, 0.88);
    }

    // 4. 榴莲主体（震动 + 按压阻尼形变）
    var jx = (Math.random() - 0.5) * this.shake;
    var jy = (Math.random() - 0.5) * this.shake;

    ctx.save();
    ctx.translate(m.cx + jx, m.cy + jy);
    ctx.scale(this.squashX, this.squashY);

    if (this.phase === 'crack') {
      this.drawWholeCrispyDurian(ctx, m.rx, m.ry, fl);
    } else {
      this.drawSplittingDurian(ctx, m.rx, m.ry);
    }
    ctx.restore();

    // 5. 飞行中的脆壳碎片
    for (var sh = 0; sh < this.shards.length; sh++) {
      var f = this.shards[sh];
      drawShardPoly(ctx, f.x, f.y, f.size, f.rot, f.sides, fl, f.alpha);
    }

    // 6. 揭晓粒子
    for (var k = 0; k < this.sparkles.length; k++) {
      var pt = this.sparkles[k];
      ctx.save();
      ctx.globalAlpha = pt.alpha;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  };

  Engine.prototype.drawWholeCrispyDurian = function (ctx, rx, ry, fl) {
    // 果蒂
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-7, -ry * 0.96);
    ctx.quadraticCurveTo(-2, -ry * 1.18, 12, -ry * 1.14);
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#7b6830';
    ctx.stroke();
    ctx.restore();

    // 底层裸榴莲本体
    ctx.save();
    drawDurianSilhouette(ctx, rx, ry);
    var bodyGrad = ctx.createRadialGradient(-rx * 0.28, -ry * 0.32, rx * 0.12, 0, 0, ry * 1.12);
    bodyGrad.addColorStop(0, '#e5d477');
    bodyGrad.addColorStop(0.55, '#b6a447');
    bodyGrad.addColorStop(1, '#796d29');
    ctx.fillStyle = bodyGrad;
    ctx.fill();

    // 底层榴莲棱刺纹理与天然中缝
    ctx.clip();
    ctx.strokeStyle = 'rgba(84, 72, 22, 0.24)';
    ctx.lineWidth = 1.6;
    for (var row = -3; row <= 3; row++) {
      for (var col = -2; col <= 2; col++) {
        var bx = col * rx * 0.36 + (row % 2 === 0 ? 0 : rx * 0.18);
        var by = row * ry * 0.26;
        ctx.beginPath();
        ctx.moveTo(bx - 10, by + 6);
        ctx.lineTo(bx, by - 8);
        ctx.lineTo(bx + 10, by + 6);
        ctx.stroke();
      }
    }
    // 中央微缝
    ctx.beginPath();
    ctx.moveTo(0, -ry * 0.92);
    ctx.quadraticCurveTo(4, 0, 0, ry * 0.92);
    ctx.strokeStyle = 'rgba(92, 74, 24, 0.45)';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // 表层：分区晶莹脆皮瓦片（共享顶点 + 轻微抗锯齿描边闭合，完整态无缝如厚糖釉）
    var hasAnyMissing = this.getShellRemainRatio() < 0.99;
    for (var i = 0; i < this.tiles.length; i++) {
      var tile = this.tiles[i];
      if (tile.hp <= 0) continue;

      ctx.save();
      ctx.beginPath();
      for (var p = 0; p < tile.pts.length; p++) {
        var vx = tile.pts[p].x * rx * 1.07;
        var vy = tile.pts[p].y * ry * 1.07;
        if (p === 0) ctx.moveTo(vx, vy);
        else ctx.lineTo(vx, vy);
      }
      ctx.closePath();

      var tg = ctx.createRadialGradient(-rx * 0.3, -ry * 0.35, rx * 0.08, 0, 0, ry * 1.15);
      tg.addColorStop(0, fl.coatLight);
      tg.addColorStop(0.55, fl.coatMid);
      tg.addColorStop(1, fl.coatDark);
      ctx.fillStyle = tg;
      ctx.fill();

      if (!hasAnyMissing && tile.hp === 2) {
        // 完整未敲态：用同色极细描边消除抗锯齿接缝，呈现无缝厚玻璃糖衣
        ctx.strokeStyle = fl.coatMid;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }

      // 酥裂态（hp === 1）：裁切在瓦片内绘制糖壳起霜 + 放射状玻璃裂纹（亮边+暗缝）
      if (tile.hp === 1) {
        ctx.save();
        ctx.clip();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
        ctx.fill();

        for (var c = 0; c < tile.cracks.length; c++) {
          var cr = tile.cracks[c];
          ctx.beginPath();
          ctx.moveTo(cr.x0 * rx, cr.y0 * ry);
          ctx.lineTo(cr.x1 * rx, cr.y1 * ry);
          ctx.lineTo(cr.x2 * rx, cr.y2 * ry);
          ctx.strokeStyle = fl.crackDark;
          ctx.lineWidth = 2.2;
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(cr.x0 * rx - 1, cr.y0 * ry - 1);
          ctx.lineTo(cr.x1 * rx - 1, cr.y1 * ry - 1);
          ctx.lineTo(cr.x2 * rx - 1, cr.y2 * ry - 1);
          ctx.strokeStyle = fl.crackLight;
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
        ctx.restore();

        // 裂开瓦片外缘厚糖亮边
        ctx.strokeStyle = fl.crackLight;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else if (hasAnyMissing) {
        // 已有剥落缺口时，为剩余完整瓦片保留柔和糖壳边缘光泽
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // 刚敲中时的瞬间高光闪白
      if (tile.flash > 0) {
        ctx.fillStyle = 'rgba(255, 255, 255, ' + (tile.flash * 0.42).toFixed(3) + ')';
        ctx.fill();
      }
      ctx.restore();
    }

    // 整体糖壳镜面高光（随剩余脆皮比例自然减弱）
    var remain = this.getShellRemainRatio();
    if (remain > 0.15) {
      ctx.save();
      ctx.globalAlpha = 0.55 * remain;
      ctx.beginPath();
      ctx.ellipse(-rx * 0.34, -ry * 0.32, rx * 0.18, ry * 0.34, -0.42, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();

      ctx.beginPath();
      ctx.ellipse(-rx * 0.16, -ry * 0.58, rx * 0.07, ry * 0.09, -0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  };

  Engine.prototype.drawSplittingDurian = function (ctx, rx, ry) {
    var prog = this.splitProgress;
    var sep = prog * rx * 0.42;
    var angle = prog * 0.24;
    var revealScale = this.phase === 'revealed' ? (0.75 + 0.25 * Math.min(1, this.revealAnim * 1.3)) : (0.55 + 0.35 * prog);

    // 左半榴莲
    ctx.save();
    ctx.translate(-sep, prog * 8);
    ctx.rotate(-angle);
    drawHalfShell(ctx, rx * 0.94, ry * 0.94, -1, this.outcome, revealScale);
    ctx.restore();

    // 右半榴莲
    ctx.save();
    ctx.translate(sep, prog * 8);
    ctx.rotate(angle);
    drawHalfShell(ctx, rx * 0.94, ry * 0.94, 1, this.outcome, revealScale);
    ctx.restore();

    // 掰开提示中缝光带（仅在 split 阶段显示）
    if (this.phase === 'split') {
      var pulse = 0.55 + 0.45 * Math.sin(this.time * 5.2);
      ctx.save();
      ctx.setLineDash([7, 6]);
      ctx.beginPath();
      ctx.moveTo(0, -ry * 0.78);
      ctx.lineTo(0, ry * 0.78);
      ctx.strokeStyle = 'rgba(255, 245, 200, ' + pulse.toFixed(2) + ')';
      ctx.lineWidth = 3;
      ctx.stroke();

      // 向下滑动引导箭头
      var arrowY = -ry * 0.2 + ((this.time * 75) % (ry * 0.7));
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(-11, arrowY - 8);
      ctx.lineTo(0, arrowY + 5);
      ctx.lineTo(11, arrowY - 8);
      ctx.strokeStyle = '#fff9df';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.restore();
    }
  };

  Engine.prototype.render = function () {
    var m = this.getMetrics();
    this.drawScene(this.ctx, this.width, this.height, m);
  };

  Engine.prototype.start = function () {
    var self = this;
    this.resize();
    this.lastTs = performance.now ? performance.now() : Date.now();
    function tick(now) {
      var dt = Math.min(0.05, Math.max(0.001, (now - self.lastTs) / 1000));
      self.lastTs = now;
      self.update(dt);
      self.render();
      self.rafId = window.requestAnimationFrame(tick);
    }
    this.rafId = window.requestAnimationFrame(tick);
  };

  // 生成 1080×1440 干净高清竖屏成品图（小红书 3:4 黄金比例，无 UI 按钮遮挡）
  Engine.prototype.exportPosterDataUrl = function (mime, quality) {
    var pw = 1080;
    var ph = 1440;
    var off = document.createElement('canvas');
    off.width = pw;
    off.height = ph;
    var ctx = off.getContext('2d');
    var fl = this.flavor;
    var out = this.outcome;

    // 1. 柔和甜品背景
    var bg = ctx.createRadialGradient(pw * 0.5, ph * 0.42, 40, pw * 0.5, ph * 0.5, ph * 0.72);
    bg.addColorStop(0, fl.bgTop);
    bg.addColorStop(1, fl.bgBot);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, pw, ph);

    // 2. 顶部极简手账标题
    ctx.fillStyle = '#6c492a';
    ctx.font = '700 34px -apple-system, "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('脆皮榴莲 · ' + fl.name, pw * 0.5, 118);
    ctx.fillStyle = 'rgba(124, 88, 54, 0.7)';
    ctx.font = '500 24px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText(out.serial + '  ·  共敲 ' + Math.max(1, this.tapCount) + ' 下脆壳', pw * 0.5, 162);

    // 3. 甜品白瓷碟 + 散落脆壳碎屑
    var m = { cx: pw * 0.5, cy: ph * 0.44, rx: 245, ry: 285 };
    var plateY = m.cy + m.ry * 0.78;
    ctx.beginPath();
    ctx.ellipse(m.cx, plateY + 22, m.rx * 1.48, m.ry * 0.34, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(116, 78, 38, 0.14)';
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(m.cx, plateY, m.rx * 1.44, m.ry * 0.32, 0, 0, Math.PI * 2);
    var pg = ctx.createLinearGradient(m.cx, plateY - 90, m.cx, plateY + 90);
    pg.addColorStop(0, '#fffefb');
    pg.addColorStop(1, '#efe4d0');
    ctx.fillStyle = pg;
    ctx.fill();

    // 桌面亮晶晶碎脆皮
    for (var i = 0; i < 24; i++) {
      var a = (i / 24) * Math.PI * 2 + 0.3;
      var dist = m.rx * (0.72 + ((i * 37) % 10) * 0.07);
      var sx = m.cx + Math.cos(a) * dist;
      var sy = plateY + Math.sin(a) * (m.ry * 0.22);
      drawShardPoly(ctx, sx, sy, 12 + (i % 5) * 4, a * 1.7, 3 + (i % 2), fl, 0.9);
    }

    // 4. 掰开的两半榴莲高清绘制
    ctx.save();
    ctx.translate(m.cx, m.cy);
    var sep = m.rx * 0.44;
    ctx.save();
    ctx.translate(-sep, 14);
    ctx.rotate(-0.22);
    drawHalfShell(ctx, m.rx * 0.94, m.ry * 0.94, -1, out, 1);
    ctx.restore();
    ctx.save();
    ctx.translate(sep, 14);
    ctx.rotate(0.22);
    drawHalfShell(ctx, m.rx * 0.94, m.ry * 0.94, 1, out, 1);
    ctx.restore();
    ctx.restore();

    // 5. 底部手账风结果卡
    var cardX = 96;
    var cardY = 980;
    var cardW = pw - 192;
    var cardH = 340;
    ctx.save();
    ctx.fillStyle = 'rgba(255, 252, 246, 0.94)';
    ctx.strokeStyle = 'rgba(154, 108, 56, 0.22)';
    ctx.lineWidth = 3;
    roundRect(ctx, cardX, cardY, cardW, cardH, 36);
    ctx.fill();
    ctx.stroke();

    // 徽章
    var badgeW = 220;
    var badgeH = 52;
    ctx.fillStyle = out.tier === 'revenge' ? '#5b4a42' : '#f2ba3f';
    roundRect(ctx, pw * 0.5 - badgeW * 0.5, cardY + 38, badgeW, badgeH, 26);
    ctx.fill();
    ctx.fillStyle = out.tier === 'revenge' ? '#fff4e8' : '#4a2909';
    ctx.font = '700 26px -apple-system, "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(out.badge, pw * 0.5, cardY + 73);

    // 结局名
    ctx.fillStyle = '#3f2614';
    ctx.font = '800 54px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText(out.title, pw * 0.5, cardY + 158);

    // 出肉率
    ctx.fillStyle = '#9c6831';
    ctx.font = '700 32px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText('出肉率 ' + out.yieldPct + '%  ·  ' + out.pods + ' 房果肉', pw * 0.5, cardY + 212);

    // 判词换行
    ctx.fillStyle = '#6f4e34';
    ctx.font = '500 26px -apple-system, "PingFang SC", sans-serif';
    drawWrappedText(ctx, out.desc, pw * 0.5, cardY + 266, cardW - 90, 36);
    ctx.restore();

    // 底部极轻角标
    ctx.fillStyle = 'rgba(124, 88, 54, 0.58)';
    ctx.font = '500 22px -apple-system, "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('小红书小工具 · 脆皮榴莲', pw * 0.5, ph - 52);

    return off.toDataURL(mime || 'image/jpeg', quality || 0.92);
  };

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function drawWrappedText(ctx, text, cx, y, maxW, lineH) {
    var line = '';
    var currY = y;
    for (var i = 0; i < text.length; i++) {
      var test = line + text[i];
      if (ctx.measureText(test).width > maxW && line.length > 0) {
        ctx.fillText(line, cx, currY);
        line = text[i];
        currY += lineH;
      } else {
        line = test;
      }
    }
    if (line) ctx.fillText(line, cx, currY);
  }

  return {
    FLAVORS: FLAVORS,
    Engine: Engine
  };
})();
