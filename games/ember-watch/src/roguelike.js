import * as THREE from '../node_modules/three/build/three.module.min.js';

/**
 * 肉鸽机制卡（cost：篝火商店余烬价格，可叠加卡每级同价）
 */
function campCard(id,name,icon,tag,cost,maxStacks,description) {
  return {id,name,icon,tag,cost,maxStacks,desc:()=>description};
}
export const UPGRADE_CARDS = [
  campCard('torch_radius','扩散火把','☄','火把强化',8,2,'爆炸半径扩大，最多命中目标 +1（满级 5 只）。'),
  campCard('torch_haste','迅投火把','☄','火把强化',8,3,'缩短投火间隔（最多叠加 3 级）。'),
  campCard('knockback','震退','✴','强化蓝图',12,1,'满蓄命中时震退附近敌人，打断啃障与嚎叫。'),
  campCard('frost_pool','霜池','❄','防线',12,1,'雪道中段的池面持续减缓过境敌人。'),
  campCard('arbalest','重弩手','➶','同伴',16,1,'优先射击披甲兽，对披甲兽造成 2 点破甲伤（普通目标 1 伤）。'),
  campCard('collector','晶石采集员','✦','同伴',16,1,'每守完一夜，额外带回 8 晶石。'),
  campCard('drummer','战鼓手','♫','同伴',16,1,'周期性擂鼓，加快全体同伴出手。'),
  campCard('crow_scout','拾晶鸦','🐦','同伴',16,1,'周期自动飞出拾取战场晶石，并啄伤附近小怪。'),
  campCard('sharp_spear','锋锐磨矛','⚔','进阶强化',14,99,'直击标枪伤害 +1（范围爆炸 +0.5），可无限叠加。'),
  campCard('war_rally','全军鼓舞','🚩','进阶强化',14,99,'全体同伴攻击速度 +10%，可无限叠加。'),
  {
    id: 'frost_hunter',
    tag: '可见同伴',
    icon: '❄️',
    name: '霜晶猎手',
    cost: 16,
    maxStacks: 1,
    desc: () => '招募 1 名霜晶猎手站上左侧哨位，优先狙击未减速影狼并溅射冰霜减速周围目标。',
  },
  {
    id: 'flame_gate',
    tag: '物理联动',
    icon: '🔥',
    name: '附魔烈焰门',
    cost: 12,
    maxStacks: 1,
    desc: () => '雪道中段立起烈焰拱门；你的标枪穿门即点燃，命中或落地爆开范围火海！',
  },
  {
    id: 'spike_barricade',
    tag: '防线控场',
    icon: '🪵',
    name: '尖刺拒马',
    cost: 12,
    maxStacks: 1,
    desc: () => '雪道前方架起尖刺木拒马，将冲锋影狼拦停聚团约 3 秒，方便一矛全收。',
  },
  {
    id: 'rapid_pierce',
    tag: '蓄力质变',
    icon: '⚡',
    name: '极速蓄力',
    cost: 12,
    maxStacks: 1,
    desc: () => '蓄满时间缩至 0.55 秒，微光贯穿矛可连穿 4 只影狼！',
  },
  {
    id: 'triple_volley',
    tag: '强化蓝图',
    icon: '🔱',
    name: '三连齐射',
    cost: 16,
    maxStacks: 1,
    desc: () => '满蓄松手时额外甩出 2 支伴随标枪，仅耗 1 支矛。',
  },
  {
    id: 'swift_throw',
    tag: '出手节奏',
    icon: '💨',
    name: '疾风连掷',
    cost: 8,
    maxStacks: 1,
    desc: () => '取矛冷却从 0.6 秒缩短到 0.35 秒，连续出手更流畅。',
  },
  {
    id: 'spear_pouch',
    tag: '弹药储备',
    icon: '🏹',
    name: '矛袋',
    cost: 8,
    maxStacks: 2,
    desc: () => '箭袋上限 +1、回矛速度 +15%，并立即补满 1 支。',
  },
  {
    id: 'torch_thrower',
    tag: '可见同伴',
    icon: '☄️',
    name: '火把掷手',
    cost: 16,
    maxStacks: 1,
    desc: () => '招募 1 名火把掷手站上右侧哨位，定时投出火把在狼群中炸开小范围火焰。',
  },
  {
    id: 'snare_traps',
    tag: '防线控场',
    icon: '🪤',
    name: '捕兽夹',
    cost: 12,
    maxStacks: 1,
    desc: () => '雪道中段埋下 3 个捕兽夹，踩中的影狼被夹住约 2 秒，夹子 5 秒后重新张开。',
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
  return createCompanionVisual({
    cloak: 0x26486e, trim: 0x8de8ff, trimGlow: 0x3ec8ff, hood: 0x1b3352, aura: 0x72e6ff,
    weapon: createFrostSpearMesh,
  });
}

export function createTorchThrowerVisual() {
  return createCompanionVisual({
    cloak: 0x6e3a22, trim: 0xffb35c, trimGlow: 0xff7a1a, hood: 0x3d2214, aura: 0xff9a3c,
    weapon: createTorchMesh,
  });
}

export function createSupportAlly(id) {
  const colors={arbalest:0x315143,collector:0x805932,drummer:0x71354a,crow_scout:0x243b4d};
  const kit=()=> {
    const item=new THREE.Group();
    const mat=new THREE.MeshStandardMaterial({color:id==='collector'?0xd7a54e:id==='crow_scout'?0x66e0d0:0x966844,flatShading:true});
    const body=new THREE.Mesh(id==='arbalest'?new THREE.BoxGeometry(0.13,0.12,0.8):id==='crow_scout'?new THREE.OctahedronGeometry(0.22,0):new THREE.CylinderGeometry(0.3,0.24,0.42,8),mat);
    item.add(body);
    if(id==='arbalest'){
      const bow=new THREE.Mesh(new THREE.BoxGeometry(0.65,0.07,0.12),mat);
      bow.position.z=-0.22; item.add(bow);
    } else if (id==='crow_scout') {
      const wing=new THREE.Mesh(new THREE.BoxGeometry(0.62,0.05,0.18),mat);
      wing.position.y=0.05; item.add(wing);
    }
    return item;
  };
  return createCompanionVisual({cloak:colors[id]||0x3b4d5a, trim:id==='crow_scout'?0x8ef5e4:0xe2bd7c,trimGlow:id==='crow_scout'?0x36b8a8:0xa87639,hood:0x292535,aura:id==='crow_scout'?0x7ff5e0:0xf4c470,weapon:kit});
}
function createCompanionVisual(palette) {
  const root = new THREE.Group();

  const cloakMat = new THREE.MeshStandardMaterial({
    color: palette.cloak,
    roughness: 0.78,
    flatShading: true,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: palette.trim,
    emissive: palette.trimGlow,
    emissiveIntensity: 0.75,
    roughness: 0.35,
    flatShading: true,
  });
  const hoodMat = new THREE.MeshStandardMaterial({
    color: palette.hood,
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

  const frostSpear = palette.weapon();
  frostSpear.scale.setScalar(0.7);
  frostSpear.position.set(0.06, -0.25, -0.25);
  frostSpear.rotation.y = Math.PI; // 朝向 -Z 前方
  armPivot.add(frostSpear);

  // 脚下霜环微光
  const aura = new THREE.Mesh(
    new THREE.RingGeometry(0.42, 0.56, 16),
    new THREE.MeshBasicMaterial({
      color: palette.aura,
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
 * 火把掷手的火把（+Z 朝前，前端燃烧）
 */
const torchStickMat = new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.9, flatShading: true });
const torchFlameMat = new THREE.MeshBasicMaterial({ color: 0xff8a2a });
const torchCoreMat = new THREE.MeshBasicMaterial({ color: 0xffe08a });

export function createTorchMesh() {
  const g = new THREE.Group();
  const stickGeo = new THREE.CylinderGeometry(0.03, 0.035, 0.8, 5);
  stickGeo.rotateX(Math.PI / 2);
  g.add(new THREE.Mesh(stickGeo, torchStickMat));
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.28, 5), torchFlameMat);
  flame.rotation.x = Math.PI / 2;
  flame.position.z = 0.5;
  g.add(flame);
  const core = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.18, 5), torchCoreMat);
  core.rotation.x = Math.PI / 2;
  core.position.z = 0.48;
  g.add(core);
  return g;
}

/**
 * 2. 物理联动塔防：雪道中段的「附魔烈焰门」
 * 标枪穿过门框即点燃变成烈焰矛
 */
export const FLAME_GATE_CONFIG = {
  z: -15.0,       // 离玩家约 21.2 米，在捕兽夹（z=-11.5）后方 3.5 米，确保「门比夹子远」
  halfWidth: 4.0, // 门洞总宽 8 米（原 6.3 米）
  height: 10.5,   // 抬满准星 45° 时矛在门处高约 9.2 米，门高必须盖住才穿得过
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
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.44, FLAME_GATE_CONFIG.height - 0.2, 6), stoneMat);
    pillar.position.set(side * FLAME_GATE_CONFIG.halfWidth, (FLAME_GATE_CONFIG.height - 0.2) / 2, 0);
    pillar.castShadow = true;
    root.add(pillar);

    // 柱身炽热符文环
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.22, 6), runeMat);
    ring.position.set(side * FLAME_GATE_CONFIG.halfWidth, FLAME_GATE_CONFIG.height * 0.7, 0);
    root.add(ring);
  }

  // 顶部横梁
  const beam = new THREE.Mesh(new THREE.BoxGeometry(FLAME_GATE_CONFIG.halfWidth * 2 + 1.1, 0.42, 0.56), stoneMat);
  beam.position.set(0, FLAME_GATE_CONFIG.height - 0.15, 0);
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
    new THREE.PlaneGeometry(FLAME_GATE_CONFIG.halfWidth * 2 - 0.3, FLAME_GATE_CONFIG.height - 0.5),
    curtainMat
  );
  curtain.position.set(0, (FLAME_GATE_CONFIG.height - 0.5) / 2, 0);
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
    cone.position.set(i * (FLAME_GATE_CONFIG.halfWidth * 2 / 7), FLAME_GATE_CONFIG.height + 0.35, 0);
    root.add(cone);
    flameCones.push({ cone, phase: i * 1.1 });
  }

  // 门洞暖红点光源（照亮下方雪地与穿过的影狼）
  const gateLight = new THREE.PointLight(0xff6b22, 4.6, 16, 1.5);
  gateLight.position.set(0, FLAME_GATE_CONFIG.height * 0.65, 0.6);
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

  // 从正中间拆成左半段与右半段（采用 YXZ 欧拉顺序：先水平偏转再贴地放平，确保整段横木稳躺雪面绝不穿地）
  const leftHalf = new THREE.Group();
  leftHalf.rotation.order = 'YXZ';
  leftHalf.position.set(0, 0.56, 0);
  const rightHalf = new THREE.Group();
  rightHalf.rotation.order = 'YXZ';
  rightHalf.position.set(0, 0.56, 0);
  root.add(leftHalf);
  root.add(rightHalf);

  const halfLogLen = 4.65;
  const leftLog = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, halfLogLen, 6), woodMat);
  leftLog.rotation.z = Math.PI / 2;
  leftLog.position.set(-halfLogLen / 2, 0, 0);
  leftLog.castShadow = true;
  leftHalf.add(leftLog);

  const rightLog = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, halfLogLen, 6), woodMat);
  rightLog.rotation.z = Math.PI / 2;
  rightLog.position.set(halfLogLen / 2, 0, 0);
  rightLog.castShadow = true;
  rightHalf.add(rightLog);

  for (let i = -5; i <= 5; i++) {
    if (i === 0) continue;
    const x = i * 0.84;
    const target = i < 0 ? leftHalf : rightHalf;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.095, 1.48, 5), woodMat);
    spike.position.set(x, 0.06, -0.35);
    spike.rotation.x = -Math.PI / 3.2;
    spike.castShadow = true;
    target.add(spike);

    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.36, 5), tipMat);
    tip.position.set(x, 0.47, -0.82);
    tip.rotation.x = -Math.PI / 3.2;
    target.add(tip);

    if (i % 2 === 0 || Math.abs(i) === 1) {
      const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 1.2, 5), woodMat);
      brace.position.set(x, -0.14, 0.38);
      brace.rotation.x = Math.PI / 3.5;
      target.add(brace);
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

  root.scale.x=0.48;
  const crack=new THREE.Mesh(new THREE.BoxGeometry(0.22,0.52,0.34),new THREE.MeshBasicMaterial({color:0x1b1416}));
  crack.position.set(0,0.56,0.06);
  crack.visible=false;
  root.add(crack);
  let bites=0;
  function bite() {
    bites++;
    triggerRattle();
    crack.visible=true;
    if (bites === 1) {
      // 第 1 次被啃：正中折断，左半整段向前放倒平躺在雪地上（y=0.26 稳浮于地面之上）
      leftHalf.rotation.set(Math.PI / 2 - 0.08, 0.24, 0);
      leftHalf.position.set(-0.38, 0.26, 0.48);
    }
    if (bites === 2) {
      // 第 2 次被啃：右半整段也从中间折断放倒平躺在雪地上
      rightHalf.rotation.set(Math.PI / 2 - 0.08, -0.24, 0);
      rightHalf.position.set(0.38, 0.26, 0.48);
      crack.visible = false;
    }
    if (bites >= 3) {
      root.scale.y = 0.35;
      root.position.y = 0.06;
    }
    return bites;
  }
  return { root, triggerRattle, update, bite };
}

/**
 * 3b. 防线控场：雪道中段的 3 个「捕兽夹」，夹住踩中的影狼
 */
export const SNARE_CONFIG = {
  z: -11.5,
  xs: [-1.8, 0, 1.8],
  radius: 0.8,
  holdDuration: 2.1,
  rearm: 5.0,
};

export function createSnareTrapsVisual() {
  const root = new THREE.Group();
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x5d6673, metalness: 0.6, roughness: 0.45, flatShading: true });
  const toothMat = new THREE.MeshStandardMaterial({ color: 0xc9d2dc, metalness: 0.5, roughness: 0.35, flatShading: true });

  const traps = SNARE_CONFIG.xs.map((x) => {
    const g = new THREE.Group();
    g.position.set(x, 0.04, SNARE_CONFIG.z);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.05, 5, 14), ironMat);
    ring.rotation.x = -Math.PI / 2;
    g.add(ring);
    const jaws = new THREE.Group();
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.2, 4), toothMat);
      tooth.position.set(Math.cos(a) * 0.38, 0.08, Math.sin(a) * 0.38);
      jaws.add(tooth);
    }
    g.add(jaws);
    root.add(g);
    return { g, jaws, ready: true, cooldown: 0, snap: 0 };
  });

  // 返回能夹住该位置的已张开夹子；夹中后进入冷却
  function tryTrigger(x) {
    for (const t of traps) {
      if (t.ready && Math.abs(t.g.position.x - x) <= SNARE_CONFIG.radius) {
        t.ready = false;
        t.cooldown = SNARE_CONFIG.rearm;
        t.snap = 1;
        return true;
      }
    }
    return false;
  }

  function update(dt) {
    for (const t of traps) {
      if (!t.ready) {
        t.cooldown -= dt;
        if (t.cooldown <= 0) t.ready = true;
      }
      if (t.snap > 0) t.snap = Math.max(0, t.snap - dt * 3);
      t.jaws.scale.setScalar(t.ready ? 1 : 0.55);
      t.g.position.y = 0.04 + t.snap * 0.12;
    }
  }

  return { root, tryTrigger, update };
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
  let disposed = false;

  function dispose() {
    if (disposed) return;
    disposed = true;
    scene.remove(mesh);
    geo.dispose();
    mat.dispose();
  }

  function update(dt) {
    if (disposed) return false;
    life -= dt;
    if (life <= 0) {
      dispose();
      return false;
    }
    const p = 1 - life / maxLife;
    const sc = 0.6 + p * (radius / 0.55);
    mesh.scale.setScalar(sc);
    mat.opacity = (1 - p) * 0.88;
    return true;
  }

  return { update, dispose };
}
