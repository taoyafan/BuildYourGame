// 榴莲本体的三维几何与 WebGL2 渲染。
// 坐标约定：果心为原点，果身半径约 1，+z 朝向镜头。硬壳预先切成带厚度的小碎片，软芯是连续曲面。
// 蜡片和软芯按原始位置采样同一个三维位移场。
var DurianBody = (function () {
  const TILT = 0.26;
  const UP = [0, Math.cos(TILT), Math.sin(TILT)];
  const CELLS = 176;
  const PIECES = 640;
  const CRUMBS = 120;
  const TOTAL = CELLS + CRUMBS;
  const GRID = 80;
  const SPAN = 1.25;
  const CAMERA = 5.6;
  const SLIT = [Math.cos(0.12), Math.sin(0.12), 0];
  const WALL = 0.05;

  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const norm = a => mul(a, 1 / (Math.hypot(a[0], a[1], a[2]) || 1));

  function seeded(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function scatterOnSphere(count, jitter, rng) {
    const points = [];
    for (let i = 0; i < count; i++) {
      const y = 1 - (2 * i + 1) / count;
      const r = Math.sqrt(1 - y * y);
      const a = i * 2.399963;
      points.push(norm([
        Math.cos(a) * r + (rng() - 0.5) * jitter,
        y + (rng() - 0.5) * jitter,
        Math.sin(a) * r + (rng() - 0.5) * jitter
      ]));
    }
    return points;
  }

  function nearestLists(points, k) {
    return points.map((p, i) => points
      .map((q, j) => [dot(p, q), j])
      .filter(e => e[1] !== i)
      .sort((a, b) => b[0] - a[0])
      .slice(0, k)
      .map(e => e[1]));
  }

  function nearest(points, u) {
    let best = -2, index = 0;
    for (let i = 0; i < points.length; i++) {
      const d = points[i][0] * u[0] + points[i][1] * u[1] + points[i][2] * u[2];
      if (d > best) { best = d; index = i; }
    }
    return index;
  }

  function buildGeometry() {
    const rng = seeded(20270);
    const spikes = scatterOnSphere(136, 0.085, rng);
    const spikeNear = nearestLists(spikes, 8);
    const spikeSize = spikes.map(() => 0.84 + rng() * 0.32);
    const groups = scatterOnSphere(CELLS, 0.17, rng);
    const cells = scatterOnSphere(PIECES, 0.085, rng);
    const groupOf = cells.map(c => nearest(groups, c));
    const cellNear = nearestLists(cells, 12);
    const cellPlanes = cells.map((c, i) => cellNear[i].map(j => ({ n: norm(sub(c, cells[j])), split: groupOf[i] !== groupOf[j] })));

    function closer(u, i) {
      let best = i, top = dot(spikes[i], u);
      for (const j of spikeNear[i]) { const d = dot(spikes[j], u); if (d > top) { top = d; best = j; } }
      return best;
    }
    // 刺的横截面是相邻刺共同挤出的多边形，刺尖磨圆，凹坑里仍看得清形状。
    function spike(u, hint) {
      const i = hint === undefined ? nearest(spikes, u) : closer(u, hint);
      const s = spikes[i];
      let sum = 0;
      for (const j of spikeNear[i]) {
        const q0 = spikes[j];
        const ex = q0[0] - s[0], ey = q0[1] - s[1], ez = q0[2] - s[2];
        const g = ((u[0] - s[0]) * ex + (u[1] - s[1]) * ey + (u[2] - s[2]) * ez) / ((ex * ex + ey * ey + ez * ez) * 0.5);
        if (g > 0) { const q = g * g * g; sum += q * q * g; }
      }
      const t = Math.min(1, Math.pow(sum, 1 / 7));
      let cone = Math.max(0, 1 - Math.sqrt(t * t * 0.96 + 0.018)) / 0.866;
      // 刺根做圆角，避免高光在折线上碎成锯齿。
      cone = Math.sqrt(cone * cone + 0.006) - 0.077 * (1 - cone);
      const crown = 1 - 0.75 * Math.max(0, Math.min(1, (dot(u, UP) - 0.9) / 0.08));
      return cone * spikeSize[i] * crown;
    }
    const shellRadius = h => 0.995 + 0.18 * Math.pow(Math.max(0, h), 1.1);
    const coreRadius = h => 0.94 + 0.075 * h;

    const cache = new Map();
    function sample(u) {
      const key = (Math.round((u[0] + 1) * 4e3) * 8001 + Math.round((u[1] + 1) * 4e3)) * 8001 + Math.round((u[2] + 1) * 4e3);
      let hit = cache.get(key);
      if (hit) return hit;
      const t = norm(cross(Math.abs(u[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], u));
      const b = cross(u, t);
      const e = 0.011;
      const near = nearest(spikes, u);
      const h = spike(u, near);
      const hs = [[t, 1], [t, -1], [b, 1], [b, -1]].map(([d, s]) => {
        const v = norm([u[0] + d[0] * e * s, u[1] + d[1] * e * s, u[2] + d[2] * e * s]);
        return [v, spike(v, near)];
      });
      const normal = radius => {
        const p = hs.map(([v, k]) => mul(v, radius(k)));
        return norm(cross(sub(p[0], p[1]), sub(p[2], p[3])));
      };
      hit = { h, shell: normal(shellRadius), core: normal(coreRadius) };
      cache.set(key, hit);
      return hit;
    }

    const shell = { v: [], i: [], map: new Map() };
    const core = { v: [], i: [], map: new Map() };
    const edgeUse = new Map();

    function push(mesh, u, cell, isCore, side) {
      const key = ((((isCore ? 0 : cell) * 3 + side + 1) * 4001 + Math.round((u[0] + 1) * 2e3)) * 4001 + Math.round((u[1] + 1) * 2e3)) * 4001 + Math.round((u[2] + 1) * 2e3);
      let index = mesh.map.get(key);
      if (index !== undefined) return index;
      const s = sample(u);
      const p = mul(u, isCore ? coreRadius(s.h) : shellRadius(s.h));
      const n = isCore ? s.core : s.shell;
      let edge = 1, fine = 1;
      for (const d of cellPlanes[cell]) {
        const k = Math.max(0, dot(u, d.n));
        if (k < fine) fine = k;
        if (d.split && k < edge) edge = k;
      }
      const c = cells[cell];
      index = mesh.v.length / 14;
      mesh.v.push(p[0], p[1], p[2], n[0], n[1], n[2], groupOf[cell], isCore ? fine : edge, s.h, side, c[0] * 0.97, c[1] * 0.97, c[2] * 0.97, fine);
      mesh.map.set(key, index);
      return index;
    }

    // 用大圆平面切割多边形，保留 dot(p, plane) >= 0 的一侧。
    function clip(poly, plane) {
      const out = [];
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i], b = poly[(i + 1) % poly.length];
        const da = dot(a, plane), db = dot(b, plane);
        if (da >= 0) out.push(a);
        if ((da > 0 && db < 0) || (da < 0 && db > 0)) {
          const k = da / (da - db);
          out.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]);
        }
      }
      return out;
    }

    function emit(mesh, poly, cell, isCore, side) {
      const ids = [];
      for (const p of poly) {
        const id = push(mesh, norm(p), cell, isCore, side);
        if (id !== ids[ids.length - 1] && id !== ids[0]) ids.push(id);
      }
      for (let i = 1; i + 1 < ids.length; i++) mesh.i.push(ids[0], ids[i], ids[i + 1]);
      if (isCore || ids.length < 3) return;
      for (let i = 0; i < ids.length; i++) {
        const a = ids[i], b = ids[(i + 1) % ids.length];
        if (!edgeUse.delete(b * 1e6 + a)) edgeUse.set(a * 1e6 + b, [a, b]);
      }
    }

    function triangle(a, b, c) {
      if (Math.max(a[2], b[2], c[2]) < -0.5) return;
      const mid = norm([a[0] + b[0] + c[0], a[1] + b[1] + c[1], a[2] + b[2] + c[2]]);
      const near = nearest(cells, mid);
      const limit = Math.cos(Math.acos(Math.min(1, dot(cells[near], mid))) + 0.055);
      const candidates = [near];
      for (const j of cellNear[near]) if (dot(cells[j], mid) > limit) candidates.push(j);
      const corners = [a, b, c];
      for (const i of candidates) {
        let poly = corners;
        for (const j of candidates) {
          if (j !== i && poly.length > 2) poly = clip(poly, sub(cells[i], cells[j]));
        }
        if (poly.length < 3) continue;
        emit(shell, poly, i, false, 0);
      }
      const right = clip(corners, SLIT);
      const left = clip(corners, mul(SLIT, -1));
      if (right.length > 2) emit(core, right, near, true, 1);
      if (left.length > 2) emit(core, left, near, true, -1);
    }

    const g = (1 + Math.sqrt(5)) / 2;
    const iv = [[-1, g, 0], [1, g, 0], [-1, -g, 0], [1, -g, 0], [0, -1, g], [0, 1, g], [0, -1, -g], [0, 1, -g], [g, 0, -1], [g, 0, 1], [-g, 0, -1], [-g, 0, 1]].map(norm);
    const faces = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    const freq = 32;
    for (const f of faces) {
      const [A, B, C] = f.map(k => iv[k]);
      const at = (i, j) => {
        const k = freq - i - j;
        return norm([
          (A[0] * k + B[0] * i + C[0] * j) / freq,
          (A[1] * k + B[1] * i + C[1] * j) / freq,
          (A[2] * k + B[2] * i + C[2] * j) / freq
        ]);
      };
      for (let i = 0; i < freq; i++) {
        for (let j = 0; j < freq - i; j++) {
          triangle(at(i, j), at(i + 1, j), at(i, j + 1));
          if (i + j < freq - 1) triangle(at(i + 1, j), at(i + 1, j + 1), at(i, j + 1));
        }
      }
    }

    // 碎片边界补上断面，裂开时露出有厚度的发白蜡边。
    for (const [a, b] of edgeUse.values()) {
      const pa = shell.v.slice(a * 14, a * 14 + 14), pb = shell.v.slice(b * 14, b * 14 + 14);
      if (Math.min(pa[2], pb[2]) < -0.45) continue;
      const c = norm([pa[10], pa[11], pa[12]]);
      const mid = mul([pa[0] + pb[0], pa[1] + pb[1], pa[2] + pb[2]], 0.5);
      let n = norm(cross(sub(pb, pa), mid));
      if (dot(n, sub(mid, mul(c, Math.hypot(mid[0], mid[1], mid[2])))) < 0) n = mul(n, -1);
      const base = shell.v.length / 14;
      for (const q of [pa, pb]) {
        const len = Math.hypot(q[0], q[1], q[2]);
        for (const k of [1, (len - WALL) / len]) {
          shell.v.push(q[0] * k, q[1] * k, q[2] * k, n[0], n[1], n[2], q[6], q[7], q[8], k === 1 ? 1 : 2, q[10], q[11], q[12], 0);
        }
      }
      shell.i.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
    }

    // 碎渣：不规则薄片，坐标以自身为中心。
    for (let k = 0; k < CRUMBS; k++) {
      const sides = 3 + Math.floor(rng() * 3);
      const ring = [];
      for (let s = 0; s < sides; s++) {
        const a = (s + rng() * 0.6) / sides * Math.PI * 2;
        const r = 0.6 + rng() * 0.5;
        ring.push([Math.cos(a) * r, Math.sin(a) * r]);
      }
      const face = (z, flip) => {
        const base = shell.v.length / 14;
        ring.forEach(p => shell.v.push(p[0], p[1], z, 0, 0, flip ? -1 : 1, CELLS + k, 0.05, 0.5, 0, 0, 0, 0, 1));
        for (let s = 1; s + 1 < sides; s++) shell.i.push(base, base + s, base + s + 1);
      };
      face(0.2, false);
      face(-0.2, true);
      for (let s = 0; s < sides; s++) {
        const p = ring[s], q = ring[(s + 1) % sides];
        const n = norm([q[1] - p[1], p[0] - q[0], 0]);
        const base = shell.v.length / 14;
        for (const e of [p, q]) for (const z of [0.2, -0.2]) shell.v.push(e[0], e[1], z, n[0], n[1], 0, CELLS + k, 0, 0.5, z > 0 ? 1 : 2, 0, 0, 0, 1);
        shell.i.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
      }
    }

    const ball = { v: [], i: [] };
    const cols = 40, rows = 28;
    for (let r = 0; r <= rows; r++) {
      for (let c = 0; c <= cols; c++) {
        const a = r / rows * Math.PI, b = c / cols * Math.PI * 2;
        const p = [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)];
        ball.v.push(p[0], p[1], p[2], p[0], p[1], p[2], 0, 1, 0.4, 0, 0, 0, 0, 1);
      }
    }
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const a = r * (cols + 1) + c, b = a + cols + 1;
        ball.i.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }

    const pack = m => ({ v: new Float32Array(m.v), i: new Uint32Array(m.i) });
    return {
      shell: pack(shell),
      core: pack(core),
      ball: pack(ball),
      centers: groups.map(c => mul(c, shellRadius(0.42))),
      dirs: groups,
      nearest: u => nearest(groups, u)
    };
  }

  // R：细裂纹到边界的距离；G：气泡与霜斑。
  function detailTexture() {
    const size = 256, n = 13;
    const rng = seeded(77);
    const pts = [];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) pts.push([(x + rng()) / n, (y + rng()) / n, rng()]);
    const data = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = x / size, v = y / size;
        const cx = Math.floor(u * n), cy = Math.floor(v * n);
        let a = 9, b = 9, tone = 0;
        for (let j = -1; j <= 1; j++) {
          for (let i = -1; i <= 1; i++) {
            const gx = (cx + i + n) % n, gy = (cy + j + n) % n;
            const p = pts[gy * n + gx];
            const d = Math.hypot(p[0] + (cx + i - gx) / n - u, p[1] + (cy + j - gy) / n - v) * n;
            if (d < a) { b = a; a = d; tone = p[2]; } else if (d < b) b = d;
          }
        }
        const o = (y * size + x) * 4;
        data[o] = Math.min(255, (b - a) * 420);
        data[o + 1] = 255 * Math.max(0, 1 - a / (0.08 + tone * 0.16));
        data[o + 2] = tone * 255;
        data[o + 3] = 255;
      }
    }
    return { size, data };
  }

  const COMMON = `
precision highp float;
precision highp int;
precision highp sampler2D;
uniform vec2 uView;
uniform vec3 uPlace;
uniform float uFlat;
uniform float uWide;
uniform vec2 uClue;
uniform float uSlit;
uniform vec3 uPierce;
uniform sampler2D uField;
uniform sampler2D uLattice;
uniform bool uShaped;
const vec3 UP = vec3(0.0, ${UP[1].toFixed(6)}, ${UP[2].toFixed(6)});
vec3 body(vec3 p) {
  float h = dot(p, UP);
  vec3 side = p - UP * h;
  float low = clamp(-h, 0.0, 1.2);
  side *= 1.0 + uFlat * (0.055 + 0.06 * low * low);
  h = -1.0 + (h + 1.0) * (1.0 - uFlat);
  h = mix(h, -0.975 + 0.06 * (h + 0.975), smoothstep(-0.86, -1.04, h));
  p = side + UP * h;
  if(uClue.x>0.0) p.xy *= 1.0+uClue.x*.068*cos(5.0*atan(p.y,p.x+.0001));
  p.x *= uWide;
  return p;
}
vec4 dent(vec2 p) { return texture(uField, p / ${(SPAN * 2).toFixed(3)} + 0.5); }
// 五层位移依次存入纹理。用接触面法向定位前后层，避免背面复制正面凹坑。
vec3 displacement(vec3 p){
  if(!uShaped){
    vec4 f=dent(p.xy)*smoothstep(-.4,.2,p.z);
    return vec3(f.zw,-f.x);
  }
  vec3 q=p/max(.001,length(p));
  float h=sqrt(max(.12,1.-dot(q.xy,q.xy)));
  float layer=clamp((q.z/h+.8)/.45,0.,4.);
  float a=floor(layer);
  vec2 dim=vec2(textureSize(uLattice,0));
  vec2 uv=(q.xy*10.+vec2(dim.x*.5,dim.x*(a+.5)))/dim;
  vec3 lo=texture(uLattice,uv).xyz;
  vec3 hi=texture(uLattice,uv+vec2(0.,min(1.,4.-a)*.2)).xyz;
  return mix(lo,hi,fract(layer));
}
vec3 squish(vec3 p, float side) {
  vec3 delta=displacement(p);
  float sink=max(0.,-delta.z);
  p+=delta;
  p.xy-=p.xy*.095*sink;
  p.y-=.115*sink;
  if(uPierce.z>0.0){
    vec2 d=p.xy-uPierce.xy;
    float r=length(d);
    p.xy+=d/max(.01,r)*uSlit*.38*(1.-smoothstep(.14,.46,r))*smoothstep(-.1,.25,p.z);
  }else if (uSlit > 0.0) {
    vec2 across = vec2(${SLIT[0].toFixed(5)}, ${SLIT[1].toFixed(5)});
    float w = max(0.0, 1.0 - p.y * p.y / 0.42) * smoothstep(0.02, 0.32, p.z);
    float open = uSlit * w * exp(-abs(dot(p.xy, across)) * 1.9);
    p.xy += across * side * open;
    p.z += open * 0.35;
  }
  return p;
}
vec4 project(vec3 p) {
  float w = (${CAMERA.toFixed(1)} - p.z) / ${CAMERA.toFixed(1)};
  vec2 s = vec2(uPlace.x + p.x * uPlace.z / w, uPlace.y - p.y * uPlace.z / w);
  return vec4((s.x / uView.x * 2.0 - 1.0) * w, (1.0 - s.y / uView.y * 2.0) * w, -p.z * 0.17 * w, w);
}
`;

  const SHELL_VS = `#version 300 es
${COMMON}
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNrm;
layout(location=2) in vec4 aMisc;
layout(location=3) in vec4 aPiece;
uniform highp sampler2D uState;
out vec3 vPos;
out vec3 vNrm;
out vec3 vRest;
out vec3 vFlat;
out vec4 vMisc;
out vec2 vFine;
flat out vec4 vLook;
vec3 turn(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main() {
  int id = int(aMisc.x + 0.5);
  vec4 place = texelFetch(uState, ivec2(id, 0), 0);
  vec4 quat = texelFetch(uState, ivec2(id, 1), 0);
  vec4 look = texelFetch(uState, ivec2(id, 2), 0);
  vec4 rest = texelFetch(uState, ivec2(id, 3), 0);
  bool loose = place.w > 1.5;
  float cracked = min(1.0, place.w);
  float crush = 0.0;
  vec3 p, n;
  if (loose) {
    p = place.xyz + turn(quat, (aPos - rest.xyz) * look.x);
    n = turn(quat, aNrm);
  } else {
    // 小碎片整块贴在坑面上：位置和朝向都取自软芯同一处的凹陷。
    vec3 c = aPiece.xyz;
    vec3 up = normalize(c);
    vec3 t = normalize(cross(abs(up.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0), up));
    vec3 s = cross(up, t);
    float side = dot(c.xy, vec2(${SLIT[0].toFixed(5)}, ${SLIT[1].toFixed(5)})) < 0.0 ? -1.0 : 1.0;
    vec4 shift=dent(c.xy);
    float moved=uShaped ? 1. : smoothstep(.002,.042,length(shift.xzw))*smoothstep(.0,.25,c.z);
    vec3 at=mix(c,squish(c,side),max(cracked,moved));
    vec3 tilt = normalize(cross(squish(c + t * 0.03, side) - at, squish(c + s * 0.03, side) - at));
    tilt=normalize(mix(up,tilt,max(cracked,moved)));
    crush = cracked * min(.955, look.z*.35+.89*smoothstep(.008,.24,shift.x));
    vec3 local = aPos - c;
    if(look.w<0.)local-=up*max(0.,dot(local,up))*.78;
    float rise = dot(local, up);
    local = (local - up * rise) * (1.0 - 0.042 * cracked - 0.40 * crush) + up * rise * (1.0 - crush);
    vec4 q = normalize(vec4(cross(up, tilt), max(.001,1.0 + dot(up, tilt))));
    if(uClue.y>0.0) local -= up*max(0.0,rise)*uClue.y*smoothstep(.15,.38,sin(c.x*18.0+c.y*8.0));
    // 裂片绕切线翘起，揉过的薄片沉入软芯。
    float seed=fract(sin(dot(c,vec3(51.7,35.2,23.9)))*913.2);
    float bend=cracked*((seed-.5)*(.51+.32*crush)+.48*dot(tilt,s));
    vec4 fold=vec4(t*sin(bend),cos(bend));
    local=turn(fold,local)+s*bend*.07;
    local-=up*crush*(.026+.095*seed+.032*look.z);
    p = at + turn(q, local);
    n = turn(q, normalize(mix(turn(fold,aNrm), up, crush * 0.9 * step(aMisc.w, 0.5))));
  }
  vFlat = p;
  vPos = loose ? p : body(p);
  vNrm = n;
  vRest = aPos;
  vMisc = aMisc;
  vFine = vec2(aPiece.w, crush);
  vLook = vec4(place.w, look.yz, float(look.w < 0.0));
  gl_Position = look.x < 0.001 ? vec4(2.0, 2.0, 2.0, 1.0) : project(vPos);
}`;

  const CORE_VS = `#version 300 es
${COMMON}
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNrm;
layout(location=2) in vec4 aMisc;
uniform highp sampler2D uState;
uniform int uPart;
uniform vec4 uFlesh;
out vec3 vPos;
out vec3 vNrm;
out vec3 vRest;
out vec3 vFlat;
out vec4 vMisc;
out vec2 vFine;
flat out vec4 vLook;
vec3 pod(vec3 u) {
  float fold = sin(u.x * 8.0 + sin(u.y * 3.2 + 0.6) * 1.7);
  float lobes = 1.0 + 0.06 * fold * smoothstep(1.0, 0.6, abs(u.y)) + 0.02 * sin(u.y * 9.0 + u.x * 5.0);
  u.x += 0.22 * (0.4 - u.y * u.y);
  return vec3(uPierce.xy+vec2(u.x*uFlesh.x*lobes,u.y*uFlesh.y),
    uFlesh.w+u.z*uFlesh.z*lobes-.33*dot(uPierce.xy,uPierce.xy));
}
void main() {
  vec3 p, a, b;
  vec3 n = aNrm;
  vec3 t = normalize(cross(abs(n.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0), n));
  vec3 s = cross(n, t);
  if (uPart == 0) {
    float crush = clamp(texture(uField, aPos.xy / ${(SPAN * 2).toFixed(3)} + 0.5).x * 2.6, 0.0, 0.85);
    vec3 dir = normalize(aPos);
    vec3 base = mix(aPos, dir * 0.95, crush);
    n = normalize(mix(n, dir, crush));
    t = normalize(t - n * dot(t, n));
    s = cross(n, t);
    p = squish(base, aMisc.w);
    a = squish(base + t * 0.022, aMisc.w);
    b = squish(base + s * 0.022, aMisc.w);
  } else if (uPart == 1) {
    p = aPos * vec3(0.65, 0.84, 0.61) + vec3(0.0, 0.0, -0.49);
    a = p + t * 0.02;
    b = p + s * 0.02;
  } else {
    p = pod(aPos);
    a = pod(normalize(aPos + t * 0.03));
    b = pod(normalize(aPos + s * 0.03));
  }
  vFlat = p;
  vPos = body(p);
  vNrm = normalize(cross(body(a) - vPos, body(b) - vPos));
  vRest = aPos;
  vMisc = aMisc;
  vFine = vec2(1.0, 0.0);
  vLook = uPart == 0 ? vec4(texelFetch(uState, ivec2(int(aMisc.x + 0.5), 0), 0).w) : vec4(0.0);
  gl_Position = project(vPos);
}`;

  const FS = `#version 300 es
${COMMON}
in vec3 vPos;
in vec3 vNrm;
in vec3 vRest;
in vec3 vFlat;
in vec4 vMisc;
in vec2 vFine;
flat in vec4 vLook;
uniform sampler2D uDetail;
uniform int uKind;
uniform int uHoleCount;
uniform vec3 uHoles[24];
uniform vec3 uDeep;
uniform vec3 uMid;
uniform vec3 uLite;
uniform float uSpark;
uniform float uTime;
uniform float uGlow;
out vec4 outColor;
const vec3 KEY = vec3(-0.5258, 0.6010, 0.6021);

float boxLight(vec3 r, vec3 dir, vec2 size, float soft) {
  float c = dot(r, dir);
  if (c <= 0.0) return 0.0;
  vec3 x = normalize(cross(vec3(0.0, 1.0, 0.0), dir));
  vec3 y = cross(dir, x);
  vec2 q = abs(vec2(dot(r, x), dot(r, y)) / c);
  vec2 m = 1.0 - smoothstep(size - soft, size + soft, q);
  return m.x * m.y;
}
vec3 studio(vec3 r, float soft) {
  vec3 low = vec3(0.78, 0.53, 0.25);
  vec3 high = vec3(0.42, 0.80, 0.80);
  vec3 c = mix(low, high, smoothstep(-0.35, 0.45, r.y)) * 0.72;
  c += vec3(1.0, 0.92, 0.72) * 0.55 * exp(-abs(r.y - 0.02) * 7.0);
  c += vec3(1.0, 0.98, 0.94) * 11.0 * boxLight(r, KEY, vec2(0.36, 0.28), soft);
  c += vec3(0.80, 0.97, 1.0) * 3.6 * boxLight(r, normalize(vec3(0.86, 0.22, 0.42)), vec2(0.10, 0.50), soft);
  return c;
}
float height(vec2 p) {
  return sqrt(max(0.02, 1.0 - dot(p, p))) - texture(uField, p / ${(SPAN * 2).toFixed(3)} + 0.5).x;
}
float pitShadow(vec3 p) {
  float dark = 0.0;
  for (int i = 1; i <= 6; i++) {
    float t = float(i) * 0.065;
    float over = height(p.xy + KEY.xy * t) - (p.z + 0.035 + KEY.z * t);
    dark = max(dark, over / (0.05 + t * 0.35));
  }
  return 1.0 - clamp(dark, 0.0, 1.0);
}
vec3 finish(vec3 c) {
  vec3 x = max(c, 0.0);
  x = mix(x, 0.72 + 0.28 * tanh((x - 0.72) / 0.42), step(0.72, x));
  return pow(clamp(x, 0.0, 1.0), vec3(0.4545));
}
void main() {
  vec3 n = normalize(vNrm);
  bool inside = !gl_FrontFacing;
  vec3 v = normalize(vec3(0.0, 0.0, ${CAMERA.toFixed(1)}) - vPos);
  bool loose = uKind == 0 && vLook.x > 1.5;
  float tornEdge=0.;
  if(uHoleCount>0 && uKind<=1 && !loose && vRest.z>0.){
    for(int i=0;i<24;i++){
      if(i>=uHoleCount)break;
      vec2 d=((uShaped?vFlat.xy:vRest.xy)-uHoles[i].xy)*vec2(1.,.89);
      float gap=length(d)-uHoles[i].z*(1.+.05*sin(62.*d.y)+.04*sin(73.*d.x));
      if(gap<0.)discard;
      tornEdge=max(tornEdge,1.-smoothstep(.0,.032,gap));
    }
  }
  vec4 field = texture(uField, vFlat.xy / ${(SPAN * 2).toFixed(3)} + 0.5);
  float depth = max(0.0, field.x);
  if(uKind==1 && vRest.z>.08){
    // 侧壁的受光随真实落差变化，避免用偏移后的坐标重新取到坑外的深度。
    depth=max(0.,(vRest.z-vFlat.z)/max(.3,vRest.z));
  }
  float lit = loose || uKind == 3 ? 1.0 : pitShadow(vFlat);
  float hollow = loose ? 1.0 : 1.0 - (uKind == 1 ? 0.29 : 0.78) * smoothstep(0.025, uKind == 1 ? 0.60 : 0.38, depth);
  vec3 col;

  if (uKind == 0) {
    if (dot(n, v) < 0.0) n = -n;
    float nv = clamp(dot(n, v), 0.0, 1.0);
    float cracked = min(1.0, vLook.x);
    float stress = vLook.y;
    float wall = step(0.5, vMisc.w);
    vec2 uv = vRest.xy * 0.62 + vRest.z * 0.21;
    vec4 det = texture(uDetail, uv);
    vec4 fine = texture(uDetail, uv * 2.3 + 0.37);
    // 压平的碎片厚薄一致，颜色趋于均匀并略微发乳。
    float tip = mix(clamp(vMisc.z, 0.0, 1.0), 0.66, vFine.y * 0.8);

    float wrap = clamp((dot(n, KEY) + 0.42) / 1.42, 0.0, 1.0);
    wrap = wrap * mix(0.42, 1.0, lit);
    // 薄蜡壳透光：刺尖薄而亮，刺根厚而深。
    vec3 base = mix(uDeep, uMid, smoothstep(0.02, 0.62, tip * 0.75 + wrap * 0.42));
    base = mix(base, uLite, smoothstep(0.42, 1.05, tip * 0.72 + wrap * 0.42) * 0.72);
    vec3 warm = mix(uMid, uLite, 0.6);
    col = base * (0.30 + 1.02 * wrap);
    col += warm * pow(1.0 - nv, 2.2) * 0.30 * smoothstep(0.0, 0.25, tip) * (0.35 + 0.65 * lit);
    col += uMid * 0.16 * smoothstep(0.2, -0.7, n.y);
    // 刺根糖层厚：变深但更艳，而不是发黑。
    vec3 valley = mix(vec3(0.46) + 0.5 * normalize(uMid + 0.02), vec3(1.0), smoothstep(0.0, 0.30, tip));
    col *= mix(vec3(1.0), valley, 1.0 - wall);
    col += uLite * fine.g * 0.10 * (1.0 - wall);

    // 受力发白、细裂纹、断面
    float line = 1.0 - smoothstep(0.015, 0.085, det.r + (1.0 - stress) * 0.9);
    float hair = 1.0 - smoothstep(0.0015, 0.0075, vMisc.y);
    vec3 frost = mix(uLite, vec3(1.0, 0.985, 0.94), 0.72);
    float rim = 1.0 - smoothstep(0.0, 0.02, vMisc.y);
    float white = max(hair * smoothstep(0.05, 0.35, stress), line * 0.16 * stress);
    white = max(white, rim * cracked * 0.42);
    white = max(white, (1.0 - smoothstep(0.0, 0.009, vFine.x)) * cracked * (0.30 + 0.45 * vFine.y));
    white = max(white, stress * cracked * (0.03 + 0.03 * vFine.y));
    if(vLook.w>.5){
      col=mix(vec3(1.,.68,.30),vec3(1.,.97,.79),wrap);
      white=max(white,stress*(1.-smoothstep(.015,.07,det.r)));
    }
    if (!loose) col = mix(col, frost * (0.42 + 0.66 * wrap), clamp(white, 0.0, 0.92));
    if (!loose && cracked<.5 && vRest.z>.08) {
      float vein=dent(normalize(vRest).xy).y;
      float edge=smoothstep(.16,.39,vein);
      col=mix(col,frost,edge*.78);
      col=mix(col,vec3(1.,.79,.42),smoothstep(.41,.67,vein)*.92);
    }
    if (wall > 0.5 && vLook.w<.5) col = mix(mix(frost, uLite, 0.35), uMid, clamp(vMisc.w - 1.0, 0.0, 1.0) * 0.75) * (0.60 + 0.5 * wrap);

    vec3 r = reflect(-v, normalize(n + (fine.b - 0.5) * 0.035));
    float fres = 0.062 + 0.62 * pow(1.0 - nv, 5.0);
    // 环境反光带糖色，只有柔光箱保持纯白，深处不会发灰。
    vec3 spec = studio(r, 0.045);
    float hot = smoothstep(1.6, 4.0, spec.r);
    spec = mix(spec * mix(uMid, uLite, 0.5) * 1.15, spec, hot);
    float gloss = (1.0 - wall * 0.7) * mix(0.05, 1.0, smoothstep(0.04, 0.26, tip)) * (1.0 - 0.45 * vFine.y) * (1.0 - 0.55 * line * stress);
    if(vLook.w>.5)spec=mix(spec,vec3(1.,.88,.65),.64);
    col += spec * (.58-.42*cracked) * fres * gloss * mix(0.45, 1.0, lit);
    vec3 halfV = normalize(KEY + v);
    col += vec3(1.0, 0.97, 0.9) * pow(max(dot(n, halfV), 0.0), 26.0) * .07 * lit;

    if (uSpark > 0.0 && vLook.w<.5) {
      vec2 g = vRest.xy * 34.0 + vRest.z * 13.0;
      vec2 id = floor(g);
      float h1 = fract(sin(dot(id, vec2(127.1, 311.7))) * 43758.5453);
      float h2 = fract(h1 * 91.7);
      float d = length(fract(g) - 0.5 - (vec2(h2, fract(h2 * 57.3)) - 0.5) * 0.5);
      float tw = pow(0.5 + 0.5 * sin(uTime * (1.5 + h2 * 2.0) + h1 * 40.0 + dot(n, v) * 30.0), 9.0);
      col += (0.5 + 0.5 * cos(vec3(0.0, 2.1, 4.2) + h2 * 12.0)) * 1.6 * step(0.66, h1) * smoothstep(0.2, 0.02, d) * (0.15 + tw) * uSpark;
      if(uSpark>1.1 && h1>.946){
        vec2 a=abs(fract(g)-.5);
        float ray=min(a.x,a.y)*5.+max(a.x,a.y);
        col+=vec3(1.,.92,.7)*(1.-smoothstep(.08,.49,ray))*(.6+tw);
      }
      vec3 iri = 0.5 + 0.5 * cos(vec3(0.0, 2.1, 4.2) + nv * 7.0 + vRest.y * 2.0);
      col += iri * pow(1.0 - nv, 1.6) * 0.32 * uSpark;
    }
    col += frost * (vLook.z * .14 + .08*smoothstep(.02,.145,-field.x)*lit);
    col *= mix(vec3(hollow), vec3(1.0), 0.45 * (1.0 - hollow) * uMid / (max(uMid.r, max(uMid.g, uMid.b)) + 0.01));
  } else {
    if (inside) n = -n;
    float nv = clamp(dot(n, v), 0.0, 1.0);
    vec3 deep = vec3(0.60, 0.17, 0.008);
    vec3 mid = vec3(1.0, 0.52, 0.065);
    vec3 lite = vec3(1.0, 0.76, 0.27);
    if (uKind == 2) { deep = vec3(0.52, 0.17, 0.0); mid = vec3(0.90, 0.42, 0.006); lite = vec3(0.98, 0.64, 0.05); }
    float wrap = clamp((dot(n, KEY) + 0.62) / 1.62, 0.0, 1.0) * mix(0.55, 1.0, lit);
    col = mix(deep, mid, smoothstep(0.0, 0.55, wrap));
    col = mix(col, lite, smoothstep(0.42, 1.0, wrap));
    col *= uKind == 2 ? 0.55 + 0.42 * wrap : 0.80 + 0.32 * wrap;
    col += mid * pow(1.0 - nv, 2.0) * 0.22;
    vec3 r = reflect(-v, n);
    if(uKind==2)col+=studio(r,.19)*mid*.09*lit;
    if (uKind == 1) {
      // 裂片仍贴着时，芯只从缝里透光；裂片掉走后完整受光。
      float covered = vLook.x < .5 ? 1.0 : 0.0;
      float crumb=texture(uDetail,vRest.xy*3.7).g;
      col=mix(col,vec3(1.,.84,.53)*(.68+.39*wrap),.86);
      col*=.89+.16*crumb;
      // 阴影随坑壁坡度和受光方向变化，使哑光软芯保留清晰的指腹印。
      float impression=smoothstep(.012,.96,depth);
      float slope=1.-abs(dot(n,v));
      col=mix(col,vec3(1.,.81,.48)*(.74+.28*wrap),impression*.55);
      col+=vec3(.13,.10,.06)*slope*wrap;
      col*=mix(vec3(1.),vec3(.86,.65,.49),impression);
      // 压实的坑底保留一层柔光。
      col+=vec3(.22,.16,.08)*smoothstep(.7,.89,depth)*pow(max(0.,dot(n,v)),6.);
      float lip=smoothstep(.012,.07,depth)*(1.-smoothstep(.08,.21,depth));
      col+=vec3(.27,.20,.11)*lip*(.35+wrap);
      col*=1.-.29*slope*smoothstep(.12,.42,depth);
      col+=vec3(.13,.095,.04)*smoothstep(.55,.9,wrap)*smoothstep(.01,.07,depth)*(1.-impression);
      col *= mix(1.0, mix(0.55, 1.0, 1.0 - smoothstep(0.012, 0.10, vMisc.y)), covered);
      col *= pow(vec3(hollow), vec3(0.62, 1.0, 1.35));
      if (inside) col = vec3(.69,.46,.205)*(.8+.25*wrap);
    }
    if (uKind == 3) col = mix(vec3(.73,.43,.13), vec3(1.,.79,.39), wrap * wrap);
  }
  col += vec3(1.0, 0.86, 0.48) * uGlow * (uKind == 0 ? 0.35 : 1.0);
  col=mix(col,vec3(1.,.72,.36),tornEdge*.78);
  outColor = vec4(finish(col), 1.0);
}`;

  let renderer;

  function createRenderer() {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    if (!gl) return null;
    const geo = geometry();
    const detail = detailTexture();
    const emptyGrid=new Float32Array(4);
    let programs, meshes, textures;

    function program(vs, fs) {
      const p = gl.createProgram();
      for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw Error(gl.getShaderInfoLog(s));
        gl.attachShader(p, s);
      }
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw Error(gl.getProgramInfoLog(p));
      const u = {};
      const count = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < count; i++) {
        const name = gl.getActiveUniform(p, i).name;
        u[name] = gl.getUniformLocation(p, name);
      }
      return { p, u };
    }
    function mesh(data) {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, data.v, gl.STATIC_DRAW);
      [[0, 3, 0], [1, 3, 12], [2, 4, 24], [3, 4, 40]].forEach(([at, size, off]) => {
        gl.enableVertexAttribArray(at);
        gl.vertexAttribPointer(at, size, gl.FLOAT, false, 56, off);
      });
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, data.i, gl.STATIC_DRAW);
      gl.bindVertexArray(null);
      return { vao, count: data.i.length };
    }
    function texture(filter, wrap) {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter === gl.NEAREST ? filter : gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
      return t;
    }
    function init() {
      programs = { shell: program(SHELL_VS, FS), core: program(CORE_VS, FS) };
      meshes = { shell: mesh(geo.shell), core: mesh(geo.core), ball: mesh(geo.ball) };
      textures = { lattice:texture(gl.LINEAR,gl.CLAMP_TO_EDGE), field: texture(gl.LINEAR, gl.CLAMP_TO_EDGE), state: texture(gl.NEAREST, gl.CLAMP_TO_EDGE) };
      textures.detail = texture(gl.LINEAR_MIPMAP_LINEAR, gl.REPEAT);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, detail.size, detail.size, 0, gl.RGBA, gl.UNSIGNED_BYTE, detail.data);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.enable(gl.DEPTH_TEST);
      gl.clearColor(0, 0, 0, 0);
    }
    init();
    let lost = false;
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; });
    canvas.addEventListener('webglcontextrestored', () => { init(); lost = false; });

    const linear = c => c.map(k => Math.pow(k / 255, 2.2));

    function draw(sim, view) {
      if (lost) return null;
      const w = Math.max(2, Math.round(view.w * view.scale)), h = Math.max(2, Math.round(view.h * view.scale));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      gl.viewport(0, 0, w, h);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, textures.field);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, GRID, GRID, 0, gl.RGBA, gl.FLOAT, sim.field);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, textures.state);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, TOTAL, 4, 0, gl.RGBA, gl.FLOAT, sim.state);
      const shaped=!!sim.clay?.shaped;
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D,textures.lattice);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA16F,shaped?Clay.width:1,shaped?Clay.height:1,
        0,gl.RGBA,gl.FLOAT,shaped?sim.clay.volumeMap:emptyGrid);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, textures.detail);

      function use(prog) {
        const u = prog.u;
        gl.useProgram(prog.p);
        gl.uniform1i(u.uField, 0);
        gl.uniform1i(u.uLattice,3);
        gl.uniform1i(u.uShaped,shaped?1:0);
        gl.uniform1i(u.uState, 1);
        gl.uniform1i(u.uDetail, 2);
        gl.uniform2f(u.uView, view.w, view.h);
        gl.uniform3f(u.uPlace, view.x, view.y, view.r);
        gl.uniform1f(u.uFlat, sim.squash);
        gl.uniform1f(u.uSlit, sim.slit);
        gl.uniform1i(u.uHoleCount,sim.holes.length);
        if(sim.holes.length)gl.uniform3fv(u['uHoles[0]'],sim.rims);
        const hit=sim.pierce;
        gl.uniform3f(u.uPierce,hit?hit[0]:0,hit?hit[1]:0,hit?1:0);
        gl.uniform1f(u.uWide, view.wide || 1);
        gl.uniform2f(u.uClue,view.clue?.swell||0,view.clue?.fresh||0);
        gl.uniform1f(u.uTime, sim.time);
        gl.uniform1f(u.uGlow, sim.glow);
        gl.uniform1f(u.uSpark, view.look.spark || 0);
        gl.uniform3fv(u.uDeep, linear(view.look.deep));
        gl.uniform3fv(u.uMid, linear(view.look.mid));
        gl.uniform3fv(u.uLite, linear(view.look.lite));
        return u;
      }
      const issue = m => {
        gl.bindVertexArray(m.vao);
        gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_INT, 0);
      };
      if (sim.coreVisible) {
        const u = use(programs.core);
        gl.uniform4fv(u.uFlesh, sim.flesh);
        const part = (id, kind, m) => { gl.uniform1i(u.uPart, id); gl.uniform1i(u.uKind, kind); issue(m); };
        if (sim.slit > 0.004 && sim.peel) part(1, 3, meshes.ball);
        if (sim.peel && sim.slit > 0.004 && sim.flesh[0] > 0.01) part(2, 2, meshes.ball);
        if (sim.anyCracked) part(0, 1, meshes.core);
      }
      gl.uniform1i(use(programs.shell).uKind, 0);
      issue(meshes.shell);
      gl.bindVertexArray(null);
      return canvas;
    }
    return { draw, canvas };
  }

  let built;
  function geometry() { return built || (built = buildGeometry()); }
  function get() {
    if (renderer === undefined) {
      try { renderer = createRenderer(); } catch (err) { console.warn('三维渲染不可用', err); renderer = null; }
    }
    return renderer;
  }

  return { get, geometry, UP, CELLS, CRUMBS, TOTAL, GRID, SPAN, CAMERA, SLIT, seeded };
})();
