import * as THREE from '../node_modules/three/build/three.module.min.js';

// 雪地余烬晶石 + 拾取钩爪：轻点晶石甩出钩爪，把晶石拽回手边
const CRYSTAL_LIFE = 6.0;
const HOOK_OUT_TIME = 0.18;
const HOOK_BACK_TIME = 0.32;

const crystalGeo = new THREE.OctahedronGeometry(0.26, 0);
const glowGeo = new THREE.RingGeometry(0.3, 0.5, 18);

export function createLootSystem(scene) {
  const crystals = [];

  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
  const hookLine = new THREE.Line(
    lineGeo,
    new THREE.LineBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0.9 })
  );
  hookLine.frustumCulled = false;
  hookLine.visible = false;
  scene.add(hookLine);

  let hook = null; // { crystal, t, from: Vector3 }
  const tmp = new THREE.Vector3();

  function spawnCrystal(x, z, value) {
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffb347,
      emissive: 0xff7a1a,
      emissiveIntensity: 1.7,
      roughness: 0.25,
      flatShading: true,
      transparent: true,
    });
    const mesh = new THREE.Mesh(crystalGeo, mat);
    mesh.position.set(Math.max(-2.6, Math.min(2.6, x)), 0.5, Math.min(-1.0, z));
    const glow = new THREE.Mesh(
      glowGeo,
      new THREE.MeshBasicMaterial({
        color: 0xffa040,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    glow.rotation.x = -Math.PI / 2;
    glow.position.set(mesh.position.x, 0.05, mesh.position.z);
    scene.add(mesh);
    scene.add(glow);
    crystals.push({ mesh, glow, mat, value, life: CRYSTAL_LIFE, hooked: false });
  }

  function removeCrystal(c) {
    scene.remove(c.mesh);
    scene.remove(c.glow);
    c.mat.dispose();
    c.glow.material.dispose();
    const idx = crystals.indexOf(c);
    if (idx >= 0) crystals.splice(idx, 1);
  }

  // 返回屏幕上距离点击点最近、且在 maxPx 内的地面晶石
  function findTapTarget(camera, sx, sy, maxPx) {
    let best = null;
    let bestD = maxPx * maxPx;
    for (const c of crystals) {
      if (c.hooked) continue;
      tmp.copy(c.mesh.position).project(camera);
      if (tmp.z > 1) continue;
      const px = (tmp.x * 0.5 + 0.5) * window.innerWidth;
      const py = (-tmp.y * 0.5 + 0.5) * window.innerHeight;
      const d = (px - sx) * (px - sx) + (py - sy) * (py - sy);
      if (d <= bestD) {
        bestD = d;
        best = c;
      }
    }
    return best;
  }

  function startHook(crystal, fromWorld) {
    if (hook) return false;
    crystal.hooked = true;
    hook = { crystal, t: 0, from: fromWorld.clone(), start: crystal.mesh.position.clone() };
    hookLine.visible = true;
    return true;
  }

  function setLine(a, b) {
    const arr = lineGeo.attributes.position.array;
    arr[0] = a.x; arr[1] = a.y; arr[2] = a.z;
    arr[3] = b.x; arr[4] = b.y; arr[5] = b.z;
    lineGeo.attributes.position.needsUpdate = true;
  }

  function update(dt, elapsed, handWorld, onCollect) {
    for (let i = crystals.length - 1; i >= 0; i--) {
      const c = crystals[i];
      c.mesh.rotation.y += dt * 2.4;
      if (c.hooked) continue;
      c.life -= dt;
      c.mesh.position.y = 0.5 + Math.sin(elapsed * 3 + i) * 0.08;
      // 最后 1.5 秒闪烁提示即将消失
      const blink = c.life < 1.5 ? (Math.sin(elapsed * 22) > 0 ? 1 : 0.25) : 1;
      c.mat.opacity = blink;
      c.glow.material.opacity = 0.55 * blink;
      if (c.life <= 0) removeCrystal(c);
    }

    if (!hook) return;
    hook.t += dt;
    const c = hook.crystal;
    if (hook.t <= HOOK_OUT_TIME) {
      tmp.copy(handWorld).lerp(hook.start, hook.t / HOOK_OUT_TIME);
      setLine(handWorld, tmp);
    } else {
      const k = Math.min(1, (hook.t - HOOK_OUT_TIME) / HOOK_BACK_TIME);
      c.mesh.position.copy(hook.start).lerp(handWorld, k * k);
      c.glow.visible = false;
      setLine(handWorld, c.mesh.position);
      if (k >= 1) {
        const value = c.value;
        const pos = c.mesh.position.clone();
        removeCrystal(c);
        hook = null;
        hookLine.visible = false;
        onCollect(value, pos);
      }
    }
  }

  function count() {
    return crystals.length;
  }

  function clear() {
    while (crystals.length) removeCrystal(crystals[0]);
    hook = null;
    hookLine.visible = false;
  }

  return { spawnCrystal, findTapTarget, startHook, update, count, clear };
}
