import { batch } from './facets.js';
import { textureCanvas } from './viewport.js';
import { dressShadowWolf } from './shadow-wolf.js';
import * as THREE from '../node_modules/three/build/three.module.min.js';

/**
 * 程序化生成毛皮方向纹理（颜色微变化 + 凹凸/粗糙度贴图）
 */
function createFurTextures() {
  const size = 256;
  const colorCanvas = textureCanvas();
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d');

  const bumpCanvas = textureCanvas();
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  const grad = cCtx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#5a6069');
  grad.addColorStop(0.5, '#767d87');
  grad.addColorStop(1, '#9ca3ad');
  cCtx.fillStyle = grad;
  cCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // 沿躯干纵向绘制毛发笔触
  for (let i = 0; i < 2400; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const len = 8 + Math.random() * 18;
    const w = 1 + Math.random() * 1.4;
    const bright = Math.random();

    const v = Math.floor(65 + bright * 120);
    cCtx.fillStyle = `rgba(${v},${v + 2},${v + 6},0.28)`;
    cCtx.fillRect(x, y, w, len);

    const bv = Math.floor(80 + bright * 140);
    bCtx.fillStyle = `rgba(${bv},${bv},${bv},0.35)`;
    bCtx.fillRect(x, y, w, len);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 2);

  return { map, bumpMap };
}

/**
 * 构建沿 Z 轴（+Z 朝前，-Z 朝后）放样的蒙皮网格
 * sections: [{ z, y, rx, ry, boneA, boneB, weightB, topPinch }]
 */
function buildLoftedSkinnedMesh(sections, radialSegs, material, flat) {
  const positions = [];
  const uvs = [];
  const skinIndices = [];
  const skinWeights = [];
  const indices = [];

  for (let s = 0; s < sections.length; s++) {
    const sec = sections[s];
    const vCoord = s / (sections.length - 1);
    for (let r = 0; r <= radialSegs; r++) {
      const uCoord = r / radialSegs;
      const theta = uCoord * Math.PI * 2;
      let cx = Math.cos(theta) * sec.rx;
      let cy = Math.sin(theta) * sec.ry;

      // 背部略尖、腹部略收，塑造狼的精悍轮廓
      if (cy > 0 && sec.topPinch) {
        cx *= 1 - sec.topPinch * (cy / (sec.ry || 1));
      }
      if (cy < 0 && sec.bellyLift) {
        cy *= 1 - sec.bellyLift;
      }

      positions.push(cx, sec.y + cy, sec.z);
      uvs.push(uCoord, vCoord);

      const wb = sec.weightB ?? 0;
      const wa = 1 - wb;
      skinIndices.push(sec.boneA, sec.boneB ?? sec.boneA, 0, 0);
      skinWeights.push(wa, wb, 0, 0);
    }
  }

  const stride = radialSegs + 1;
  for (let s = 0; s < sections.length - 1; s++) {
    for (let r = 0; r < radialSegs; r++) {
      const a = s * stride + r;
      const b = a + 1;
      const c = (s + 1) * stride + r;
      const d = c + 1;
      // The torso runs toward +Z, the tail toward -Z. Wind both outward.
      if (sections[s+1].z > sections[s].z) indices.push(a,b,c,b,d,c);
      else indices.push(a,c,b,b,c,d);
    }
  }

  let geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  geo.setIndex(indices);

  if (flat) {
    geo = geo.toNonIndexed();
  }
  geo.computeVertexNormals();

  const mesh = new THREE.SkinnedMesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * 为材质注入边缘冷光（Fresnel Rim），暗影风格下极具辨识度
 */
function applyRimLight(material, rimColorHex, rimPower, rimStrength) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uRimColor = { value: new THREE.Color(rimColorHex) };
    shader.uniforms.uRimPower = { value: rimPower };
    shader.uniforms.uRimStrength = { value: rimStrength };

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      `#include <common>
      uniform vec3 uRimColor;
      uniform float uRimPower;
      uniform float uRimStrength;`
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      `
      vec3 rimViewDir = normalize(vViewPosition);
      float rimFactor = pow(1.0 - saturate(dot(normalize(normal), rimViewDir)), uRimPower);
      gl_FragColor.rgb += uRimColor * rimFactor * uRimStrength;
      #include <dithering_fragment>
      `
    );
  };
  material.needsUpdate = true;
}

/**
 * 创建程序化骨骼蒙皮狼
 * @param {{ style?: 'shadow' | 'realistic', variant?: 'normal' | 'elite' | 'boss', enableEyeLight?: boolean }} options
 */
export function createProceduralWolf(options = {}) {
  const style = options.style || 'shadow';
  const variant = options.variant || 'normal';
  const isKing = variant === 'boss';
  const isElite = variant === 'elite' || isKing;
  const isRealistic = style === 'realistic';
  const flat = !isRealistic;
  // 普通影狼有独立外形（shadow-wolf.js），与精英狼、狼王共用骨架和动作
  const isCommon = flat && !isElite;
  const enableEyeLight = options.enableEyeLight ?? true;

  const root = new THREE.Group();
  const rig = new THREE.Group();
  if (isElite) {
    rig.scale.setScalar(1.22);
  }
  root.add(rig);

  const { map, bumpMap } = isRealistic ? createFurTextures() : {map:null,bumpMap:null};

  const bodyMat = isCommon ? new THREE.MeshStandardMaterial({
    vertexColors: true, side: THREE.DoubleSide, roughness: 0.78, metalness: 0, toneMapped: false,
  }) : new THREE.MeshStandardMaterial({
    map,
    bumpMap,
    bumpScale: isRealistic ? 0.045 : 0.015,
    color: isRealistic ? 0xd5dbe3 : (isElite ? 0x482236 : 0x192d4e),
    roughness: isRealistic ? 0.88 : 0.62,
    metalness: isRealistic ? 0.02 : 0.14,
    flatShading: flat,
  });

  if (!isRealistic) {
    applyRimLight(bodyMat, isElite ? 0xff7052 : 0x6ce5ff, 2.7, isElite ? .68 : isCommon ? .28 : .55);
  } else {
    applyRimLight(bodyMat, 0x9ec5e8, 3.2, 0.22);
  }

  const maneMat = isCommon ? bodyMat : new THREE.MeshStandardMaterial({
    map,
    bumpMap,
    bumpScale: isRealistic ? 0.05 : 0.02,
    color: isRealistic ? 0xadb5c0 : (isElite ? 0x2f1729 : 0x101833),
    roughness: isRealistic ? 0.92 : 0.55,
    metalness: isRealistic ? 0.0 : 0.18,
    flatShading: flat,
  });
  if (!isRealistic && !isCommon) {
    applyRimLight(maneMat, isElite ? 0xff935c : 0x7ef2ff, 2.4, .62);
  }

  const accentMat = new THREE.MeshStandardMaterial({
    color: isRealistic ? 0x2a2523 : 0x0b0f1a,
    roughness: 0.7,
    flatShading: flat,
  });

  const eyeColor = isRealistic ? 0xffb347 : (isElite ? 0xff5a36 : 0x2aa6cc);
  const eyeMat = new THREE.MeshStandardMaterial({
    color: eyeColor,
    emissive: eyeColor,
    emissiveIntensity: isRealistic ? 1.1 : (isElite ? 3.8 : 3.2),
    roughness: 0.1,
    toneMapped: !isCommon,
  });

  // ==========================================
  // 1. 构建脊椎 + 尾巴骨骼链 (SkinnedMesh 使用)
  // ==========================================
  // 坐标系：地面 y = 0，狼朝向 +Z，肩高约 0.95m，体长约 1.55m
  const bPelvis = new THREE.Bone();
  bPelvis.position.set(0, 0.84, -0.46);

  const bSpine = new THREE.Bone();
  bSpine.position.set(0, 0.03, 0.42);
  bPelvis.add(bSpine);

  const bChest = new THREE.Bone();
  bChest.position.set(0, 0.04, 0.44);
  bSpine.add(bChest);

  const bNeck = new THREE.Bone();
  bNeck.position.set(0, 0.12, 0.28);
  bChest.add(bNeck);

  const bHead = new THREE.Bone();
  bHead.position.set(0, 0.11, 0.24);
  bNeck.add(bHead);

  // 尾巴骨骼链（从骨盆向 -Z 延伸）
  const bTail0 = new THREE.Bone();
  bTail0.position.set(0, 0.04, -0.18);
  bPelvis.add(bTail0);

  const bTail1 = new THREE.Bone();
  bTail1.position.set(0, -0.05, -0.22);
  bTail0.add(bTail1);

  const bTail2 = new THREE.Bone();
  bTail2.position.set(0, -0.07, -0.22);
  bTail1.add(bTail2);

  const bTail3 = new THREE.Bone();
  bTail3.position.set(0, -0.04, -0.20);
  bTail2.add(bTail3);

  const bones = [bPelvis, bSpine, bChest, bNeck, bHead, bTail0, bTail1, bTail2, bTail3];
  const skeleton = new THREE.Skeleton(bones);

  if (!isCommon) {
    // ==========================================
    // 2. 躯干蒙皮网格（放样 + 骨骼权重）
    // ==========================================
    const torsoSections = [
      { z: -0.66, y: 0.85, rx: 0.06, ry: 0.07, boneA: 0, boneB: 5, weightB: 0.35, topPinch: 0.1 },
      { z: -0.52, y: 0.86, rx: 0.19, ry: 0.20, boneA: 0, boneB: 1, weightB: 0.10, topPinch: 0.2, bellyLift: 0.12 },
      { z: -0.28, y: 0.85, rx: 0.17, ry: 0.18, boneA: 0, boneB: 1, weightB: 0.55, topPinch: 0.2, bellyLift: 0.25 },
      { z: -0.02, y: 0.86, rx: 0.16, ry: 0.19, boneA: 1, boneB: 2, weightB: 0.30, topPinch: 0.22, bellyLift: 0.22 },
      { z: 0.24,  y: 0.88, rx: 0.23, ry: 0.26, boneA: 1, boneB: 2, weightB: 0.85, topPinch: 0.25, bellyLift: 0.05 },
      { z: 0.46,  y: 0.91, rx: 0.25, ry: 0.27, boneA: 2, boneB: 3, weightB: 0.20, topPinch: 0.28, bellyLift: 0.04 },
      { z: 0.64,  y: 0.98, rx: 0.21, ry: 0.22, boneA: 2, boneB: 3, weightB: 0.70, topPinch: 0.20 },
      { z: 0.80,  y: 1.07, rx: 0.15, ry: 0.16, boneA: 3, boneB: 4, weightB: 0.45, topPinch: 0.15 },
      { z: 0.94,  y: 1.12, rx: 0.11, ry: 0.12, boneA: 3, boneB: 4, weightB: 0.85, topPinch: 0.10 },
    ];

    const torsoMesh = buildLoftedSkinnedMesh(torsoSections, isRealistic ? 12 : 8, bodyMat, flat);
    torsoMesh.add(bPelvis);
    torsoMesh.bind(skeleton);
    rig.add(torsoMesh);

    // ==========================================
    // 3. 尾巴蒙皮网格
    // ==========================================
    const tailSections = [
      { z: -0.60, y: 0.88, rx: 0.06, ry: 0.06, boneA: 0, boneB: 5, weightB: 0.6 },
      { z: -0.78, y: 0.85, rx: 0.095, ry: 0.10, boneA: 5, boneB: 6, weightB: 0.35 },
      { z: -0.98, y: 0.79, rx: 0.11, ry: 0.115, boneA: 6, boneB: 7, weightB: 0.45 },
      { z: -1.18, y: 0.73, rx: 0.08, ry: 0.085, boneA: 7, boneB: 8, weightB: 0.55 },
      { z: -1.36, y: 0.69, rx: 0.025, ry: 0.025, boneA: 8, boneB: 8, weightB: 1.0 },
    ];
    const tailMesh = buildLoftedSkinnedMesh(tailSections, isRealistic ? 10 : 6, maneMat, flat);
    tailMesh.bind(skeleton);
    rig.add(tailMesh);

    // ==========================================
    // 4. 颈毛鬃刺（挂在 bChest / bNeck 上，增强狼的凶悍轮廓）
    // ==========================================
    const ruffGroup = new THREE.Group();
    const ruffSpikes = [
      [0, 0.25, 0.06, 0.14, 0.32, 0.14, -0.55, 0, 0],
      [-0.16, 0.17, 0.08, 0.12, 0.28, 0.12, -0.4, 0, 0.55],
      [0.16, 0.17, 0.08, 0.12, 0.28, 0.12, -0.4, 0, -0.55],
      [-0.19, 0.02, 0.12, 0.11, 0.26, 0.11, -0.3, 0, 1.0],
      [0.19, 0.02, 0.12, 0.11, 0.26, 0.11, -0.3, 0, -1.0],
      [0, 0.22, -0.10, 0.13, 0.28, 0.13, -0.75, 0, 0],
    ];
    for (const [x, y, z, sx, sy, sz, rx, ry, rz] of ruffSpikes) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(1, 1, flat ? 5 : 8), maneMat);
      cone.position.set(x, y, z);
      cone.scale.set(sx, sy, sz);
      cone.rotation.set(rx, ry, rz);
      cone.castShadow = true;
      ruffGroup.add(cone);
    }
    bChest.add(ruffGroup);
  }

  // ==========================================
  // 5. 狼头（挂在 bHead 上：颅骨、吻部、可张合下颌、尖耳、发光眼）
  // ==========================================
  const headGroup = new THREE.Group();
  bHead.add(headGroup);

  if (!isCommon) {
    // 颅骨
    const craniumGeo = new THREE.DodecahedronGeometry(0.18, isRealistic ? 1 : 0);
    craniumGeo.scale(0.92, 0.88, 1.18);
    if (flat) headGroup.scale.set(1.27,1.19,1.05);
    const cranium = new THREE.Mesh(craniumGeo, bodyMat);
    cranium.position.set(0, 0.03, 0.06);
    cranium.castShadow = true;
    headGroup.add(cranium);

    // 上吻部
    const snoutGeo = new THREE.CylinderGeometry(0.06, 0.12, 0.30, flat ? 6 : 10);
    snoutGeo.rotateX(Math.PI / 2);
    snoutGeo.scale(0.95, 0.78, 1);
    const snout = new THREE.Mesh(snoutGeo, bodyMat);
    snout.position.set(0, -0.01, 0.27);
    snout.castShadow = true;
    headGroup.add(snout);

    if (flat) {
      const ruff=batch(headGroup,new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide}));
      const edge=isElite ? 0xbb4d38 : 0x4073a1;
      const fur=isElite ? 0x793142 : 0x273e60;
      for(const s of [-1,1]) {
        const brow=[s*.052,.114,.189], temple=[s*.169,.144,.121];
        const cheek=[s*.161,.013,.127], chin=[s*.057,-.065,.228];
        ruff.face(edge,brow,temple,[s*.182,.164,.031],[s*.043,.157,.102]);
        ruff.face(fur,temple,cheek,[s*.262,-.039,-.02]);
        ruff.face(edge,cheek,chin,[s*.213,-.142,.021]);
        ruff.face(fur,[s*.14,.05,.164],cheek,chin);
        ruff.face(fur,chin,[s*.05,.022,.364],[s*.14,.05,.164]);
      }
      if (isKing) {
        // A crown of amethyst and a pale blaze distinguish the king at range.
        const crown=batch(headGroup,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,toneMapped:false}));
        for (const s of [-1,1]) {
          crown.face(0x963765,[0,.133,.198],[s*.11,.246,.12],[s*.157,.129,.119]);
          crown.face(0xe59696,[0,.114,.205],[s*.048,.181,.189],[0,.255,.168]);
          for (let j=0;j<3;j++) {
            const x=s*(.148+.038*j),y=.15-j*.07;
            const tip=[s*(.278+j*.061),y+.28-j*.076,-.11];
            crown.face(0x631e47,[x,y,.08],tip,[x+s*.068,y-.113,.038]);
            crown.face(0xf37581,[x,y,.08],tip,[x+s*.035,y-.018,.081]);
          }
        }
        crown.finish();
      }
      ruff.finish();
    }

    // 鼻尖
    const nose = new THREE.Mesh(new THREE.OctahedronGeometry(0.042, 0), accentMat);
    nose.position.set(0, 0.005, 0.425);
    headGroup.add(nose);
  }

  // 可张合下颌
  const jawPivot = new THREE.Group();
  jawPivot.position.set(0, -0.055, 0.12);
  headGroup.add(jawPivot);

  if (!isCommon) {
    const jawGeo = new THREE.BoxGeometry(0.11, 0.055, 0.26);
    const jaw = new THREE.Mesh(jawGeo, accentMat);
    jaw.position.set(0, -0.02, 0.13);
    jawPivot.add(jaw);

    // 獠牙（2 颗微亮犬齿）
    const fangMat = new THREE.MeshStandardMaterial({ color: 0xeaf6ff, roughness: 0.25 });
    for (const side of [-1, 1]) {
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.013, 0.055, 4), fangMat);
      fang.position.set(side * 0.045, -0.045, 0.34);
      fang.rotation.x = Math.PI;
      headGroup.add(fang);
    }
  }

  // 尖耳（带耳朵独立微动）
  const ears = [];
  for (const side of [-1, 1]) {
    const earPivot = new THREE.Group();
    earPivot.position.set(side * 0.115, 0.145, 0.03);
    earPivot.rotation.set(0.12, side * 0.15, -side * 0.2);

    const earGeo = new THREE.ConeGeometry(0.062, 0.21, 4);
    earGeo.scale(flat ? 1.39 : .75, 1, flat ? .96 : .55);
    const ear = new THREE.Mesh(earGeo, maneMat);
    ear.position.set(0, 0.09, 0);
    ear.castShadow = true;
    if (!isCommon) earPivot.add(ear);

    headGroup.add(earPivot);
    ears.push(earPivot);
  }

  // 发光双眸
  if (!isCommon) for (const side of [-1, 1]) {
    const eyeGeo = new THREE.OctahedronGeometry(0.032, 0);
    eyeGeo.scale(flat ? 1.46 : 1.1, .64, .8);
    const eye = new THREE.Mesh(eyeGeo, eyeMat);
    eye.position.set(side * 0.092, 0.068, 0.185);
    eye.rotation.y = side * 0.32;
    eye.rotation.z = side * .32;
    headGroup.add(eye);
  }

  // 暗影风格的额前眼部微弱点光源（预览开启；多狼同屏可关闭以节省着色器开销）
  if (enableEyeLight && !isRealistic) {
    const eyeLight = new THREE.PointLight(eyeColor, 1.4, 2.2);
    eyeLight.position.set(0, 0.07, 0.26);
    headGroup.add(eyeLight);
  }

  // ==========================================
  // 6. 四肢双关节结构（挂在胸骨/骨盆上）
  // ==========================================
  function createLimb(isFront, side) {
    const hip = new THREE.Group();
    const upperLen = isFront ? 0.42 : 0.44;
    const lowerLen = isFront ? 0.44 : 0.46;

    const upperGeo = new THREE.CylinderGeometry(
      isFront ? 0.075 : 0.095,
      0.055,
      upperLen,
      flat ? 6 : 8
    );
    if (flat) upperGeo.scale(1.33,1,1.43);
    upperGeo.translate(0, -upperLen / 2, 0);
    const upper = new THREE.Mesh(upperGeo, bodyMat);
    upper.castShadow = true;
    if (!isCommon) hip.add(upper);

    const knee = new THREE.Group();
    knee.position.set(0, -upperLen, 0);
    hip.add(knee);

    const lowerGeo = new THREE.CylinderGeometry(0.05, 0.036, lowerLen, flat ? 6 : 8);
    if (flat) lowerGeo.scale(1.21,1,1.24);
    lowerGeo.translate(0, -lowerLen / 2, 0);
    const lower = new THREE.Mesh(lowerGeo, maneMat);
    lower.castShadow = true;
    if (!isCommon) knee.add(lower);

    const pawGeo = new THREE.BoxGeometry(0.085, 0.055, 0.14);
    if (flat) pawGeo.scale(1.42,1.52,1.33);
    const paw = new THREE.Mesh(pawGeo, accentMat);
    paw.position.set(0, -lowerLen, 0.035);
    paw.castShadow = true;
    if (!isCommon) knee.add(paw);

    if (isFront) {
      hip.position.set(side * 0.19, -0.05, 0.02);
      bChest.add(hip);
    } else {
      hip.position.set(side * 0.18, -0.03, -0.02);
      bPelvis.add(hip);
    }

    return { hip, knee, isFront, side };
  }

  const limbs = {
    fl: createLimb(true, -1),
    fr: createLimb(true, 1),
    bl: createLimb(false, -1),
    br: createLimb(false, 1),
  };
  if (isCommon) dressShadowWolf({ rig, skeleton, head: headGroup, jaw: jawPivot, ears, limbs: Object.values(limbs) }, bodyMat, eyeMat);

  // ==========================================
  // 7. 暗影拖尾粒子（仅暗影风格激活）
  // ==========================================
  const wispCount = 18;
  const wispGeo = new THREE.BufferGeometry();
  const wispPos = new Float32Array(wispCount * 3);
  for (let i = 0; i < wispCount; i++) {
    wispPos[i * 3] = (Math.random() - 0.5) * 0.5;
    wispPos[i * 3 + 1] = 0.4 + Math.random() * 0.8;
    wispPos[i * 3 + 2] = -0.3 - Math.random() * 1.1;
  }
  wispGeo.setAttribute('position', new THREE.BufferAttribute(wispPos, 3));
  const wispMat = new THREE.PointsMaterial({
    color: isElite ? 0xff784f : 0x5cecff,
    size: isElite ? .067 : .051,
    transparent: true,
    opacity: isRealistic ? 0 : .41,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  wispMat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',
      '#include <color_fragment>\ndiffuseColor.a *= 1.0 - smoothstep(0.1,0.5,distance(gl_PointCoord,vec2(0.5)));');
  };
  const wisps = new THREE.Points(wispGeo, wispMat);
  rig.add(wisps);

  // ==========================================
  // 8. 实时程序化动画更新
  // ==========================================
  let phase = 0;

  function update(dt, mode = 'run', extra = {}) {
    if (mode === 'run') {
      const speed = extra.speed ?? 11.5;
      phase += dt * speed;

      // 脊柱飞奔起伏 + 伸缩
      bPelvis.position.y = 0.84 + Math.sin(phase) * 0.09;
      bPelvis.rotation.x = Math.sin(phase - 0.5) * 0.18;
      bSpine.rotation.x = Math.sin(phase + 0.6) * 0.22;
      bChest.rotation.x = -Math.sin(phase + 0.2) * 0.16;
      bNeck.rotation.x = 0.22 + Math.sin(phase - 0.4) * 0.10;
      bHead.rotation.x = -0.18 - Math.sin(phase - 0.4) * 0.08;
      jawPivot.rotation.x = 0.22 + Math.abs(Math.sin(phase * 0.5)) * 0.14;

      // 犬科不对称飞奔步态（左前/右前错相，后肢协同蹬地）
      const flP = phase;
      const frP = phase + (isCommon ? 1.07 : 0.85);
      const blP = phase + Math.PI + (isCommon ? 0.48 : 0.2);
      const brP = phase + Math.PI + (isCommon ? 1.48 : 1.05);

      limbs.fl.hip.rotation.x = Math.sin(flP) * 0.85 - 0.1;
      limbs.fl.knee.rotation.x = Math.max(0, -Math.cos(flP)) * (isCommon ? 0.92 : 1.15);

      limbs.fr.hip.rotation.x = Math.sin(frP) * 0.85 - 0.1;
      limbs.fr.knee.rotation.x = Math.max(0, -Math.cos(frP)) * (isCommon ? 0.92 : 1.15);

      limbs.bl.hip.rotation.x = Math.sin(blP) * 0.9 + 0.15;
      limbs.bl.knee.rotation.x = -Math.max(0, Math.cos(blP)) * 1.05;

      limbs.br.hip.rotation.x = Math.sin(brP) * 0.9 + 0.15;
      limbs.br.knee.rotation.x = -Math.max(0, Math.cos(brP)) * 1.05;

      // 尾巴顺气流摆动
      bTail0.rotation.x = 0.25 + Math.sin(phase - 0.8) * 0.15;
      bTail1.rotation.x = Math.sin(phase - 1.3) * 0.18;
      bTail2.rotation.x = Math.sin(phase - 1.8) * 0.20;
      bTail0.rotation.y = Math.sin(phase * 0.5) * 0.14;

      rig.position.y = 0;
      rig.rotation.x = 0;
    } else if (mode === 'leap' || mode === 'pounce') {
      // leap: 循环演示；pounce: 由外部传入 extra.progress (0..1) 精确控制扑击阶段
      let tAll;
      if (mode === 'pounce') {
        tAll = Math.max(0, Math.min(1, extra.progress ?? 0));
      } else {
        phase = (phase + dt * 0.72) % 1.0;
        tAll = phase;
      }

      if (tAll < 0.30) {
        // 阶段 1：伏低蓄力（重心下压，后腿蓄满力量，前爪微收）
        const k = tAll / 0.30;
        const crouch = Math.sin(k * Math.PI * 0.5);
        bPelvis.position.y = 0.84 - crouch * 0.24;
        bPelvis.rotation.x = 0.24 * crouch;
        bSpine.rotation.x = -0.26 * crouch;
        bChest.rotation.x = -0.18 * crouch;
        bNeck.rotation.x = 0.38 * crouch;
        bHead.rotation.x = -0.32 * crouch;
        jawPivot.rotation.x = 0.12 + crouch * 0.32;

        limbs.fl.hip.rotation.x = -0.45 * crouch;
        limbs.fl.knee.rotation.x = 1.05 * crouch;
        limbs.fr.hip.rotation.x = -0.45 * crouch;
        limbs.fr.knee.rotation.x = 1.05 * crouch;
        limbs.bl.hip.rotation.x = 0.72 * crouch;
        limbs.bl.knee.rotation.x = -1.25 * crouch;
        limbs.br.hip.rotation.x = 0.72 * crouch;
        limbs.br.knee.rotation.x = -1.25 * crouch;

        rig.position.y = 0;
        rig.rotation.x = 0;
        eyeMat.emissiveIntensity = (isRealistic ? 1.1 : 3.2) + crouch * 2.2;
      } else if (tAll < 0.52) {
        // 阶段 2：先抬前脚与前躯（后腿仍蹬地发力，前爪高高扬起向前伸）
        const k = (tAll - 0.30) / 0.22;
        const lift = Math.sin(k * Math.PI * 0.5);
        rig.position.y = lift * 0.42;
        rig.rotation.x = -0.42 * lift; // 抬头仰身

        bPelvis.position.y = 0.62 + lift * 0.22;
        bPelvis.rotation.x = 0.20 * (1 - lift);
        bSpine.rotation.x = -0.26 + lift * 0.42;
        bChest.rotation.x = -0.18 - lift * 0.28; // 胸口先抬起
        bNeck.rotation.x = 0.38 - lift * 0.24;
        bHead.rotation.x = -0.22;
        jawPivot.rotation.x = 0.44 + lift * 0.22;

        // 前脚率先高抬并向前探爪
        limbs.fl.hip.rotation.x = -0.45 - lift * 1.15;
        limbs.fl.knee.rotation.x = 1.05 - lift * 0.55;
        limbs.fr.hip.rotation.x = -0.45 - lift * 0.95;
        limbs.fr.knee.rotation.x = 1.05 - lift * 0.45;

        // 后腿从蓄力过渡到用力蹬直
        limbs.bl.hip.rotation.x = 0.72 + lift * 0.42;
        limbs.bl.knee.rotation.x = -1.25 + lift * 1.05;
        limbs.br.hip.rotation.x = 0.72 + lift * 0.35;
        limbs.br.knee.rotation.x = -1.25 + lift * 0.98;

        bTail0.rotation.x = 0.35 * lift;
        eyeMat.emissiveIntensity = isRealistic ? 1.4 : 4.8;
      } else {
        // 阶段 3：完全腾空扑击（前爪前探猛抓、后腿向后蹬直、身体由仰转平俯冲）
        const t = (tAll - 0.52) / 0.48;
        const arc = Math.sin(t * Math.PI);
        rig.position.y = 0.42 * (1 - t) + arc * 1.15;
        rig.rotation.x = -0.42 * (1 - t) + t * 0.18;

        bPelvis.position.y = 0.84;
        bPelvis.rotation.x = -0.08;
        bSpine.rotation.x = 0.16;
        bChest.rotation.x = -0.12 + t * 0.22;
        bNeck.rotation.x = 0.14;
        bHead.rotation.x = -0.12;
        jawPivot.rotation.x = 0.66;

        // 前爪高举向前猛抓（左右略错开更凶猛）
        limbs.fl.hip.rotation.x = -1.55 + t * 0.32;
        limbs.fl.knee.rotation.x = 0.45 + t * 0.2;
        limbs.fr.hip.rotation.x = -1.35 + t * 0.28;
        limbs.fr.knee.rotation.x = 0.55 + t * 0.18;

        // 后腿完全向后蹬直
        limbs.bl.hip.rotation.x = 1.15 - t * 0.15;
        limbs.bl.knee.rotation.x = -0.18;
        limbs.br.hip.rotation.x = 1.05 - t * 0.15;
        limbs.br.knee.rotation.x = -0.22;

        bTail0.rotation.x = 0.45;
        bTail1.rotation.x = 0.18;
        eyeMat.emissiveIntensity = isRealistic ? 1.5 : 5.4;
      }
    } else {
      // idle 警戒呼吸
      phase += dt * 2.4;
      const breath = Math.sin(phase);
      bPelvis.position.y = 0.84 + breath * 0.015;
      bPelvis.rotation.x = 0;
      bSpine.rotation.x = breath * 0.03;
      bChest.rotation.x = -breath * 0.03;
      bNeck.rotation.x = 0.05 + breath * 0.04;
      bHead.rotation.y = Math.sin(phase * 0.45) * 0.25;
      bHead.rotation.x = -0.05;
      jawPivot.rotation.x = 0.08 + Math.max(0, breath) * 0.06;

      for (const key of ['fl', 'fr', 'bl', 'br']) {
        limbs[key].hip.rotation.x = key.startsWith('b') ? 0.12 : -0.05;
        limbs[key].knee.rotation.x = key.startsWith('b') ? -0.2 : 0.08;
      }

      bTail0.rotation.x = -0.15;
      bTail0.rotation.y = Math.sin(phase * 0.8) * 0.18;
      bTail1.rotation.y = Math.sin(phase * 0.8 - 0.6) * 0.22;
      ears[0].rotation.z = 0.2 + Math.sin(phase * 1.7) * 0.06;
      ears[1].rotation.z = -0.2 - Math.sin(phase * 1.7) * 0.06;

      rig.position.y = 0;
      rig.rotation.x = 0;
      eyeMat.emissiveIntensity = isRealistic ? 1.1 : 3.2;
    }

    const style=hitArmor?[-.31,.30,.13]:hitStyle;
    if(hitAmount>0)bChest.rotation.x+=hitAmount*style[0];
    bNeck.rotation.z=hitAmount*hitDir*style[1];
    headGroup.rotation.y=hitAmount*hitDir*style[2];
    // 暗影粒子向后飘散
    if (!isRealistic) {
      const arr = wispGeo.attributes.position.array;
      for (let i = 0; i < wispCount; i++) {
        arr[i * 3 + 2] -= dt * (mode === 'run' ? 2.8 : 0.7);
        arr[i * 3 + 1] += dt * 0.25;
        if (arr[i * 3 + 2] < -1.6) {
          arr[i * 3] = (Math.random() - 0.5) * 0.45;
          arr[i * 3 + 1] = 0.45 + Math.random() * 0.65;
          arr[i * 3 + 2] = 0.45 - Math.random() * 0.6;
        }
      }
      wispGeo.attributes.position.needsUpdate = true;
    }
  }

  let hitAmount=0, hitDir=1, hitArmor=false, hitStyle=[.40,.43,.24];
  const reactions={
    straight:[.44,.40,.24],strafe:[.28,.63,.37],elite:[.53,.37,.19],
    breaker:[.64,.20,.12],howler:[-.36,.43,.28],armor:[.30,.37,.20],
    alpha:[.36,.29,.15],boss:[.26,.22,.12],
  };
  function hitPose(amount,dir,armor=false,species='straight'){
    hitAmount=amount;hitDir=dir;hitArmor=armor;hitStyle=reactions[species]||reactions.straight;
  }
  function setFlash(amount) {
    const v = Math.max(0, Math.min(1, amount));
    bodyMat.emissive.setHex(0xffffff);
    bodyMat.emissiveIntensity = v * 0.9;
    maneMat.emissive.setHex(0xffffff);
    maneMat.emissiveIntensity = v * 0.9;
  }

  function getHitCenters(headOut, bodyOut) {
    headGroup.getWorldPosition(headOut);
    bChest.getWorldPosition(bodyOut);
  }

  // 视觉体表的骨架链（世界坐标）：屁股-胸 为躯干胶囊，颈-头 为头颈胶囊。
  // 仅供光锥求交显示使用；命中判定仍走 getHitCenters 的宽容球。
  function getBodyChain(hipOut, chestOut, neckOut, headOut) {
    bPelvis.getWorldPosition(hipOut);
    bChest.getWorldPosition(chestOut);
    bNeck.getWorldPosition(neckOut);
    bHead.getWorldPosition(headOut);
  }

  let fractureMesh=null;
  function clearFracture() {
    if(!fractureMesh) return;
    bChest.remove(fractureMesh);
    fractureMesh.geometry.dispose();
    fractureMesh.material.dispose();
    fractureMesh=null;
  }
  return {
    root,
    clearFracture,
    fracture(gold) {
      clearFracture();
      const glow=new THREE.MeshBasicMaterial({color:gold?0xffd567:0x91eeff,side:THREE.DoubleSide,toneMapped:false});
      const seams=batch(bChest,glow);
      for(const side of [-1,1]){
        const a=[side*.32,.27,-.22], b=[side*.37,.04,-.34], c=[side*.32,-.17,-.12];
        seams.face(0xffffff,a,b,[side*.38,.083,-.24]);
        seams.face(0xffffff,b,c,[side*.38,.083,-.24]);
        seams.face(0xffffff,[0,.2,.37],[side*.13,.06,.42],[side*.2,.12,.41]);
        seams.face(0xffffff,[side*.2,.12,.41],[side*.13,.06,.42],[side*.29,-.19,.28]);
      }
      fractureMesh=seams.finish();
      fractureMesh.castShadow=false;
      if(isCommon) fractureMesh.scale.set(1.5,1.35,1.2);
    },
    attachNode: bChest,
    scaleFactor: isElite ? 1.22 : 1.0,
    update,
    setFlash,
    hitPose,
    getHitCenters,
    getBodyChain,
  };
}

export function addArmorVisual(visual) {
    // 披甲兽：保持原有的正面 3 块银色肩/前甲，侧腹与背部裸露以呼应“侧身打侧腹”机制
    const flank=new THREE.Group();
    const rune=new THREE.MeshBasicMaterial({color:0xffbf47,toneMapped:false});
    for(const side of [-1,1]) for(let i=0;i<3;i++){
      const mark=new THREE.Mesh(new THREE.OctahedronGeometry(.18),rune);
      mark.position.set(.34*side,.01,-.24-.17*i);
      mark.rotation.x=.4;
      mark.scale.set(.41,i===1?1.52:1,.42);
      flank.add(mark);
    }
    visual.attachNode.add(flank); flank.visible=false; visual.flank=flank;
    const material = new THREE.MeshStandardMaterial({ color: 0x91a2a7, flatShading: true, roughness: 0.65 });
    for (let i = 0; i < 3; i++) {
      const plate = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), material);
      const angle = (i * Math.PI * 2) / 3;
      plate.position.set(Math.sin(angle) * 0.26, 0.15 + Math.cos(angle) * 0.18, 0.17);
      plate.scale.set(1.25, 0.85, 0.75);
      visual.attachNode.add(plate);
    }
  return visual;
}
