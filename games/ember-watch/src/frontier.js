import * as THREE from '../node_modules/three/build/three.module.min.js';
import { getSnowTextures, getWoodTextures, getStoneTextures, getIceTextures } from './textures.js';

const materialCache = new Map();
const shapes = {
  box: new THREE.BoxGeometry(),
  rock: new THREE.DodecahedronGeometry(0.65, 0),
  cone: new THREE.ConeGeometry(0.65, 1, 6),
  log: new THREE.CylinderGeometry(0.48, 0.52, 1, 7),
  ring: new THREE.TorusGeometry(0.9, 0.08, 6, 20),
};

const wood = 0x8a6144;
const darkWood = 0x523622;
const stone = 0x6f8194;
const slate = 0x3b485c;
const snow = 0xd6e6f5;
const bannerRed = 0xc84b31;
const goldMetal = 0xe8b861;

function getMat(color, kind = 'plain') {
  const key = `${kind}_${color}`;
  if (materialCache.has(key)) return materialCache.get(key);
  let mat;
  if (kind === 'wood') {
    const tex = getWoodTextures(2, 2);
    mat = new THREE.MeshStandardMaterial({ color, map: tex.map, bumpMap: tex.bumpMap, bumpScale: 0.06, flatShading: true, roughness: 0.85 });
  } else if (kind === 'stone') {
    const tex = getStoneTextures(2, 2);
    mat = new THREE.MeshStandardMaterial({ color, map: tex.map, bumpMap: tex.bumpMap, bumpScale: 0.08, flatShading: true, roughness: 0.88 });
  } else if (kind === 'ice') {
    const tex = getIceTextures(4, 2);
    mat = new THREE.MeshStandardMaterial({ color, map: tex.map, roughness: 0.22, metalness: 0.18, flatShading: true });
  } else if (kind === 'glow') {
    mat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.5, roughness: 0.3, flatShading: true });
  } else if (kind === 'metal') {
    mat = new THREE.MeshStandardMaterial({ color, metalness: 0.65, roughness: 0.32, flatShading: true });
  } else {
    mat = new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.86 });
  }
  materialCache.set(key, mat);
  return mat;
}

function part(parent, shape, color, x, y, z, w, h, d, kind = 'plain') {
  const obj = new THREE.Mesh(shapes[shape], getMat(color, kind));
  obj.position.set(x, y, z);
  obj.scale.set(w, h, d);
  parent.add(obj);
  return obj;
}

function pine(g, x, z, size) {
  part(g, 'log', darkWood, x, size * 0.28, z, size * 0.14, size * 0.56, size * 0.14, 'wood');
  part(g, 'cone', 0x20474b, x, size * 0.64, z, size * 0.78, size * 0.78, size * 0.78);
  part(g, 'cone', 0x28565b, x, size * 0.96, z, size * 0.58, size * 0.66, size * 0.58);
  part(g, 'cone', snow, x, size * 1.18, z, size * 0.4, size * 0.48, size * 0.4);
}

function banner(g, x, y, z) {
  part(g, 'log', darkWood, x, y + 0.9, z, 0.08, 1.8, 0.08, 'wood');
  part(g, 'box', goldMetal, x, y + 1.82, z, 0.16, 0.16, 0.16, 'metal');
  part(g, 'box', bannerRed, x + 0.28, y + 1.48, z, 0.52, 0.44, 0.06);
}

function brazier(g, x, y, z) {
  part(g, 'log', slate, x, y + 0.28, z, 0.34, 0.56, 0.34, 'stone');
  part(g, 'cone', 0xff9b36, x, y + 0.72, z, 0.32, 0.58, 0.32, 'glow');
}

function tower(g, x, z) {
  part(g, 'box', stone, x, 0.3, z, 1.65, 0.6, 1.65, 'stone');
  part(g, 'box', stone, x, 1.45, z, 1.32, 2.2, 1.32, 'stone');
  part(g, 'box', wood, x, 2.7, z, 1.72, 0.42, 1.72, 'wood');
  // 垛口与尖顶
  for (const dx of [-0.66, 0.66]) {
    for (const dz of [-0.66, 0.66]) {
      part(g, 'box', stone, x + dx, 3.04, z + dz, 0.28, 0.32, 0.28, 'stone');
    }
  }
  part(g, 'cone', slate, x, 3.62, z, 1.82, 1.25, 1.82);
  part(g, 'cone', snow, x, 3.92, z, 1.12, 0.62, 1.12);
}

function bridge(g) {
  part(g, 'box', stone, 0, 0.18, 0, 3.7, 0.36, 7.8, 'stone');
  // 桥下双石墩
  for (const bz of [-2.4, 2.4]) {
    part(g, 'box', slate, 0, -0.55, bz, 3.4, 1.2, 0.9, 'stone');
  }
  for (const x of [-1.88, 1.88]) {
    part(g, 'box', slate, x, 0.62, 0, 0.28, 0.42, 7.9, 'stone');
    for (const z of [-3.5, 0, 3.5]) {
      part(g, 'box', stone, x, 0.68, z, 0.52, 1.34, 0.52, 'stone');
      part(g, 'box', snow, x, 1.38, z, 0.48, 0.12, 0.48);
    }
  }
}

export function landmark(id) {
  const g = new THREE.Group();
  if (id <= 2) {
    // 雪原哨站与林缘营地：木垒桩墙 + 哨旗 + 篝火台 + 层次松林
    for (const x of [-1.85, 1.85]) {
      part(g, 'box', wood, x, 0.46, 0, 0.32, 0.92, 2.5, 'wood');
      for (const pz of [-1.1, 0, 1.1]) {
        part(g, 'log', darkWood, x, 0.62, pz, 0.24, 1.24, 0.24, 'wood');
      }
      pine(g, x * 1.55, -1.4, id === 2 ? 2.6 : 1.7);
    }
    banner(g, -1.85, 0.6, 1.0);
    if (id === 2) banner(g, 1.85, 0.6, -1.0);
    part(g, 'box', stone, 0, 0.18, 0, 1.4, 0.36, 1.4, 'stone');
    brazier(g, 0, 0.34, 0);
  } else if (id <= 5) {
    bridge(g);
    if (id !== 4) {
      tower(g, -2.55, id === 3 ? 2.4 : -2.4);
      brazier(g, -1.88, 1.1, id === 3 ? 3.5 : -3.5);
    }
    if (id === 5) {
      tower(g, 2.55, -2.4);
      brazier(g, 1.88, 1.1, -3.5);
      banner(g, 2.55, 3.3, -2.4);
    }
  } else {
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        part(g, 'rock', i % 2 ? slate : stone, side * (2.9 + i * 0.3), 0.95 + i * 0.22, i * 2 - 2, 2.7, 3.6 + i, 2.8, 'stone');
      }
      if (id === 7 || id === 8) {
        part(g, 'box', wood, side * 1.85, 1.8, 0, 0.46, 3.6, 0.56, 'wood');
        part(g, 'box', goldMetal, side * 1.5, 3.1, 0.35, 0.22, 0.34, 0.22, 'glow');
      }
      if (id === 9) {
        tower(g, side * 2.15, 0);
        brazier(g, side * 2.15, 3.2, 0.7);
      }
      if (id === 10) {
        part(g, 'cone', 0x6f4c9a, side * 2.1, 1.35, -0.5, 0.72, 3.1, 0.72, 'metal');
        part(g, 'cone', 0xa87cff, side * 2.1, 2.7, -0.5, 0.28, 0.9, 0.28, 'glow');
      }
    }
    if (id === 7 || id === 8) part(g, 'box', wood, 0, 3.6, 0, 4.2, 0.52, 0.68, 'wood');
    if (id === 10) {
      const portal = part(g, 'ring', 0x8b62ff, 0, 1.85, -0.5, 1.45, 1.45, 1.45, 'glow');
      portal.userData.spinPortal = true;
    }
  }
  return g;
}

export function buildBattleRoute(scene) {
  const root = new THREE.Group();
  scene.add(root);
  return function setPost(id) {
    root.clear();
    if (id >= 3 && id <= 5) {
      const deck = new THREE.Group();
      bridge(deck);
      deck.scale.set(3.3, 1, 4);
      // Wolves walk at y=0 and crystal halos sit at .05. Keep stone between them.
      deck.position.set(0, -0.30, id === 3 ? -40 : id === 4 ? -10 : 21);
      root.add(deck);
      for (const side of [-1, 1]) {
        part(root, 'box', 0x42667a, side * 15, 0.012, deck.position.z, 18, 0.018, 30, 'ice');
        if (id === 5) tower(root, side * 8, 2);
      }
    } else {
      const feature = landmark(id);
      feature.scale.setScalar(id <= 2 ? 1.15 : 1.5);
      feature.position.set(id <= 2 ? -11 : -14, 0, -21);
      root.add(feature);
    }
    if (id === 2) {
      brazier(root, -9, 0.6, -16);
      for (let i = 0; i < 7; i++) pine(root, 11 + (i % 2), -6 - i * 3, 2 + (i % 3));
    }
    if (id >= 6) {
      for (let i = 0; i < 12; i++) {
        for (const side of [-1, 1]) {
          part(root, 'rock', i % 2 ? stone : slate, side * (9 + (i % 4)), 1, -i * 4, 6, 5 + (i % 5), 6, 'stone');
        }
      }
      scene.fog.color.setHex(0x202339);
      scene.background.setHex(0x202339);
    } else {
      scene.fog.color.setHex(0x101e36);
      scene.background.setHex(0x0d1729);
    }
    if (id < 10 && id !== 3 && id !== 4) {
      const next = landmark(id + 1);
      next.position.set(12, 0, -43);
      next.scale.setScalar(1.2);
      root.add(next);
    }
  };
}

function stationMarker(index) {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 176;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthTest: false, depthWrite: false, fog: false }));
  sprite.userData.index = index;
  sprite.renderOrder = 4;

  function paint(cleared, selected, stars = 0) {
    const done = index < cleared;
    const locked = index > cleared;
    const ink = selected ? '#ffe49e' : done ? '#a5f5d8' : locked ? '#9fb0c4' : '#ffd080';
    ctx.clearRect(0, 0, 160, 176);

    // 盾形底色渐变 + 双层金属描边
    const grad = ctx.createLinearGradient(0, 10, 0, 152);
    if (locked) {
      grad.addColorStop(0, '#364659');
      grad.addColorStop(1, '#202b38');
    } else if (done) {
      grad.addColorStop(0, '#1e5c55');
      grad.addColorStop(1, '#113734');
    } else {
      grad.addColorStop(0, '#6e4522');
      grad.addColorStop(1, '#3d2410');
    }

    ctx.save();
    ctx.shadowColor = selected ? 'rgba(255, 206, 106, 0.75)' : 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = selected ? 18 : 10;
    ctx.fillStyle = grad;
    ctx.strokeStyle = ink;
    ctx.lineWidth = selected ? 7 : 3.5;
    ctx.beginPath();
    ctx.moveTo(80, 10);
    ctx.lineTo(136, 36);
    ctx.lineTo(136, 104);
    ctx.lineTo(80, 150);
    ctx.lineTo(24, 104);
    ctx.lineTo(24, 36);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 内层细金边
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(80, 19);
    ctx.lineTo(127, 42);
    ctx.lineTo(127, 99);
    ctx.lineTo(80, 139);
    ctx.lineTo(33, 99);
    ctx.lineTo(33, 42);
    ctx.closePath();
    ctx.stroke();

    ctx.fillStyle = ink;
    ctx.textAlign = 'center';
    ctx.font = 'bold 54px sans-serif';
    ctx.fillText(String(index + 1), 80, 82);
    if (done && stars > 0) {
      ctx.font = 'bold 26px sans-serif';
      ctx.fillStyle = '#ffd86b';
      ctx.fillText('★'.repeat(stars) + '☆'.repeat(3 - stars), 80, 118);
    } else {
      ctx.font = 'bold 24px sans-serif';
      ctx.fillStyle = ink;
      ctx.fillText(done ? '已亮' : locked ? '锁定' : '可守', 80, 116);
    }
    sprite.scale.set(selected ? 2.55 : 2.15, selected ? 2.82 : 2.38, 1);
    texture.needsUpdate = true;
  }
  return { sprite, paint };
}

export function createSandTable(renderer, posts, onSelect) {
  const world = new THREE.Scene();
  world.background = new THREE.Color(0x132033);
  world.fog = new THREE.FogExp2(0x132033, 0.019);

  // 冷暖双色环境光 + 月光主光 + 侧补光
  world.add(new THREE.HemisphereLight(0xd9efff, 0x2d3848, 1.85));
  const sun = new THREE.DirectionalLight(0xffd7a8, 2.25);
  sun.position.set(-10, 18, 9);
  world.add(sun);
  const rim = new THREE.DirectionalLight(0x70b8ff, 0.9);
  rim.position.set(12, 10, -18);
  world.add(rim);

  const camera = new THREE.OrthographicCamera(-7, 7, 10, -10, 0.1, 140);

  // 连续起伏雪原大地形底板（告别孤零零漂浮石块）
  const snowTex = getSnowTextures(12);
  const terrainGeo = new THREE.PlaneGeometry(44, 86, 36, 68);
  terrainGeo.rotateX(-Math.PI / 2);
  const tPos = terrainGeo.attributes.position;
  for (let i = 0; i < tPos.count; i++) {
    const x = tPos.getX(i);
    const z = tPos.getZ(i);
    const riverDist = Math.abs(z + 17.4);
    const riverCut = riverDist < 4.8 ? -1.4 * Math.cos((riverDist / 4.8) * (Math.PI / 2)) : 0;
    const edgeLift = Math.max(0, (Math.abs(x) - 4.8) * 0.38);
    const hill = Math.sin(x * 0.25) * Math.cos(z * 0.18) * 0.65;
    tPos.setY(i, -0.55 + riverCut + edgeLift + hill * 0.55);
  }
  const flatTerrain = terrainGeo.toNonIndexed();
  flatTerrain.computeVertexNormals();
  const terrain = new THREE.Mesh(
    flatTerrain,
    new THREE.MeshStandardMaterial({
      map: snowTex.map,
      bumpMap: snowTex.bumpMap,
      bumpScale: 0.12,
      color: 0xaec4de,
      roughness: 0.9,
      flatShading: true,
    })
  );
  terrain.position.set(0, 0, -26);
  world.add(terrain);

  // 冰裂反光河谷 + 石桥跨度
  const span = new THREE.Group();
  bridge(span);
  span.scale.set(0.88, 1.2, 1.62);
  span.position.set(0, 0.36, -17.4);
  world.add(span);
  part(world, 'box', 0x457c9e, 0, -0.45, -17.4, 42, 0.25, 9.6, 'ice');

  const positions = [];
  const beacons = [];
  const targets = [];
  const markers = [];
  const spinPortals = [];

  for (let i = 0; i < posts.length; i++) {
    const z = -i * 5.8;
    const x = i >= 2 && i <= 4 ? 0 : Math.sin(i * 1.1) * 2.4;
    const pos = new THREE.Vector3(x, 0, z);
    positions.push(pos);
    const crossing = i >= 2 && i <= 4;

    // 据点圆石基台
    if (i !== 3) {
      part(world, 'log', i < 5 ? 0x7b93a8 : 0x5c6878, x, -0.35, z, 5.2, 0.75, 5.2, 'stone');
      part(world, 'log', snow, x, 0.06, z, 4.8, 0.14, 4.8);
    }
    if (!crossing) {
      const g = landmark(i + 1);
      g.position.copy(pos);
      g.scale.setScalar(0.68);
      g.traverse((o) => { if (o.userData.spinPortal) spinPortals.push(o); });
      world.add(g);
    } else if (i === 2) {
      pine(world, -2.9, z + 1.1, 1.75);
      pine(world, 2.9, z + 1.2, 1.55);
    } else if (i === 4) {
      tower(world, -2.5, z);
      tower(world, 2.5, z);
      brazier(world, -1.5, 0.5, z + 1.2);
      brazier(world, 1.5, 0.5, z + 1.2);
    }
    if (i < 5 && i !== 3) {
      for (let j = 0; j < 5; j++) {
        pine(world, x + (j % 2 ? 4.4 : -4.4) + (j % 3 - 1) * 0.6, z + j - 2.2, 1.45 + (j % 3) * 0.28);
      }
    } else if (i >= 5) {
      for (const side of [-1, 1]) {
        part(world, 'rock', slate, x + side * 5.4, 0.6, z + side * 0.8, 2.4, 2.8, 2.2, 'stone');
      }
    }

    const marker = stationMarker(i);
    marker.sprite.position.set(x, 3.0, z);
    markers.push(marker);
    targets.push(marker.sprite);
    world.add(marker.sprite);

    // 双层动态烽火（外暖橙 + 内亮黄白 + 暖金光环）
    const flameGroup = new THREE.Group();
    flameGroup.position.set(x, 1.15, z);
    const outerFlame = part(flameGroup, 'cone', 0xff8a2b, 0, 0.55, 0, 0.58, 1.55, 0.58, 'glow');
    const innerFlame = part(flameGroup, 'cone', 0xfff0a8, 0, 0.42, 0, 0.3, 0.95, 0.3, 'glow');
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.65, 1.15, 24),
      new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.45, side: THREE.DoubleSide })
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = -0.82;
    flameGroup.add(halo);
    world.add(flameGroup);
    beacons.push({ group: flameGroup, outer: outerFlame, inner: innerFlame, halo });

    const target = part(world, 'log', stone, x, 0, z, 3.8, 3.4, 3.8);
    target.visible = false;
    target.userData.index = i;
    targets.push(target);

    if (i > 0 && i !== 3 && i !== 4) {
      const prev = positions[i - 1];
      const length = pos.distanceTo(prev);
      const trail = part(world, 'box', 0x9b8668, (x + prev.x) / 2, 0.16, (z + prev.z) / 2, 0.62, 0.12, length, 'stone');
      trail.rotation.y = Math.atan2(x - prev.x, z - prev.z);
    }
  }

  // 沙盘全局柔和飘雪粒子
  const snowCount = 200;
  const snowGeo = new THREE.BufferGeometry();
  const snowArr = new Float32Array(snowCount * 3);
  for (let i = 0; i < snowCount; i++) {
    snowArr[i * 3] = (Math.random() - 0.5) * 26;
    snowArr[i * 3 + 1] = Math.random() * 14 + 1;
    snowArr[i * 3 + 2] = -Math.random() * 62 + 6;
  }
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowArr, 3));
  const snowField = new THREE.Points(
    snowGeo,
    new THREE.PointsMaterial({ color: 0xe6f3ff, size: 0.18, transparent: true, opacity: 0.62 })
  );
  world.add(snowField);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(1.32, 1.48, 40),
    new THREE.MeshBasicMaterial({ color: 0xffe096, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
  );
  ring.rotation.x = -Math.PI / 2;
  world.add(ring);

  const ray = new THREE.Raycaster();
  let current = 0, focus = 0, selected = 0, active = false, press = null, zoom = 1, departure = null;
  let elapsed = 0;
  const canvas = renderer.domElement;
  let completed = 0, starList = [];

  function pick(i) {
    selected = THREE.MathUtils.clamp(i, 0, posts.length - 1);
    focus = selected;
    ring.position.copy(positions[selected]);
    ring.position.y = 0.24;
    markers.forEach((m, index) => m.paint(completed, index === selected, starList[index] || 0));
    onSelect(selected);
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (!active || departure || e.isPrimary === false || e.button !== 0) return;
    press = { id: e.pointerId, x: e.clientX, y: e.clientY, focus };
    try { canvas.setPointerCapture(e.pointerId); } catch {}
  });
  canvas.addEventListener('pointermove', (e) => {
    if (press && press.id === e.pointerId) {
      focus = THREE.MathUtils.clamp(press.focus + (e.clientY - press.y) / 80, 0, posts.length - 1);
    }
  });
  window.addEventListener('pointerup', (e) => {
    if (!press || e.pointerId !== press.id) return;
    if (Math.hypot(e.clientX - press.x, e.clientY - press.y) < 10) {
      const rect = canvas.getBoundingClientRect();
      ray.setFromCamera(
        { x: (2 * (e.clientX - rect.left)) / rect.width - 1, y: 1 - (2 * (e.clientY - rect.top)) / rect.height },
        camera
      );
      const hit = ray.intersectObjects(targets, false)[0];
      if (hit) pick(hit.object.userData.index);
    }
    press = null;
  });
  function cancelPress(e) {
    if (press && (e.pointerId === undefined || press.id === e.pointerId)) press = null;
  }
  window.addEventListener('pointercancel', cancelPress);
  canvas.addEventListener('lostpointercapture', cancelPress);
  window.addEventListener('blur', cancelPress);
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => { if (document.hidden) press = null; });
  }
  canvas.addEventListener('wheel', (e) => {
    if (active && !departure) focus = THREE.MathUtils.clamp(focus + Math.sign(e.deltaY) * 0.6, 0, posts.length - 1);
  });

  return {
    get active() { return active; },
    show(index, cleared, from = index, stars = []) {
      active = true;
      completed = cleared;
      starList = Array.isArray(stars) ? stars : [];
      press = null;
      zoom = 1;
      departure = null;
      current = from;
      beacons.forEach((b, i) => { b.group.visible = i < cleared; });
      pick(index);
    },
    hide() {
      active = false;
      press = null;
      departure = null;
    },
    select: pick,
    depart(callback) { if (!departure) { press = null; focus = selected; departure = callback; } },
    render(dt) {
      elapsed += dt;
      current = THREE.MathUtils.lerp(current, focus, 1 - Math.exp(-7 * dt));
      const aspect = (canvas.clientWidth || window.innerWidth) / Math.max(1, canvas.clientHeight || window.innerHeight);
      if (departure) zoom += dt * 1.4;
      const half = Math.max(5, 4.8 / aspect) / zoom;
      camera.top = half;
      camera.bottom = -half;
      camera.left = -half * aspect;
      camera.right = half * aspect;
      camera.updateProjectionMatrix();

      // 动态烽火跳动 + 选中环呼吸 + 终章裂隙旋转 + 飘雪
      beacons.forEach((b, i) => {
        if (!b.group.visible) return;
        const flick = 0.88 + Math.sin(elapsed * 8.5 + i * 1.7) * 0.14;
        b.outer.scale.set(0.58 * flick, 1.55 * (0.9 + Math.sin(elapsed * 11 + i) * 0.18), 0.58 * flick);
        b.inner.scale.set(0.3, 0.95 * (0.85 + Math.cos(elapsed * 13 + i) * 0.2), 0.3);
        b.halo.material.opacity = 0.32 + Math.sin(elapsed * 5 + i) * 0.14;
      });
      const pulse = 1 + Math.sin(elapsed * 4.5) * 0.06;
      ring.scale.setScalar(pulse);
      for (const p of spinPortals) p.rotation.z += dt * 0.9;

      const sArr = snowField.geometry.attributes.position.array;
      for (let i = 0; i < snowCount; i++) {
        sArr[i * 3 + 1] -= dt * 1.4;
        sArr[i * 3] += Math.sin(elapsed + i) * dt * 0.25;
        if (sArr[i * 3 + 1] < 0.2) sArr[i * 3 + 1] = 14.5;
      }
      snowField.geometry.attributes.position.needsUpdate = true;

      const z = -current * 5.8;
      const lower = Math.floor(current);
      const x = THREE.MathUtils.lerp(positions[lower].x, positions[Math.min(lower + 1, posts.length - 1)].x, current - lower);
      camera.position.set(x + 5, 16, z + 13);
      camera.lookAt(x, 0, z + 1.5);
      renderer.render(world, camera);
      if (departure && zoom >= 1.65) {
        const go = departure;
        active = false;
        press = null;
        departure = null;
        go();
      }
    },
  };
}
