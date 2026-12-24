import * as THREE from '../node_modules/three/build/three.module.min.js';
import { createProceduralWolf } from './wolf.js';
import { breeds } from './wolf-breeds.js';

// 各类狼的外形。战斗、预览与视频都从这里取模型。

/** 只要骨架与命中点，不带提示特效。无需显卡，供离线模拟使用。 */
export function createBareBody(type) {
  const variant = type === 'straight' || type === 'strafe' ? 'normal' : type === 'boss' ? 'boss' : 'elite';
  return createProceduralWolf({ style: 'shadow', variant, breed: breeds[type] ? type : undefined, enableEyeLight: false });
}

export function createEnemyBody(type, cfg = {}) {
  const visual = createBareBody(type);
  if (type === 'howler') {
    // 呼援时向外扩散的声环
    const ring = new THREE.Mesh(new THREE.RingGeometry(.93, 1, 36),
      new THREE.MeshBasicMaterial({ color: 0x9beeff, transparent: true, opacity: .72, side: THREE.DoubleSide, depthWrite: false }));
    ring.position.y = 1.12;
    ring.visible = false;
    visual.root.add(ring);
    visual.circle = ring;
  }
  if (type === 'armor') {
    // 横穿露出侧腹时，把腹侧的金色菱形点亮放大
    const flank = new THREE.Group(), glow = new THREE.MeshBasicMaterial({ color: 0xffbf47, toneMapped: false });
    for (const side of [-1, 1]) {
      const mark = new THREE.Mesh(new THREE.OctahedronGeometry(.17), glow);
      mark.position.set(.27 * side, -.085, -.01);
      mark.scale.set(.34, 1.25, .8);
      flank.add(mark);
    }
    flank.visible = false;
    visual.flankNode.add(flank);
    visual.flank = flank;
  }
  if (cfg.summonedByHowler) {
    const mark = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), new THREE.MeshBasicMaterial({ color: 0x5aefff, transparent: true, opacity: 0.85 }));
    mark.position.set(0, 0.45, 0.05);
    visual.attachNode.add(mark);
  }
  return visual;
}
