// 脆皮捏捏的手感模型：黏土芯，只进不弹。手指压到哪里就陷到哪里，停手即停，松手后原样保留。
var Squish = (function () {
  const { GRID, SPAN, CELLS, CRUMBS, TOTAL, UP, CAMERA, SLIT, seeded } = DurianBody;
  const STEP = 1 / 120;
  const SNAP_AT = 0.088;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const hash = i => { const s = Math.sin(i * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

  function unit(v) {
    const k = 1 / (Math.hypot(v[0], v[1], v[2]) || 1);
    return [v[0] * k, v[1] * k, v[2] * k];
  }
  function spinBy(axis, angle) {
    const s = Math.sin(angle / 2);
    return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(angle / 2)];
  }
  function times(a, b) {
    return [
      a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
      a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
      a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
      a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]
    ];
  }

  const cellX = new Float32Array(GRID * GRID);
  const cellY = new Float32Array(GRID * GRID);
  const cellZ = new Float32Array(GRID * GRID);
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      const i = y * GRID + x;
      cellX[i] = ((x + 0.5) / GRID * 2 - 1) * SPAN;
      cellY[i] = ((y + 0.5) / GRID * 2 - 1) * SPAN;
      cellZ[i] = Math.sqrt(Math.max(0, 1 - cellX[i] ** 2 - cellY[i] ** 2));
    }
  }

  function Sim(onCrack) {
    this.onCrack = onCrack || function () {};
    const n = GRID * GRID;
    this.net = new Float32Array(n);
    this.field = new Float32Array(n * 4);
    this.state = new Float32Array(TOTAL * 16);
    this.flesh = new Float32Array(4);
    const geo = DurianBody.geometry();
    this.shards = geo.centers.map((c, i) => ({ c, n0: geo.dirs[i], key: hash(i), front: c[2] > 0.32 }));
    this.owner = new Uint16Array(n);
    for (let i = 0; i < n; i++) this.owner[i] = geo.nearest(unit([cellX[i], cellY[i], cellZ[i]]));
    this.frontCount = this.shards.filter(s => s.front).length;
    this.crumbs = Array.from({ length: CRUMBS }, () => ({ life: 0 }));
    this.reset(1);
  }

  Sim.prototype.reset = function (layers) {
    this.layers=layers;
    this.clay=null;
    this.clayTick=0;
    this.knead=0;
    this.clayDirty=false;
    this.pierce=null;
    this.piercedAt=0;
    this.time = 0;
    this.lag = 0;
    for (const a of [this.net, this.field]) a.fill(0);
    this.contacts = new Map();
    this.squash = this.squashGoal = 0;
    this.fissures=[];
    for(const s of this.shards)s.peelAt=0;
    this.slit = this.slitGoal = 0;
    this.bloom = 0;
    this.golden = true;
    this.glow = 0;
    this.cracked = 0;
    this.fresh = 0;
    this.heardAt = -1;
    this.anyCracked = false;
    this.coreVisible = true;
    this.nextCrumb = 0;
    this.random = seeded(9001);
    for (const s of this.shards) {
      s.hp = layers;
      s.inner=false;
      s.stress = s.wear = 0;
      s.loose = null;
    }
    for (const c of this.crumbs) c.life = 0;
    this.refreshState(0);
  };

  Sim.prototype.fraction = function () { return this.cracked / this.frontCount; };

  // 屏幕坐标（以果心为原点、果身半径为 1、y 向上）换算到果面上的接触点。
  Sim.prototype.pick = function (sx, sy) {
    const d = unit([sx, sy, -CAMERA]);
    const o = [0, 0, CAMERA];
    const b = o[2] * d[2];
    const disc = b * b - (CAMERA * CAMERA - 1.06);
    let p;
    if (disc > 0) {
      const t = -b - Math.sqrt(disc);
      p = [d[0] * t, d[1] * t, o[2] + d[2] * t];
    } else {
      const k = 1 / (Math.hypot(sx, sy) || 1);
      p = [sx * k, sy * k, 0];
    }
    const q = unit(p);
    const r = Math.hypot(q[0], q[1]);
    if (r > 0.9) { q[0] *= 0.9 / r; q[1] *= 0.9 / r; q[2] = Math.sqrt(1 - 0.81); }
    return q;
  };

  Sim.prototype.sample = function (array, x, y) {
    const u = clamp((x / SPAN + 1) * 0.5 * GRID - 0.5, 0, GRID - 1.001);
    const v = clamp((y / SPAN + 1) * 0.5 * GRID - 0.5, 0, GRID - 1.001);
    const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
    const k = j * GRID + i;
    return (array[k] * (1 - a) + array[k + 1] * a) * (1 - b) + (array[k + GRID] * (1 - a) + array[k + GRID + 1] * a) * b;
  };

  Sim.prototype.press = function (id, p) {
    const base = Math.max(0,this.sample(this.net, p[0], p[1]));
    // 双层脆壳先裂外层，再裂内层，之后才陷下去。
    const thick = this.shards.some(s => s.hp > 1 && this.near(s, p) < .20);
    const shell = thick || this.shards.some(s => s.hp && this.near(s,p)<.205);
    if(shell){
      for(const s of this.shards)if(s.hp && this.near(s,p)<.26)s.stress=Math.max(s.stress,.27);
    }
    const r=Math.hypot(p[0],p[1]);
    // 从轮廓进入的接触保留起始法线；滑到正面也不变成向下的戳压。
    const side=!this.peel && r>.865 ? [p[0]/r,p[1]/r] : null;
    this.contacts.set(id, {
      side,px:p[0],py:p[1],still:0,moving:false,patch:null,
      p: p.slice(), goal: p.slice(), thick,
      f: base, age: 0, snapped: false, sunk: false, travel: 0, released: false,
      sinkAt: thick ? .355 : shell ? SNAP_AT : .018
    });
  };
  Sim.prototype.near = function (s, p) {
    return Math.hypot(s.n0[0] - p[0], s.n0[1] - p[1], s.n0[2] - p[2]);
  };
  Sim.prototype.move = function (id, p) {
    const c = this.contacts.get(id);
    if (c && !c.released){
      if(!this.peel && Math.hypot(p[0]-c.goal[0],p[1]-c.goal[1])>.012){
        c.moving=true;
        c.still=0;
      }
      c.goal=p.slice();
    }
  };
  Sim.prototype.release = function (id) {
    const c = this.contacts.get(id);
    if(!c)return;
    // 快划抬手时，最后一段触摸事件可能早于下一次物理步。
    if(!this.peel && c.moving && Math.hypot(c.goal[0]-c.px,c.goal[1]-c.py)>.012){
      c.finishDrag=true;
    }else c.released=true;
  };
  Sim.prototype.releaseAll = function () {
    for (const c of this.contacts.values()) c.released = true;
  };
  Sim.prototype.touching = function () { return this.contacts.size > 0; };

  Sim.prototype.open = function (s) {
    if (!s.hp || s.loose) return;
    s.inner=this.layers===2 && s.hp===1;
    s.hp = 0;
    s.stress = 1;
    this.anyCracked = true;
    this.fresh++;
    if (!s.front) return;
    this.cracked++;
    if(this.peel)this.shed(s,.26+.21*this.random());
    this.spill(s, this.random() < 0.55 ? 4 : 2, 0.8);
  };

  // 收尾时残壳就地裂开，不产生位移。
  Sim.prototype.crack = function (p, radius) {
    for (const s of this.shards) if (this.near(s, p) < radius) this.open(s);
    this.hear(1);
  };

  // 同一瞬间裂开的碎片合成一声。
  Sim.prototype.hear = function (force) {
    if (!this.fresh || this.time - this.heardAt < 0.045) return;
    this.heardAt = this.time;
    this.onCrack(this.fresh, force);
    this.fresh = 0;
  };

  Sim.prototype.spill = function (s, count, force, scale=1) {
    const at = this.place(s);
    for (let k = 0; k < count; k++) {
      const c = this.crumbs[this.nextCrumb++ % CRUMBS];
      const r = this.random;
      c.inner=!!s.inner;
      c.life = 3.4 + r() * 1.6;
      c.size = scale*(0.016 + 0.034 * Math.pow(r(), 2)) / (1 + (s.wear || 0) * 0.4);
      const out = [s.n0[0] + (r() - 0.5) * 1.2, s.n0[1] + (r() - 0.2) * 1.2, s.n0[2] * 0.8 + 0.3];
      const v = (0.7 + r() * 1.5) * force;
      c.pos = [at[0] + (r() - 0.5) * 0.12, at[1] + (r() - 0.5) * 0.12, at[2] + 0.05];
      c.vel = [out[0] * v, out[1] * v + 0.5, out[2] * v];
      c.quat = spinBy(unit([r() - 0.5, r() - 0.5, r() - 0.5]), r() * 6);
      c.axis = unit([r() - 0.5, r() - 0.5, r() - 0.5]);
      c.rate = 6 + r() * 16;
    }
  };

  Sim.prototype.shed = function (s, force) {
    const r = this.random;
    const pos = this.place(s);
    s.loose = {
      pos,
      vel: [s.n0[0] * force * (1.4 + r()), s.n0[1] * force * (1.2 + r()) + force * 1.3, s.n0[2] * force * (1.4 + r() * 1.4)],
      quat: [0, 0, 0, 1],
      axis: unit([r() - 0.5, r() - 0.5, r() - 0.5]),
      rate: (2 + r() * 9) * force,
      life: 2.2 + r()
    };
  };

  Sim.prototype.crackAll = function () {
    for (const s of this.shards) this.open(s);
    if(this.peel && this.fresh)this.onCrack(this.fresh,1);
    this.fresh = 0;
    this.cracked = this.frontCount;
  };

  Sim.prototype.burst = function () {
    for (const s of this.shards) if (!s.loose) this.shed(s, .60 + this.random() * .95);
    for (const s of this.shards) if (s.front && s.key > 0.35) this.spillLoose(s);
    this.coreVisible = false;
    this.contacts.clear();
  };
  Sim.prototype.spillLoose = function (s) {
    this.spill({ n0: s.n0, c: s.c, inner:s.inner, loose: { pos: s.loose.pos } }, 1, 2.2);
  };

  Sim.prototype.place = function (s) {
    if (s.loose) return s.loose.pos.slice();
    if(this.clay?.shaped)return this.clay.place(s.c);
    const d = this.sample(this.net, s.c[0], s.c[1]);
    return [s.c[0],s.c[1],s.c[2]-d];
  };

  // 软芯保持连续，开奖时才给当前果肉留出唯一出口。
  Sim.prototype.puncture=function(p){
    this.pierce=p.slice();
    this.piercedAt=this.time;
    this.fracture(p);
  };
  Sim.prototype.advance = function (dt) {
    this.lag = Math.min(0.1, this.lag + dt);
    const steps = Math.floor(this.lag / STEP);
    this.lag -= steps * STEP;
    for (let i = 0; i < steps; i++) this.step(STEP);
    if(this.clayDirty){
      this.clay.surface(this);
      this.clayDirty=false;
    }
    this.refreshState(dt);
  };

  // 同一区域反复受力时，裂纹沿残壳向外扩展，保留原有剥落条件。
  Sim.prototype.peelRipple = function (hit, progress) {
    let target=null, best=Infinity;
    for (const s of this.shards) {
      if (!s.front || !s.hp || s.stress>=.9) continue;
      const score=Math.abs(this.near(s,hit)-(.32+progress*1.12))+s.stress*.4;
      if(score<best){ best=score; target=s; }
    }
    if(!target)return false;
    target.stress=.9;
    this.fracture(target.n0);
    return true;
  };

  // 高度场的第二通道保存裂纹。沿不规则折线逐段推进，细支线只伤壳，不开洞。
  Sim.prototype.fracture = function(p){
    if(!this.shards.some(s=>s.hp && this.near(s,p)<.29))return;
    const seed=p[0]*41+p[1]*93+this.cracked;
    const angle=hash(seed)*6.28;
    for(let i=0;i<5;i++){
      this.fissures.push({x:p[0],y:p[1],a:angle+i*1.257+hash(seed+i)*.4,
        seed:seed+i,n:0,limit:8+Math.floor(5*hash(seed-i)),branch:false});
    }
  };
  Sim.prototype.spreadCracks = function(){
    const scale=GRID/(SPAN*2);
    for(let i=this.fissures.length-1;i>=0;i--){
      const f=this.fissures[i];
      const a=f.a+(hash(f.seed+f.n*17)-.5)*1.06;
      const dx=.061*Math.cos(a),dy=.061*Math.sin(a);
      for(let j=1;j<=4;j++){
        const x=(f.x+dx*j/4+SPAN)*scale-.5,y=(f.y+dy*j/4+SPAN)*scale-.5;
        const ix=Math.floor(x),iy=Math.floor(y);
        if(ix<0||iy<0||ix>=GRID-1||iy>=GRID-1)continue;
        for(let v=iy;v<=iy+1;v++)for(let u=ix;u<=ix+1;u++){
          const index=v*GRID+u,off=index*4+1;
          const k=Math.max(0,1-((x-u)**2+(y-v)**2)*1.25)*(f.branch ? .66 : 1);
          this.field[off]=Math.max(this.field[off],k);
          if(k>.48)this.shards[this.owner[index]].stress=Math.max(.22,this.shards[this.owner[index]].stress);
        }
      }
      f.x+=dx;f.y+=dy;f.n++;
      if(f.n===5 && !f.branch)this.fissures.push({...f,a:a+(hash(f.seed)>.5 ? .84 : -.84),n:0,branch:true,limit:4});
      if(f.n>=f.limit || f.x*f.x+f.y*f.y>1.06)this.fissures.splice(i,1);
    }
  };

  Sim.prototype.step = function (h) {
    this.time += h;
    if(this.fissures.length)this.spreadCracks();
    let effort=0;
    for (const [id, c] of this.contacts) {
      if (c.released) { this.contacts.delete(id); continue; }
      c.age += h;
      const k = c.finishDrag ? 1 : 1 - Math.exp(-h / 0.022);
      const mx = (c.goal[0] - c.p[0]) * k, my = (c.goal[1] - c.p[1]) * k, mz = (c.goal[2] - c.p[2]) * k;
      const distance=Math.hypot(mx,my);
      c.still=distance<.002 ? c.still+h : 0;
      if(!this.peel){
        // 两指同时操作只取一个时间步。短划按路程计入，反复揉同一片也能开壳。
        if(c.sunk||c.moving)effort=Math.max(effort,h,Math.min(.12,distance*.46));
        if(c.still>.12){
          c.moving=false;
          c.patch=null;
          if(c.side&&Math.hypot(c.p[0],c.p[1])<.84)c.side=null;
        }
      }
      c.p[0] += mx; c.p[1] += my; c.p[2] += mz;
      // 裂纹先沿受压点显现，抬手早于突破时只留下细纹。
      if (c.age < c.sinkAt) {
        for (const s of this.shards) if(s.hp){
          const distance=this.near(s,c.p);
          if(distance<.42) s.stress=Math.max(s.stress,Math.min(1,Math.max(0,.75+1.2*c.age/c.sinkAt-distance*3.7)));
        }
      }
      if (!c.snapped && c.age >= SNAP_AT) {
        c.snapped = true;
        if (c.thick) {
          for (const s of this.shards) if (s.hp > 1 && this.near(s,c.p) < .34) {
            s.hp=1; s.stress=.22; this.fresh++;
            if(s.key>.68)this.spill(s,2,1.12,2.2);
          }
          this.hear(1.25);
        }
      }
      if(c.age<c.sinkAt)continue;
      if (!c.sunk) { this.fracture(c.p);c.sunk = true; c.first = true; }
      // 两款共用破壳半径、双层冷却和碎裂计数，区别只在碎片去向。
      const radius=Math.min(.34,.08+1.8*(c.age-c.sinkAt));
      for(const piece of this.shards){
        if(!piece.hp || this.near(piece,c.p)>=radius*(.88+.3*piece.key))continue;
        if(piece.hp>1){
          piece.hp=1;
          piece.stress=1;
          piece.peelAt=this.time+.12;
          this.fresh++;
        }else if(!(piece.peelAt>this.time))this.open(piece);
      }
      this.hear(c.first?1:.72);
      if(!this.peel){
        c.f=clamp(this.sample(this.net,c.p[0],c.p[1])/Math.max(.36,c.p[2]),0,1);
        c.travel+=Math.hypot(mx,my,mz);
        if(c.travel>.11){
          if(this.time-(c.lastVein||0)>.14){
            this.fracture(c.p);c.lastVein=this.time;
          }
          for(const piece of this.shards){
            if(piece.loose||piece.hp||piece.wear>=5||this.near(piece,c.p)>.29)continue;
            if(this.random()<.45 && ++piece.wear===3)this.spill(piece,1,.35);
          }
          c.travel=0;
        }
      }
      c.first=false;
    }
    if(!this.peel){
      this.knead+=effort;
      if(this.contacts.size && (++this.clayTick&1)===1){
        if(!this.clay)this.clay=new Clay();
        this.clay.step(this);
        for(const c of this.contacts.values())if(c.finishDrag)c.released=true;
        this.clayDirty=true;
      }
    }
    // 抬手后也补发被碎裂声合并间隔推迟的最后一批。
    if(this.peel && this.fresh)this.hear(.72);
    // 各房挤出后保留体积损失，裂口随下一房重新张开。
    const ease = 1 - Math.exp(-h / 0.07);
    this.squash += Math.max(0, this.squashGoal - this.squash) * ease;
    this.slit += (this.slitGoal - this.slit) * ease;
    this.glow = Math.max(0, this.glow - h * 3);
  };

  function fall(b, dt, floor) {
    b.vel[1] -= 7.4 * dt;
    const drag = 1 - 0.5 * dt;
    for (let k = 0; k < 3; k++) { b.vel[k] *= drag; b.pos[k] += b.vel[k] * dt; }
    const h = b.pos[0] * UP[0] + b.pos[1] * UP[1] + b.pos[2] * UP[2];
    if (h < floor) {
      const lift = floor - h;
      const v = b.vel[1] * UP[1] + b.vel[2] * UP[2];
      for (let k = 0; k < 3; k++) {
        b.pos[k] += UP[k] * lift;
        b.vel[k] = (b.vel[k] - UP[k] * v) * 0.55 - UP[k] * v * 0.28;
      }
      b.rate *= 0.35;
    }
    if (b.rate > 0.05) b.quat = times(spinBy(b.axis, b.rate * dt), b.quat);
    b.life -= dt;
  }

  Sim.prototype.refreshState = function (dt) {
    const st = this.state;
    const row = TOTAL * 4;
    for (let i = 0; i < CELLS; i++) {
      const s = this.shards[i], o = i * 4;
      if (s.loose) {
        fall(s.loose, dt, -0.97);
        st.set(s.loose.pos, o);
        st.set(s.loose.quat, row + o);
      }
      st[o + 3] = s.loose ? 2 : s.hp ? 0 : 1;
      st.set([s.loose ? clamp(s.loose.life * 1.3, 0, 0.57) : 1, s.stress, Math.min(1, s.wear / 5), s.inner || (this.layers===2 && s.hp===1) ? -1 : s.key], row * 2 + o);
      st.set(s.c, row * 3 + o);
    }
    for (let i = 0; i < CRUMBS; i++) {
      const c = this.crumbs[i], o = (CELLS + i) * 4;
      if (c.life <= 0) { st[row * 2 + o] = 0; continue; }
      fall(c, dt, -0.985);
      st.set([c.pos[0], c.pos[1], c.pos[2], 2], o);
      st.set(c.quat, row + o);
      st.set([c.size * clamp(c.life * 2.5, 0, 1), 0, 0, c.inner ? -1 : 0], row * 2 + o);
      st.set([0, 0, 0, 0], row * 3 + o);
    }

    const g = this.golden ? this.bloom : 0;
    this.flesh.set([0.05 + 0.27 * g, 0.12 + 0.4 * g, 0.12 + 0.26 * g, 0.36 + 0.79 * g]);
    if (!g) this.flesh[0] = 0;
  };

  return Sim;
})();
