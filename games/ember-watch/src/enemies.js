import * as THREE from '../node_modules/three/build/three.module.min.js';
import { addArmorVisual, createProceduralWolf } from './wolf.js';

// 各类狼的外形：共用骨架，加上职业特征。战斗、预览与视频都从这里取模型。
function addEnemyTraits(visual, type) {
  if (!['breaker', 'howler', 'armor'].includes(type)) return;
  if (type === 'howler') {
    const ring=new THREE.Mesh(new THREE.RingGeometry(.93,1,36),
      new THREE.MeshBasicMaterial({color:0x9beeff,transparent:true,opacity:.72,side:THREE.DoubleSide,depthWrite:false}));
    ring.position.y=1.12; ring.visible=false;
    visual.root.add(ring); visual.circle=ring;
    const material = new THREE.MeshStandardMaterial({ color: 0x6898b6, flatShading: true, roughness: 0.55 });
    for (let i = 0; i < 7; i++) {
      const plate = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.42, 5), material);
      const angle = (i * Math.PI * 2) / 7;
      plate.position.set(Math.sin(angle) * 0.26, 0.15 + Math.cos(angle) * 0.18, 0.17);
      plate.rotation.z = -angle;
      visual.attachNode.add(plate);
    }
    return;
  }
  if (type === 'armor') {
    addArmorVisual(visual);
    return;
  }
  // 啃障兽：大幅加粗的前突巨型攻城双角 + 赤橙粗壮肩刺，远景轮廓极具破坏感
  const hornMat = new THREE.MeshStandardMaterial({
    color: 0xf4d8a8,
    emissive: 0x3b2612,
    emissiveIntensity: 0.35,
    roughness: 0.45,
    flatShading: true,
  });
  const crestMat = new THREE.MeshStandardMaterial({
    color: 0xd85830,
    emissive: 0x3a1208,
    emissiveIntensity: 0.35,
    roughness: 0.62,
    flatShading: true,
  });
  for (const side of [-1, 1]) {
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.19, 1.25, 5), hornMat);
    horn.position.set(side * 0.34, 0.28, 0.72);
    horn.rotation.x = Math.PI / 2.25;
    horn.rotation.z = side * -0.26;
    visual.attachNode.add(horn);

    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.68, 5), crestMat);
    spike.position.set(side * 0.42, 0.46, 0.02);
    spike.rotation.z = side * -0.42;
    visual.attachNode.add(spike);
  }
  const dorsalCrest = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.72, 5), crestMat);
  dorsalCrest.position.set(0, 0.58, -0.18);
  dorsalCrest.rotation.x = -0.35;
  visual.attachNode.add(dorsalCrest);
  const jawBand = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.24, 0.32), crestMat);
  jawBand.position.set(0, 0.08, 0.42);
  visual.attachNode.add(jawBand);
}

/** 只要骨架与命中点，不带装饰。无需显卡，供离线模拟使用。 */
export function createBareBody(type) {
  const variant = type === 'straight' || type === 'strafe' ? 'normal' : type === 'boss' ? 'boss' : 'elite';
  return createProceduralWolf({ style: 'shadow', variant, enableEyeLight: false });
}

export function createEnemyBody(type, cfg = {}) {
  const visual = createBareBody(type);
  addEnemyTraits(visual, type);
  if (cfg.summonedByHowler) {
    const mark = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), new THREE.MeshBasicMaterial({ color: 0x5aefff, transparent: true, opacity: 0.85 }));
    mark.position.set(0, 0.45, 0.05);
    visual.attachNode.add(mark);
  }
  return visual;
}
