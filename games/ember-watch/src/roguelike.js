import * as THREE from '../node_modules/three/build/three.module.min.js';

/**
 * 0.2.0 精选 6 张肉鸽机制质变卡（覆盖弹道、同伴、物理联动塔防、控场、蓄力与清潮）
 */
export const UPGRADE_CARDS = [
  {
    id: 'precision_cone',
    tag: '弹道升级',
    icon: '🎯',
    name: '精准光锥',
    maxStacks: 2,
    desc: (lvl) =>
      lvl === 0
        ? '光锥升级为高亮暖金并浮现中心亮芯弧线，更长更稳、显著降散布。'
        : '光锥跃升为极光青并解锁地面落点光圈，远距爆头指哪打哪！',
  },
  {
    id: 'frost_hunter',
    tag: '可见同伴',
    icon: '❄️',
    name: '霜晶猎手',
    maxStacks: 1,
    desc: () => '招募 1 名霜晶猎手站上左侧哨位，自动掷出冰矛减速最前的影狼。',
  },
  {
    id: 'flame_gate',
    tag: '物理联动',
    icon: '🔥',
    name: '附魔烈焰门',
    maxStacks: 1,
    desc: () => '雪道中段立起烈焰拱门；你的标枪穿门即点燃，命中或落地爆开范围火海！',
  },
  {
    id: 'spike_barricade',
    tag: '防线控场',
    icon: '🪵',
    name: '尖刺拒马',
    maxStacks: 1,
    desc: () => '雪道前方架起尖刺木拒马，将冲锋影狼拦停聚团约 3 秒，方便一矛全收。',
  },
  {
    id: 'rapid_pierce',
    tag: '蓄力质变',
    icon: '⚡',
    name: '极速蓄力',
    maxStacks: 1,
    desc: () => '蓄满时间缩至 0.72 秒，微光贯穿矛可连穿 4 只影狼！',
  },
  {
    id: 'triple_volley',
    tag: '清潮质变',
    icon: '🔱',
    name: '三连齐射',
    maxStacks: 1,
    desc: () => '满蓄力松手时同时甩出 3 根扇形展开的微光标枪，只消耗 1 支矛！',
  },
  {
    id: 'swift_throw',
    tag: '出手节奏',
    icon: '💨',
    name: '疾风连掷',
    maxStacks: 1,
    desc: () => '取矛冷却从 0.6 秒缩短到 0.35 秒，连续出手更流畅。',
  },
  {
    id: 'spear_pouch',
    tag: '弹药储备',
    icon: '🏹',
    name: '矛袋',
    maxStacks: 2,
    desc: () => '箭袋上限 +1 支矛，并立即补满 1 支。',
  },
];

/**
 * 从未满级的卡池中随机抽取 3 张不重复卡牌
 */
export function pickUpgradeCards(ownedCounts, count = 3) {
  const pool = UPGRADE_CARDS.filter((c) => (ownedCounts[c.id] || 0) < c.maxStacks);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }
  return pool.slice(0, Math.min(count, pool.length));
}

/**
 * 1. 可见同伴：哨台左侧的 Low-Poly 霜晶猎手
 */
export function createFrostHunterVisual() {
  const root = new THREE.Group();

  const cloakMat = new THREE.MeshStandardMaterial({
    color: 0x26486e,
    roughness: 0.78,
    flatShading: true,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x8de8ff,
    emissive: 0x3ec8ff,
    emissiveIntensity: 0.75,
    roughness: 0.35,
    flatShading: true,
  });
  const hoodMat = new THREE.MeshStandardMaterial({
    color: 0x1b3352,
    roughness: 0.82,
    flatShading: true,
  });

  // 披风身躯
  const body = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.32, 6), cloakMat);
  body.position.y = 0.66;
  body.castShadow = true;
  root.add(body);

  // 霜晶肩甲
  const shoulder = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 0.24, 6), trimMat);
  shoulder.position.y = 1.18;
  root.add(shoulder);

  // 兜帽头部
  const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.2, 0), hoodMat);
  head.position.y = 1.46;
  head.castShadow = true;
  root.add(head);

  // 右臂 + 冰蓝短矛（可播放举手甩矛动画）
  const armPivot = new THREE.Group();
  armPivot.position.set(0.32, 1.18, -0.05);
  root.add(armPivot);

  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.45, 5), cloakMat);
  arm.position.set(0, -0.18, 0);
  armPivot.add(arm);

  const frostSpear = createFrostSpearMesh();
  frostSpear.scale.setScalar(0.7);
  frostSpear.position.set(0.06, -0.25, -0.25);
  frostSpear.rotation.y = Math.PI; // 朝向 -Z 前方
  armPivot.add(frostSpear);

  // 脚下霜环微光
  const aura = new THREE.Mesh(
    new THREE.RingGeometry(0.42, 0.56, 16),
    new THREE.MeshBasicMaterial({
      color: 0x72e6ff,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  aura.rotation.x = -Math.PI / 2;
  aura.position.y = 0.04;
  root.add(aura);

  let throwAnim = 0;

  function triggerThrow() {
    throwAnim = 1.0;
  }

  function update(dt, elapsed) {
    body.position.y = 0.66 + Math.sin(elapsed * 2.6) * 0.015;
    if (throwAnim > 0) {
      throwAnim = Math.max(0, throwAnim - dt * 3.2);
      const swing = Math.sin(throwAnim * Math.PI);
      armPivot.rotation.x = -0.35 + swing * 1.45;
      frostSpear.visible = throwAnim < 0.35;
    } else {
      armPivot.rotation.x = -0.25 + Math.sin(elapsed * 2.2) * 0.06;
      frostSpear.visible = true;
    }
  }

  return { root, triggerThrow, update };
}

/**
 * 霜晶猎手抛出的冰晶短矛（+Z 朝前）
 */
const frostShaftMat = new THREE.MeshStandardMaterial({
  color: 0x62b7e8,
  emissive: 0x2a88cc,
  emissiveIntensity: 0.9,
  roughness: 0.3,
  flatShading: true,
});
const frostTipMat = new THREE.MeshStandardMaterial({
  color: 0xcbf6ff,
  emissive: 0x6be8ff,
  emissiveIntensity: 2.2,
  roughness: 0.15,
  flatShading: true,
});

export function createFrostSpearMesh() {
  const g = new THREE.Group();
  const shaftGeo = new THREE.CylinderGeometry(0.02, 0.024, 1.15, 5);
  shaftGeo.rotateX(Math.PI / 2);
  g.add(new THREE.Mesh(shaftGeo, frostShaftMat));

  const tipGeo = new THREE.ConeGeometry(0.055, 0.34, 4);
  tipGeo.rotateX(Math.PI / 2);
  const tip = new THREE.Mesh(tipGeo, frostTipMat);
  tip.position.z = 0.72;
  g.add(tip);
  return g;
}

/**
 * 2. 物理联动塔防：雪道中段的「附魔烈焰门」
 * 标枪穿过门框即点燃变成烈焰矛
 */
export const FLAME_GATE_CONFIG = {
  z: -16.5,
  halfWidth: 3.15,
  height: 4.6,
};

export function createFlameGateVisual() {
  const root = new THREE.Group();
  root.position.set(0, 0, FLAME_GATE_CONFIG.z);

  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x3b3842,
    roughness: 0.92,
    flatShading: true,
  });
  const runeMat = new THREE.MeshStandardMaterial({
    color: 0xff8d3b,
    emissive: 0xff5a1f,
    emissiveIntensity: 2.0,
    roughness: 0.3,
    flatShading: true,
  });

  // 左右石柱
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.44, 4.4, 6), stoneMat);
    pillar.position.set(side * FLAME_GATE_CONFIG.halfWidth, 2.2, 0);
    pillar.castShadow = true;
    root.add(pillar);

    // 柱身炽热符文环
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.22, 6), runeMat);
    ring.position.set(side * FLAME_GATE_CONFIG.halfWidth, 3.2, 0);
    root.add(ring);
  }

  // 顶部横梁
  const beam = new THREE.Mesh(new THREE.BoxGeometry(FLAME_GATE_CONFIG.halfWidth * 2 + 1.1, 0.42, 0.56), stoneMat);
  beam.position.set(0, 4.45, 0);
  beam.castShadow = true;
  root.add(beam);

  // 门框内半透明烈焰幕帘（清晰提示玩家：把矛从这里穿过去！）
  const curtainMat = new THREE.MeshBasicMaterial({
    color: 0xff7729,
    transparent: true,
    opacity: 0.17,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const curtain = new THREE.Mesh(
    new THREE.PlaneGeometry(FLAME_GATE_CONFIG.halfWidth * 2 - 0.3, 4.1),
    curtainMat
  );
  curtain.position.set(0, 2.15, 0);
  root.add(curtain);

  // 横梁顶部跳动的火舌
  const flameCones = [];
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0xff9a38,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  for (let i = -3; i <= 3; i++) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.85, 5), flameMat);
    cone.position.set(i * 0.86, 4.95, 0);
    root.add(cone);
    flameCones.push({ cone, phase: i * 1.1 });
  }

  // 门洞暖红点光源（照亮下方雪地与穿过的影狼）
  const gateLight = new THREE.PointLight(0xff6b22, 4.6, 16, 1.5);
  gateLight.position.set(0, 3.0, 0.6);
  root.add(gateLight);

  function update(elapsed) {
    gateLight.intensity = 4.2 + Math.sin(elapsed * 11) * 0.6;
    curtainMat.opacity = 0.14 + Math.sin(elapsed * 8) * 0.04;
    for (const f of flameCones) {
      const p = elapsed * 13 + f.phase;
      f.cone.scale.set(1 + Math.sin(p) * 0.12, 0.9 + Math.sin(p * 1.4) * 0.25, 1);
    }
  }

  return { root, update };
}

/**
 * 3. 防线控场：雪道前方的「尖刺木拒马」
 */
export const BARRICADE_CONFIG = {
  z: -7.2,
  holdDuration: 3.1,
};

export function createSpikeBarricadeVisual() {
  const root = new THREE.Group();
  root.position.set(0, 0, BARRICADE_CONFIG.z);

  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x5c3d26,
    roughness: 0.9,
    flatShading: true,
  });
  const tipMat = new THREE.MeshStandardMaterial({
    color: 0xd9c2a3,
    roughness: 0.75,
    flatShading: true,
  });

  // 横向主圆木
  const mainLog = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 9.2, 6), woodMat);
  mainLog.rotation.z = Math.PI / 2;
  mainLog.position.y = 0.56;
  mainLog.castShadow = true;
  root.add(mainLog);

  // 朝向远方（-Z）斜刺的尖木桩
  for (let i = -5; i <= 5; i++) {
    const x = i * 0.82;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.09, 1.45, 5), woodMat);
    spike.position.set(x, 0.62, -0.35);
    spike.rotation.x = -Math.PI / 3.2;
    spike.castShadow = true;
    root.add(spike);

    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.35, 5), tipMat);
    tip.position.set(x, 1.02, -0.82);
    tip.rotation.x = -Math.PI / 3.2;
    root.add(tip);

    // 背后斜撑木
    if (i % 2 === 0) {
      const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 1.2, 5), woodMat);
      brace.position.set(x, 0.42, 0.38);
      brace.rotation.x = Math.PI / 3.5;
      root.add(brace);
    }
  }

  let rattle = 0;
  function triggerRattle() {
    rattle = 1.0;
  }

  function update(dt) {
    if (rattle > 0) {
      rattle = Math.max(0, rattle - dt * 5.0);
      root.position.z = BARRICADE_CONFIG.z + Math.sin(rattle * 35) * 0.08 * rattle;
    } else {
      root.position.z = BARRICADE_CONFIG.z;
    }
  }

  return { root, triggerRattle, update };
}

/**
 * 4. 烈焰矛落地/命中时爆开的 3D 火焰冲击环
 */
export function createFlameShockwave(scene, pos, radius = 3.8) {
  const geo = new THREE.RingGeometry(0.25, 0.58, 24);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xff7b29,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(pos.x, Math.max(0.14, pos.y * 0.35), pos.z);
  scene.add(mesh);

  let life = 0.42;
  const maxLife = 0.42;

  function update(dt) {
    life -= dt;
    if (life <= 0) {
      scene.remove(mesh);
      geo.dispose();
      mat.dispose();
      return false;
    }
    const p = 1 - life / maxLife;
    const sc = 0.6 + p * (radius / 0.55);
    mesh.scale.setScalar(sc);
    mat.opacity = (1 - p) * 0.88;
    return true;
  }

  return { update };
}
