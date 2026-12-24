import * as THREE from '../node_modules/three/build/three.module.min.js';

// 雪地余烬晶石 + 拾取钩爪：轻点晶石甩出钩爪，把晶石拽回手边
const CRYSTAL_LIFE = 5.0;
const HOOK_OUT_TIME = 0.18;
const HOOK_BACK_TIME = 0.32;

// A small cut gem with the same cyan crown and dark lower facets as the HUD.
function cutCrystal() {
  const positions=[],colors=[];
  const point=(i,r,y)=>[Math.sin(i*Math.PI/3)*r,y,Math.cos(i*Math.PI/3)*r];
  function triangle(a,b,c,color) {
    positions.push(...a,...b,...c);
    const tint=new THREE.Color(color);
    for(let n=0;n<3;n++) colors.push(tint.r,tint.g,tint.b);
  }
  for(let i=0;i<6;i++) {
    const l=point(i,.26,.056),r=point(i+1,.26,.056);
    const a=point(i,.154,.197),b=point(i+1,.154,.197);
    triangle([0,-.293,0],r,l,[0x1469b6,0x3ae8ff,0x1e96dc][i%3]);
    triangle(l,r,b,i%2?0x4cddff:0x98faff);
    triangle(l,b,a,i%2?0xe3ffff:0x52e7ff);
    triangle(a,b,[0,.2,0],0xdfffff);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  return geo;
}
const crystalGeo = cutCrystal();
const glowGeo = new THREE.RingGeometry(.385,.446,24);
// 教学晶石专用：醒目竖直光柱；普通晶石用更细通透光柱，防拒马遮挡且不盖狼轮廓
const beamGeo = new THREE.CylinderGeometry(0.05, 0.16, 3.4, 12, 1, true);
beamGeo.translate(0, 1.7, 0);
const thinBeamGeo = new THREE.CylinderGeometry(0.025, 0.08, 2.2, 8, 1, true);
thinBeamGeo.translate(0, 1.1, 0);

const sharedCrystalMat = new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false});
const sharedGlowMat = new THREE.MeshBasicMaterial({
  color: 0xffa040,
  transparent: true,
  opacity: 0.52,
  side: THREE.DoubleSide,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
});
const sharedThinBeamMat = new THREE.MeshBasicMaterial({
  color: 0x7bf5ff,
  transparent: true,
  opacity: 0.19,
  side: THREE.DoubleSide,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
});

export function createLootSystem(scene) {
  const crystals = [];
  // 教学晶石自然过期（没被抓）时回调，交给上层决定是否补一颗
  let onExpire = null;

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

  function spawnCrystal(x, z, value, opts = {}) {
    const cx = Math.max(-2.6, Math.min(2.6, x));
    const cz = Math.min(-1.0, z);
    // 同屏超过 20 颗普通晶石时，合并面值到最近一颗，兼顾满屏爽感与清晰度
    if (!opts.tutorial && crystals.length >= 20) {
      let nearest = null, bestD = Infinity;
      for (const c of crystals) {
        if (c.hooked || c.tutorial || c.flying || c.crow) continue;
        const d = (c.mesh.position.x - cx) ** 2 + (c.mesh.position.z - cz) ** 2;
        if (d < bestD) { bestD = d; nearest = c; }
      }
      if (nearest) {
        nearest.value += value;
        nearest.life = Math.max(nearest.life, CRYSTAL_LIFE);
        const nextScale = Math.min(1.38, nearest.mesh.scale.x + 0.08);
        nearest.mesh.scale.setScalar(nextScale);
        nearest.glow.scale.setScalar(nextScale);
        return;
      }
    }
    const scale = opts.scale ?? 1;
    const life = opts.life ?? CRYSTAL_LIFE;
    const isTut = !!opts.tutorial;
    const mat = isTut ? sharedCrystalMat.clone() : sharedCrystalMat;
    if (isTut) mat.transparent=true;
    const mesh = new THREE.Mesh(crystalGeo, mat);
    mesh.position.set(cx, 0.5, cz);
    mesh.scale.setScalar(scale);
    const glowMat = isTut
      ? new THREE.MeshBasicMaterial({
          color: 0xffa040, transparent: true, opacity: 0.55,
          side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false,
        })
      : sharedGlowMat;
    const glow = new THREE.Mesh(glowGeo, glowMat);
    glow.rotation.x = -Math.PI / 2;
    glow.position.set(mesh.position.x, 0.05, mesh.position.z);
    glow.scale.setScalar(scale);
    scene.add(mesh);
    scene.add(glow);

    let beam = null;
    if (opts.beam) {
      const bGeo = isTut ? beamGeo : thinBeamGeo;
      const bMat = isTut
        ? new THREE.MeshBasicMaterial({
            color: 0xffc070, transparent: true, opacity: 0.5,
            side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false,
          })
        : sharedThinBeamMat;
      beam = new THREE.Mesh(bGeo, bMat);
      beam.position.set(mesh.position.x, 0.05, mesh.position.z);
      scene.add(beam);
    }

    crystals.push({ mesh, glow, beam, mat, value, life, hooked: false, tutorial: isTut, shared: !isTut });
  }

  function removeCrystal(c) {
    scene.remove(c.mesh);
    scene.remove(c.glow);
    if (c.beam) {
      scene.remove(c.beam);
      if (!c.shared) c.beam.material.dispose();
    }
    if (!c.shared) {
      c.mat.dispose();
      c.glow.material.dispose();
    }
    const idx = crystals.indexOf(c);
    if (idx >= 0) crystals.splice(idx, 1);
  }

  // 返回屏幕上距离点击点最近、且在 maxPx 内的地面晶石；tutorialBoost 时教学晶石的判定范围放宽
  function findTapTarget(camera, sx, sy, maxPx, tutorialBoost = false) {
    let best = null;
    let bestD = Infinity;
    for (const c of crystals) {
      if (c.hooked || c.flying || c.crow) continue;
      tmp.copy(c.mesh.position).project(camera);
      if (tmp.z > 1 || tmp.z < -1) continue;
      const px = (tmp.x * 0.5 + 0.5) * window.innerWidth;
      const py = (-tmp.y * 0.5 + 0.5) * window.innerHeight;
      // 光柱也是可点击目标；远处玩家往往点中发亮的柱身，而不是雪地上的根部。
      let dx=px-sx, dy=py-sy;
      if (c.beam) {
        tmp.copy(c.beam.position);
        tmp.y+=3.4;
        tmp.project(camera);
        const vx=(tmp.x*.5+.5)*window.innerWidth-px;
        const vy=(.5-tmp.y*.5)*window.innerHeight-py;
        const t=THREE.MathUtils.clamp(-(dx*vx+dy*vy)/(vx*vx+vy*vy || 1),0,1);
        dx+=t*vx; dy+=t*vy;
      }
      const d = dx*dx+dy*dy;
      const limit = tutorialBoost && c.tutorial ? maxPx * 2.2 : maxPx;
      if (d <= limit * limit && d < bestD) {
        bestD = d;
        best = c;
      }
    }
    return best;
  }

  function startHook(crystal, fromWorld) {
    if (hook) return false;
    crystal.hooked = true;
    crystal.mesh.visible = true;
    crystal.glow.visible = true;
    if (crystal.beam) crystal.beam.visible = false;
    if (!crystal.shared) {
      crystal.mat.opacity = 1;
      crystal.glow.material.opacity = 0.55;
    }
    hook = { crystal, t: 0, from: fromWorld.clone(), start: crystal.mesh.position.clone() };
    hookLine.visible = true;
    return true;
  }

  function preserveCrystal(crystal, minLife = 0.8) {
    if (!crystal || crystal.hooked || crystal.flying || crystal.crow || crystal.tutorial) return;
    if (crystal.life < minLife) crystal.life = minLife;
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
      if (c.flying) {
        c.flying.t += dt / (c.flying.duration || 0.36);
        const k = Math.max(0, Math.min(1, c.flying.t));
        c.mesh.position.copy(c.flying.start).lerp(handWorld, k * k);
        if (c.flying.arc) c.mesh.position.y += Math.sin(k * Math.PI) * c.flying.arc;
        if (k >= 1) {
          const value = c.value;
          const pos = c.flying.start.clone();
          removeCrystal(c);
          onCollect(value, pos);
        }
        continue;
      }
      if (c.hooked) {
        if (c.beam) c.beam.visible = false;
        continue;
      }
      if (!c.crow) c.life -= dt;
      c.mesh.position.y = c.mesh.scale.x * (0.5 + Math.sin(elapsed * 3 + i) * 0.08);
      // 最后 1.5 秒闪烁提示即将消失（共享材质用 visible 闪烁，避免互相干扰）
      const blinkOn = c.life >= 1.5 || Math.sin(elapsed * 22) > 0;
      if (c.shared) {
        c.mesh.visible = blinkOn;
        c.glow.visible = blinkOn;
        if (c.beam) c.beam.visible = blinkOn;
      } else {
        const blink = blinkOn ? 1 : 0.25;
        c.mat.opacity = blink;
        c.glow.material.opacity = 0.55 * blink;
        if (c.beam) {
          c.beam.material.opacity = (0.34 + 0.16 * Math.sin(elapsed * 5)) * blink;
          c.beam.rotation.y += dt * 0.6;
        }
      }
      if (c.life <= 0) {
        const wasTutorial = c.tutorial;
        removeCrystal(c);
        if (wasTutorial && onExpire) onExpire();
      }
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
        const pos = hook.start.clone();
        removeCrystal(c);
        hook = null;
        hookLine.visible = false;
        onCollect(value, pos);
      }
    }
  }

  function startAutoCollect() {
    let started = 0;
    for (const c of crystals) {
      if (c.hooked || c.tutorial || c.flying || c.crow) continue;
      c.flying = { t: -started * 0.14, start: c.mesh.position.clone() };
      c.mesh.visible = true;
      c.glow.visible = false;
      if (c.beam) c.beam.visible = false;
      started++;
    }
    return started;
  }

  function loose() {
    return crystals.filter(c=>!c.hooked && !c.tutorial && !c.flying && !c.crow);
  }
  function nearby(center){
    const d=c=>(center.x-c.mesh.position.x)**2+(center.z-c.mesh.position.z)**2;
    return loose().filter(c=>d(c)<=25).sort((a,b)=>d(a)-d(b));
  }
  function magnetTarget() {
    const free=loose();
    return free.length>=2 && free.find(c=>nearby(c.mesh.position).length>=2);
  }
  function magnet(center) {
    if(!center) return 0;
    let collected=0;
    for(const c of nearby(center).slice(0,4)){
      c.flying = {
        t: -collected * 0.055,
        start: c.mesh.position.clone(),
        duration: 0.28,
        arc: 0.65,
      };
      c.mesh.visible = true;
      c.glow.visible = false;
      if (c.beam) c.beam.visible = false;
      collected++;
    }
    return collected;
  }

  function gatherForCrow(exclude, limit=3) {
    const pickups=loose().filter(c=>c!==exclude && c.life<4.65)
      .sort((a,b)=>a.life-b.life).slice(0,limit);
    return pickups.map(c=>{
      c.crow=true;
      c.mesh.visible=true;
      c.glow.visible=true;
      return { crystal:c,pos:c.mesh.position.clone(),value:c.value };
    });
  }
  function collectForCrow(pickup) {
    if(!pickup?.crystal.crow || !crystals.includes(pickup.crystal)) return false;
    removeCrystal(pickup.crystal);
    return true;
  }
  function protectLoose() {
    for(const c of loose()) c.life=Math.max(c.life,2.6);
  }
  function count() {
    return crystals.length;
  }

  // 教学晶石（还没被钩住的），供屏幕标记定位
  function tutorialCrystal() {
    for (const c of crystals) {
      if (c.tutorial && !c.hooked) return c;
    }
    return null;
  }

  function hookBusy() {
    return !!hook;
  }

  function setOnExpire(fn) {
    onExpire = fn;
  }

  function clear() {
    while (crystals.length) removeCrystal(crystals[0]);
    hook = null;
    hookLine.visible = false;
  }

  return { available:c=>crystals.includes(c) && !c.hooked && !c.flying && !c.crow, loose, preserveCrystal, startAutoCollect, magnet, magnetTarget, gatherForCrow, collectForCrow, protectLoose, spawnCrystal, findTapTarget, startHook, update, count, tutorialCrystal, hookBusy, setOnExpire, clear };
}
