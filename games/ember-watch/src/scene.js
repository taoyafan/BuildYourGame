import * as THREE from '../node_modules/three/build/three.module.min.js';
import { getSnowTextures, getWoodTextures } from './textures.js';

/**
 * 为未来肉鸽/招人/塔防预留的场景世界坐标槽位（单位：米，+Z 朝向哨台，-Z 朝向远方雾林）
 */
export const OUTPOST_SLOTS = {
  playerEye: new THREE.Vector3(0, 2.9, 6.2),
  // 同伴站位（哨台前左右两侧，竖屏 390×844 / FOV 76 下均在画面内）
  allies: [
    new THREE.Vector3(-1.7, 0, 0.1),
    new THREE.Vector3(1.7, 0, 0.1),
    new THREE.Vector3(-2.3, 0, -0.7),
    new THREE.Vector3(2.3, 0, -0.7),
  ],
  // 未来塔防/防线建造格（木栅栏、拒马、篝火台、箭塔）
  defenses: [
    new THREE.Vector3(-3.2, 0, -2.5),
    new THREE.Vector3(0, 0, -3.0),
    new THREE.Vector3(3.2, 0, -2.5),
    new THREE.Vector3(-4.4, 0, -9.5),
    new THREE.Vector3(4.4, 0, -9.5),
  ],
};

function createSnowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#cad9ef';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3400; i++) {
    const v = 180 + Math.floor(Math.random() * 72);
    ctx.fillStyle = `rgba(${v},${v + 8},${Math.min(255, v + 18)},0.34)`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(24, 24);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 构建第 1 章场景：雪原松林 2.2m 微高台哨站
 */
export function buildSnowOutpostScene(scene) {
  scene.background = new THREE.Color(0x0d1729);
  scene.fog = new THREE.FogExp2(0x101e36, 0.025);

  // 冷暖主光源：冷月光 + 半球环境光 + 暖金篝火
  const hemiLight = new THREE.HemisphereLight(0x88b6ec, 0x182334, 0.72);
  scene.add(hemiLight);

  const moonLight = new THREE.DirectionalLight(0xaad2ff, 1.5);
  moonLight.position.set(14, 24, 12);
  moonLight.castShadow = true;
  moonLight.shadow.mapSize.set(1024, 1024);
  moonLight.shadow.camera.near = 2;
  moonLight.shadow.camera.far = 90;
  const d = 26;
  moonLight.shadow.camera.left = -d;
  moonLight.shadow.camera.right = d;
  moonLight.shadow.camera.top = d;
  moonLight.shadow.camera.bottom = -d;
  moonLight.shadow.bias = -0.0006;
  scene.add(moonLight);

  // 左右双暖色火盆/篝火（提供强烈的暖色近景安全感与冷暖对比）
  const leftFireLight = new THREE.PointLight(0xff8a36, 5.4, 18, 1.4);
  leftFireLight.position.set(-1.15, 1.55, 3.0);
  scene.add(leftFireLight);

  const rightFireLight = new THREE.PointLight(0xff7b2e, 3.6, 15, 1.5);
  rightFireLight.position.set(1.15, 1.55, 3.0);
  scene.add(rightFireLight);

  // ==========================================
  // 1. 起伏雪道（中间宽 12m 平坦迎敌雪道，两侧缓坡）
  // ==========================================
  const groundGeo = new THREE.PlaneGeometry(110, 120, 56, 60);
  groundGeo.rotateX(-Math.PI / 2);
  const gPos = groundGeo.attributes.position;
  for (let i = 0; i < gPos.count; i++) {
    const x = gPos.getX(i);
    const z = gPos.getZ(i);
    const sideFactor = Math.min(1, Math.max(0, (Math.abs(x) - 5.5) / 11));
    const h =
      (Math.sin(x * 0.19) * Math.cos(z * 0.15) * 1.45 + Math.sin(z * 0.42) * 0.18) * sideFactor;
    gPos.setY(i, h);
  }
  const flatGroundGeo = groundGeo.toNonIndexed();
  flatGroundGeo.computeVertexNormals();
  const snowTex = getSnowTextures(24);
  const groundMat = new THREE.MeshStandardMaterial({
    map: snowTex.map,
    bumpMap: snowTex.bumpMap,
    bumpScale: 0.14,
    color: 0xc2d5ec,
    roughness: 0.88,
    metalness: 0.03,
    flatShading: true,
  });
  const ground = new THREE.Mesh(flatGroundGeo, groundMat);
  ground.position.z = -24;
  ground.receiveShadow = true;
  scene.add(ground);

  // ==========================================
  // 2. 哨台胸墙 & 火盆（前景代入感）
  // ==========================================
  const woodTex = getWoodTextures(2, 2);
  const woodMat = new THREE.MeshStandardMaterial({
    map: woodTex.map,
    bumpMap: woodTex.bumpMap,
    bumpScale: 0.08,
    color: 0x6b4b34,
    roughness: 0.88,
    flatShading: true,
  });
  const darkWoodMat = new THREE.MeshStandardMaterial({
    map: woodTex.map,
    color: 0x452d1e,
    roughness: 0.92,
    flatShading: true,
  });
  const snowCapMat = new THREE.MeshStandardMaterial({
    color: 0xd0e2f7,
    roughness: 0.9,
    flatShading: true,
  });

  // 哨台前胸墙横木（在镜头底部刚好露出一截，给玩家“站在高台后守营”的空间感）
  const parapet = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.24, 0.28), woodMat);
  parapet.position.set(0, 1.66, 4.7);
  parapet.castShadow = true;
  parapet.receiveShadow = true;
  scene.add(parapet);

  // 两侧火盆（暖金火焰）
  const flames = [];
  const brazierMat = new THREE.MeshStandardMaterial({
    color: 0x2a2f3a,
    roughness: 0.6,
    metalness: 0.45,
    flatShading: true,
  });
  const flameOuterMat = new THREE.MeshBasicMaterial({ color: 0xff8529 });
  const flameInnerMat = new THREE.MeshBasicMaterial({ color: 0xffdc73 });

  for (const bx of [-1.15, 1.15]) {
    const brazier = new THREE.Group();
    brazier.position.set(bx, 0, 3.0);

    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 1.1, 6), darkWoodMat);
    post.position.y = 0.55;
    brazier.add(post);

    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.18, 0.24, 6), brazierMat);
    bowl.position.y = 1.15;
    brazier.add(bowl);

    const fOuter = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.56, 5), flameOuterMat);
    fOuter.position.y = 1.48;
    brazier.add(fOuter);

    const fInner = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.34, 5), flameInnerMat);
    fInner.position.y = 1.42;
    brazier.add(fInner);

    scene.add(brazier);
    flames.push({ fOuter, fInner, phase: bx });
  }

  // ==========================================
  // 3. 道路距离标记石（帮助玩家直觉建立 15m / 30m 抛物线深度感）
  // ==========================================
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x45566d,
    roughness: 0.9,
    flatShading: true,
  });
  const markerSpots = [
    [-5.8, -12, 0.9], [5.8, -12, 0.85],
    [-6.6, -24, 1.2], [6.6, -24, 1.1],
    [-7.4, -36, 1.4], [7.4, -36, 1.35],
  ];
  for (const [rx, rz, rs] of markerSpots) {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rs, 0), rockMat);
    rock.scale.set(1.2, 0.72, 1.0);
    rock.position.set(rx, rs * 0.3, rz);
    rock.rotation.set(rx, rz, 0);
    rock.castShadow = true;
    rock.receiveShadow = true;
    scene.add(rock);
  }

  // ==========================================
  // 4. 低多边形覆雪松林 + 远山剪影
  // ==========================================
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3b2a22, roughness: 0.95, flatShading: true });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x193142, roughness: 0.86, flatShading: true });

  function addPineTree(x, z, scale = 1) {
    const tree = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 1.4, 6), trunkMat);
    trunk.position.y = 0.7;
    trunk.castShadow = true;
    tree.add(trunk);

    for (let tier = 0; tier < 3; tier++) {
      const r = (1.35 - tier * 0.3) * scale;
      const h = (1.65 - tier * 0.22) * scale;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 6), leafMat);
      cone.position.y = (1.5 + tier * 1.05) * scale;
      cone.rotation.y = tier * 0.6;
      cone.castShadow = true;
      tree.add(cone);

      const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.72, h * 0.42, 6), snowCapMat);
      cap.position.y = cone.position.y + h * 0.32;
      cap.rotation.y = cone.rotation.y;
      tree.add(cap);
    }

    tree.position.set(x, 0, z);
    scene.add(tree);
  }

  const treeCoords = [
    [-7.5, -5], [7.8, -6], [-9.2, -14], [8.8, -15],
    [-7.8, -21], [8.2, -22], [-10.5, -30], [10.2, -31],
    [-8.8, -40], [9.4, -41], [-12.5, -48], [12.0, -49],
    [-13.5, -10], [13.5, -11], [-14.0, -25], [14.5, -26],
    [-15.5, -37], [15.5, -38], [-6.8, 3.2], [7.0, 3.0],
  ];
  for (const [tx, tz] of treeCoords) {
    const s = 0.9 + Math.abs(Math.sin(tx * 1.7 + tz * 0.3)) * 0.65;
    addPineTree(tx, tz, s);
  }

  // 远山剪影（增加宏大纵深感）
  const mountainMat = new THREE.MeshStandardMaterial({
    color: 0x162740,
    roughness: 0.95,
    flatShading: true,
  });
  const peaks = [
    [-26, -68, 18, 22], [-8, -74, 22, 26], [14, -72, 20, 24], [32, -66, 17, 20],
  ];
  const peakSnowMat = new THREE.MeshStandardMaterial({
    color: 0x496b96,
    roughness: 0.86,
    flatShading: true,
  });
  for (const [mx, mz, mr, mh] of peaks) {
    const peak = new THREE.Mesh(new THREE.ConeGeometry(mr, mh, 5), mountainMat);
    peak.position.set(mx, mh * 0.42, mz);
    peak.rotation.y = mx * 0.2;
    scene.add(peak);
    const peakCap = new THREE.Mesh(new THREE.ConeGeometry(mr * 0.42, mh * 0.36, 5), peakSnowMat);
    peakCap.position.set(mx, mh * 0.74, mz);
    peakCap.rotation.y = mx * 0.2;
    scene.add(peakCap);
  }

  // ==========================================
  // 5. 飘雪粒子
  // ==========================================
  const snowCount = 320;
  const snowGeo = new THREE.BufferGeometry();
  const snowPos = new Float32Array(snowCount * 3);
  for (let i = 0; i < snowCount; i++) {
    snowPos[i * 3] = (Math.random() - 0.5) * 36;
    snowPos[i * 3 + 1] = Math.random() * 14;
    snowPos[i * 3 + 2] = -Math.random() * 56 + 6;
  }
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const snowPoints = new THREE.Points(
    snowGeo,
    new THREE.PointsMaterial({ color: 0xe3f2ff, size: 0.085, transparent: true, opacity: 0.68 })
  );
  scene.add(snowPoints);

  function updateEnvironment(dt, elapsed) {
    // 篝火摇曳
    leftFireLight.intensity = 4.9 + Math.sin(elapsed * 12) * 0.55 + Math.sin(elapsed * 23) * 0.35;
    rightFireLight.intensity = 3.4 + Math.cos(elapsed * 10.5) * 0.4 + Math.sin(elapsed * 19) * 0.3;

    for (const fl of flames) {
      const p = elapsed * 14 + fl.phase;
      fl.fOuter.scale.set(1 + Math.sin(p) * 0.1, 1 + Math.sin(p * 1.3) * 0.18, 1 + Math.cos(p) * 0.1);
      fl.fInner.scale.set(1 + Math.cos(p * 1.1) * 0.12, 1 + Math.sin(p * 1.7) * 0.2, 1);
    }

    // 飘雪下落
    const arr = snowGeo.attributes.position.array;
    for (let i = 0; i < snowCount; i++) {
      arr[i * 3 + 1] -= dt * 1.45;
      arr[i * 3] += Math.sin(elapsed * 0.9 + i) * dt * 0.35;
      if (arr[i * 3 + 1] < 0) arr[i * 3 + 1] = 14;
    }
    snowGeo.attributes.position.needsUpdate = true;
  }

  return { updateEnvironment };
}
