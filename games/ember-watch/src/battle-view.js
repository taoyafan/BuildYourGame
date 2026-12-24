import * as THREE from '../node_modules/three/build/three.module.min.js';
import { BUILD, BARRICADE_CONFIG, FLAME_GATE_CONFIG } from './roguelike.js';
import {
  createFlameGateVisual, createFlameShockwave, createFrostPoolVisual, createFrostSpearMesh, createIceBolt,
  createSnareTrapsVisual, createSpikeBarricadeVisual, createTorchMesh,
} from './roguelike.js';
import { createAllyAura, createEmberPatch, createEvolutionImpact, createFrostMist, createIceShell } from './evolution-vfx.js';
import { captureFinisher } from './finisher-camera.js';
import { createSpearMesh, createSpearTrail, igniteSpearMesh, styleSpear } from './spear.js';
import { createWatcher, stationWatcher } from './watchers.js';

/*
 * 把战斗事件变成画面、声音和手感。规则都在 battle.js，这里不改变任何战斗结果。
 *
 * 用法：emit 里先调用 view.on[事件名]，每帧在 run.advance 前后分别调用 view.animate 与 view.update。
 * hooks：sound、haptic(强度)、popup(位置, 文字, 类型, 强度, 所属出手)、banner(标题, 副标题)、mark(出手, 位置)
 */

const at = (x, y, z) => new THREE.Vector3(x, y, z);
const CAUSE_COLOR = {
  burn: 0xff8743, poison: 0xaaf0ff, crow: 0x7ff5e0, feather: 0xffdf79, icefire: 0x9cf2ff, chain: 0xff9041,
  shatter: 0xe3cead, freeze: 0x8beaef, snare: 0xe3c3a0, thorn: 0xffab69, repel: 0xffdb73,
};
const INTERRUPTED = { howl: '呼援打断', bite: '啃咬打断', pounce: '凌空震退' };
const SURGE_GAP = { wealth: .80, resonance: .66, brittle: .25, tar: .11 };

export function disposeObject3D(obj) {
  if (!obj) return;
  try {
    obj.traverse(child => {
      if (child.isInstancedMesh) child.dispose?.();
      child.geometry?.dispose?.();
      for (const mat of [child.material].flat()) mat?.dispose?.();
    });
  } catch {}
}

export function createBattleView({ scene, hooks }) {
  const { sound, haptic, popup, banner, mark } = hooks;
  let run = null;
  const view = {
    shake: 0, fovPulse: 0, throwKick: 0, damageFlash: 0,
    hitstop: 0, slowMotion: 0, lens: null,
    bursts: [], shards: [], waves: [], dying: [], stuck: [],
  };
  const watchers = new Map(), boltMeshes = new Map(), zoneFx = new Map(), auras = new WeakMap(), surgeLimits = new Map();
  let gate = null, barricade = null, snares = null, icePool = null, mist = null, raising = null, rubble = 0;

  function remove(obj) {
    if (!obj) return;
    scene.remove(obj);
    disposeObject3D(obj);
  }
  const add = obj => { scene.add(obj); return obj; };

  // ---------- 通用反馈 ----------

  const shardGeo = new THREE.OctahedronGeometry(0.14, 0);
  const shadowShard = new THREE.MeshStandardMaterial({ color: 0x263246, emissive: 0x3b86c6, emissiveIntensity: 0.55, roughness: 0.55, flatShading: true });
  const goldShard = new THREE.MeshStandardMaterial({ color: 0xffd57c, emissive: 0xff9a2e, emissiveIntensity: 0.85, roughness: 0.35, flatShading: true });
  const MAX_SHARDS = 40;
  function shatter(pos, dir, isGold = false, count = 7) {
    const dx = dir ? dir.x : 0, dz = dir ? dir.z : -1, len = Math.hypot(dx, dz) || 1;
    for (let i = 0; i < count; i++) {
      if (view.shards.length >= MAX_SHARDS) scene.remove(view.shards.shift().mesh);
      const mesh = new THREE.Mesh(shardGeo, isGold ? goldShard : shadowShard);
      mesh.position.set(pos.x + (Math.random() - 0.5) * 0.45, Math.max(0.35, pos.y + (Math.random() - 0.3) * 0.4), pos.z + (Math.random() - 0.5) * 0.45);
      const scale = 0.7 + Math.random() * 0.9, spread = 2.6 + Math.random() * 3.8;
      mesh.scale.setScalar(scale);
      scene.add(mesh);
      view.shards.push({
        mesh, baseScale: scale, age: 0, maxAge: 0.38 + Math.random() * 0.24,
        vx: dx / len * spread + (Math.random() - 0.5) * 3.2, vy: 2.2 + Math.random() * 3.4, vz: dz / len * spread + (Math.random() - 0.5) * 3.2,
        rx: (Math.random() - 0.5) * 14, ry: (Math.random() - 0.5) * 14,
      });
    }
  }

  function dropBurst(b) {
    scene.remove(b.pts);
    b.geo.dispose();
    b.mat.dispose();
  }
  function burst(pos, color, count = 24) {
    // 限制同时存在的粒子批次，防止敌潮高峰占满内存
    while (view.bursts.length >= 24) dropBurst(view.bursts.shift());
    const geo = new THREE.BufferGeometry(), positions = new Float32Array(count * 3), velocities = [];
    for (let i = 0; i < count; i++) {
      positions.set([pos.x, pos.y, pos.z], i * 3);
      velocities.push(at((Math.random() - 0.5) * 7.5, Math.random() * 5.2 + 1.2, (Math.random() - 0.5) * 7.5));
    }
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({ color, size: 0.16, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false });
    const pts = add(new THREE.Points(geo, mat));
    view.bursts.push({ pts, geo, mat, velocities, life: 0.65, maxLife: 0.65 });
  }

  const wave = (center, radius, color) => view.waves.push(createFlameShockwave(scene, center, radius, color));
  function surge(kind, point, radius, stage = 0, heading = 0) {
    if (view.waves.length >= 35 || (surgeLimits.get(kind) ?? -Infinity) > run.clock) return;
    if (SURGE_GAP[kind]) surgeLimits.set(kind, run.clock + SURGE_GAP[kind]);
    view.waves.push(createEvolutionImpact(scene, point, kind, radius, stage, heading));
  }

  // 一次出手只算一次顿帧，连穿和齐射取其中最重的一下
  function impact(shot, duration) {
    const held = shot.hold || 0;
    if (duration <= held) return;
    view.hitstop = Math.max(view.hitstop, duration - held);
    shot.hold = duration;
    if (!shot.buzzed) haptic(duration >= .07 ? 'heavy' : 'light');
    shot.buzzed = true;
  }
  const shakeAtLeast = value => { view.shake = Math.max(view.shake, value); };
  // 同一次出手只显示分量最高的一句
  function highlight(shot, pos, text, priority) {
    if (shot) {
      if ((shot.highlight || 0) >= priority) return;
      shot.highlight = priority;
    }
    popup(pos, text, 'headshot', 0, shot);
  }

  // ---------- 事件 ----------

  function hush(w) {
    w.stopHowl?.();
    w.stopHowl = null;
  }
  function embed(w) {
    const spear = createSpearMesh();
    spear.position.set(0, 0.12, 0.08);
    spear.rotation.set(0.45, Math.PI, 0.15);
    spear.scale.setScalar(0.85);
    w.body.attachNode.add(spear);
  }
  function dropSpear(s) {
    remove(s.look.mesh);
    s.look.trail.dispose();
  }

  const on = {
    // 狼
    wolfSpawned(w, cfg) {
      // 远处可能在雾里，用一团暗影提示，避免凭空出现
      burst(at(cfg.x, 0.9, w.z), cfg.summonedByHowler ? 0x52e0ff : 0x6f9fd8, cfg.summonedByHowler ? 22 : 14);
      scene.add(w.body.root);
    },
    wolfDismissed(w) { hush(w); remove(w.body.root); },
    bossSummons() { banner('狼王召唤狼群！', ''); },
    howling(w) {
      wave(w.body.root.position.clone(), 3.4);
      w.stopHowl = sound.playWolfHowl();
      popup(w.body.root.position, '正在呼援!', 'elite');
    },
    howlAnswered(w) { popup(w.body.root.position, '援军抵达', 'elite'); },
    leaping() { sound.playWolfLeap(); },
    interrupted(w, action) {
      if (action === 'howl') {
        hush(w);
        if (w.body.circle) w.body.circle.visible = false;
        shatter(w.body.root.position.clone().add(at(0, 1, 0)), null, false, 7);
      }
      sound.playInterrupt();
    },
    damaged(w, { brittle, formation, wealth }) {
      const point = at(w.x, .68, w.z);
      if (brittle) surge('brittle', point, .87);
      if (formation) surge('resonance', point, 1.26);
      if (wealth) surge('wealth', point, .92);
    },
    wolfDown(w, { dx, dz, isGold, spear, armor, last, finale }) {
      const { root } = w.body, len = Math.hypot(dx, dz) || 1, speed = w.isElite ? 4.8 : 6.4;
      view.dying.push({
        body: w.body, type: w.type, vx: dx / len * speed, vz: dz / len * speed,
        vy: finale ? (w.isElite ? 1.45 : 1.9) : (w.isElite ? .48 : .68),
        age: 0, duration: finale ? .65 : last ? .40 : .32, baseScale: root.scale.x,
        dir: Math.sign(dx) || Math.sign(w.x) || 1, armor, isGold: isGold || last,
      });
      hush(w);
      if (w.body.circle) w.body.circle.visible = false;
      w.ice?.update(false, 0);
      w.body.setFlash(.25);
      if (finale) {
        const first = !run.daily && run.post.id === 1 && !run.profile.cleared;
        view.lens = captureFinisher(root, spear?.vel, first);
        view.slowMotion = first && spear ? 1.02 : .82;
        if (view.lens) view.lens.duration = view.slowMotion;
        shakeAtLeast(0.30);
        burst(at(w.x, 1.0, w.z), 0xffe296, 36);
        haptic('heavy');
      } else if (last) {
        view.hitstop = Math.max(view.hitstop, .12);
        burst(at(w.x, .65, w.z), 0xffcb79, 20);
        sound.playNightFinish();
        haptic('light');
      }
    },
    fenceHit(w) {
      if (w.type === 'boss') burst(at(0, 2.2, 3.8), 0xff5a45, 30);
      else {
        burst(at(w.x, 2.0, 3.8), 0xff5a45, 22);
        hush(w);
        remove(w.body.root);
      }
      view.damageFlash = 0.88;
      view.shake = 0.34;
      sound.playFenceHit();
      haptic('heavy');
      if (run.fenceHp > 0) banner('被扑中！剩余 ' + run.fenceHp + ' 颗心', '');
    },

    // 范围与附带伤害
    wave(kind, center, radius) { wave(center, radius, CAUSE_COLOR[kind]); },
    surge,
    icefireBurst(point, radius) { surge('icefire', point, radius); popup(point, '冰火骤裂', 'weakspot'); },
    secondaryKill(point, cause) { burst(point, CAUSE_COLOR[cause], 12); },
    slipped(w, forced) {
      if (forced) popup(w.body.root.position, '冻住', 'weakspot');
      else burst(w.body.root.position, 0x9ceeff, 9);
    },
    exploded(center, { source, radius, shot }) {
      const torch = source === 'torch_thrower';
      wave(center, radius);
      burst(center, 0xff7724, torch ? 20 : 34);
      if (torch && run.evolved('torch_thrower', 'blast')) surge('blast', center, radius);
      if (torch && run.evolved('torch_thrower', 'tar')) surge('tar', center, radius * .88);
      if (source === 'flame_gate' && shot?.gateEcho) surge('echo', center, radius * .84);
      sound.playFlameBoom(torch);
      shakeAtLeast(torch ? 0.06 : 0.16);
      if (shot) impact(shot, .08);
    },
    blastClanged(w, torch, first) {
      const p = at(w.x, 1.05, w.z);
      burst(p, 0xd8e8ff, 10);
      if (first) sound.playArmorClang(torch);
      popup(p, '甲板减伤', 'clang');
    },
    blastKilled(w, center, torch) {
      const p = at(w.x, 0.95, w.z);
      burst(p, 0xff9b42, 18);
      shatter(p, at(w.x - center.x, 0, w.z - center.z - 0.6), !torch, 6);
    },
    blastSettled(center, { shot, torch, contact, interrupted, kills, headAt }) {
      if (contact) {
        const { w, armored, weak, head } = contact;
        mark(shot, at(w.x, .9, w.z));
        if (!shot.heard && !interrupted && !armored) {
          shot.heard = true;
          if (weak) sound.playWeakspotBreak();
          else sound.playOnlinePlayerHit(head, w.hp <= 0, 1, head);
        }
      }
      if (interrupted) popup(center, INTERRUPTED[interrupted], 'weakspot');
      else {
        if (!torch && kills >= 2) highlight(shot, center, `烈焰连爆 ×${kills}!`, 1 + kills);
        if (headAt && kills < 2) highlight(shot, headAt, '爆头', 1);
      }
    },

    // 防线
    snareSprung(index) { snares?.snap(index); },
    snared(w) { popup(at(w.x, 1.2, w.z), '被夹住!', 'normal'); },
    barricadeRattled() { barricade?.triggerRattle(); },
    barricadeBitten(w, bites) {
      barricade?.bite();
      burst(w.body.root.position, 0xb08c59, 12);
      popup(w.body.root.position, ['木桩开裂', '拒马倾斜', '拒马断裂'][bites - 1], 'elite');
      if (bites === 3) rubble = 1.9;
    },
    barricadeRestored() { barricade?.bite(); },
    barricadeFractured() {
      wave(at(0, .2, BARRICADE_CONFIG.z), 5.7, 0xffdb91);
      popup(at(0, .9, BARRICADE_CONFIG.z), '崩裂震退', 'weakspot');
    },

    // 同伴
    boltFired(b, ally) {
      watchers.get(ally.id)?.triggerThrow();
      const mesh = b.kind === 'torch' ? createTorchMesh({ flying: true }) : b.kind === 'arbalest' ? createFrostSpearMesh() : createIceBolt();
      if (b.kind === 'arbalest') mesh.scale.set(1.4, 1.4, 1.6);
      mesh.position.copy(b.pos);
      boltMeshes.set(b, add(mesh));
    },
    boltHit(b, w, { point, hitArmorFront, hitWeakFlank }) {
      const arbalest = b.kind === 'arbalest';
      burst(point, hitArmorFront ? 0xd8e8ff : 0x7ef2ff, 14);
      if (hitArmorFront) sound.playArmorClang(true);
      else sound.playSpearBodyHit(arbalest, w.type, true);
      if (w.hp <= 0) {
        shatter(point, b.vel, false, 6);
        popup(point, arbalest ? '重弩击杀' : '冰霜击碎', 'normal');
      } else popup(point, hitArmorFront ? '甲板减伤' : arbalest ? (w.type === 'armor' ? '重弩破甲' : '重弩命中') : hitWeakFlank ? '弱点命中!' : '冰冻减速',
        hitArmorFront ? 'clang' : hitWeakFlank ? 'weakspot' : 'normal');
    },
    frozen(center, radius, point) {
      wave(center, radius, CAUSE_COLOR.freeze);
      surge('freeze', at(center.x, .20, center.z), radius);
      popup(point, '极寒冻结', 'weakspot');
    },
    drummed() {
      const drummer = watchers.get('drummer');
      drummer.triggerThrow();
      burst(drummer.root.position, 0xf8b85a, 14);
    },
    volleyCalled() { popup(watchers.get('drummer').root.position, '齐鸣号令', 'headshot'); },
    crowFlew(points) { watchers.get('crow_scout')?.fly(points); },
    crowStruck(point, boosted) { burst(point, boosted ? 0xffdf79 : 0x7ff5e0, boosted ? 18 : 9); },
    crowChorus() { popup(watchers.get('crow_scout').root.position, '鸦羽共鸣', 'headshot'); },
    crowPicked(pos, gained) {
      burst(pos, 0x7ff5e0, 8);
      popup(pos, `拾晶鸦 +${gained}`, 'headshot');
      sound.playUpgradePick();
    },

    // 标枪
    spearThrown(s) {
      const mesh = createSpearMesh({ charged: s.isCharged });
      styleSpear(mesh, run.lesson ? 'spear' : run.profile.weapon);
      mesh.position.copy(s.pos);
      mesh.lookAt(s.pos.clone().add(s.vel));
      const trail = createSpearTrail(scene, s.isCharged);
      trail.push(s.pos);
      if (s.echo) { igniteSpearMesh(mesh); trail.setFlaming(); }
      s.look = { mesh: add(mesh), trail };
    },
    thrown(charged) {
      view.throwKick = charged ? 1.35 : 1.0;
      if (charged) shakeAtLeast(0.055);
      sound.playThrow(charged);
    },
    hookThrown() { sound.playThrow(false); },
    magnetPulled(center) {
      burst(center, 0x8ef2ff, 12);
      wave(center, 5, 0x5bdfff);
      sound.playThrow(false);
    },
    chargedUp() { sound.playChargeReady(); haptic('light'); },
    sniperReady(w) { popup(w.body.root.position, '下一矛瞬蓄', 'headshot'); },
    spearGone: dropSpear,
    spearLanded(s) {
      const { mesh, trail } = s.look;
      trail.dispose();
      mesh.position.copy(s.pos);
      mesh.lookAt(s.pos.clone().add(s.vel));
      view.stuck.push(mesh);
      burst(s.pos, 0xd8ecff, 8);
      sound.playSnowStick();
      if (view.stuck.length > 14) remove(view.stuck.shift());
    },
    spearIgnited(s, point, fresh) {
      if (fresh) { igniteSpearMesh(s.look.mesh); s.look.trail.setFlaming(); }
      burst(point, 0xff8c38, 16);
      sound.playIgnite();
      popup(at(point.x, point.y + 0.5, FLAME_GATE_CONFIG.z), '烈焰附魔!', 'air');
    },
    spearPierced(point, count) {
      const step = count - 2;
      burst(point, [0xffcf78, 0xffaf55, 0xffedb3][step], 15 + step * 9);
      surge('pierce', point, 1.42 + step * .47, step);
      popup(point, '穿星 ×' + count, 'pierce', step);
    },
    spearKilled(s, w, { headAt, bodyAt, headshot, air, big, hitArmorFront, hitWeakFlank, interrupted, combo }) {
      mark(s.shot, s.pos);
      const point = headshot ? headAt : bodyAt;
      burst(point, hitWeakFlank ? 0xffae42 : s.isCharged ? 0xfff0b5 : headshot ? 0xffd275 : 0x5aefff, big ? 34 : 22);
      shatter(point, s.vel, big, big ? 9 : 6);
      wave(at(w.x, 0.45, w.z), big ? 2.1 : 1.35);
      impact(s.shot, s.kills >= 2 ? .12 : air ? .11 : big ? .09 : .04);
      shakeAtLeast(big ? .14 : .046);
      if (big) view.fovPulse = Math.max(view.fovPulse, 1.65);
      if (hitArmorFront) sound.playArmorClang();
      else if (hitWeakFlank) sound.playWeakspotBreak();
      else if (!interrupted) sound.playOnlinePlayerHit(headshot || s.isCharged, true, combo, !big);
      if (s.kills >= 2) highlight(s.shot, headAt, `一矛${s.kills}杀!`, 1 + s.kills);
      else if (interrupted && !air) popup(bodyAt, INTERRUPTED[interrupted], 'weakspot');
      else if (hitWeakFlank) popup(bodyAt, '弱点命中!', 'weakspot');
      else if (air) popup(headAt, '空中绝杀!', 'air');
      else if (headshot) highlight(s.shot, headAt, '爆头', 1);
    },
    spearWounded(s, w, { headAt, bodyAt, dmg, headshot, hitArmorFront, hitWeakFlank, interrupted }) {
      if (dmg > 0) mark(s.shot, s.pos);
      if (hitArmorFront) {
        // 正面打铁：火星弹开，标枪不插进甲板
        burst(bodyAt, 0xd8e8ff, 16);
        impact(s.shot, .024);
        shakeAtLeast(0.05);
        sound.playArmorClang();
        popup(bodyAt, '甲板减伤', 'clang');
        return;
      }
      if (hitWeakFlank) {
        burst(bodyAt, 0xffae42, 26);
        shatter(bodyAt, s.vel, true, 6);
        wave(at(w.x, 0.55, w.z), 1.65);
        impact(s.shot, .085);
        shakeAtLeast(0.14);
        view.fovPulse = Math.max(view.fovPulse, 1.8);
        sound.playWeakspotBreak();
        popup(bodyAt, '弱点命中!', 'weakspot');
      } else {
        burst(bodyAt, 0xff8a4d, 14);
        impact(s.shot, interrupted ? .07 : .035);
        shakeAtLeast(0.09);
        if (interrupted) popup(bodyAt, INTERRUPTED[interrupted], 'weakspot');
        else {
          sound.playOnlinePlayerHit(false, false);
          if (headshot) highlight(s.shot, headAt, '爆头', 1);
        }
      }
      embed(w);
    },
    crystalPicked(pos, value) {
      popup(pos, `+${value} 晶石`, 'headshot');
      sound.playUpgradePick();
      haptic('light');
    },

    // 构筑与换场
    cardAdded(id, silent) {
      const ally = run.allies.get(id);
      if (ally) {
        if (!watchers.has(id)) {
          const watcher = createWatcher(id);
          if (run.level(id) >= 20) watcher.root.add(veteranRing());
          watchers.set(id, watcher);
          scene.add(stationWatcher(watcher, ally.at));
        }
      } else if (id === 'flame_gate') {
        if (!gate) { gate = createFlameGateVisual(); scene.add(gate.root); }
      } else if (id === 'spike_barricade') {
        rubble = 0;
        remove(barricade?.root);
        barricade = createSpikeBarricadeVisual();
        scene.add(barricade.root);
        if (!silent) { raising = barricade.root; raising.scale.y = .01; }
      } else if (id === 'frost_pool') icePool ??= add(createFrostPoolVisual());
      else if (id === 'snare_traps' && !snares) { snares = createSnareTrapsVisual(); scene.add(snares.root); }
      if (!silent) { sound.playUpgradePick(); haptic('medium'); }
    },
    cleared() {
      clearNight();
      for (const watcher of watchers.values()) remove(watcher.root);
      watchers.clear();
      for (const part of [gate?.root, barricade?.root, snares?.root, icePool]) remove(part);
      gate = barricade = snares = icePool = raising = null;
      rubble = 0;
      for (const w of view.standing) { hush(w); remove(w.body.root); }
      view.standing.clear();
      for (const dw of view.dying.splice(0)) remove(dw.body.root);
      for (const sd of view.shards.splice(0)) scene.remove(sd.mesh);
      for (const s of view.flying) dropSpear(s);
      view.flying.clear();
      for (const mesh of boltMeshes.values()) remove(mesh);
      boltMeshes.clear();
      clearStuck();
      for (const b of view.bursts.splice(0)) dropBurst(b);
      // 冲击环直接挂在场景上，不移除会永久留在雪地
      for (const w of view.waves.splice(0)) w.dispose();
      surgeLimits.clear();
      view.fovPulse = 0;
    },
  };
  // 清场时核心已经清空实体列表，因此另记一份仍挂在场景里的模型
  view.standing = new Set();
  view.flying = new Set();
  const track = (name, set, entering) => {
    const act = on[name];
    on[name] = (item, ...rest) => { entering ? set.add(item) : set.delete(item); act(item, ...rest); };
  };
  track('wolfSpawned', view.standing, true);
  track('wolfDown', view.standing, false);
  track('wolfDismissed', view.standing, false);
  track('spearThrown', view.flying, true);
  track('spearGone', view.flying, false);
  track('spearLanded', view.flying, false);
  const fenceHit = on.fenceHit;
  on.fenceHit = w => { if (w.type !== 'boss') view.standing.delete(w); fenceHit(w); };

  // 满级同伴脚下的金环
  function veteranRing() {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.72 * 0.78, 0.72, 16),
      new THREE.MeshBasicMaterial({ color: 0xffd778, transparent: true, opacity: 0.72, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.06;
    return ring;
  }

  function clearStuck() {
    for (const mesh of view.stuck.splice(0)) remove(mesh);
  }
  /** 收走本夜的火海、寒雾和光环。 */
  function clearNight() {
    for (const fx of zoneFx.values()) fx.dispose();
    zoneFx.clear();
    glow(false);
  }

  // ---------- 逐帧 ----------

  // 寒雾、荆刺与鼓舞光环
  function glow(active) {
    if (active && icePool && run.evolved('frost_pool', 'poison')) {
      mist ??= createFrostMist(scene, icePool.position);
      mist.update(run.clock);
    } else if (mist) { mist.dispose(); mist = null; }
    barricade?.setThornHeat(Boolean(active && run.evolved('spike_barricade', 'thorns')), run?.clock ?? 0);
    const rally = Boolean(active && (run.nightly.ravenBuff > 0 || (run.drumBuff > 0 && run.evolved('drummer', 'fury'))));
    for (const { root } of watchers.values()) {
      if (rally && !auras.has(root)) auras.set(root, createAllyAura(root));
      auras.get(root)?.update(rally, run.clock);
    }
  }

  /** 顿帧与末击慢动作：把真实时间换算成战斗时间。 */
  function scaleTime(rawDt) {
    if (view.hitstop > 0) { view.hitstop -= rawDt; return rawDt * 0.08; }
    if (view.slowMotion > 0) { view.slowMotion = Math.max(0, view.slowMotion - rawDt); return rawDt * 0.14; }
    return rawDt;
  }

  /** 镜头类反馈的衰减，在更新相机之前调用。 */
  function settle(rawDt) {
    view.damageFlash = Math.max(0, view.damageFlash - rawDt * 1.8);
    view.shake = Math.max(0, view.shake - rawDt * 1.4);
    view.throwKick = Math.max(0, view.throwKick - rawDt * 5.2);
    view.fovPulse = Math.max(0, view.fovPulse - rawDt * 12);
  }

  function dressWolves(dt) {
    for (const w of run.wolves) {
      if (w.flash > 0) { w.flash = Math.max(0, w.flash - dt * 4.5); w.body.setFlash(w.flash); }
      const brittle = run.evolved('frost_hunter', 'brittle') && run.isSlowed(w);
      if (w.frozen > 0 || brittle) w.ice ??= createIceShell(w.body.root);
      w.ice?.update(w.frozen > 0, run.clock, brittle);
      if (w.body.flank) w.body.flank.visible = w.state === 'exposed';
      if (w.body.circle) {
        w.body.circle.visible = w.state === 'howl';
        w.body.circle.scale.setScalar(.35 + w.actionTime * .4);
      }
    }
  }

  function moveDying(dt) {
    for (let i = view.dying.length - 1; i >= 0; i--) {
      const dw = view.dying[i], { root } = dw.body;
      dw.age += dt;
      const k = Math.min(1, dw.age / dw.duration);
      root.position.x += dw.vx * dt * (1 - k * 0.6);
      root.position.z += dw.vz * dt * (1 - k * 0.6);
      root.position.y = Math.max(0, root.position.y + dw.vy * dt - 6 * dt * k);
      root.rotation.x -= dt * 3.4;
      dw.body.hitPose(Math.max(0, 1 - dw.age / .16), dw.dir, dw.armor, dw.type);
      dw.body.update(dt, 'idle');
      if (!dw.split && k > .46) {
        dw.split = true;
        dw.body.fracture(dw.isGold);
        const pos = root.position.clone();
        burst(pos, 0xc0dff2, 8);
        pos.y += .9;
        shatter(pos, at(dw.vx, 0, dw.vz), dw.isGold, dw.isGold ? 10 : 6);
        burst(pos, dw.isGold ? 0xffcf65 : 0x70dbff, 12);
      }
      root.scale.setScalar(dw.baseScale * Math.max(0.05, 1 - THREE.MathUtils.smoothstep(k, .44, 1)));
      dw.body.setFlash(dw.split ? Math.max(0, .75 - (k - .46) * 1.4) : .22 * Math.max(0, 1 - 3 * k));
      if (dw.age >= dw.duration) { remove(root); view.dying.splice(i, 1); }
    }
  }

  function moveDebris(dt, rawDt) {
    for (let i = view.shards.length - 1; i >= 0; i--) {
      const sd = view.shards[i], { position, rotation, scale } = sd.mesh;
      sd.age += rawDt;
      if (sd.age >= sd.maxAge) { scene.remove(sd.mesh); view.shards.splice(i, 1); continue; }
      sd.vy -= 14.5 * rawDt;
      position.set(position.x + sd.vx * rawDt, Math.max(0.08, position.y + sd.vy * rawDt), position.z + sd.vz * rawDt);
      rotation.x += sd.rx * rawDt;
      rotation.y += sd.ry * rawDt;
      scale.setScalar(sd.baseScale * (1 - sd.age / sd.maxAge));
    }
    for (let i = view.waves.length - 1; i >= 0; i--) if (!view.waves[i].update(dt)) view.waves.splice(i, 1);
    for (let i = view.bursts.length - 1; i >= 0; i--) {
      const b = view.bursts[i];
      b.life -= rawDt;
      if (b.life <= 0) { dropBurst(b); view.bursts.splice(i, 1); continue; }
      const arr = b.geo.attributes.position.array;
      for (const [k, v] of b.velocities.entries()) {
        v.y -= 11 * rawDt;
        arr[k * 3] += v.x * rawDt;
        arr[k * 3 + 1] = Math.max(0.05, arr[k * 3 + 1] + v.y * rawDt);
        arr[k * 3 + 2] += v.z * rawDt;
      }
      b.geo.attributes.position.needsUpdate = true;
      b.mat.opacity = b.life / b.maxLife;
    }
  }

  /** 在 run.advance 之前调用：同伴与防线先播完上一帧的动作，再由规则决定是否出手。 */
  function animate(dt) {
    const playing = run.phase === 'playing', { clock } = run;
    gate?.update(clock);
    barricade?.update(dt);
    if (raising && playing) {
      raising.scale.y = Math.min(1, raising.scale.y + dt * 1.9);
      if (raising.scale.y === 1) { burst(raising.position.clone().add(at(0, .6, 0)), 0xffc668, 18); raising = null; }
    }
    for (const [id, watcher] of watchers) if (playing || id === 'torch_thrower' || id === 'frost_hunter') watcher.update(dt, clock);
  }

  /** 在 run.advance 之后调用，让模型和特效跟上战斗。 */
  function update(dt, rawDt) {
    const playing = run.phase === 'playing';
    glow(playing);
    snares?.update(dt, run.snares);
    if (rubble > 0 && playing && (rubble -= dt) <= 0) { remove(barricade?.root); barricade = null; }

    const zones = run.nightly.burnZones;
    for (const zone of zones) {
      if (!zoneFx.has(zone)) zoneFx.set(zone, createEmberPatch(scene, zone.at, zone.radius));
      zoneFx.get(zone).update(BUILD.torch_thrower.burnTime - zone.life, zone.life);
    }
    for (const [zone, fx] of zoneFx) if (!zones.includes(zone)) { fx.dispose(); zoneFx.delete(zone); }

    dressWolves(dt);
    for (const [b, mesh] of boltMeshes) {
      if (!run.bolts.includes(b)) { remove(mesh); boltMeshes.delete(b); continue; }
      mesh.position.copy(b.pos);
      mesh.lookAt(b.pos.clone().add(b.vel));
    }
    for (const { pos, vel, look } of run.spears) {
      look.mesh.position.copy(pos);
      look.mesh.lookAt(pos.clone().add(vel));
      look.trail.push(pos);
    }
    moveDying(dt);
    moveDebris(dt, rawDt);
  }

  function endSlowMotion() { view.slowMotion = 0; view.lens = null; }

  return Object.assign(view, { on, attach(battle) { run = battle; }, scaleTime, settle, animate, update, clearNight, clearStuck, endSlowMotion });
}