import * as THREE from 'three';
import { createCommuter } from './commuter.js';
import { createCity, sunset } from './city.js';
import { createOffice } from './office.js';
import { group, cutout, mesh } from './shapes.js';

export function createScene3D(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  const scene = new THREE.Scene();
  scene.background = sunset();
  scene.fog = new THREE.Fog(0xe6b6c8, 43, 175);
  const camera = new THREE.PerspectiveCamera(56, 1, 0.22, 250);

  const fill = new THREE.HemisphereLight(0xfff8ff, 0xada2e4, 2.21);
  const sun = new THREE.DirectionalLight(0xffd5a0, 2.29);
  sun.position.set(22, 31, 13);
  const rim = new THREE.DirectionalLight(0xffd2bc, 1.01);
  rim.position.set(-14, 15, -9);
  scene.add(fill, sun, rim);

  const { player, pose } = createCommuter(scene);
  const office = createOffice(scene);
  const city = createCity(scene);
  city.update(0, 0);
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
  const featherMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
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
  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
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
    if (opening) {
      camera.fov = 56;
      camera.updateProjectionMatrix();
      office.animate(player, camera, time, state.phase === 'title' ? null : state.launchProgress);
      renderer.render(scene, camera);
      return;
    }
    city.update(state.z, state.elapsed);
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

  return { rebuildCourseMeshes, updateVisuals, spawnFeathers, triggerShake, resize };
}
