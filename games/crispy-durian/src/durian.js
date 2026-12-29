// 脆皮榴莲 v0.2.0 核心引擎：
// 1) 水果摊 3 选 1 挑果（体态线索 + 敲壳听声 + 价签）
// 2) 按住连续压碎晶莹脆皮（无缝厚糖釉 + 尖角三角碎口 + 碎屑物理）
// 3) 继续用力按压挤爆，噗叽弹出 Q 弹奶油榴莲肉或 4 款异想天开彩蛋
// 4) 成品页点击果肉/彩蛋可继续戳着 DuangDuang 晃动 + 1080x1440 高清手账海报导出
var DurianEngine = (function () {
  var FLAVORS = [
    {
      id: 'caramel',
      name: '焦糖琥珀脆',
      shortName: '焦糖脆',
      dot: '#d9822b',
      coatLight: 'rgba(255, 224, 148, 0.8)',
      coatMid: 'rgba(227, 134, 34, 0.76)',
      coatDark: 'rgba(154, 71, 14, 0.84)',
      shardFill: '#e89835',
      shardEdge: '#fff1c7',
      crackLight: 'rgba(255, 249, 232, 0.95)',
      crackDark: 'rgba(116, 48, 6, 0.65)',
      bgTop: '#fffaf0',
      bgBot: '#ecd6b1'
    },
    {
      id: 'strawberry',
      name: '草莓冰糖脆',
      shortName: '草莓冰',
      dot: '#e35c86',
      coatLight: 'rgba(255, 214, 226, 0.82)',
      coatMid: 'rgba(238, 108, 146, 0.74)',
      coatDark: 'rgba(176, 46, 86, 0.82)',
      shardFill: '#f07ea1',
      shardEdge: '#ffe8ef',
      crackLight: 'rgba(255, 245, 249, 0.95)',
      crackDark: 'rgba(148, 32, 68, 0.6)',
      bgTop: '#fff7fa',
      bgBot: '#f3d5df'
    },
    {
      id: 'matcha',
      name: '宇治抹茶脆',
      shortName: '抹茶釉',
      dot: '#5c913a',
      coatLight: 'rgba(218, 240, 174, 0.82)',
      coatMid: 'rgba(126, 174, 72, 0.78)',
      coatDark: 'rgba(65, 106, 36, 0.85)',
      shardFill: '#8bb956',
      shardEdge: '#eefad8',
      crackLight: 'rgba(246, 255, 232, 0.95)',
      crackDark: 'rgba(46, 78, 22, 0.62)',
      bgTop: '#f8fbf2',
      bgBot: '#dce7c9'
    },
    {
      id: 'milk',
      name: '奶油白霜脆',
      shortName: '白霜脆',
      dot: '#c99c68',
      coatLight: 'rgba(255, 252, 244, 0.86)',
      coatMid: 'rgba(239, 221, 188, 0.8)',
      coatDark: 'rgba(196, 162, 114, 0.84)',
      shardFill: '#ebd3ab',
      shardEdge: '#ffffff',
      crackLight: 'rgba(255, 255, 255, 0.96)',
      crackDark: 'rgba(138, 98, 52, 0.56)',
      bgTop: '#fffdf7',
      bgBot: '#ebd9be'
    }
  ];

  function getFlavorById(id) {
    for (var i = 0; i < FLAVORS.length; i++) {
      if (FLAVORS[i].id === id) return FLAVORS[i];
    }
    return FLAVORS[0];
  }

  // 三种可视化体态 DNA：圆润五瓣屁股 / 胖墩宽腰 / 瘦长尖头
  var SHAPES = {
    round: {
      id: 'round',
      tag: '圆屁股·宽刺',
      rxMul: 1.06,
      ryMul: 0.96,
      spikes: 16,
      lobes: true
    },
    plump: {
      id: 'plump',
      tag: '胖墩墩·匀刺',
      rxMul: 0.98,
      ryMul: 1.03,
      spikes: 20,
      lobes: false
    },
    slim: {
      id: 'slim',
      tag: '瘦尖头·密刺',
      rxMul: 0.84,
      ryMul: 1.12,
      spikes: 26,
      lobes: false
    }
  };

  var KNOCK_TEXT = {
    hollow: '咚咚—空响',
    dull: '笃笃—实闷',
    weird: '叮叮—有点怪'
  };

  // 根据选中的榴莲体态 + 敲声 + 约 15% 反转 + 约 22% 异想天开彩蛋，生成结局
  function rollOutcome(candidate) {
    var price = candidate.price;
    var serial = 'NO.' + (1000 + Math.floor(Math.random() * 8999));

    // 1. 异想天开彩蛋池（weird 敲声概率更高，正常也有惊喜）
    var eggChance = candidate.knock === 'weird' ? 0.58 : 0.16;
    if (Math.random() < eggChance) {
      var eggs = [
        {
          id: 'egg_cat',
          tier: 'egg',
          egg: 'cat',
          badge: '脑洞彩蛋',
          title: '猫山王本猫',
          pods: 1,
          valueText: '无价之宝',
          verdict: '血赚',
          desc: '用力一捏居然挤出一只奶黄胖猫，戳它一下还会软萌喵一声！'
        },
        {
          id: 'egg_gold',
          tier: 'egg',
          egg: 'gold',
          badge: '暴富彩蛋',
          title: '纯金發财砖',
          pods: 1,
          valueText: '¥9999+',
          verdict: '发财啦',
          desc: '这哪是报恩榴莲，这是财神爷裹了层脆皮伪装成水果吧！'
        },
        {
          id: 'egg_matryoshka',
          tier: 'egg',
          egg: 'matryoshka',
          badge: '套娃刺客',
          title: '迷你脆皮套娃',
          pods: 1,
          valueText: '¥' + Math.round(price * 0.5),
          verdict: '套娃了',
          desc: '费劲捏爆一整层脆皮，结果里面又挤出一颗更小的脆皮榴莲？'
        },
        {
          id: 'egg_banana',
          tier: 'egg',
          egg: 'banana',
          badge: '水果卧底',
          title: '走错片场的香蕉',
          pods: 1,
          valueText: '¥3.5',
          verdict: '离大谱',
          desc: '敲着像榴莲、剥着像榴莲，挤出来居然是一根光溜溜的大香蕉。'
        }
      ];
      var eg = eggs[Math.floor(Math.random() * eggs.length)];
      eg.price = price;
      eg.serial = serial;
      return eg;
    }

    // 2. 常规报恩 / 报仇榴莲池（挑果眼光真实生效 + 15% 反常识刺客）
    var score = 0;
    if (candidate.shapeId === 'round') score += 2;
    else if (candidate.shapeId === 'plump') score += 1;
    if (candidate.knock === 'hollow') score += 2;
    else if (candidate.knock === 'weird') score += 1;

    // 15% 反常识反转（完美圆屁股偶尔藏刺客，丑榴莲偶尔逆袭）
    if (Math.random() < 0.15) {
      score = 4 - score;
    }

    var pool;
    if (score >= 3) {
      pool = [
        {
          id: 'legend_lava',
          tier: 'legend',
          badge: '挑果天花板',
          title: '双黄融心烤榴莲',
          pods: 5,
          valMul: 2.3,
          verdict: '血赚',
          lava: true,
          desc: '挑果大师认证！一捏直接挤出 5 房带焦糖流心的绵密厚肉，戳一下软到心化。'
        },
        {
          id: 'ssr_five',
          tier: 'ssr',
          badge: '报恩榴莲',
          title: '五房爆浆金枕',
          pods: 5,
          valMul: 1.95,
          verdict: '大赚',
          desc: '圆屁股加空响果然没骗人，5 房沉甸甸奶油果肉接连噗叽挤爆！'
        },
        {
          id: 'sr_four',
          tier: 'sr',
          badge: '梦中情榴',
          title: '四房奶油厚肉',
          pods: 4,
          valMul: 1.45,
          verdict: '稳赚',
          desc: '四房圆润饱满的奶油金黄果肉，每一块都 Q 弹得像布丁。'
        }
      ];
    } else if (score === 2) {
      pool = [
        {
          id: 'sr_four',
          tier: 'sr',
          badge: '梦中情榴',
          title: '四房奶油厚肉',
          pods: 4,
          valMul: 1.4,
          verdict: '小赚',
          desc: '手气在线！挤出四房饱满厚肉，今天的脆皮没白捏。'
        },
        {
          id: 'r_three',
          tier: 'r',
          badge: '稳健不亏',
          title: '三房标准金枕',
          pods: 3,
          valMul: 1.05,
          verdict: '回本',
          desc: '中规中矩的三房甜肉，虽然没爆棚，但按压挤出来的手感很治愈。'
        },
        {
          id: 'n_two',
          tier: 'n',
          badge: '略显清瘦',
          title: '两房含蓄榴莲',
          pods: 2,
          valMul: 0.65,
          verdict: '小亏',
          desc: '白壳比肉厚了一圈，幸好挤出来的这两块小肉还挺 Q 弹。'
        }
      ];
    } else {
      pool = [
        {
          id: 'n_two',
          tier: 'n',
          badge: '略显清瘦',
          title: '两房含蓄榴莲',
          pods: 2,
          valMul: 0.6,
          verdict: '小亏',
          desc: '敲着闷闷的果然肉不多，下次记得挑圆屁股咚咚响的那颗。'
        },
        {
          id: 'revenge_tiny',
          tier: 'revenge',
          badge: '报仇榴莲',
          title: '一房独苗刺客',
          pods: 1,
          valMul: 0.12,
          verdict: '血亏',
          tiny: true,
          desc: '使出吃奶的力气捏扁整颗壳，噗一声只挤出一颗指甲盖大的小肉粒？'
        },
        {
          id: 'revenge_empty',
          tier: 'revenge',
          badge: '水果摊慈善家',
          title: '全壳无肉空气包',
          pods: 0,
          valMul: 0,
          verdict: '大冤种',
          desc: '用力挤爆只喷出一团白烟！外壳有多脆，内心就有多空，这波慈善我认了。'
        }
      ];
    }

    var pick = pool[Math.floor(Math.random() * pool.length)];
    var est = Math.round(price * pick.valMul);
    return {
      id: pick.id,
      tier: pick.tier,
      badge: pick.badge,
      title: pick.title,
      pods: pick.pods,
      tiny: !!pick.tiny,
      lava: !!pick.lava,
      price: price,
      valueText: '¥' + est,
      verdict: pick.verdict,
      desc: pick.desc,
      serial: serial
    };
  }

  function createShelf() {
    // 每次摆上 3 颗体态、糖壳光泽、价签、敲声各不相同的待选榴莲
    var shapeIds = ['round', 'plump', 'slim'];
    // 洗牌体态顺序，避免总在固定位置
    for (var i = shapeIds.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = shapeIds[i];
      shapeIds[i] = shapeIds[j];
      shapeIds[j] = tmp;
    }
    var flavorPool = FLAVORS.slice();
    for (var f = flavorPool.length - 1; f > 0; f--) {
      var k = Math.floor(Math.random() * (f + 1));
      var tf = flavorPool[f];
      flavorPool[f] = flavorPool[k];
      flavorPool[k] = tf;
    }
    var prices = [128, 168, 198];
    var items = [];
    for (var idx = 0; idx < 3; idx++) {
      var shId = shapeIds[idx];
      var knock;
      if (shId === 'round') {
        knock = Math.random() < 0.72 ? 'hollow' : (Math.random() < 0.5 ? 'weird' : 'dull');
      } else if (shId === 'plump') {
        knock = Math.random() < 0.45 ? 'hollow' : (Math.random() < 0.5 ? 'weird' : 'dull');
      } else {
        knock = Math.random() < 0.62 ? 'dull' : (Math.random() < 0.55 ? 'weird' : 'hollow');
      }
      items.push({
        index: idx,
        shapeId: shId,
        shape: SHAPES[shId],
        flavor: flavorPool[idx],
        price: prices[idx] + (Math.floor(Math.random() * 3) - 1) * 10,
        knock: knock,
        knocked: false,
        wobble: 0,
        bubbleTimer: 0
      });
    }
    return items;
  }

  function createTiles() {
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
          if (cx * cx + cy * cy > 1.32) continue;
          tiles.push({ id: id++, pts: pts, cx: cx, cy: cy, hp: 2, cracks: [], flash: 0 });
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

  function Engine(canvas, callbacks) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.cb = callbacks || {};
    this.width = 390;
    this.height = 844;
    this.dpr = 1;

    this.phase = 'pick'; // pick | crack | squeeze | revealed
    this.shelf = [];
    this.selectedIdx = 1;
    this.currentCandidate = null;
    this.flavor = FLAVORS[0];
    this.shape = SHAPES.round;

    this.tiles = [];
    this.shards = [];
    this.settled = [];
    this.sparkles = [];
    this.puffs = [];      // 空壳喷白烟
    this.poppedItems = []; // 挤爆弹出的 Q 弹果肉或脑洞彩蛋（结算页可继续戳！）

    this.squashX = 1;
    this.squashY = 1;
    this.velSX = 0;
    this.velSY = 0;
    this.shake = 0;

    this.pressDown = false;
    this.pointerX = 0;
    this.pointerY = 0;
    this.lastDragX = 0;
    this.lastDragY = 0;
    this.holdCrackTimer = 0;
    this.tapCount = 0;

    this.squeezeLevel = 0; // 0..1 蓄力挤爆进度
    this.outcome = null;
    this.revealAnim = 0;

    this.time = 0;
    this.rafId = 0;
    this.lastTs = 0;

    this.resetToPick();
  }

  Engine.prototype.getMetrics = function () {
    var w = this.width;
    var h = this.height;
    var rx = Math.min(w * 0.3, h * 0.162, 128);
    var ry = rx * 1.16;
    var cy = this.phase === 'revealed' ? h * 0.33 : h * 0.455;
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

  Engine.prototype.resetToPick = function () {
    this.phase = 'pick';
    this.shelf = createShelf();
    this.selectedIdx = 1;
    this.currentCandidate = this.shelf[1];
    this.flavor = this.currentCandidate.flavor;
    this.shape = this.currentCandidate.shape;
    this.shards = [];
    this.settled = [];
    this.sparkles = [];
    this.puffs = [];
    this.poppedItems = [];
    this.squeezeLevel = 0;
    this.outcome = null;
    this.tapCount = 0;
    if (this.cb.onPhaseChange) this.cb.onPhaseChange('pick', this.currentCandidate);
    if (this.cb.onStatus) this.cb.onStatus(this.getStatus());
  };

  Engine.prototype.confirmPick = function () {
    if (this.phase !== 'pick') return;
    this.currentCandidate = this.shelf[this.selectedIdx] || this.shelf[0];
    this.flavor = this.currentCandidate.flavor;
    this.shape = this.currentCandidate.shape;
    this.outcome = rollOutcome(this.currentCandidate);
    this.phase = 'crack';
    this.tiles = createTiles();
    this.shards = [];
    this.settled = [];
    this.sparkles = [];
    this.puffs = [];
    this.poppedItems = [];
    this.squashX = 1;
    this.squashY = 1;
    this.velSX = 0;
    this.velSY = 0;
    this.shake = 0;
    this.tapCount = 0;
    this.squeezeLevel = 0;
    this.revealAnim = 0;
    Sound.playTapCrack(0.5);
    if (this.cb.onPhaseChange) this.cb.onPhaseChange('crack', this.currentCandidate);
    if (this.cb.onStatus) this.cb.onStatus(this.getStatus());
  };

  Engine.prototype.getShellRemainRatio = function () {
    if (!this.tiles.length) return 0;
    var intact = 0;
    for (var i = 0; i < this.tiles.length; i++) intact += this.tiles[i].hp;
    return intact / (this.tiles.length * 2);
  };

  Engine.prototype.getStatus = function () {
    return {
      phase: this.phase,
      flavor: this.flavor,
      candidate: this.currentCandidate,
      remainPct: Math.round(this.getShellRemainRatio() * 100),
      squeezePct: Math.round(this.squeezeLevel * 100),
      tapCount: this.tapCount,
      outcome: this.outcome
    };
  };

  Engine.prototype.getSnapshot = function () {
    return {
      phase: this.phase,
      flavorId: this.flavor ? this.flavor.id : 'caramel',
      shapeId: this.shape ? this.shape.id : 'round',
      tapCount: this.tapCount,
      outcome: this.outcome
    };
  };

  Engine.prototype.restoreResult = function (saved) {
    if (!saved || !saved.outcome) return;
    this.flavor = getFlavorById(saved.flavorId);
    this.shape = SHAPES[saved.shapeId] || SHAPES.round;
    this.outcome = saved.outcome;
    this.tapCount = saved.tapCount || 16;
    this.phase = 'revealed';
    this.squeezeLevel = 1;
    this.revealAnim = 1;
    this.settled = [];
    var m = this.getMetrics();
    for (var k = 0; k < 26; k++) {
      var ang = Math.random() * Math.PI * 2;
      var dist = m.rx * (0.65 + Math.random() * 0.7);
      this.settled.push({
        x: m.cx + Math.cos(ang) * dist,
        y: m.cy + m.ry * 0.65 + Math.sin(ang) * (m.ry * 0.2),
        size: 5 + Math.random() * 8,
        rot: Math.random() * Math.PI * 2,
        sides: 3 + Math.floor(Math.random() * 2)
      });
    }
    this.spawnPoppedItems(true);
    if (this.cb.onPhaseChange) this.cb.onPhaseChange('revealed', this.outcome);
    if (this.cb.onStatus) this.cb.onStatus(this.getStatus());
  };

  Engine.prototype.spawnShardParticles = function (wx, wy, count, bigPiece) {
    var m = this.getMetrics();
    for (var i = 0; i < count; i++) {
      var ang = Math.random() * Math.PI * 2;
      var spd = (bigPiece ? 95 : 125) + Math.random() * (bigPiece ? 180 : 210);
      this.shards.push({
        x: wx + (Math.random() - 0.5) * 14,
        y: wy + (Math.random() - 0.5) * 14,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - (bigPiece ? 115 : 85),
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 14,
        size: bigPiece ? (11 + Math.random() * 9) : (4 + Math.random() * 6),
        sides: bigPiece ? 4 : 3,
        alpha: 1,
        floorY: m.cy + m.ry * (0.66 + Math.random() * 0.36),
        bounced: false
      });
    }
  };

  Engine.prototype.impactAt = function (x, y, isHoldOrDrag) {
    if (this.phase !== 'crack') return;
    var m = this.getMetrics();
    var rx = m.rx * this.shape.rxMul;
    var ry = m.ry * this.shape.ryMul;
    var lx = (x - m.cx) / rx;
    var ly = (y - m.cy) / ry;
    if (lx * lx + ly * ly > 1.35) {
      // 允许玩家在果体周围边缘按压也作用于最近未碎瓦片
      lx = Math.max(-0.85, Math.min(0.85, lx));
      ly = Math.max(-0.85, Math.min(0.85, ly));
    }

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
      if (d < 0.58) nearby.push({ tile: t, d: d });
    }
    if (!best) return;

    this.tapCount++;
    // 强烈按压扁平回弹感
    this.velSX += isHoldOrDrag ? 2.4 : 3.4;
    this.velSY -= isHoldOrDrag ? 2.4 : 3.4;
    this.shake = Math.min(8, this.shake + (isHoldOrDrag ? 2.8 : 4.2));

    var shatteredAny = false;
    var crackedAny = false;

    best.hp--;
    best.flash = 1;
    if (best.hp === 1) {
      best.cracks = generateTileCracks(best, lx, ly);
      crackedAny = true;
      this.spawnShardParticles(m.cx + best.cx * rx, m.cy + best.cy * ry, 5, false);
    } else if (best.hp === 0) {
      shatteredAny = true;
      this.spawnShardParticles(m.cx + best.cx * rx, m.cy + best.cy * ry, 3, true);
      this.spawnShardParticles(x, y, 6, false);
    }

    nearby.sort(function (a, b) { return a.d - b.d; });
    for (var k = 0; k < nearby.length && k < 2; k++) {
      var nb = nearby[k].tile;
      if (nb === best) continue;
      if (nb.hp === 2 && Math.random() < 0.72) {
        nb.hp = 1;
        nb.flash = 0.8;
        nb.cracks = generateTileCracks(nb, nb.cx, nb.cy);
        crackedAny = true;
      } else if (nb.hp === 1 && Math.random() < 0.55) {
        nb.hp = 0;
        shatteredAny = true;
        this.spawnShardParticles(m.cx + nb.cx * rx, m.cy + nb.cy * ry, 2, true);
      }
    }

    if (shatteredAny) Sound.playShellShatter(isHoldOrDrag ? 0.88 : 1.0);
    else if (crackedAny) Sound.playTapCrack(isHoldOrDrag ? 0.8 : 1.0);

    if (this.getShellRemainRatio() <= 0.14) {
      for (var n = 0; n < this.tiles.length; n++) {
        if (this.tiles[n].hp > 0) {
          this.tiles[n].hp = 0;
          this.spawnShardParticles(m.cx + this.tiles[n].cx * rx, m.cy + this.tiles[n].cy * ry, 2, true);
        }
      }
      this.phase = 'squeeze';
      this.squeezeLevel = 0.06;
      this.shake = 7;
      Sound.playAllCracked();
      if (this.cb.onPhaseChange) this.cb.onPhaseChange('squeeze', this.outcome);
    }

    if (this.cb.onStatus) this.cb.onStatus(this.getStatus());
  };

  Engine.prototype.spawnPoppedItems = function (instant) {
    this.poppedItems = [];
    var m = this.getMetrics();
    var out = this.outcome;
    if (!out) return;

    if (out.egg) {
      this.poppedItems.push({
        kind: out.egg,
        x: m.cx,
        y: instant ? (m.cy + 14) : (m.cy - 10),
        targetX: m.cx,
        targetY: m.cy + 14,
        vx: 0,
        vy: instant ? 0 : -240,
        radius: m.rx * 0.52,
        sx: 1,
        sy: 1,
        vsx: 0,
        vsy: 0,
        rot: 0
      });
      return;
    }

    if (out.pods <= 0) {
      // 全壳无肉空气包：喷一团软白烟
      if (!instant) {
        for (var p = 0; p < 16; p++) {
          var a = -Math.PI * 0.5 + (Math.random() - 0.5) * 1.4;
          var sp = 60 + Math.random() * 140;
          this.puffs.push({
            x: m.cx + (Math.random() - 0.5) * 30,
            y: m.cy,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp,
            r: 14 + Math.random() * 20,
            alpha: 0.78
          });
        }
      }
      return;
    }

    // 1~5 房 Q 弹饱满奶油果肉，从裂缝里接连「噗叽」弹出落在瓷碟上！
    var layouts = {
      1: [{ dx: 0, dy: 28, rot: -0.06 }],
      2: [{ dx: -44, dy: 26, rot: -0.14 }, { dx: 44, dy: 26, rot: 0.14 }],
      3: [{ dx: -52, dy: 30, rot: -0.18 }, { dx: 0, dy: -8, rot: 0.04 }, { dx: 52, dy: 30, rot: 0.18 }],
      4: [{ dx: -48, dy: -16, rot: -0.16 }, { dx: 48, dy: -16, rot: 0.16 }, { dx: -46, dy: 42, rot: -0.1 }, { dx: 46, dy: 42, rot: 0.1 }],
      5: [{ dx: -64, dy: -8, rot: -0.2 }, { dx: 0, dy: -32, rot: 0 }, { dx: 64, dy: -8, rot: 0.2 }, { dx: -40, dy: 46, rot: -0.12 }, { dx: 40, dy: 46, rot: 0.12 }]
    };
    var spots = layouts[out.pods] || layouts[3];
    var scale = m.rx / 115;
    var baseRad = out.tiny ? (17 * scale) : (out.pods >= 4 ? 36 * scale : 40 * scale);
    for (var i = 0; i < spots.length; i++) {
      var tx = m.cx + spots[i].dx * scale;
      var ty = m.cy + spots[i].dy * scale;
      this.poppedItems.push({
        kind: 'pod',
        x: instant ? tx : m.cx,
        y: instant ? ty : m.cy,
        targetX: tx,
        targetY: ty,
        vx: instant ? 0 : (tx - m.cx) * 3.2,
        vy: instant ? 0 : (-180 - i * 35),
        radius: baseRad,
        lava: !!out.lava,
        tiny: !!out.tiny,
        sx: instant ? 1 : 0.4,
        sy: instant ? 1 : 1.5,
        vsx: 0,
        vsy: 0,
        rot: spots[i].rot
      });
    }
  };

  Engine.prototype.triggerSqueezeBurst = function () {
    if (this.phase === 'revealed') return;
    this.phase = 'revealed';
    this.squeezeLevel = 1;
    this.revealAnim = 0;
    this.shake = 8;
    this.velSX = 5;
    this.velSY = -5;
    Sound.playReveal(this.outcome);
    this.spawnPoppedItems(false);

    var m = this.getMetrics();
    var isGood = this.outcome.tier !== 'revenge';
    for (var i = 0; i < (isGood ? 28 : 10); i++) {
      var ang = Math.random() * Math.PI * 2;
      var spd = 55 + Math.random() * 165;
      this.sparkles.push({
        x: m.cx + (Math.random() - 0.5) * 36,
        y: m.cy + (Math.random() - 0.5) * 36,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 60,
        size: isGood ? (3 + Math.random() * 4.5) : (2.5 + Math.random() * 3),
        color: isGood ? (Math.random() > 0.4 ? '#ffdf6b' : '#fff7cf') : '#b5a290',
        alpha: 1,
        life: 0.9 + Math.random() * 0.7
      });
    }

    if (this.cb.onPhaseChange) this.cb.onPhaseChange('revealed', this.outcome);
    if (this.cb.onStatus) this.cb.onStatus(this.getStatus());
  };

  Engine.prototype.getShelfLayout = function () {
    var w = this.width;
    var h = this.height;
    var gap = Math.min(w * 0.31, 130);
    var baseY = h * 0.47;
    var baseRx = Math.min(w * 0.135, 56);
    var list = [];
    for (var i = 0; i < this.shelf.length; i++) {
      var offset = i - 1;
      var isSel = i === this.selectedIdx;
      list.push({
        item: this.shelf[i],
        x: w * 0.5 + offset * gap,
        y: baseY + (isSel ? -16 : 10),
        rx: baseRx * (isSel ? 1.14 : 0.92),
        ry: baseRx * 1.18 * (isSel ? 1.14 : 0.92),
        selected: isSel
      });
    }
    return list;
  };

  Engine.prototype.onPointerDown = function (x, y) {
    Sound.unlock();
    this.pressDown = true;
    this.pointerX = x;
    this.pointerY = y;
    this.lastDragX = x;
    this.lastDragY = y;
    this.holdCrackTimer = 0;

    if (this.phase === 'pick') {
      var spots = this.getShelfLayout();
      for (var i = 0; i < spots.length; i++) {
        var s = spots[i];
        var dx = x - s.x;
        var dy = y - s.y;
        if (dx * dx + dy * dy <= (s.rx * 1.3) * (s.rx * 1.3)) {
          this.selectedIdx = i;
          this.currentCandidate = s.item;
          this.flavor = s.item.flavor;
          this.shape = s.item.shape;
          s.item.knocked = true;
          s.item.wobble = 1;
          s.item.bubbleTimer = 2.4;
          Sound.playKnock(s.item.knock);
          if (this.cb.onStatus) this.cb.onStatus(this.getStatus());
          break;
        }
      }
    } else if (this.phase === 'crack') {
      this.impactAt(x, y, false);
    } else if (this.phase === 'squeeze') {
      // 点击给一段明显挤压推进，按住不放不到 1 秒即可痛快挤爆
      this.squeezeLevel = Math.min(1, this.squeezeLevel + 0.24);
      this.velSX += 2.8;
      this.velSY -= 2.8;
      Sound.playSqueezeCreak(this.squeezeLevel);
      if (this.cb.onStatus) this.cb.onStatus(this.getStatus());
      if (this.squeezeLevel >= 0.98) this.triggerSqueezeBurst();
    } else if (this.phase === 'revealed') {
      // 成品页彩蛋：戳一戳弹出的果肉或脑洞彩蛋，DuangDuang 晃动！
      for (var p = this.poppedItems.length - 1; p >= 0; p--) {
        var it = this.poppedItems[p];
        var ddx = x - it.x;
        var ddy = y - it.y;
        if (ddx * ddx + ddy * ddy <= (it.radius * 1.35) * (it.radius * 1.35)) {
          it.vsx += 6.2;
          it.vsy -= 6.2;
          if (it.kind === 'cat') Sound.playMeow();
          else if (it.kind === 'gold') Sound.playGoldClink();
          else Sound.playSquishPop(0.9 + Math.random() * 0.35);
          break;
        }
      }
    }
  };

  Engine.prototype.onPointerMove = function (x, y) {
    this.pointerX = x;
    this.pointerY = y;
    if (!this.pressDown) return;
    var dx = x - this.lastDragX;
    var dy = y - this.lastDragY;
    var dist = Math.sqrt(dx * dx + dy * dy);

    if (this.phase === 'crack' && dist > 24) {
      this.lastDragX = x;
      this.lastDragY = y;
      Sound.playSqueezeCreak(0.5);
      this.impactAt(x, y, true);
    }
  };

  Engine.prototype.onPointerUp = function () {
    this.pressDown = false;
  };

  Engine.prototype.update = function (dt) {
    this.time += dt;

    // 挑果阶段晃动与气泡倒计时
    if (this.phase === 'pick') {
      for (var i = 0; i < this.shelf.length; i++) {
        if (this.shelf[i].wobble > 0) this.shelf[i].wobble = Math.max(0, this.shelf[i].wobble - dt * 3.5);
        if (this.shelf[i].bubbleTimer > 0) this.shelf[i].bubbleTimer = Math.max(0, this.shelf[i].bubbleTimer - dt);
      }
    }

    // 捏脆皮阶段：按住不放持续施压连爆脆壳！
    if (this.phase === 'crack' && this.pressDown) {
      this.holdCrackTimer += dt;
      // 按住时保持持续压扁态
      this.squashX += (1.07 - this.squashX) * Math.min(1, dt * 12);
      this.squashY += (0.91 - this.squashY) * Math.min(1, dt * 12);
      if (this.holdCrackTimer >= 0.13) {
        this.holdCrackTimer = 0;
        this.impactAt(this.pointerX, this.pointerY, true);
      }
    }

    // 挤爆阶段：按住持续把榴莲捏扁，约 0.9 秒蓄力拉满瞬间「啵—噗叽！」挤爆出肉
    if (this.phase === 'squeeze') {
      if (this.pressDown) {
        this.squeezeLevel = Math.min(1, this.squeezeLevel + dt * 1.15);
        this.shake = 1.5 + this.squeezeLevel * 5.5;
        Sound.playSqueezeCreak(this.squeezeLevel);
        if (this.cb.onStatus) this.cb.onStatus(this.getStatus());
        if (this.squeezeLevel >= 0.99) {
          this.triggerSqueezeBurst();
        }
      } else if (this.squeezeLevel > 0.06) {
        this.squeezeLevel = Math.max(0.06, this.squeezeLevel - dt * 0.2);
        if (this.cb.onStatus) this.cb.onStatus(this.getStatus());
      }
    }

    // 弹簧阻尼回弹
    var targetSX = this.phase === 'squeeze' ? (1 + this.squeezeLevel * 0.22) : 1;
    var targetSY = this.phase === 'squeeze' ? (1 - this.squeezeLevel * 0.2) : 1;
    this.velSX += (targetSX - this.squashX) * 150 * dt;
    this.velSY += (targetSY - this.squashY) * 150 * dt;
    this.velSX *= Math.max(0, 1 - 13 * dt);
    this.velSY *= Math.max(0, 1 - 13 * dt);
    this.squashX += this.velSX * dt;
    this.squashY += this.velSY * dt;

    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 26);

    for (var t = 0; t < this.tiles.length; t++) {
      if (this.tiles[t].flash > 0) this.tiles[t].flash = Math.max(0, this.tiles[t].flash - dt * 4.5);
    }

    if (this.phase === 'revealed' && this.revealAnim < 1) {
      this.revealAnim = Math.min(1, this.revealAnim + dt * 2.6);
    }

    // 弹出的 Q 弹果肉 / 彩蛋弹簧物理
    for (var p = 0; p < this.poppedItems.length; p++) {
      var it = this.poppedItems[p];
      it.x += (it.targetX - it.x) * Math.min(1, dt * 8.5);
      it.y += (it.targetY - it.y) * Math.min(1, dt * 8.5);
      it.vsx += (1 - it.sx) * 180 * dt;
      it.vsy += (1 - it.sy) * 180 * dt;
      it.vsx *= Math.max(0, 1 - 10 * dt);
      it.vsy *= Math.max(0, 1 - 10 * dt);
      it.sx += it.vsx * dt;
      it.sy += it.vsy * dt;
    }

    // 碎片物理
    for (var s = this.shards.length - 1; s >= 0; s--) {
      var sh = this.shards[s];
      sh.vy += 680 * dt;
      sh.vx *= 0.99;
      sh.x += sh.vx * dt;
      sh.y += sh.vy * dt;
      sh.rot += sh.vrot * dt;
      if (sh.y >= sh.floorY) {
        if (!sh.bounced && Math.abs(sh.vy) > 90) {
          sh.y = sh.floorY;
          sh.vy = -sh.vy * 0.28;
          sh.vx *= 0.52;
          sh.vrot *= 0.4;
          sh.bounced = true;
        } else {
          if (this.settled.length < 44) {
            this.settled.push({ x: sh.x, y: sh.floorY, size: sh.size * 0.85, rot: sh.rot, sides: sh.sides });
          }
          this.shards.splice(s, 1);
          continue;
        }
      }
      if (sh.y > this.height + 60) this.shards.splice(s, 1);
    }

    // 白烟与金粉
    for (var pf = this.puffs.length - 1; pf >= 0; pf--) {
      var pu = this.puffs[pf];
      pu.x += pu.vx * dt;
      pu.y += pu.vy * dt;
      pu.r += dt * 18;
      pu.alpha -= dt * 0.65;
      if (pu.alpha <= 0) this.puffs.splice(pf, 1);
    }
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

  function drawDurianSilhouette(ctx, rx, ry, shape) {
    var spikes = (shape && shape.spikes) ? shape.spikes : 20;
    ctx.beginPath();
    for (var i = 0; i <= spikes * 2; i++) {
      var a = (i / (spikes * 2)) * Math.PI * 2 - Math.PI * 0.5;
      var isTip = i % 2 === 1;
      var scale = isTip ? 1.07 : 0.985;
      // 圆屁股母榴莲在底部微鼓五瓣
      var lobe = (shape && shape.lobes && Math.sin(a) > 0.35) ? (1 + 0.055 * Math.abs(Math.sin(a * 5))) : 1;
      var x = Math.cos(a) * rx * scale * lobe;
      var y = Math.sin(a) * ry * scale * lobe;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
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
    ctx.beginPath();
    ctx.moveTo(-size * 0.35, -size * 0.25);
    ctx.lineTo(size * 0.2, -size * 0.35);
    ctx.lineTo(-size * 0.1, size * 0.1);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,255,255,0.48)';
    ctx.fill();
    ctx.restore();
  }

  function drawDurianPodShape(ctx, r, lava) {
    var pw = r * 0.92;
    var ph = r * 1.12;
    function trace(ox, oy) {
      ctx.beginPath();
      ctx.moveTo(ox, oy - ph);
      ctx.bezierCurveTo(ox + pw * 1.15, oy - ph * 0.92, ox + pw * 1.08, oy + ph * 0.9, ox + pw * 0.06, oy + ph);
      ctx.bezierCurveTo(ox - pw * 0.88, oy + ph * 0.95, ox - pw * 0.98, oy + ph * 0.25, ox - pw * 0.72, oy - ph * 0.06);
      ctx.bezierCurveTo(ox - pw * 0.95, oy - ph * 0.45, ox - pw * 0.72, oy - ph * 0.98, ox, oy - ph);
      ctx.closePath();
    }
    trace(3, 7);
    ctx.fillStyle = 'rgba(138, 92, 24, 0.22)';
    ctx.fill();

    trace(0, 0);
    var grad = ctx.createRadialGradient(-pw * 0.22, -ph * 0.28, pw * 0.08, 0, 0, ph * 1.2);
    if (lava) {
      grad.addColorStop(0, '#fff9d6');
      grad.addColorStop(0.46, '#ffcd48');
      grad.addColorStop(1, '#d97814');
    } else {
      grad.addColorStop(0, '#fffbe0');
      grad.addColorStop(0.56, '#ffe278');
      grad.addColorStop(1, '#e0a92d');
    }
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = 'rgba(186, 130, 26, 0.36)';
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(-pw * 0.14, -ph * 0.34, pw * 0.38, ph * 0.18, -0.25, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(-pw * 0.38, ph * 0.04);
    ctx.quadraticCurveTo(0, ph * 0.16, pw * 0.38, -ph * 0.04);
    ctx.strokeStyle = 'rgba(198, 142, 32, 0.3)';
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  function drawEggItem(ctx, kind, r) {
    if (kind === 'cat') {
      // 猫山王本猫：奶黄胖乎乎圆猫 + 小金皇冠
      ctx.beginPath();
      ctx.ellipse(0, r * 0.66, r * 0.72, r * 0.22, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(138, 92, 24, 0.18)';
      ctx.fill();

      // 耳朵
      ctx.fillStyle = '#ffd966';
      ctx.beginPath();
      ctx.moveTo(-r * 0.58, -r * 0.28);
      ctx.lineTo(-r * 0.72, -r * 0.88);
      ctx.lineTo(-r * 0.15, -r * 0.58);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(r * 0.58, -r * 0.28);
      ctx.lineTo(r * 0.72, -r * 0.88);
      ctx.lineTo(r * 0.15, -r * 0.58);
      ctx.closePath();
      ctx.fill();

      // 圆胖身体
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.82, r * 0.72, 0, 0, Math.PI * 2);
      var cg = ctx.createRadialGradient(-r * 0.2, -r * 0.25, r * 0.1, 0, 0, r * 0.9);
      cg.addColorStop(0, '#fff7cc');
      cg.addColorStop(0.65, '#ffe078');
      cg.addColorStop(1, '#e6b235');
      ctx.fillStyle = cg;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#c98e20';
      ctx.stroke();

      // 小皇冠
      ctx.fillStyle = '#ff9d1c';
      ctx.beginPath();
      ctx.moveTo(-r * 0.26, -r * 0.64);
      ctx.lineTo(-r * 0.22, -r * 0.94);
      ctx.lineTo(0, -r * 0.78);
      ctx.lineTo(r * 0.22, -r * 0.94);
      ctx.lineTo(r * 0.26, -r * 0.64);
      ctx.closePath();
      ctx.fill();

      // 五官
      ctx.fillStyle = '#4a2e16';
      ctx.beginPath();
      ctx.arc(-r * 0.26, -r * 0.06, r * 0.08, 0, Math.PI * 2);
      ctx.arc(r * 0.26, -r * 0.06, r * 0.08, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff8da1';
      ctx.beginPath();
      ctx.ellipse(-r * 0.44, r * 0.08, r * 0.11, r * 0.06, 0, 0, Math.PI * 2);
      ctx.ellipse(r * 0.44, r * 0.08, r * 0.11, r * 0.06, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#4a2e16';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-r * 0.12, r * 0.12);
      ctx.quadraticCurveTo(-r * 0.06, r * 0.22, 0, r * 0.12);
      ctx.quadraticCurveTo(r * 0.06, r * 0.22, r * 0.12, r * 0.12);
      ctx.stroke();
    } else if (kind === 'gold') {
      // 纯金發财砖
      ctx.beginPath();
      ctx.ellipse(0, r * 0.56, r * 0.95, r * 0.22, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(138, 92, 24, 0.2)';
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(-r * 0.95, r * 0.42);
      ctx.lineTo(-r * 0.68, -r * 0.42);
      ctx.lineTo(r * 0.68, -r * 0.42);
      ctx.lineTo(r * 0.95, r * 0.42);
      ctx.closePath();
      var gg = ctx.createLinearGradient(-r, -r * 0.4, r, r * 0.4);
      gg.addColorStop(0, '#fff29c');
      gg.addColorStop(0.5, '#f5b82e');
      gg.addColorStop(1, '#c87e0e');
      ctx.fillStyle = gg;
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = '#a36208';
      ctx.stroke();

      ctx.fillStyle = '#8b4d06';
      ctx.font = '800 ' + Math.round(r * 0.56) + 'px -apple-system, "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('發', 0, r * 0.04);
    } else if (kind === 'matryoshka') {
      // 迷你焦糖脆皮套娃榴莲
      drawDurianSilhouette(ctx, r * 0.72, r * 0.84, SHAPES.round);
      var mg = ctx.createRadialGradient(-r * 0.2, -r * 0.2, r * 0.08, 0, 0, r);
      mg.addColorStop(0, '#ffe194');
      mg.addColorStop(0.6, '#df8522');
      mg.addColorStop(1, '#98470f');
      ctx.fillStyle = mg;
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(-r * 0.22, -r * 0.24, r * 0.14, r * 0.26, -0.35, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.62)';
      ctx.fill();
    } else if (kind === 'banana') {
      // 卧底大香蕉
      ctx.beginPath();
      ctx.moveTo(-r * 0.78, -r * 0.35);
      ctx.quadraticCurveTo(0, r * 0.95, r * 0.82, -r * 0.28);
      ctx.quadraticCurveTo(r * 0.1, r * 0.35, -r * 0.78, -r * 0.35);
      ctx.closePath();
      var bg = ctx.createLinearGradient(-r, -r * 0.3, r, r * 0.6);
      bg.addColorStop(0, '#fff49c');
      bg.addColorStop(0.55, '#ffd43b');
      bg.addColorStop(1, '#e0a214');
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#b97e0d';
      ctx.stroke();
    }
  }

  Engine.prototype.drawMiniCrispyDurian = function (ctx, x, y, rx, ry, item, selected) {
    ctx.save();
    ctx.translate(x, y);
    if (item.wobble > 0) {
      ctx.rotate(Math.sin(item.wobble * 22) * 0.14 * item.wobble);
    }

    // 底部柔和阴影 / 选中暖光环
    ctx.beginPath();
    ctx.ellipse(0, ry * 0.92, rx * 1.15, ry * 0.28, 0, 0, Math.PI * 2);
    ctx.fillStyle = selected ? 'rgba(227, 134, 34, 0.28)' : 'rgba(116, 78, 38, 0.12)';
    ctx.fill();

    // 果蒂
    ctx.beginPath();
    ctx.moveTo(-3, -ry * 0.95);
    ctx.quadraticCurveTo(0, -ry * 1.16, 7, -ry * 1.12);
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#7b6830';
    ctx.stroke();

    // 本体 + 糖衣
    drawDurianSilhouette(ctx, rx, ry, item.shape);
    var g = ctx.createRadialGradient(-rx * 0.3, -ry * 0.3, rx * 0.1, 0, 0, ry * 1.15);
    g.addColorStop(0, item.flavor.coatLight);
    g.addColorStop(0.55, item.flavor.coatMid);
    g.addColorStop(1, item.flavor.coatDark);
    ctx.fillStyle = g;
    ctx.fill();
    if (selected) {
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = '#fffaf0';
      ctx.stroke();
    }

    // 玻璃高光
    ctx.beginPath();
    ctx.ellipse(-rx * 0.3, -ry * 0.3, rx * 0.16, ry * 0.32, -0.4, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.52)';
    ctx.fill();

    // 下方可爱水果摊价签 + 体态小标签
    var tagY = ry * 1.25;
    ctx.fillStyle = selected ? '#4e311b' : 'rgba(255, 252, 245, 0.92)';
    roundRect(ctx, -38, tagY, 76, 26, 13);
    ctx.fill();
    ctx.fillStyle = selected ? '#fff8eb' : '#5b3c22';
    ctx.font = '700 12px -apple-system, "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('¥' + item.price, 0, tagY + 13);

    ctx.fillStyle = '#8b6340';
    ctx.font = '600 10.5px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText(item.shape.tag, 0, tagY + 38);

    // 敲壳听声气泡
    if (item.bubbleTimer > 0) {
      var by = -ry * 1.48 - (2.4 - item.bubbleTimer) * 4;
      ctx.globalAlpha = Math.min(1, item.bubbleTimer * 1.5);
      ctx.fillStyle = '#3f2614';
      roundRect(ctx, -46, by - 14, 92, 26, 13);
      ctx.fill();
      ctx.fillStyle = '#fff9eb';
      ctx.font = '700 11.5px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText(KNOCK_TEXT[item.knock], 0, by - 1);
    }

    ctx.restore();
  };

  Engine.prototype.drawScene = function (ctx, w, h, m) {
    var fl = this.flavor;
    var bg = ctx.createRadialGradient(w * 0.5, m.cy - 20, 20, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
    bg.addColorStop(0, fl.bgTop);
    bg.addColorStop(1, fl.bgBot);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    if (this.phase === 'pick') {
      // 水果摊台面提示标题
      ctx.fillStyle = '#53351d';
      ctx.font = '800 22px -apple-system, "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('今日脆皮榴莲摊', w * 0.5, h * 0.21);
      ctx.fillStyle = '#8b6440';
      ctx.font = '500 13px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText('点榴莲敲壳听声，凭眼光挑一颗开捏', w * 0.5, h * 0.248);

      var spots = this.getShelfLayout();
      for (var i = 0; i < spots.length; i++) {
        var sp = spots[i];
        this.drawMiniCrispyDurian(ctx, sp.x, sp.y, sp.rx * sp.item.shape.rxMul, sp.ry * sp.item.shape.ryMul, sp.item, sp.selected);
      }
      return;
    }

    // 奶油白瓷甜品碟
    ctx.save();
    var plateY = m.cy + m.ry * 0.74;
    var plateRx = m.rx * 1.42;
    var plateRy = m.ry * 0.36;
    ctx.beginPath();
    ctx.ellipse(m.cx, plateY + 14, plateRx * 1.03, plateRy * 1.04, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(116, 78, 38, 0.13)';
    ctx.fill();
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
    ctx.restore();

    // 落在桌面上的碎脆皮
    for (var st = 0; st < this.settled.length; st++) {
      var sd = this.settled[st];
      drawShardPoly(ctx, sd.x, sd.y, sd.size, sd.rot, sd.sides, fl, 0.9);
    }

    // 主体
    var jx = (Math.random() - 0.5) * this.shake;
    var jy = (Math.random() - 0.5) * this.shake;
    var rx = m.rx * this.shape.rxMul;
    var ry = m.ry * this.shape.ryMul;

    ctx.save();
    ctx.translate(m.cx + jx, m.cy + jy);
    ctx.scale(this.squashX, this.squashY);

    if (this.phase === 'crack') {
      this.drawWholeCrispyDurian(ctx, rx, ry, fl);
    } else if (this.phase === 'squeeze') {
      this.drawSqueezingDurian(ctx, rx, ry);
    } else {
      this.drawOpenedShellsBackdrop(ctx, rx, ry);
    }
    ctx.restore();

    // 挤爆弹出的 Q 弹果肉 / 脑洞彩蛋
    if (this.phase === 'revealed') {
      for (var p = 0; p < this.poppedItems.length; p++) {
        var it = this.poppedItems[p];
        ctx.save();
        ctx.translate(it.x, it.y);
        ctx.rotate(it.rot);
        ctx.scale(it.sx, it.sy);
        if (it.kind === 'pod') drawDurianPodShape(ctx, it.radius, it.lava);
        else drawEggItem(ctx, it.kind, it.radius);
        ctx.restore();
      }
    }

    // 飞行碎片、白烟与金粉
    for (var sh = 0; sh < this.shards.length; sh++) {
      var f = this.shards[sh];
      drawShardPoly(ctx, f.x, f.y, f.size, f.rot, f.sides, fl, f.alpha);
    }
    for (var pf = 0; pf < this.puffs.length; pf++) {
      var pu = this.puffs[pf];
      ctx.save();
      ctx.globalAlpha = pu.alpha;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(pu.x, pu.y, pu.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    for (var k = 0; k < this.sparkles.length; k++) {
      var sk = this.sparkles[k];
      ctx.save();
      ctx.globalAlpha = sk.alpha;
      ctx.fillStyle = sk.color;
      ctx.beginPath();
      ctx.arc(sk.x, sk.y, sk.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (this.phase === 'revealed' && this.poppedItems.length > 0) {
      ctx.save();
      var tipY = Math.max(108, m.cy - m.ry * 1.04);
      ctx.fillStyle = 'rgba(255, 252, 245, 0.86)';
      roundRect(ctx, m.cx - 88, tipY - 12, 176, 24, 12);
      ctx.fill();
      ctx.fillStyle = '#7a5230';
      ctx.font = '600 11.5px -apple-system, "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('戳一戳还会 DuangDuang 晃哦', m.cx, tipY);
      ctx.restore();
    }
  };

  Engine.prototype.drawWholeCrispyDurian = function (ctx, rx, ry, fl) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-6, -ry * 0.96);
    ctx.quadraticCurveTo(-2, -ry * 1.18, 12, -ry * 1.14);
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#7b6830';
    ctx.stroke();
    ctx.restore();

    ctx.save();
    drawDurianSilhouette(ctx, rx, ry, this.shape);
    var bodyGrad = ctx.createRadialGradient(-rx * 0.28, -ry * 0.32, rx * 0.12, 0, 0, ry * 1.12);
    bodyGrad.addColorStop(0, '#e5d477');
    bodyGrad.addColorStop(0.55, '#b6a447');
    bodyGrad.addColorStop(1, '#796d29');
    ctx.fillStyle = bodyGrad;
    ctx.fill();
    ctx.clip();

    // 底层棱刺纹理与天然中缝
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

    var hasAnyMissing = this.getShellRemainRatio() < 0.99;
    for (var i = 0; i < this.tiles.length; i++) {
      var tile = this.tiles[i];
      if (tile.hp <= 0) continue;
      ctx.save();
      ctx.beginPath();
      for (var p = 0; p < tile.pts.length; p++) {
        var vx = tile.pts[p].x * rx * 1.08;
        var vy = tile.pts[p].y * ry * 1.08;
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
        ctx.strokeStyle = fl.coatMid;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }

      if (tile.hp === 1) {
        ctx.save();
        ctx.clip();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.26)';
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
        ctx.strokeStyle = fl.crackLight;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else if (hasAnyMissing) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      if (tile.flash > 0) {
        ctx.fillStyle = 'rgba(255, 255, 255, ' + (tile.flash * 0.42).toFixed(3) + ')';
        ctx.fill();
      }
      ctx.restore();
    }

    var remain = this.getShellRemainRatio();
    if (remain > 0.15) {
      ctx.save();
      ctx.globalAlpha = 0.56 * remain;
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

  Engine.prototype.drawSqueezingDurian = function (ctx, rx, ry) {
    // 裸榴莲被用力挤压变形，中缝随 squeezeLevel 撑开并透出里面金黄微光！
    drawDurianSilhouette(ctx, rx, ry, this.shape);
    var bodyGrad = ctx.createRadialGradient(-rx * 0.25, -ry * 0.3, rx * 0.1, 0, 0, ry * 1.15);
    bodyGrad.addColorStop(0, '#ead97e');
    bodyGrad.addColorStop(0.55, '#b6a447');
    bodyGrad.addColorStop(1, '#796d29');
    ctx.fillStyle = bodyGrad;
    ctx.fill();

    // 中央被撑开的爆浆裂缝
    var gapW = 4 + this.squeezeLevel * rx * 0.34;
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, 0, gapW, ry * 0.84, 0, 0, Math.PI * 2);
    var innerGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, ry * 0.7);
    innerGrad.addColorStop(0, '#fff9d0');
    innerGrad.addColorStop(0.6, '#ffda63');
    innerGrad.addColorStop(1, '#c98818');
    ctx.fillStyle = innerGrad;
    ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = '#6c5a1c';
    ctx.stroke();
    ctx.restore();
  };

  Engine.prototype.drawOpenedShellsBackdrop = function (ctx, rx, ry) {
    // 弹开到两侧的空果壳作为成品背景衬托
    for (var s = -1; s <= 1; s += 2) {
      ctx.save();
      ctx.translate(s * rx * 0.62, 10);
      ctx.rotate(s * 0.34);
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * 0.52, ry * 0.88, 0, s < 0 ? Math.PI * 0.5 : -Math.PI * 0.5, s < 0 ? Math.PI * 1.5 : Math.PI * 0.5);
      ctx.closePath();
      ctx.fillStyle = '#998c37';
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(s * rx * 0.06, 0, rx * 0.42, ry * 0.78, 0, s < 0 ? Math.PI * 0.5 : -Math.PI * 0.5, s < 0 ? Math.PI * 1.5 : Math.PI * 0.5);
      ctx.closePath();
      ctx.fillStyle = '#f8f0dc';
      ctx.fill();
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

  // 1080×1440 小红书 3:4 高清手账成品图
  Engine.prototype.exportPosterDataUrl = function (mime, quality) {
    var pw = 1080;
    var ph = 1440;
    var off = document.createElement('canvas');
    off.width = pw;
    off.height = ph;
    var ctx = off.getContext('2d');
    var fl = this.flavor;
    var out = this.outcome;

    var bg = ctx.createRadialGradient(pw * 0.5, ph * 0.42, 40, pw * 0.5, ph * 0.5, ph * 0.72);
    bg.addColorStop(0, fl.bgTop);
    bg.addColorStop(1, fl.bgBot);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, pw, ph);

    ctx.fillStyle = '#6c492a';
    ctx.font = '700 34px -apple-system, "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('脆皮榴莲 · ' + fl.name, pw * 0.5, 114);
    ctx.fillStyle = 'rgba(124, 88, 54, 0.74)';
    ctx.font = '600 25px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText(out.serial + '  ·  实付 ¥' + out.price + '  ·  估价 ' + out.valueText + '（' + out.verdict + '）', pw * 0.5, 160);

    // 瓷碟与碎脆皮
    var m = { cx: pw * 0.5, cy: ph * 0.44, rx: 245, ry: 280 };
    var plateY = m.cy + m.ry * 0.76;
    ctx.beginPath();
    ctx.ellipse(m.cx, plateY + 20, m.rx * 1.48, m.ry * 0.34, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(116, 78, 38, 0.14)';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(m.cx, plateY, m.rx * 1.44, m.ry * 0.32, 0, 0, Math.PI * 2);
    var pg = ctx.createLinearGradient(m.cx, plateY - 90, m.cx, plateY + 90);
    pg.addColorStop(0, '#fffefb');
    pg.addColorStop(1, '#efe4d0');
    ctx.fillStyle = pg;
    ctx.fill();

    for (var i = 0; i < 24; i++) {
      var a = (i / 24) * Math.PI * 2 + 0.3;
      var dist = m.rx * (0.72 + ((i * 37) % 10) * 0.07);
      drawShardPoly(ctx, m.cx + Math.cos(a) * dist, plateY + Math.sin(a) * (m.ry * 0.22), 12 + (i % 5) * 4, a * 1.7, 3 + (i % 2), fl, 0.9);
    }

    // 两侧弹开的果壳 + 中央果肉/彩蛋
    ctx.save();
    ctx.translate(m.cx, m.cy);
    this.drawOpenedShellsBackdrop(ctx, m.rx, m.ry);
    ctx.restore();

    var screenM = this.getMetrics();
    var ratio = m.rx / screenM.rx;
    for (var p = 0; p < this.poppedItems.length; p++) {
      var it = this.poppedItems[p];
      var px = m.cx + (it.targetX - screenM.cx) * ratio;
      var py = m.cy + (it.targetY - screenM.cy) * ratio;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(it.rot);
      if (it.kind === 'pod') drawDurianPodShape(ctx, it.radius * ratio, it.lava);
      else drawEggItem(ctx, it.kind, it.radius * ratio);
      ctx.restore();
    }

    // 底部手账卡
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

    var badgeW = 240;
    var badgeH = 52;
    ctx.fillStyle = out.tier === 'revenge' ? '#5b4a42' : (out.tier === 'egg' ? '#b374e8' : '#f2ba3f');
    roundRect(ctx, pw * 0.5 - badgeW * 0.5, cardY + 38, badgeW, badgeH, 26);
    ctx.fill();
    ctx.fillStyle = (out.tier === 'revenge' || out.tier === 'egg') ? '#ffffff' : '#4a2909';
    ctx.font = '700 26px -apple-system, "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(out.badge, pw * 0.5, cardY + 73);

    ctx.fillStyle = '#3f2614';
    ctx.font = '800 54px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText(out.title, pw * 0.5, cardY + 158);

    ctx.fillStyle = '#9c6831';
    ctx.font = '700 30px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText('实付 ¥' + out.price + '  →  估价 ' + out.valueText + '（' + out.verdict + '）', pw * 0.5, cardY + 212);

    ctx.fillStyle = '#6f4e34';
    ctx.font = '500 26px -apple-system, "PingFang SC", sans-serif';
    drawWrappedText(ctx, out.desc, pw * 0.5, cardY + 266, cardW - 90, 36);
    ctx.restore();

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
    Engine: Engine
  };
})();
