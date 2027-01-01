import * as THREE from 'three';
import { group, box, cylinder, facet, batch, canvasMap, mesh } from './shapes.js';
import { BLOCK_LENGTH, ROAD_HALF, crossAt, planBlock, variation } from './blocks.js';

export function skyTexture(theme) {
  return canvasMap(1024, 1024, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h * 0.51);
    for (const [p, c] of [
      [0, theme.sky[0]],
      [0.24, theme.sky[1]],
      [0.48, theme.sky[2]],
      [0.75, theme.sky[3]],
      [1, theme.sky[4]],
    ]) {
      sky.addColorStop(p, c);
    }
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
    for (const [x, y, size] of [
      [0.19, 0.075, 1.3],
      [0.76, 0.112, 1.24],
      [0.4, 0.17, 0.65],
      [0.94, 0.22, 1.5],
    ]) {
      g.save();
      g.translate(w * x, h * y);
      g.scale(size, size);
      g.fillStyle = theme.clouds[0];
      g.beginPath();
      for (const [a, b] of [
        [-148, 18],
        [-105, -4],
        [-52, -8],
        [-23, -30],
        [42, -42],
        [81, -17],
        [122, -15],
        [183, 8],
      ])
        g.lineTo(a, b);
      g.fill();
      g.fillStyle = theme.clouds[1];
      g.beginPath();
      for (const [a, b] of [
        [-148, 18],
        [-52, -8],
        [-15, 0],
        [46, -12],
        [183, 8],
      ])
        g.lineTo(a, b);
      g.fill();
      g.restore();
    }
    if (!theme.skyline) return;
    for (let i = 0; i < 55; i++) {
      const y = 241 + 83 * variation(i);
      g.fillStyle = i % 2 ? theme.skyline[0] : theme.skyline[1];
      g.fillRect(i * 19, y, 25, 300);
      g.fillStyle = theme.skyline[2];
      g.fillRect(i * 19, y, 3, 300);
      if (i % 4 === 1) g.fillRect(i * 19 + 9, y - 17, 3, 18);
    }
  });
}

// 少量共享幕墙纹理，带状窗、独立窗、玻璃幕墙和竖向立柱。
export function facade(kind) {
  const map = canvasMap(256, 512, (g, w, h) => {
    const wall = ['#bac3e1', '#ffd7bc', '#7997cb', '#8297c2', '#bacce1', '#ddc8d7'][kind];
    const glass = ['#386698', '#326398', '#25609a', '#2f4479', '#386998', '#3a5490'][kind];
    g.fillStyle = wall;
    g.fillRect(0, 0, w, h);
    const gap = [4, 9, 1, 3, 6, 2][kind];
    for (let row = 0; row < 10; row++) {
      const top = row * 51.2;
      const bh = [35, 31, 48, 44, 36, 39][kind];
      for (let col = 0; col < 6; col++) {
        const x = (col * w) / 6;
        const light = variation(53 * kind + row * 13 + col) > 0.81;
        g.fillStyle = light ? (row % 2 ? '#ffc074' : '#ffe2a0') : glass;
        g.fillRect(x + gap / 2, top + 3, w / 6 - gap, bh);
        g.fillStyle = 'rgba(220,234,255,0.09)';
        g.fillRect(x + gap / 2, top + 3, w / 6 - gap, bh * 0.59);
      }
      g.fillStyle = 'rgba(35,31,89,0.22)';
      g.fillRect(0, top, w, 4);
      if (kind === 3) {
        g.fillStyle = '#edc6ad';
        g.fillRect(0, top + 40, w, 10);
      }
    }
    if (kind === 2 || kind === 5) {
      g.fillStyle = 'rgba(230,240,255,0.1)';
      g.beginPath();
      g.moveTo(0, 340);
      g.lineTo(w, 110);
      g.lineTo(w, 190);
      g.lineTo(0, 420);
      g.fill();
    }
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, 'rgba(255,191,139,0.28)');
    grad.addColorStop(0.42, 'rgba(153,127,189,0)');
    grad.addColorStop(1, 'rgba(33,35,90,0.37)');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
  });
  return new THREE.MeshLambertMaterial({ map });
}

function addTower(root, lot, walls) {
  const { side, front, z, width: w, height: h, depth: d, seed } = lot;
  const x = side * (front + w / 2);
  const kind = Math.floor(variation(seed + 18) * walls.length);
  const cap = [0xbecee6, 0xffdeb7, 0x909dc3][kind % 3];
  box(root, walls[kind], x, h / 2, z, w, h, d);
  box(root, cap, x, h, z, w + 0.55, 0.62, d + 0.52);
  if (kind === 0 || kind === 3) {
    box(root, walls[(kind + 2) % walls.length], x, h + 3.52, z, w * 0.69, 7, d * 0.73);
    box(root, cap, x, h + 7.06, z, w * 0.74, 0.41, d * 0.77);
  }
  box(root, 0x6876a1, x, h + 0.86, z, w * 0.57, 1.5, d * 0.56);
  if (kind % 2) {
    box(root, 0x6876a1, x, h + 3, z, 0.21, 5.7, 0.21);
    box(root, 0xff7951, x, h + 6, z, 0.36, 0.36, 0.36);
  }
  for (const edge of [-1, 1]) {
    box(root, cap, side * front, h / 2, z + edge * (d / 2 - 0.21), 0.38, h, 0.52);
  }
  if (kind === 1 || kind === 4) {
    for (let y = 4; y < h; y += h / 5) box(root, cap, x, y, z, w + 0.56, 0.31, d + 0.56);
  } else if (kind === 2 || kind === 5) {
    for (const offset of [-0.25, 0, 0.25]) box(root, cap, side * front, h / 2, z + d * offset, 0.34, h, 0.31);
  }
  const awning = [0x457eb1, 0xf88856, 0x40b4aa][kind % 3];
  box(root, awning, side * (front - 0.65), 3.9, z, 1.5, 0.39, d * 0.6);
  box(root, 0x46547b, side * (front - 0.1), 1.8, z, 0.24, 3.6, d * 0.54);
}

function tree(root, x, z, seed) {
  const size = 2.3 + variation(seed) * 1.3;
  box(root, 0x7e7994, x, 0.13, z, 1.48, 0.24, 1.55);
  box(root, 0x654353, x, 1.48, z, 0.28, 2.9, 0.28);
  facet(root, seed % 2 ? 0x639354 : 0x40957a, x, 3.14, z, size, 3.82, size);
  facet(root, seed % 3 ? 0xa2bc54 : 0x6aba76, x + 0.24, 3.96, z + 0.1, size * 0.87, 2.54, size * 0.83);
  box(root, 0x737492, x - 0.59, 0.052, z + 0.57, 2.65, 0.012, 2.12);
}

function signal(root, x, z) {
  box(root, 0x384965, x, 2.2, z, 0.14, 4.4, 0.14);
  box(root, 0x293456, x, 4.4, z, 0.63, 1.45, 0.53);
  for (let j = 0; j < 3; j++) {
    facet(root, [0xff523c, 0x926551, 0x4ab3a3][j], x, 4.84 - 0.44 * j, z - 0.275, 0.39, 0.39, 0.15);
  }
}

// 低成本斜投影。共享剪切后的平面，避免移动端实时阴影贴图。
const shadeShape = new THREE.PlaneGeometry(1, 1);
shadeShape.rotateX(-Math.PI / 2);
shadeShape.applyMatrix4(new THREE.Matrix4().makeShear(0, 0.44, 0, 0, 0, 0));
const shade = new THREE.MeshBasicMaterial({ color: 0x322762, transparent: true, opacity: 0.33, depthWrite: false });
const clockFace = new THREE.CylinderGeometry(0.5, 0.5, 1, 32);

function streetClock(root, lot) {
  const z = lot.z - lot.depth / 2;
  const dial = group(root, lot.side * (lot.front + 2.89), Math.min(21.4, lot.height - 3), z - 0.62);
  mesh(dial, clockFace, 0x483450, 0, 0, 0, 5.54, 0.66, 5.54).rotation.x = Math.PI / 2;
  mesh(dial, clockFace, 0xffdda7, 0, 0, -0.36, 5.11, 0.24, 5.11).rotation.x = Math.PI / 2;
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    box(dial, 0x553953, 2.17 * Math.sin(a), 2.17 * Math.cos(a), -0.52, 0.114, 0.38, 0.095).rotation.z = -a;
  }
  box(dial, 0x35223a, 0, 0.32, -0.61, 0.18, 3.28, 0.16);
}

// 路口中心为局部原点，海侧固定在 +Z，反向海岸整体旋转。
function shoreRoad(parent, plan) {
  const bridge = plan.kind === 'bridge';
  const root = group(parent, 0, bridge ? .49 : .07, plan.cross);
  if (plan.seafront < 0) root.rotation.y = Math.PI;
  const half = plan.half, end = 13;
  const night = plan.kind !== 'office';
  box(root, night ? 0x292743 : 0x525879, 0, -.07, 0, 240, .14, half*2);
  box(root, 0xffc75e, 0, .025, 0, 240, .025, .19);
  box(root, 0xfff4df, 0, .025, half-.38, 240, .025, .16);
  for (const side of [-1, 1]) {
    for (let x=12; x<118; x+=6) {
      for (const lane of [-1,1]) box(root, 0xfff4df, side*x, .025, lane*3.5, 3,.025,.14);
    }
  }
  for (let x=-5.8; x<6; x+=.92) box(root, 0xfff4df, x, .025, -half+1.45, .5,.025,2.35);
  box(root, night ? 0x75749a : 0xffdbac, 0,.08,(half+end)/2,240,.32,end-half);
  box(root, 0xfff4dc, 0,.2,half,240,.4,.34);
  box(root, 0x577e94, 0,.39,end-.44,240,.34,.82);
  for (const y of [.91,1.49]) box(root, night ? 0x78efff : 0xfffcdf, 0,y,end-.44,240,.16,.2);
  for (let x=-120;x<=120;x+=3) {
    box(root,0x236081,x,1,end-.44,.24,1.28,.28);
    box(root,0xffc369,x,1.68,end-.44,.32,.14,.36);
    if (x%15===0) {
      cylinder(root,0x215578,x,2.12,end-2,.19,3.76,.19);
      facet(root,0xfff2ac,x,4.22,end-2,.87,1,.87);
    }
  }
}

function street(root, plan) {
  const { start, cross, half } = plan;
  const index = Math.round(start / BLOCK_LENGTH);
  const corner = plan.lots.find((l) => l.z > cross && l.front < 14);
  if (index % 3 === 0) streetClock(root, corner);
  if (index % 4 === 2) {
    // 广场旁的圆形水池，整个街角随楼座退让。
    const lot = plan.lots.find((l) => l.front > 20 && l.z > cross);
    const x = lot.side * 12.9;
    cylinder(root, 0xffdebf, x, 0.38, lot.z, 7.3, 0.76, 7.3);
    cylinder(root, 0x33c6d6, x, 0.79, lot.z, 6.74, 0.1, 6.74);
    cylinder(root, 0xf9dcc5, x, 1.3, lot.z, 1.45, 1.08, 1.45);
    for (let j = 0; j < 3; j++)
      facet(root, 0x56cfe2, x, 2.28 + j, lot.z, 2.29 - j * 0.57, 2, 1.75).rotation.z = j * 0.7;
  }
  for (const lot of plan.lots) {
    if (lot.front > 14) {
      // 后退的楼座前留出带花池的步行广场。
      for (const side of [-1, 1]) {
        const z = lot.z + side * lot.depth * 0.31;
        const x = lot.side * (lot.front - 2.65);
        box(root, 0xf9d2bf, x, 0.4, z, 2.7, 0.8, lot.depth * 0.26);
        box(root, 0x499d80, x, 0.95, z, 2.5, 0.5, lot.depth * 0.25);
        for (let i = -1; i <= 1; i++) facet(root, i ? 0x67bd80 : 0x9ec04d, x, 1.48, z + i * 1.25, 2.47, 1.92, 2.26);
      }
    }
    if (lot.side > 0) {
      const span = lot.front + 4 + variation(lot.seed + 12) * 6;
      mesh(root, shadeShape, shade, lot.front - span / 2, 0.072, lot.z - 0.22 * span, span, 1, lot.depth);
    }
  }
  const end = start + BLOCK_LENGTH;
  const gray = 0x525879,
    white = 0xfff4df;
  const strip = (color, x, z, w, d, y = 0.027) => box(root, color, x, y, z, w, 0.018, d);
  strip(0xabaac0, 0, start + BLOCK_LENGTH / 2, 240, BLOCK_LENGTH, 0);
  strip(gray, 0, cross, 240, half * 2, 0.015);
  for (const [a, b] of [
    [start, cross - half],
    [cross + half, end],
  ]) {
    if (plan.seafront && (a > cross ? 1 : -1) === plan.seafront) continue;
    const mid = (a + b) / 2;
    strip(gray, 0, mid, 2 * ROAD_HALF, b - a, 0.015);
    for (const s of [-1, 1]) {
      strip(0xffca5c, s * 0.15, mid, 0.1, b - a, 0.04);
      strip(white, s * (ROAD_HALF - 0.3), mid, 0.11, b - a, 0.04);
      box(root, 0xefe2d4, s * ROAD_HALF, 0.09, mid, 0.22, 0.18, b - a);
      for (let z = a + 2; z < b - 1.3; z += 5.3) strip(white, s * 3.28, z, 0.105, 2.28, 0.04);
      for (let z = a + 4; z < b - 3; z += 8.2) tree(root, s * 8.06, z, Math.floor(z) + s);
    }
  }
  for (const s of [-1, 1]) {
    const z = cross + s * (half - 1.45);
    if (!plan.seafront) {
      for (let x = -5.85; x < 6; x += 0.91) strip(white, x, z, 0.5, 2.35, 0.04);
    }
    for (let k = -half + 0.58; k < half; k += 0.95) strip(white, s * (ROAD_HALF + 1.44), cross + k, 2.3, 0.5, 0.04);
    strip(0xffc75e, s * 64, cross, 108, 0.2, 0.04);
    for (let x = 12; x < 85; x += 6) {
      for (const t of [-1, 1]) strip(white, s * x, cross + t * half * 0.52, 3, 0.14, 0.04);
    }
    if (s !== plan.seafront) for (const t of [-1, 1]) signal(root, s * 7.22, cross + t * (half + 0.82));
  }
}

function makeCar(parent, color, taxi) {
  const g = group(parent);
  box(g, color, 0, 0.55, 0, 1.57, 0.75, 3.45);
  box(g, 0x3a5277, 0, 1.05, -0.08, 1.38, 0.56, 1.92);
  box(g, color, 0, 1.35, -0.08, 1.36, 0.13, 1.85);
  if (taxi) box(g, 0xfff3bc, 0, 1.51, 0, 0.65, 0.24, 0.26);
  for (const s of [-1, 1]) {
    box(g, 0xff5041, s * 0.5, 0.66, -1.734, 0.36, 0.23, 0.032);
    box(g, 0xfff2ca, s * 0.5, 0.66, 1.734, 0.36, 0.23, 0.032);
  }
  box(g, 0x4a4969, -0.22, 0.075, 0.12, 1.87, 0.035, 3.66);
  batch(g);
  return g;
}

export function createCity(scene, theme) {
  const root = group(scene);
  const walls = Array.from({ length: 6 }, (_, i) => facade(i));
  const blocks = new Map();
  const slots = theme.viewDistance ? 4 : 3;
  const cars = Array.from({ length: slots * 5 }, (_, i) =>
    makeCar(root, [0xffbc26, 0x57b9bd, 0xff7867, 0xfffcf2, 0x91adf0][i % 5], i % 5 === 0),
  );

  let activeCourse;
  const scenery = theme.createScenery?.(scene);
  function addBlock(index, distant) {
    const plan = theme.planDistrict ? theme.planDistrict(index, activeCourse) : planBlock(index, theme.crossingExtra);
    const district = group(root);
    if (plan.seafront) shoreRoad(district, plan);
    if (plan.kind && plan.kind !== 'office') {
      scenery.build(district, plan, distant);
      batch(district);
      blocks.set(index, { district, plan, distant });
      return;
    }
    street(district, plan);
    for (const lot of plan.lots) addTower(district, lot, walls);
    // 横街转角外的第二排天际线，路口中央保留完整横向通道。
    for (const s of [-1, 1]) {
      for (let j = 0; j < 4; j++) {
        if (plan.seafront === (j % 2 ? 1 : -1)) continue;
        const seed = index * 29 + j * 7 + s;
        const h = 31 + 31 * variation(seed + 41);
        const z = plan.cross + (j % 2 ? 1 : -1) * (plan.half + 17);
        box(district, walls[(j + index + 6) % 6], s * (48 + Math.floor(j / 2) * 26), h / 2, z, 21, h, 28);
      }
    }
    if (index % 4 === 1 && !plan.seafront) {
      // 高空连廊高于最高飞行高度和追尾视线。
      const z = plan.cross + plan.half + 22;
      for (const s of [-1, 1]) box(district, walls[2], s * 20, 28, z, 6.4, 12, 9);
      box(district, walls[0], 0, 31, z, 39, 3.35, 4.4);
      for (const y of [29.22, 32.76]) box(district, 0xffcdb0, 0, y, z, 39, 0.32, 4.8);
      for (let j = -7; j <= 7; j++) box(district, 0xf9d9bf, j * 2.4, 31, z - 2.28, 0.2, 3.33, 0.16);
    }
    batch(district);
    blocks.set(index, { district, plan, distant });
  }

  function update(z, time, course, aspect) {
    const changed = scenery && (activeCourse?.stage !== course.stage ||
      (!course.finishCount && activeCourse?.runSeed !== course.runSeed));
    activeCourse = course;
    scenery?.sky(course, z, aspect);
    const first = Math.floor((z - 24) / BLOCK_LENGTH);
    const last = Math.floor((z + (theme.viewDistance ?? 179)) / BLOCK_LENGTH);
    // 远段只建大轮廓，靠近时整段换成相同布局的细节模型。
    const distantAt = i => !!scenery && i * BLOCK_LENGTH - z > 164;
    for (const [i, { district, distant }] of blocks) {
      if (!changed && i >= first && i <= last && distant === distantAt(i)) continue;
      district.traverse((m) => {
        if (m.isInstancedMesh) m.dispose();
      });
      district.removeFromParent();
      blocks.delete(i);
    }
    for (let i = first; i <= last; i++) if (!blocks.has(i)) addBlock(i, distantAt(i));
    const base = first - (z - 24 < blocks.get(first).plan.cross ? 1 : 0);
    // 按绝对街区和已驶过的路口分配车辆，同一辆车在镜头换区和越过路口时都保留模型。
    const slot = n => ((n % slots) + slots) % slots;
    for (let index=base; index<base+slots; index++) {
      const prev = blocks.get(index)?.plan;
      const next = blocks.get(index+1)?.plan;
      const from = prev?.cross ?? crossAt(index);
      const to = next?.cross ?? crossAt(index+1);
      for (let lane=0; lane<4; lane++) {
        const dir = lane%2 ? 1 : -1;
        const clock = (time+4.4)/13.5 + (lane<2 ? 0 : .069);
        const cycle = Math.floor(clock);
        const car = cars[slot(index-dir*cycle)*4 + lane];
        car.visible = !prev?.openSea && !next?.openSea && prev?.seafront !== 1 && next?.seafront !== -1;
        if (!car.visible) continue;
        const phase = clock-cycle;
        const progress = dir > 0 ? phase : 1-phase;
        const offset = lane<2 ? 1.66 : 4.74;
        const shore = next?.seafront === 1 ? 1 : prev?.seafront === -1 ? -1 : 0;
        let cz = THREE.MathUtils.lerp(from, to, progress);
        let cx = dir*offset, angle = 0;
        if (shore) {
          const radius = 10-shore*dir*offset;
          const arc = radius * Math.PI/2;
          const straight = to-from-10;
          const along = (shore>0 ? progress : 1-progress)*(straight+arc+44)-straight;
          angle = THREE.MathUtils.clamp(along/radius,0,Math.PI/2);
          cx = shore*(10-radius*Math.cos(angle)+Math.max(0,along-arc));
          cz = (shore>0 ? to : from) + shore*(-10+Math.min(0,along)+radius*Math.sin(angle));
        }
        const road = blocks.get(Math.floor(cz/BLOCK_LENGTH))?.plan;
        car.visible = !scenery || !!road && !road.openSea;
        car.position.set(cx, road?.kind === 'bridge' ? .48 : 0, cz);
        car.rotation.y = dir>0 ? angle : angle+Math.PI;
      }
    }
    for (let index=first; index<first+slots; index++) {
      const car = cars[slots*4+slot(index)];
      const plan = blocks.get(index)?.plan;
      car.visible = !!plan && (!plan.water || !!plan.seafront);
      if (!car.visible) continue;
      const side = index%2 ? -1 : 1;
      car.position.set(side*(((time*8+32)%108)-54),plan.kind === 'bridge' ? .48 : 0,plan.cross+side*2.2);
      car.rotation.y = side*Math.PI/2;
    }
  }
  return { root, update, resetSky: scenery && (() => scenery.sky(null, 0, 1)) };
}
