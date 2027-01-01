import * as THREE from 'three';
import { createCommuter } from './commuter.js';
import { createCity, skyTexture } from './city.js';
import { createOffice } from './office.js';
import { group, cutout, mesh, box, batch } from './shapes.js';

export function createScene3D(canvas, theme) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  const scene = new THREE.Scene();
  scene.background = skyTexture(theme);
  scene.fog = new THREE.Fog(theme.fog, theme.viewDistance ? 122 : 43, theme.viewDistance ?? 175);
  const camera = new THREE.PerspectiveCamera(56, 1, 0.22, (theme.viewDistance ?? 220) + 30);

  const fill = new THREE.HemisphereLight(0xfff8ff, theme.shade, 2.21);
  const sun = new THREE.DirectionalLight(theme.sun, 2.29);
  sun.position.set(22, 31, 13);
  const rim = new THREE.DirectionalLight(theme.rim, 1.01);
  rim.position.set(-14, 15, -9);
  scene.add(fill, sun, rim);

  const { player, pose } = createCommuter(scene, theme);
  const office = createOffice(scene);
  const city = createCity(scene, theme);
  if (!theme.createScenery) city.update(0, 0);
  const courseRoot = group(scene);
  const ringMeshes = [];
  const windLines = [];
  const feathersPool = [];
  const featherGeo = cutout(
    [
      [-0.18, 0],
      [0.04, 0.055],
      [0.23, 0.02],
      [0.03, -0.067],
    ],
    0.014,
    0.008,
  );
  const featherMat = new THREE.MeshBasicMaterial({ color: theme.feather });
  for (let i = 0; i < 42; i++) {
    const m = new THREE.Mesh(featherGeo, featherMat);
    m.visible = false;
    scene.add(m);
    feathersPool.push({ mesh: m, life: 0, vx: 0, vy: 0, vz: 0, rx: 0, rz: 0 });
  }
  let featherCursor = 0;

  function spawnFeathers(x, y, z, count, spread) {
    const sx = -x;
    for (let i = 0; i < count; i++) {
      const f = feathersPool[featherCursor];
      featherCursor = (featherCursor + 1) % feathersPool.length;
      f.mesh.position.set(
        sx + (Math.random() - 0.5) * 1.4,
        y + (Math.random() - 0.5) * 0.8,
        z + (Math.random() - 0.5) * 0.8,
      );
      f.vx = (Math.random() - 0.5) * spread;
      f.vy = (Math.random() - 0.2) * spread * 0.7;
      f.vz = (Math.random() - 0.5) * spread * 0.6;
      f.rx = (Math.random() - 0.5) * 8;
      f.rz = (Math.random() - 0.5) * 8;
      f.life = 0.75 + Math.random() * 0.55;
      f.mesh.visible = true;
    }
  }

  // 每侧只在下拍时飘出一次羽毛，回抬一段距离后才允许下一拍。
  const strokeLow = [null, null];
  function flapFeathers(state, side, angle, velocity) {
    if (strokeLow[side] !== null) {
      strokeLow[side] = Math.min(strokeLow[side], angle);
      if (angle - strokeLow[side] >= 0.12) strokeLow[side] = null;
    } else if (velocity < -1.2) {
      strokeLow[side] = angle;
      spawnFeathers(state.x + (side === 0 ? -1.4 : 1.4), state.y, state.z, 2, 2.8);
    }
  }

  const hoop = new THREE.TorusGeometry(1, 0.096, 7, 32);
  const trim = new THREE.TorusGeometry(0.917, 0.024, 6, 32);
  const gold = new THREE.MeshLambertMaterial({ color: 0xffb511, emissive: 0x934500 });
  const crimson = new THREE.MeshLambertMaterial({ color: 0xff3b5c, emissive: 0xa81228 });
  const mint = new THREE.MeshBasicMaterial({ color: 0x60ffd6 });
  const highlight = new THREE.MeshBasicMaterial({ color: 0xfff7a0 });
  const crimsonInner = new THREE.MeshBasicMaterial({ color: 0xffb8a8 });
  const star = cutout(
    [
      [0, 0.16],
      [0.033, 0.03],
      [0.122, 0],
      [0.033, -0.03],
      [0, -0.16],
      [-0.033, -0.03],
      [-0.122, 0],
      [-0.033, 0.03],
    ],
    0.008,
    0,
  );
  const gleam = new THREE.MeshBasicMaterial({ color: 0xffffde });
  const windGeo = new THREE.BoxGeometry(3.6, 0.085, 0.085);
  const windMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.76 });

  // 穿环炫酷爆发特效池：扩圈能量冲击波 + 18 颗四射金星
  const shockGeo = new THREE.TorusGeometry(1, 0.06, 8, 32);
  const shockWaves = [];
  for (let i = 0; i < 4; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xffe46b, transparent: true, opacity: 0 });
    const m = new THREE.Mesh(shockGeo, mat);
    m.visible = false;
    scene.add(m);
    shockWaves.push({ mesh: m, mat, life: 0, maxLife: 0.45, baseR: 3 });
  }
  let shockCursor = 0;

  const burstStars = [];
  const burstPalette = [0xffd32a, 0x60ffd6, 0xff6b81, 0xffffff];
  for (let i = 0; i < 36; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: burstPalette[i % burstPalette.length] });
    const m = new THREE.Mesh(star, mat);
    m.visible = false;
    scene.add(m);
    burstStars.push({ mesh: m, life: 0, vx: 0, vy: 0, vz: 0, rz: 0 });
  }
  let starCursor = 0;

  function triggerRingBurst(x, y, z, r, isHard) {
    const sw = shockWaves[shockCursor];
    shockCursor = (shockCursor + 1) % shockWaves.length;
    sw.mesh.position.set(-x, y, z);
    sw.mesh.scale.setScalar(r);
    sw.baseR = r;
    sw.mat.color.setHex(isHard ? 0xff5e78 : 0xffe46b);
    sw.mat.opacity = 0.95;
    sw.life = sw.maxLife;
    sw.mesh.visible = true;

    for (let i = 0; i < 18; i++) {
      const b = burstStars[starCursor];
      starCursor = (starCursor + 1) % burstStars.length;
      const ang = (i / 18) * Math.PI * 2 + Math.random() * 0.25;
      const spd = 5.5 + Math.random() * 6.5;
      b.mesh.position.set(-x + Math.cos(ang) * r * 0.6, y + Math.sin(ang) * r * 0.6, z);
      b.mesh.scale.setScalar(1.4 + Math.random() * 1.1);
      b.vx = Math.cos(ang) * spd;
      b.vy = Math.sin(ang) * spd;
      b.vz = 4 + Math.random() * 6;
      b.rz = (Math.random() - 0.5) * 14;
      b.life = 0.55 + Math.random() * 0.3;
      b.mesh.visible = true;
    }
  }

  let activeCourse;
  function rebuildCourseMeshes(course) {
    // 金环和横风池只扩充到同屏上限。重开、回退时按当前赛道重绑。
    for (const ring of ringMeshes) {
      ring.data = null;
      ring.root.visible = false;
    }
    for (const line of windLines) line.mesh.visible = false;
    course.rings.forEach((data, i) => {
      if (!ringMeshes[i]) {
        const root = group(courseRoot);
        const outer = mesh(root, hoop, gold, 0, 0, 0);
        const inner = mesh(root, trim, highlight, 0, 0, -0.055);
        const sparks = group(root);
        mesh(sparks, star, gleam, 0.56, 0.825, -0.123);
        mesh(sparks, star, gleam, -0.84, -0.552, -0.123, 0.72, 0.72, 1);
        ringMeshes.push({ root, outer, inner, sparks });
      }
      const ring = ringMeshes[i];
      ring.data = data;
      if (data.kind === 'finish' && !ring.banner) {
        const flag = ring.banner = group(ring.root, 0, 1.17, 0);
        for (const side of [-1, 1]) {
          box(flag, 0xffbb32, side * .78, -.36, 0, .05, 1, .05);
          mesh(flag, star, gleam, side * .78, .19, 0, 1.6, 1.6, 1);
        }
        for (let i = 0; i < 14; i++) {
          for (let j = 0; j < 2; j++) {
            box(flag, (i+j)%2 ? 0xfff9e5 : 0x412755, (i-6.5)*.11, j*.11-.055, 0, .111, .111, .04);
          }
        }
        batch(flag);
      }
      if (ring.banner) ring.banner.visible = data.kind === 'finish';
      ring.root.visible = true;
      ring.root.position.set(-data.x, data.y, data.z);
      ring.root.scale.setScalar(data.r);
    });
    let i = 0;
    for (const wind of course.winds) {
      for (let j = 0; j < 10; j++, i++) {
        if (!windLines[i]) windLines.push({ mesh: mesh(courseRoot, windGeo, windMat, 0, 0, 0) });
        const line = windLines[i];
        line.mesh.visible = true;
        line.mesh.position.set(
          ((j * 3.7) % 16) - 8,
          10 + (j % 5) * 2.4,
          wind.zStart + (j / 10) * (wind.zEnd - wind.zStart),
        );
        line.dir = wind.force >= 0 ? -1 : 1;
      }
    }
    if (course !== activeCourse) {
      activeCourse = course;
      for (const f of feathersPool) {
        f.life = 0;
        f.mesh.visible = false;
      }
    }
  }

  let shakeTime = 0;
  let time = 0;
  let smoothPitch = 0.05;
  function triggerShake(duration) {
    shakeTime = Math.max(shakeTime, duration);
  }
  function resize(w = window.innerWidth, h = window.innerHeight, ratio = window.devicePixelRatio || 1) {
    renderer.setPixelRatio(Math.min(ratio, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  resize();
  function updateVisuals(state, dt) {
    time += dt;
    const opening = state.phase === 'title' || state.phase === 'launch';
    office.root.visible = opening;
    city.root.visible = courseRoot.visible = !opening;
    pose(state, time, opening, dt);
    if (state.phase !== 'flying' || state.elapsed <= dt) strokeLow.fill(null);
    if (state.phase === 'flying') {
      flapFeathers(state, 0, state.leftAngle, state.leftVel);
      flapFeathers(state, 1, state.rightAngle, state.rightVel);
    }
    if (opening) {
      city.resetSky?.();
      camera.fov = 56;
      camera.updateProjectionMatrix();
      office.animate(player, camera, time, state.phase === 'title' ? null : state.launchProgress);
      renderer.render(scene, camera);
      return;
    }
    city.update(state.z, state.elapsed, state.course, camera.aspect);
    player.position.set(-state.x, state.y, state.z);
    const pitch = state.isDiving ? -0.45 : state.pitch;
    if (state.elapsed <= dt || state.phase === 'ready') smoothPitch = pitch;
    smoothPitch += (pitch - smoothPitch) * Math.min(1, dt * 10);
    player.rotation.set(0.27 - smoothPitch, 0, state.roll);
    for (const ring of ringMeshes) {
      if (!ring.data) continue;
      const ahead = ring.data.z - state.z;
      ring.root.visible = ahead > -1.86 && ahead < 136;
      const isHard = ring.data.kind === 'hard';
      ring.outer.material = ring.data.passed ? mint : (isHard ? crimson : gold);
      ring.inner.material = ring.data.passed ? mint : (isHard ? crimsonInner : highlight);
      ring.sparks.visible = !ring.data.passed;
      ring.sparks.rotation.z = (isHard ? 0.55 : 0.24) * Math.sin(time * (isHard ? 3.2 : 1.6));
    }
    // 横风白丝流动
    for (let i = 0; i < windLines.length; i++) {
      const wl = windLines[i];
      if (!wl.mesh.visible) continue;
      wl.mesh.position.x += wl.dir * dt * 15;
      if (wl.mesh.position.x > 9) wl.mesh.position.x = -9;
      if (wl.mesh.position.x < -9) wl.mesh.position.x = 9;
    }

    // 穿环冲击波与四射金星粒子更新
    for (let i = 0; i < shockWaves.length; i++) {
      const sw = shockWaves[i];
      if (sw.life <= 0) continue;
      sw.life -= dt;
      if (sw.life <= 0) {
        sw.mesh.visible = false;
        continue;
      }
      const p = 1 - sw.life / sw.maxLife;
      sw.mesh.scale.setScalar(sw.baseR * (1 + p * 1.7));
      sw.mat.opacity = (1 - p) * 0.92;
    }
    for (let i = 0; i < burstStars.length; i++) {
      const b = burstStars[i];
      if (b.life <= 0) continue;
      b.life -= dt;
      if (b.life <= 0) {
        b.mesh.visible = false;
        continue;
      }
      b.mesh.position.x += b.vx * dt;
      b.mesh.position.y += b.vy * dt;
      b.mesh.position.z += b.vz * dt;
      b.mesh.rotation.z += b.rz * dt;
      b.mesh.scale.multiplyScalar(0.95);
    }

    // 羽毛粒子更新
    for (let i = 0; i < feathersPool.length; i++) {
      const f = feathersPool[i];
      if (f.life <= 0) continue;
      f.life -= dt;
      if (f.life <= 0) {
        f.mesh.visible = false;
        continue;
      }
      f.vy -= 3.2 * dt;
      f.mesh.position.x += f.vx * dt;
      f.mesh.position.y += f.vy * dt;
      f.mesh.position.z += f.vz * dt;
      f.mesh.rotation.x += f.rx * dt;
      f.mesh.rotation.z += f.rz * dt;
    }

    // 以窄屏可见翼展反推追尾距离，角色保留在下半屏，金环上方留出前瞻空间。
    const targetFov = state.boostTimer > 0 ? 64 : state.isDiving ? 61 : 56;
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 7);
    camera.updateProjectionMatrix();
    const distance = Math.max(10.2, 5.85 / camera.aspect);
    const x = -state.x;
    // 横街比主路宽，向外侧飞时相机留在街道内，避免穿入身后的楼角。
    const camX = THREE.MathUtils.clamp(x, -8.25, 8.25);
    camera.position.set(camX, Math.min(28.4, state.y + distance * 0.425), state.z - distance);
    if (shakeTime > 0) {
      shakeTime = Math.max(0, shakeTime - dt);
      camera.position.x += (Math.random() - 0.5) * 0.48;
      camera.position.y += (Math.random() - 0.5) * 0.48;
    }
    camera.lookAt(x - THREE.MathUtils.clamp(x * 0.059, -0.32, 0.32), state.y + distance * 0.179, state.z);
    renderer.render(scene, camera);
  }

  return { rebuildCourseMeshes, updateVisuals, spawnFeathers, triggerRingBurst, triggerShake, resize };
}
