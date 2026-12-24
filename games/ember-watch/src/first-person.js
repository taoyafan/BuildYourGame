import * as THREE from '../node_modules/three/build/three.module.min.js';
import { launchVelocity, SPEAR_SPREAD } from './battle.js';
import { createInstantChargeVisual } from './evolution-vfx.js';
import { frameFinisher } from './finisher-camera.js';
import { OUTPOST_SLOTS } from './scene.js';
import { createSpearGrip } from './spear-grip.js';
import { createAimConeGuide, createChargeEffect, createSpearMesh, styleSpear } from './spear.js';

/*
 * 玩家的第一人称：镜头、手里的矛和瞄准光锥。正式游戏与战斗预览共用，play 规定了一帧战斗的先后顺序。
 * pointer 是准星在屏幕上的位置（-1～1），由输入控制。
 */
const FAR = 44;

export function createFirstPerson({ scene, run, view, portrait = () => window.innerHeight > window.innerWidth }) {
  const baseFov = () => portrait() ? 76 : 54;
  const camera = new THREE.PerspectiveCamera(baseFov(), window.innerWidth / window.innerHeight, 0.1, 130);
  const eye = OUTPOST_SLOTS.playerEye.clone();
  camera.position.copy(eye);
  camera.lookAt(0, 0.9, -18);
  scene.add(camera);
  const pointer = new THREE.Vector2(0, 0.08);

  // 右手持矛，挂在相机上。矛尖朝向画面前方
  const pivot = new THREE.Group();
  pivot.position.set(0.46, -0.34, -0.78);
  pivot.rotation.set(0.14, 0.16, -0.08);
  const spear = createSpearMesh();
  spear.rotation.y = Math.PI;
  spear.scale.setScalar(0.58);
  spear.add(createSpearGrip());
  pivot.add(spear);
  camera.add(pivot);
  // 光锥与投掷都从矛尖出发
  const tip = new THREE.Object3D();
  tip.position.set(0, 0, 0.96);
  spear.add(tip);

  // 绕矛尖转动手里的矛：握矛的手收进画面，矛尖与出手点保持不动
  const pinned = new THREE.Vector3(), turn = new THREE.Euler(), quat = new THREE.Quaternion();
  function turnAboutTip(yaw, pitch) {
    const reach = -tip.position.z * spear.scale.z;
    pinned.set(0, 0, reach).applyQuaternion(pivot.quaternion).add(pivot.position);
    pivot.quaternion.premultiply(quat.setFromEuler(turn.set(pitch, yaw, 0)));
    pivot.position.copy(pinned).sub(pinned.set(0, 0, reach).applyQuaternion(pivot.quaternion));
  }

  const chargeFx = createChargeEffect(spear);
  const instantPulse = createInstantChargeVisual(spear);
  const guide = createAimConeGuide(scene, { maxGroundFrac: 1.0, startRadius: 0.004, spreadAngle: SPEAR_SPREAD });

  // 教学用：光锥末端的高亮圈，让玩家知道要看光的末端
  const endRing = new THREE.Mesh(new THREE.RingGeometry(0.78, 1.0, 40), new THREE.MeshBasicMaterial({
    color: 0xffc860, transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false,
  }));
  endRing.frustumCulled = false;
  endRing.renderOrder = 20;
  endRing.visible = false;
  scene.add(endRing);

  const raycaster = new THREE.Raycaster();
  /** 当前瞄准：矛尖位置与准星方向。 */
  function aim() {
    camera.updateMatrixWorld(true);
    raycaster.setFromCamera(pointer, camera);
    return { origin: tip.getWorldPosition(new THREE.Vector3()), ray: raycaster.ray.direction.clone() };
  }

  // 光锥遇到狼就截断。每只狼用躯干与头颈两段胶囊近似，对象复用避免每帧产生垃圾
  const blockers = [], hip = new THREE.Vector3(), chest = new THREE.Vector3(), neck = new THREE.Vector3(), skull = new THREE.Vector3();
  function block(index, from, to, r) {
    const b = blockers[index] ??= { a: new THREE.Vector3(), b: new THREE.Vector3() };
    b.a.copy(from);
    b.b.copy(to);
    b.r = r;
    for (const axis of ['x', 'y', 'z']) {
      b['min' + axis.toUpperCase()] = Math.min(from[axis], to[axis]) - r;
      b['max' + axis.toUpperCase()] = Math.max(from[axis], to[axis]) + r;
    }
  }
  function wolvesInSight(origin, pierced) {
    let n = 0;
    for (const w of run.wolves) {
      const dx = w.x - origin.x, dz = w.z - origin.z;
      if (w === pierced || dz > 3 || dx * dx + dz * dz > FAR * FAR) continue;
      w.body.getBodyChain(hip, chest, neck, skull);
      const scale = w.body.scaleFactor * w.hitScale;
      block(n++, hip, chest, 0.26 * scale);
      block(n++, neck, skull, 0.2 * scale);
    }
    return n ? blockers.slice(0, n) : null;
  }

  const idleAim = new THREE.Vector3();
  /** 收起光锥，用于离开战斗时。 */
  function lowerAim() {
    guide.update(camera.position, idleAim, false, 0, false);
    endRing.visible = false;
  }

  function moveCamera(rawDt) {
    const wide = baseFov(), target = (run.charging ? wide - run.charge * 4.5 : wide) + view.fovPulse;
    camera.fov += (target - camera.fov) * Math.min(1, rawDt * 12);
    camera.updateProjectionMatrix();
    camera.position.set(eye.x + (Math.random() - 0.5) * view.shake, eye.y + (Math.random() - 0.5) * view.shake, eye.z);
    camera.lookAt(pointer.x * 3.0, 0.9 + pointer.y * 0.65, -18);
    if (view.slowMotion > 0 && view.lens && run.phase === 'playing') frameFinisher(camera, view.lens, 1 - view.slowMotion / view.lens.duration);
  }

  // 冷却期间播放右手向肩后取矛再举起的动作；箭袋空时手中无矛
  function holdSpear(rawDt) {
    const held = run.phase === 'playing' && run.quiver > 0 && !(view.lens && view.slowMotion > .12);
    pivot.visible = held;
    if (held) {
      // 竖屏略微内收，确保手机上看得见矛尖
      const tall = portrait(), pull = run.charging && run.reloadTimer <= 0 ? run.charge : 0;
      const bob = Math.sin(run.clock * 3.2) * 0.012;
      const jitter = run.chargeReady ? (Math.random() - 0.5) * 0.008 : pull * (Math.random() - 0.5) * 0.003;
      const drawn = run.reloadTimer > 0 ? 1 - run.reloadTimer / run.mods.throwCooldown : 1;
      const reach = Math.sin(Math.min(1, Math.max(0, drawn)) * Math.PI);
      pivot.position.set(
        (tall ? 0.30 : 0.44) + pull * 0.05 + jitter + reach * 0.14,
        (tall ? -0.36 : -0.34) + pull * 0.11 + bob + jitter + reach * 0.22,
        -0.78 + pull * 0.18 - view.throwKick * 0.35 + reach * 0.42,
      );
      pivot.rotation.set(
        0.14 + pointer.y * 0.18 + pull * 0.16 - view.throwKick * 0.3 - reach * 1.1,
        0.14 - pointer.x * 0.24 - pull * 0.06,
        -0.08 - pull * 0.08 - reach * 0.6,
      );
      turnAboutTip(tall ? -0.24 : -0.1, tall ? 0.36 : 0.26);
    }
    chargeFx.update(rawDt, run.charge, held && run.charging, run.chargeReady, run.clock);
    instantPulse.update(held && run.nightly.sniper > 0, run.clock);
  }

  // 在手里的矛更新之后刷新，光锥才会从矛尖出发
  function showAim() {
    if (!run.isAiming()) { lowerAim(); return; }
    const { lesson } = run, { origin, ray } = aim(), velocity = launchVelocity(ray);
    if (lesson) lesson.aligned = run.chargeReady && run.aimsThroughPair(origin, velocity);
    guide.update(origin, velocity, true, run.charge, run.chargeReady, wolvesInSight(origin, lesson && run.chargeReady ? lesson.targets[0] : null));
    const { endRadius, endPoint, endBlocked } = guide.spec;
    endRing.visible = Boolean((run.tutorialStage === 1 || lesson) && endRadius > 0);
    if (!endRing.visible) return;
    const pulse = 1 + 0.18 * Math.sin(run.clock * 9);
    endRing.position.copy(endPoint);
    endRing.scale.setScalar(Math.max(0.55, endRadius * 2.4) * (endBlocked ? pulse * 0.82 : pulse));
    // 打在狼身上时面向玩家、亮白，表示松手就中；落在地面时是贴地金环
    if (endBlocked) endRing.quaternion.copy(camera.quaternion);
    else endRing.rotation.set(-Math.PI / 2, 0, 0);
    endRing.material.color.setHex(endBlocked && !(lesson && run.chargeReady && !lesson.aligned) ? 0xffffff : 0xffc860);
    endRing.material.opacity = endBlocked ? 0.95 : 0.6;
  }

  /** 推进一帧战斗。ambience(dt) 更新雪夜环境。 */
  function play(rawDt, clock, ambience) {
    // 顿帧与末击慢动作只影响战斗时间，蓄力仍按真实时间
    const dt = view.scaleTime(rawDt);
    run.advanceHand(dt, rawDt, clock);
    ambience?.(dt);
    view.settle(rawDt);
    moveCamera(rawDt);
    holdSpear(rawDt);
    showAim();
    // 钩爪从右手收回晶石，手的位置跟随镜头
    camera.updateMatrixWorld(true);
    camera.localToWorld(run.hand.set(0.28, -0.32, -0.7));
    view.animate(dt);
    run.advance(dt);
    view.update(dt, rawDt);
  }

  return {
    camera, pointer, aim, lowerAim, play,
    hold(weapon) { styleSpear(spear, weapon); },
    on: {
      chargedUp() { chargeFx.triggerReadyBurst(); },
      cleared() { instantPulse.update(false, 0); lowerAim(); },
    },
  };
}