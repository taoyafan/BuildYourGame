import * as THREE from '../node_modules/three/build/three.module.min.js';

export const SPEAR_GRAVITY = -16.0;

const shaftMat = new THREE.MeshStandardMaterial({
  color: 0x6f4a2e,
  roughness: 0.82,
  flatShading: true,
});

const wrapMat = new THREE.MeshStandardMaterial({
  color: 0x2c1d16,
  roughness: 0.9,
  flatShading: true,
});

const tipMat = new THREE.MeshStandardMaterial({
  color: 0xffd78c,
  emissive: 0xff9b38,
  emissiveIntensity: 1.65,
  roughness: 0.25,
  metalness: 0.45,
  flatShading: true,
});

const fletchMat = new THREE.MeshStandardMaterial({
  color: 0xffa64d,
  emissive: 0xff7b24,
  emissiveIntensity: 0.9,
  roughness: 0.4,
  side: THREE.DoubleSide,
});

/**
 * 创建微光标枪模型（统一规范：质心在原点，+Z 为矛尖朝向，总长约 1.85m）
 */
export function createSpearMesh(options = {}) {
  const isCharged = !!options.charged;
  const group = new THREE.Group();

  // 木杆
  const shaftGeo = new THREE.CylinderGeometry(0.022, 0.028, 1.45, 6);
  shaftGeo.rotateX(Math.PI / 2);
  const shaft = new THREE.Mesh(shaftGeo, shaftMat);
  shaft.castShadow = true;
  group.add(shaft);

  // 握柄缠布
  const wrapGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.26, 6);
  wrapGeo.rotateX(Math.PI / 2);
  const wrap = new THREE.Mesh(wrapGeo, wrapMat);
  wrap.position.z = -0.08;
  group.add(wrap);

  // 暖金发光棱面矛尖（+Z）
  const localTipMat = isCharged
    ? new THREE.MeshStandardMaterial({
        color: 0xfff5d6,
        emissive: 0xffd266,
        emissiveIntensity: 3.4,
        roughness: 0.15,
        metalness: 0.5,
        flatShading: true,
      })
    : tipMat;

  const tipGeo = new THREE.ConeGeometry(isCharged ? 0.068 : 0.056, isCharged ? 0.44 : 0.38, 4);
  tipGeo.rotateX(Math.PI / 2);
  const tip = new THREE.Mesh(tipGeo, localTipMat);
  tip.position.z = 0.88;
  group.add(tip);

  // 护手菱环
  const collar = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), localTipMat);
  collar.scale.set(1, 1, 0.5);
  collar.position.z = 0.70;
  group.add(collar);

  // 发光尾羽（便于空中追踪轨迹和雪地插标校准）
  const finGeo = new THREE.PlaneGeometry(0.14, 0.28);
  const fin1 = new THREE.Mesh(finGeo, fletchMat);
  fin1.rotation.x = Math.PI / 2;
  fin1.position.z = -0.62;
  group.add(fin1);

  const fin2 = new THREE.Mesh(finGeo, fletchMat);
  fin2.rotation.x = Math.PI / 2;
  fin2.rotation.z = Math.PI / 2;
  fin2.position.z = -0.62;
  group.add(fin2);

  return group;
}

/**
 * 为第一人称手持标枪添加程序化蓄力特效（聚能环 + 汇聚光粒 + 满蓄力爆闪）
 */
export function createChargeEffect(parentSpearMesh) {
  const fxRoot = new THREE.Group();
  fxRoot.position.set(0, 0, 0.86);
  parentSpearMesh.add(fxRoot);

  // 1. 矛尖聚能核心微光（克制小巧，绝不遮挡弹道与视野）
  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xffdf85,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.038, 1), coreMat);
  fxRoot.add(core);

  // 2. 向内收缩的小聚能环
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xffbe55,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.055, 0.072, 20), ringMat);
  fxRoot.add(ring);

  // 3. 满蓄力瞬间轻量闪环
  const burstMat = new THREE.MeshBasicMaterial({
    color: 0xfff3c4,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const burstRing = new THREE.Mesh(new THREE.RingGeometry(0.05, 0.072, 20), burstMat);
  fxRoot.add(burstRing);

  // 4. 向矛尖汇聚的细小火星
  const pCount = 10;
  const pGeo = new THREE.BufferGeometry();
  const pPos = new Float32Array(pCount * 3);
  const seeds = [];
  for (let i = 0; i < pCount; i++) {
    seeds.push({
      angle: (i / pCount) * Math.PI * 2 + Math.random() * 0.5,
      radius: 0.11 + Math.random() * 0.14,
      zOff: (Math.random() - 0.5) * 0.18,
      phase: Math.random(),
    });
  }
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  const pMat = new THREE.PointsMaterial({
    color: 0xffdc80,
    size: 0.024,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const particles = new THREE.Points(pGeo, pMat);
  fxRoot.add(particles);

  let burstTimer = 0;

  function triggerReadyBurst() {
    burstTimer = 1.0;
  }

  function update(dt, progress, isActive, isReady, elapsed) {
    fxRoot.visible = isActive || burstTimer > 0;
    if (!fxRoot.visible) return;

    if (isActive) {
      // 克制的矛尖微光脉动
      const pulse = isReady ? 1 + Math.sin(elapsed * 20) * 0.14 : 0.6 + progress * 0.45;
      core.scale.setScalar((0.6 + progress * 0.55) * pulse);
      coreMat.opacity = isReady ? 0.6 : progress * 0.36;
      coreMat.color.setHex(isReady ? 0xfff3c8 : 0xffbd52);

      // 细环向内收紧
      const rScale = isReady ? 0.85 + Math.sin(elapsed * 14) * 0.08 : 1.45 - progress * 0.65;
      ring.scale.setScalar(rScale);
      ring.rotation.z = elapsed * (isReady ? 4.5 : 2.2);
      ringMat.opacity = isReady ? 0.48 : Math.min(0.36, progress * 0.45);
      ringMat.color.setHex(isReady ? 0xfff0b5 : 0xffad42);

      // 细小火星吸入矛尖
      const arr = pGeo.attributes.position.array;
      for (let i = 0; i < pCount; i++) {
        const s = seeds[i];
        s.phase = (s.phase + dt * (1.2 + progress * 1.6)) % 1;
        const k = 1 - s.phase;
        const ang = s.angle + s.phase * 2.2;
        arr[i * 3] = Math.cos(ang) * s.radius * k;
        arr[i * 3 + 1] = Math.sin(ang) * s.radius * k;
        arr[i * 3 + 2] = s.zOff * k;
      }
      pGeo.attributes.position.needsUpdate = true;
      pMat.opacity = isReady ? 0.55 : progress * 0.45;
      pMat.color.setHex(isReady ? 0xfff4c2 : 0xffcf6b);
    } else {
      coreMat.opacity = 0;
      ringMat.opacity = 0;
      pMat.opacity = 0;
    }

    if (burstTimer > 0) {
      burstTimer = Math.max(0, burstTimer - dt * 4.2);
      const t = 1 - burstTimer;
      burstRing.scale.setScalar(0.8 + t * 1.65);
      burstMat.opacity = burstTimer * 0.52;
    } else {
      burstMat.opacity = 0;
    }
  }

  return { update, triggerReadyBurst };
}

/**
 * 根据蓄力进度计算当前有效角散布半角（光锥渲染与实际发射共用同一公式，保证 100% 所见即所得）
 */
export function getEffectiveSpread(baseAngle, chargeProgress = 0, isReady = false) {
  if (baseAngle <= 0) return 0;
  const mul = isReady ? 0.35 : 1.0 - Math.max(0, Math.min(1, chargeProgress)) * 0.35;
  return baseAngle * mul;
}

/**
 * 弧形半透明柔光锥（靠近矛尖极窄，随距离按真实散布角平滑张开，自动越过抛物线最高点并向下弯折）。
 * 默认（0 级）即为最终形态：暖金锥体 + 中心亮芯弧线 + 末端一直画到地面，或被物体（狼 / 静态物件）截断。
 * 截断取「中心线与胶囊链的首个交点」，整束光在该处断掉，锥体自然形成一个垂直切向的断面圈。
 */
export function createAimConeGuide(scene, config = {}) {
  const state = {
    maxGroundFrac: config.maxGroundFrac ?? 1.0,
    startRadius: config.startRadius ?? 0.004,
    spreadAngle: config.spreadAngle ?? 0.015,
    segments: config.segments ?? 28,
    radialSegments: config.radialSegments ?? 14,
    lastHitT: Infinity,
    // 末端信息（供教学期高亮圈定位）：位置、切向、半径、是否被物体截断
    endPoint: new THREE.Vector3(),
    endTangent: new THREE.Vector3(0, 0, -1),
    endRadius: 0,
    endBlocked: false,
  };

  const segs = state.segments;
  const rSegs = state.radialSegments;
  const stride = rSegs + 1;
  const vertCount = (segs + 1) * stride;

  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices = [];

  for (let i = 0; i <= segs; i++) {
    const v = i / segs;
    for (let j = 0; j <= rSegs; j++) {
      const u = j / rSegs;
      const idx2 = (i * stride + j) * 2;
      uvs[idx2] = u;
      uvs[idx2 + 1] = v;

      if (i < segs && j < rSegs) {
        const a = i * stride + j;
        const b = a + 1;
        const c = (i + 1) * stride + j;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);

  // 自定义体积柔光锥着色器：全程保持清晰，不在末端渐隐（末端要么落地、要么被物体截断）
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(0xffcb5c) },
      uCoreColor: { value: new THREE.Color(0xffffff) },
      uOpacity: { value: 0.5 },
      uApexT: { value: 1.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vViewNormal;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform vec3 uCoreColor;
      uniform float uOpacity;
      uniform float uApexT;
      varying vec2 vUv;
      varying vec3 vViewNormal;
      varying vec3 vViewDir;
      void main() {
        float t = vUv.y;
        // 视向边缘柔和羽化 + 中心轴一丝清晰主线，通透不遮挡目标
        float facing = abs(dot(normalize(vViewNormal), normalize(vViewDir)));
        float softBody = pow(facing, 1.75);
        float centerLine = pow(facing, 5.2) * 0.48;
        // uApexT 固定为 1：末端不再按「过顶点」淡出，落点/截断面始终可见
        float postApex = clamp((t - uApexT) / 0.08, 0.0, 1.0);
        float farFade = pow(1.0 - postApex, 1.45);
        float alpha = (softBody + centerLine) * farFade * uOpacity;
        vec3 col = mix(uColor, uCoreColor, pow(facing, 3.2));
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.visible = false;
  scene.add(mesh);

  // 中心亮芯弧线（默认形态自带，不再分级解锁）
  const spinePositions = new Float32Array((segs + 1) * 3);
  const spineGeo = new THREE.BufferGeometry();
  spineGeo.setAttribute('position', new THREE.BufferAttribute(spinePositions, 3));
  const spineMat = new THREE.LineBasicMaterial({
    color: 0xffe494,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const spineLine = new THREE.Line(spineGeo, spineMat);
  spineLine.frustumCulled = false;
  spineLine.visible = false;
  scene.add(spineLine);

  const pt = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const upRef = new THREE.Vector3(0, 1, 0);
  const altRef = new THREE.Vector3(1, 0, 0);
  const rightVec = new THREE.Vector3();
  const upVec = new THREE.Vector3();
  const radialDir = new THREE.Vector3();

  // ---- 胶囊链求交（中心线 vs 狼身躯干/头颈）----
  const probe = new THREE.Vector3();
  const segVec = new THREE.Vector3();
  const toProbe = new THREE.Vector3();
  const closest = new THREE.Vector3();

  function segPointDistSq(p, a, b) {
    segVec.subVectors(b, a);
    toProbe.subVectors(p, a);
    const len2 = segVec.lengthSq();
    let k = len2 > 1e-9 ? toProbe.dot(segVec) / len2 : 0;
    if (k < 0) k = 0;
    else if (k > 1) k = 1;
    closest.copy(a).addScaledVector(segVec, k);
    return p.distanceToSquared(closest);
  }

  function sampleAt(origin, velocity, t, out) {
    out.set(
      origin.x + velocity.x * t,
      Math.max(0.02, origin.y + velocity.y * t + 0.5 * SPEAR_GRAVITY * t * t),
      origin.z + velocity.z * t
    );
    return out;
  }

  function hitsAny(p, blockers) {
    for (let i = 0; i < blockers.length; i++) {
      const bl = blockers[i];
      if (
        p.x < bl.minX || p.x > bl.maxX ||
        p.y < bl.minY || p.y > bl.maxY ||
        p.z < bl.minZ || p.z > bl.maxZ
      ) {
        continue;
      }
      if (segPointDistSq(p, bl.a, bl.b) <= bl.r * bl.r) return true;
    }
    return false;
  }

  function firstContactTime(origin, velocity, tMax, blockers) {
    const speed = Math.sqrt(
      velocity.x * velocity.x + velocity.y * velocity.y + velocity.z * velocity.z
    );
    const steps = Math.max(12, Math.min(160, Math.ceil((speed * tMax) / 0.25)));
    const dt = tMax / steps;
    for (let i = 1; i <= steps; i++) {
      const t = i * dt;
      sampleAt(origin, velocity, t, probe);
      if (!hitsAny(probe, blockers)) continue;
      // 二分细化到 1cm 级，避免末端突然跳一格
      let lo = (i - 1) * dt;
      let hi = t;
      for (let k = 0; k < 7; k++) {
        const mid = (lo + hi) * 0.5;
        sampleAt(origin, velocity, mid, probe);
        if (hitsAny(probe, blockers)) hi = mid;
        else lo = mid;
      }
      return hi;
    }
    return Infinity;
  }

  function setSpec({ maxGroundFrac, startRadius, spreadAngle }) {
    if (typeof maxGroundFrac === 'number') state.maxGroundFrac = maxGroundFrac;
    if (typeof startRadius === 'number') state.startRadius = startRadius;
    if (typeof spreadAngle === 'number') state.spreadAngle = spreadAngle;
  }

  function update(origin, velocity, visible, chargeProgress = 0, isReady = false, blockers = null) {
    mesh.visible = visible;
    spineLine.visible = visible;
    if (!visible) {
      state.lastHitT = Infinity;
      return;
    }

    // 有效散布角与实际发射完全一致，确保每发标枪 100% 落在可见圆锥之内
    const effSpread = getEffectiveSpread(state.spreadAngle, chargeProgress, isReady);
    const tanSpread = Math.tan(effSpread);

    if (isReady) {
      // 蓄满=贯穿矛，整条瞄准线换成醒目的亮红色，和未蓄满的暖金一眼可分
      mat.uniforms.uColor.value.setHex(0xff2e18);
      mat.uniforms.uCoreColor.value.setHex(0xff7a4a);
      mat.uniforms.uOpacity.value = 0.78;
      spineMat.color.setHex(0xff3d1f);
      spineMat.opacity = 1.0;
    } else {
      mat.uniforms.uColor.value.setHex(0xffcb5c);
      mat.uniforms.uCoreColor.value.setHex(0xffffff);
      mat.uniforms.uOpacity.value = 0.5 + chargeProgress * 0.1;
      spineMat.color.setHex(0xffe494);
      spineMat.opacity = 0.85;
    }

    const g = -SPEAR_GRAVITY;
    const tApex = Math.max(0, velocity.y / g);
    const tGround =
      (velocity.y + Math.sqrt(Math.max(0, velocity.y * velocity.y + 2 * g * Math.max(0.05, origin.y)))) / g;
    const speed = velocity.length();

    // 末端：优先取与物体的首个交点，否则一直画到地面
    let displayDuration = Math.max(0.08, tGround * state.maxGroundFrac);
    let hitT = Infinity;
    if (blockers && blockers.length > 0) {
      hitT = firstContactTime(origin, velocity, displayDuration, blockers);
    }
    if (hitT < Infinity) {
      const prev = state.lastHitT;
      // 同一目标上连续命中才平滑；换目标/刚命中时直接贴合，避免光柱拖在狼身后
      if (prev < Infinity && Math.abs(hitT - prev) * speed < 0.6) {
        displayDuration = prev + (hitT - prev) * 0.4;
      } else {
        displayDuration = hitT;
      }
      state.lastHitT = hitT;
    } else {
      state.lastHitT = Infinity;
    }
    if (displayDuration > tGround) displayDuration = tGround;
    mat.uniforms.uApexT.value = 1.0;

    const posArr = geo.attributes.position.array;
    const normArr = geo.attributes.normal.array;
    const spineArr = spineGeo.attributes.position.array;
    const dtStep = displayDuration / segs;

    for (let i = 0; i <= segs; i++) {
      const t = i * dtStep;
      pt.set(
        origin.x + velocity.x * t,
        Math.max(0.06, origin.y + velocity.y * t + 0.5 * SPEAR_GRAVITY * t * t),
        origin.z + velocity.z * t
      );
      spineArr[i * 3] = pt.x;
      spineArr[i * 3 + 1] = pt.y;
      spineArr[i * 3 + 2] = pt.z;

      tangent.set(velocity.x, velocity.y + SPEAR_GRAVITY * t, velocity.z).normalize();

      const ref = Math.abs(tangent.y) > 0.95 ? altRef : upRef;
      rightVec.crossVectors(tangent, ref).normalize();
      upVec.crossVectors(rightVec, tangent).normalize();

      // 真实物理圆锥：靠近矛尖极窄，随飞行距离线性张开，100% 覆盖实际散布范围
      const dist = speed * t;
      const radius = state.startRadius + dist * tanSpread * 1.04;

      for (let j = 0; j <= rSegs; j++) {
        const theta = (j / rSegs) * Math.PI * 2;
        const c = Math.cos(theta);
        const s = Math.sin(theta);

        radialDir
          .set(0, 0, 0)
          .addScaledVector(rightVec, c)
          .addScaledVector(upVec, s);

        const idx3 = (i * stride + j) * 3;
        posArr[idx3] = pt.x + radialDir.x * radius;
        posArr[idx3 + 1] = pt.y + radialDir.y * radius;
        posArr[idx3 + 2] = pt.z + radialDir.z * radius;

        normArr[idx3] = radialDir.x;
        normArr[idx3 + 1] = radialDir.y;
        normArr[idx3 + 2] = radialDir.z;
      }

      if (i === segs) {
        state.endPoint.copy(pt);
        state.endTangent.copy(tangent);
        state.endRadius = radius;
      }
    }
    state.endBlocked = hitT < Infinity;

    geo.attributes.position.needsUpdate = true;
    geo.attributes.normal.needsUpdate = true;
    spineGeo.attributes.position.needsUpdate = true;
  }

  return { update, setSpec, spec: state };
}
/**
 * 飞行中的标枪光带拖尾
 */
export function createSpearTrail(scene, isCharged = false) {
  const maxPts = isCharged ? 20 : 14;
  const positions = new Float32Array(maxPts * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.LineBasicMaterial({
    color: isCharged ? 0xff2e18 : 0xffbd59,
    transparent: true,
    opacity: isCharged ? 1.0 : 0.75,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const line = new THREE.Line(geo, mat);
  line.frustumCulled = false;
  scene.add(line);

  const history = [];

  function push(pos) {
    history.unshift(pos.clone());
    if (history.length > maxPts) history.pop();
    const arr = geo.attributes.position.array;
    for (let i = 0; i < maxPts; i++) {
      const p = history[Math.min(i, history.length - 1)];
      arr[i * 3] = p.x;
      arr[i * 3 + 1] = p.y;
      arr[i * 3 + 2] = p.z;
    }
    geo.attributes.position.needsUpdate = true;
  }

  function setFlaming() {
    mat.color.setHex(0xff5e1f);
    mat.opacity = 1.0;
  }

  function dispose() {
    scene.remove(line);
    geo.dispose();
    mat.dispose();
  }

  return { push, setFlaming, dispose };
}

const flameTipMat = new THREE.MeshStandardMaterial({
  color: 0xffe49e,
  emissive: 0xff4d14,
  emissiveIntensity: 3.6,
  roughness: 0.15,
  flatShading: true,
});

/**
 * 飞行途中穿过烈焰门时，实时点燃标枪模型（矛尖爆红金光 + 尾羽燃火）
 */
export function igniteSpearMesh(mesh) {
  mesh.traverse((child) => {
    if (child.isMesh && child.position.z > 0.5) {
      child.material = flameTipMat;
      child.scale.setScalar(1.25);
    }
  });
}
