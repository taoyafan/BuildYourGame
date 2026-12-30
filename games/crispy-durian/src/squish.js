// 脆皮捏捏的手感模型：手指先顶住硬壳，突破后陷入软芯；坑保留，裂片随坑下沉并倾斜。
// 软芯只保存「当前深度」而不累加位移，外轮廓因此有上限，不会越捏越大。
var Squish = (function () {
  const { GRID, SPAN, CELLS, CRUMBS, TOTAL, UP, CAMERA, SLIT, seeded } = DurianBody;
  const STEP = 1 / 120;
  const SNAP_AT = 0.022;
  const REACH = 0.86;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const hash = i => { const s = Math.sin(i * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

  function unit(v) {
    const k = 1 / (Math.hypot(v[0], v[1], v[2]) || 1);
    return [v[0] * k, v[1] * k, v[2] * k];
  }
  function cross(a, b) {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  }
  function arc(a, b) {
    const c = cross(a, b);
    const w = 1 + a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const k = 1 / (Math.hypot(c[0], c[1], c[2], w) || 1);
    return [c[0] * k, c[1] * k, c[2] * k, w * k];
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

  // 手指横截面：坑底较平，坑壁较陡。
  const kernel = new Float32Array(256);
  const ring = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    const r = i / 255 * REACH;
    kernel[i] = 1 / (1 + Math.pow(r / 0.335, 4.2)) * (1 - smooth(0.55, REACH, r));
    ring[i] = Math.exp(-Math.pow((r - 0.6) / 0.13, 2)) * (1 - smooth(0.72, REACH, r));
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
    this.depth = new Float32Array(n);
    this.plastic = new Float32Array(n);
    this.bulge = new Float32Array(n);
    this.net = new Float32Array(n);
    this.dragX = new Float32Array(n);
    this.dragY = new Float32Array(n);
    this.field = new Float32Array(n * 4);
    this.state = new Float32Array(TOTAL * 16);
    this.spin = new Float32Array(9);
    this.flesh = new Float32Array(4);
    this.axis = [1, 0];
    const geo = DurianBody.geometry();
    this.shards = geo.centers.map((c, i) => {
      const n0 = geo.dirs[i];
      const t = unit(cross(Math.abs(n0[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], n0));
      return { c, n0, t, s: cross(n0, t), key: hash(i), front: c[2] > 0.32 };
    });
    this.frontCount = this.shards.filter(s => s.front).length;
    this.crumbs = Array.from({ length: CRUMBS }, () => ({ life: 0 }));
    this.reset(1);
  }

  Sim.prototype.reset = function (layers) {
    this.time = 0;
    this.lag = 0;
    for (const a of [this.depth, this.plastic, this.bulge, this.net, this.dragX, this.dragY, this.field]) a.fill(0);
    this.contacts = new Map();
    this.echoes = [];
    this.squash = this.squashV = 0;
    this.pinch = this.pinchV = this.pinchGoal = 0;
    this.slit = this.slitV = this.slitGoal = 0;
    this.leanX = this.leanY = this.leanVX = this.leanVY = 0;
    this.squeeze = 0;
    this.bloom = 0;
    this.golden = true;
    this.glow = 0;
    this.cracked = 0;
    this.anyCracked = false;
    this.coreVisible = true;
    this.burstAt = 0;
    this.nextCrumb = 0;
    this.random = seeded(9001);
    for (const s of this.shards) {
      s.hp = layers;
      s.open = s.openV = s.stress = s.pop = 0;
      s.loose = null;
      s.size = 1;
    }
    for (const c of this.crumbs) c.life = 0;
    this.refreshField();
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
    const m = this.spin;
    const q = unit([
      m[0] * p[0] + m[1] * p[1] + m[2] * p[2],
      m[3] * p[0] + m[4] * p[1] + m[5] * p[2],
      m[6] * p[0] + m[7] * p[1] + m[8] * p[2]
    ]);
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
    const base = this.sample(this.depth, p[0], p[1]);
    this.contacts.set(id, {
      p: p.slice(), goal: p.slice(), base,
      f: base, age: 0, snapped: false, give: 0, travel: 0, stage: 0, released: false,
      cap: Math.min(0.5, Math.max(0.37, base + 0.09))
    });
  };
  Sim.prototype.move = function (id, p) {
    const c = this.contacts.get(id);
    if (c && !c.released) c.goal = p.slice();
  };
  Sim.prototype.release = function (id) {
    const c = this.contacts.get(id);
    if (c) c.released = true;
  };
  Sim.prototype.releaseAll = function () {
    for (const c of this.contacts.values()) c.released = true;
  };
  Sim.prototype.touching = function () { return this.contacts.size > 0; };

  // 在接触点附近破壳。硬壳只碎手指周围，外圈先出现发白的受力纹。
  Sim.prototype.crack = function (p, radius, force) {
    let fresh = 0, eased = 0;
    for (const s of this.shards) {
      if (s.loose) continue;
      const d = Math.hypot(s.n0[0] - p[0], s.n0[1] - p[1], s.n0[2] - p[2]);
      const reach = radius * (0.84 + 0.34 * s.key);
      if (d < reach) {
        if (s.hp > 0) {
          s.hp--;
          s.stress = 1;
          s.pop = 1;
          if (s.hp === 0) {
            fresh++;
            if (s.front) this.cracked++;
            s.openV += 9 * force;
            this.anyCracked = true;
            if (s.front) this.spill(s, 1 + Math.floor(this.random() * 2.4), 1);
          } else {
            eased++;
            this.spill(s, 1, 0.7);
          }
        } else if (this.random() < 0.3) {
          s.stress = 1;
          s.pop = Math.max(s.pop, 0.35);
          this.spill(s, 1, 0.6);
          // 反复揉同一处时，坑沿的小碎片偶尔松脱，其余仍嵌在软芯里。
          if (s.key > 0.8 && this.random() < 0.28 && this.sample(this.depth, s.c[0], s.c[1]) < 0.22) this.shed(s, 0.55);
        }
      } else if (d < reach * 1.75) {
        s.stress = Math.max(s.stress, 0.72 * (1 - (d / reach - 1) / 0.75));
      }
    }
    return fresh + eased * 0.6;
  };

  Sim.prototype.spill = function (s, count, force) {
    const at = this.place(s);
    for (let k = 0; k < count; k++) {
      const c = this.crumbs[this.nextCrumb++ % CRUMBS];
      const r = this.random;
      c.life = 3.4 + r() * 1.6;
      c.size = 0.016 + 0.034 * Math.pow(r(), 2);
      const out = [s.n0[0] + (r() - 0.5) * 1.2, s.n0[1] + (r() - 0.2) * 1.2, s.n0[2] * 0.8 + 0.3];
      const v = (0.7 + r() * 1.5) * force;
      c.pos = [at[0] + (r() - 0.5) * 0.12, at[1] + (r() - 0.5) * 0.12, at[2] + 0.06];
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
      quat: this.quat(s),
      axis: unit([r() - 0.5, r() - 0.5, r() - 0.5]),
      rate: (2 + r() * 9) * force,
      life: 2.2 + r()
    };
  };

  Sim.prototype.crackAll = function () {
    for (const s of this.shards) {
      if (s.loose) continue;
      if (s.hp > 0) {
        s.hp = 0;
        s.stress = 1;
        s.pop = 1;
        s.openV += 6;
        if (s.front) this.spill(s, 1, 0.8);
      }
    }
    this.cracked = this.frontCount;
    this.anyCracked = true;
  };

  Sim.prototype.burst = function () {
    for (const s of this.shards) if (!s.loose) this.shed(s, 1.7 + this.random() * 1.5);
    for (const s of this.shards) if (s.front && s.key > 0.35) this.spillLoose(s);
    this.coreVisible = false;
    this.contacts.clear();
  };
  Sim.prototype.spillLoose = function (s) {
    this.spill({ n0: s.n0, c: s.c, loose: { pos: s.loose.pos } }, 1, 2.2);
  };

  // 果房挤出时，果身先鼓一下再塌回去，并甩落几片碎壳。
  Sim.prototype.kick = function () {
    this.squashV -= 2.6;
    this.slitV += 1.6;
    let left = 7;
    for (const s of this.shards) {
      if (left && !s.loose && s.front && Math.abs(s.c[0]) < 0.5 && this.random() < 0.34) {
        this.shed(s, 1.05);
        left--;
      }
    }
  };

  Sim.prototype.bend = function (x, y, z) {
    const front = smooth(-0.4, 0.2, z);
    const d = this.sample(this.net, x, y) * front;
    const n = unit([x * 0.85, y * 0.85, z + 0.22]);
    const gx = this.sampleShift(x, y);
    return [x - n[0] * d + gx[0] * front, y - n[1] * d + gx[1] * front, z - n[2] * d];
  };
  Sim.prototype.sampleShift = function (x, y) {
    const u = Math.round(clamp((x / SPAN + 1) * 0.5 * GRID - 0.5, 0, GRID - 1));
    const v = Math.round(clamp((y / SPAN + 1) * 0.5 * GRID - 0.5, 0, GRID - 1));
    const k = (v * GRID + u) * 4;
    return [this.field[k + 2], this.field[k + 3]];
  };

  Sim.prototype.place = function (s) {
    if (s.loose) return s.loose.pos.slice();
    const q = this.bend(s.c[0], s.c[1], s.c[2]);
    const o = clamp(s.open, 0, 1.25);
    const lift = 0.012 * o + 0.05 * s.pop * s.pop;
    const p = [0, 1, 2].map(k => s.c[k] + (q[k] - s.c[k]) * o + s.n0[k] * lift);
    if (this.slit > 0.001) {
      const a = p[0] * SLIT[0] + p[1] * SLIT[1];
      const w = Math.max(0, 1 - s.c[1] * s.c[1] / 0.42) * smooth(0.1, 0.5, s.c[2]) * this.slit;
      const side = s.c[0] * SLIT[0] + s.c[1] * SLIT[1] < 0 ? -1 : 1;
      const push = side * w * (Math.exp(-Math.abs(a) * 1.9) + 0.42 * Math.exp(-Math.abs(a) * 7));
      p[0] += SLIT[0] * push;
      p[1] += SLIT[1] * push;
      p[2] += w * 0.35 * Math.exp(-Math.abs(a) * 1.9);
    }
    return p;
  };

  Sim.prototype.quat = function (s) {
    const o = clamp(s.open, 0, 1.2);
    if (o < 0.002) return [0, 0, 0, 1];
    const h = 0.1, c = s.c, t = s.t, b = s.s;
    const at = (d, k) => this.bend(c[0] + d[0] * h * k, c[1] + d[1] * h * k, c[2] + d[2] * h * k);
    const p0 = at(t, 1), p1 = at(t, -1), p2 = at(b, 1), p3 = at(b, -1);
    const n = unit(cross([p0[0] - p1[0], p0[1] - p1[1], p0[2] - p1[2]], [p2[0] - p3[0], p2[1] - p3[1], p2[2] - p3[2]]));
    const mix = unit([0, 1, 2].map(k => s.n0[k] + (n[k] - s.n0[k]) * o));
    const sunk = clamp(this.sample(this.net, c[0], c[1]) * 4, 0, 1);
    const angle = (hash(s.key * 913) - 0.5) * (0.12 + 0.42 * sunk) * o + 0.12 * s.pop * (s.key - 0.5);
    const a = hash(s.key * 377) * 6.283;
    const axis = [0, 1, 2].map(k => t[k] * Math.cos(a) + b[k] * Math.sin(a));
    return times(arc(s.n0, mix), spinBy(axis, angle));
  };

  Sim.prototype.advance = function (dt) {
    this.lag = Math.min(0.1, this.lag + dt);
    const steps = Math.floor(this.lag / STEP);
    this.lag -= steps * STEP;
    for (let i = 0; i < steps; i++) this.step(STEP);
    if (steps) {
      this.relax(steps * STEP);
      this.refreshField();
    }
    this.refreshState(dt);
  };

  Sim.prototype.step = function (h) {
    this.time += h;
    let leanX = 0, leanY = 0, load = 0;
    for (const [id, c] of this.contacts) {
      c.age += h;
      const k = 1 - Math.exp(-h / 0.028);
      const mx = (c.goal[0] - c.p[0]) * k, my = (c.goal[1] - c.p[1]) * k, mz = (c.goal[2] - c.p[2]) * k;
      c.p[0] += mx; c.p[1] += my; c.p[2] += mz;
      const moved = Math.hypot(mx, my, mz);
      c.speed = (c.speed || 0) * 0.85 + moved / h * 0.15;
      if (!c.snapped) {
        // 顶住的两三帧：壳只微微下沉。
        c.f = c.base + 0.028 * Math.min(1, c.age / SNAP_AT);
        if (c.age >= SNAP_AT) {
          c.snapped = true;
          c.quick = Math.min(0.5, c.base + (c.base > 0.2 ? 0.055 : 0.19));
          this.report(c, this.crack(c.p, 0.31, 1), 1);
        }
      } else {
        const soft = c.cap * (c.speed > 0.6 ? 0.82 : 1);
        if (c.f < c.quick) c.f += (c.quick + 0.01 - c.f) * (1 - Math.exp(-h / 0.02));
        else if (!c.released) c.f += (soft - c.f) * (1 - Math.exp(-h / 0.3));
        const deep = (c.f - c.base) / Math.max(0.05, c.cap - c.base);
        const marks = [0.62, 0.8, 0.92];
        if (c.stage < 3 && deep > marks[c.stage]) {
          c.stage++;
          this.report(c, this.crack(c.p, 0.31 + c.stage * 0.085, 0.75), 0.62);
        }
        c.travel += moved;
        if (c.travel > 0.12) {
          c.travel = 0;
          this.report(c, this.crack(c.p, 0.36, 0.85), 0.7);
        }
      }
      c.give += ((c.released ? 0 : 0.03) - c.give) * (1 - Math.exp(-h / 0.06));
      if (moved > 0.0004) this.tow(c, mx, my);
      leanX += c.p[0] * c.f;
      leanY += c.p[1] * c.f;
      load += c.f;
      if (c.released && c.snapped && c.age > 0.12) {
        this.echoes.push({ p: c.p.slice(), a: c.give + 0.014, v: 0 });
        if (this.echoes.length > 5) this.echoes.shift();
        this.contacts.delete(id);
      }
    }
    for (const e of this.echoes) {
      e.v += (-900 * e.a - 26 * e.v) * h;
      e.a += e.v * h;
    }
    const spring = (key, vel, goal, stiff, damp) => {
      this[vel] += (stiff * (goal - this[key]) - damp * this[vel]) * h;
      this[key] += this[vel] * h;
    };
    spring('squash', 'squashV', load * 0.12 + this.squeeze * 0.15 + 0.05 * this.fraction(), 210, 15);
    spring('pinch', 'pinchV', this.pinchGoal, 260, 20);
    spring('slit', 'slitV', this.slitGoal, 190, 17);
    this.slit = Math.max(0, this.slit);
    spring('leanX', 'leanVX', leanX * 0.36, 170, 11);
    spring('leanY', 'leanVY', leanY * 0.3, 170, 11);
    this.glow = Math.max(0, this.glow - h * 3);
  };

  Sim.prototype.report = function (c, amount, force) {
    this.onCrack(amount, force, c);
  };

  // 拖动时软芯被手指带走一点，沟壁留下方向感。
  Sim.prototype.tow = function (c, mx, my) {
    for (let i = 0; i < this.dragX.length; i++) {
      const dx = cellX[i] - c.p[0], dy = cellY[i] - c.p[1], dz = cellZ[i] - c.p[2];
      const r = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (r >= REACH) continue;
      const w = kernel[(r / REACH * 255) | 0] * 0.3;
      this.dragX[i] = clamp(this.dragX[i] + mx * w, -0.09, 0.09);
      this.dragY[i] = clamp(this.dragY[i] + my * w, -0.09, 0.09);
    }
  };

  Sim.prototype.relax = function (dt) {
    const list = Array.from(this.contacts.values());
    const back = 1 - Math.exp(-dt / 0.45);
    const n = this.depth.length;
    for (let i = 0; i < n; i++) {
      let d = this.depth[i];
      if (d > this.plastic[i]) d += (this.plastic[i] - d) * back;
      let b = this.bulge[i];
      for (const c of list) {
        const dx = cellX[i] - c.p[0], dy = cellY[i] - c.p[1], dz = cellZ[i] - c.p[2];
        const r = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (r >= REACH) continue;
        const k = (r / REACH * 255) | 0;
        // 挤肉阶段果肉从正中往外顶，中缝附近的坑变浅。
        const yieldTo = this.slitGoal > 0 ? 1 - 0.6 * Math.exp(-Math.pow((cellX[i]) / 0.3, 2)) : 1;
        const p = c.f * kernel[k] * yieldTo;
        if (p > d) d = p;
        if (p * 0.9 > this.plastic[i]) this.plastic[i] = p * 0.9;
        b = Math.max(b * (1 - kernel[k] * 0.3), c.f * 0.155 * ring[k]);
      }
      this.depth[i] = d;
      this.bulge[i] = b;
      this.dragX[i] *= 1 - 0.5 * dt;
      this.dragY[i] *= 1 - 0.5 * dt;
    }
  };

  Sim.prototype.refreshField = function () {
    const n = GRID * GRID;
    const waves = this.echoes.filter(e => Math.abs(e.a) > 0.0006 || Math.abs(e.v) > 0.01);
    this.echoes = waves;
    for (const c of this.contacts.values()) if (c.give > 0.001) waves.push({ p: c.p, a: c.give, held: true });
    for (let i = 0; i < n; i++) {
      const d = this.depth[i];
      let v = d - this.bulge[i] * (1 - Math.min(1, d / 0.12));
      for (const e of waves) {
        const dx = cellX[i] - e.p[0], dy = cellY[i] - e.p[1], dz = cellZ[i] - e.p[2];
        const r = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (r < REACH) v += e.a * kernel[(r / REACH * 255) | 0];
      }
      this.net[i] = v;
    }
    this.echoes = waves.filter(e => !e.held);
    const cell = 2 * SPAN / GRID;
    for (let y = 0; y < GRID; y++) {
      for (let x = 0; x < GRID; x++) {
        const i = y * GRID + x, o = i * 4;
        const gx = (this.net[x < GRID - 1 ? i + 1 : i] - this.net[x ? i - 1 : i]) / (2 * cell);
        const gy = (this.net[y < GRID - 1 ? i + GRID : i] - this.net[y ? i - GRID : i]) / (2 * cell);
        this.field[o] = this.net[i];
        this.field[o + 1] = 0;
        // 材料朝坑心收拢，而不是被推开。
        this.field[o + 2] = gx * 0.055 + this.dragX[i];
        this.field[o + 3] = gy * 0.055 + this.dragY[i];
      }
    }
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
    const h = Math.min(dt, 0.04);
    for (let i = 0; i < CELLS; i++) {
      const s = this.shards[i];
      let p, q, size = 1, mode;
      if (s.loose) {
        fall(s.loose, dt, -0.97);
        p = s.loose.pos;
        q = s.loose.quat;
        size = clamp(s.loose.life * 3, 0, 0.93);
        mode = 2;
      } else {
        const goal = s.hp > 0 ? 0 : 1;
        for (let k = 0; k < 2; k++) {
          s.openV += (620 * (goal - s.open) - 30 * s.openV) * h * 0.5;
          s.open += s.openV * h * 0.5;
        }
        p = this.place(s);
        q = this.quat(s);
        const o = clamp(s.open, 0, 1);
        size = 1 - (0.05 + 0.03 * s.key + 0.09 * (s.flat || 0)) * o;
        mode = o;
      }
      s.pop = Math.max(0, s.pop - dt * 7);
      st.set([p[0], p[1], p[2], mode], i * 4);
      st.set(q, row + i * 4);
      st.set([size, s.stress, s.pop, s.key], row * 2 + i * 4);
      st.set([s.c[0], s.c[1], s.c[2], s.loose ? s.flat : (s.flat = 0.78 * smooth(0.05, 0.28, this.sample(this.net, s.c[0], s.c[1])) * clamp(s.open, 0, 1))], row * 3 + i * 4);
    }
    for (let i = 0; i < CRUMBS; i++) {
      const c = this.crumbs[i], o = (CELLS + i) * 4;
      if (c.life <= 0) { st[row * 2 + o] = 0; continue; }
      fall(c, dt, -0.985);
      st.set([c.pos[0], c.pos[1], c.pos[2], 2], o);
      st.set(c.quat, row + o);
      st.set([c.size * clamp(c.life * 2.5, 0, 1), 0, 0, 0], row * 2 + o);
      st.set([0, 0, 0, 0], row * 3 + o);
    }

    const ay = this.leanX + Math.sin(this.time * 1.3) * 0.006, ax = -this.leanY;
    const cy = Math.cos(ay), sy = Math.sin(ay), cx = Math.cos(ax), sx = Math.sin(ax);
    this.spin.set([cy, 0, -sy, sy * sx, cx, cy * sx, sy * cx, -sx, cy * cx]);
    const g = this.golden ? this.bloom : 0;
    this.flesh.set([0.10 + 0.17 * g, 0.24 + 0.24 * g, 0.16 + 0.16 * g, 0.66 + 0.34 * g]);
    if (!g) this.flesh[0] = 0;
  };

  return Sim;
})();
