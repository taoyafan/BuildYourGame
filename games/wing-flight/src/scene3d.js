import * as THREE from 'three';
import { COURSE_LENGTH, CANYON_HALF_WIDTH, getObstaclePos } from './flight-physics.js';

export function createScene3D(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    preserveDrawingBuffer: true, // 方便翻车瞬间零开销截取 9:16 高光海报
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x70cbff);
  scene.fog = new THREE.Fog(0x8fd9ff, 65, 220);

  const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.2, 340);
  camera.position.set(0, 16.5, -10);

  // 晴朗高饱和暖阳光照
  const hemi = new THREE.HemisphereLight(0xeef8ff, 0x7da2c8, 1.15);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xfff4d6, 1.25);
  sun.position.set(24, 52, -18);
  scene.add(sun);

  // --- 主角：丑萌打工小人 + 超大纯白多羽片翅膀 ---
  const player = new THREE.Group();
  scene.add(player);

  const skinMat = new THREE.MeshLambertMaterial({ color: 0xffd5b8 });
  const shirtMat = new THREE.MeshLambertMaterial({ color: 0xf7fbff });
  const pantsMat = new THREE.MeshLambertMaterial({ color: 0x263248 });
  const tieMat = new THREE.MeshLambertMaterial({ color: 0xff2e4c });
  const hairMat = new THREE.MeshLambertMaterial({ color: 0x1e2533 });
  const wingMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const wingTipMat = new THREE.MeshLambertMaterial({ color: 0xeaf6ff });

  // 躯干（圆滚滚白衬衫）
  const torso = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.18, 0.68), shirtMat);
  torso.position.y = 0.05;
  player.add(torso);

  // 随风狂甩的鲜红领带
  const tiePivot = new THREE.Group();
  tiePivot.position.set(0, 0.45, 0.36);
  const tieMesh = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.72, 0.08), tieMat);
  tieMesh.position.y = -0.32;
  tiePivot.add(tieMesh);
  player.add(tiePivot);

  // 大圆头 + 头发 + 黑框眼镜
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.58, 14, 12), skinMat);
  head.position.y = 1.06;
  player.add(head);

  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.6, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52), hairMat);
  hair.position.set(0, 1.1, -0.04);
  player.add(hair);

  // 黑框眼镜（后背视角侧脸也能看到粗黑镜腿，翻转时正脸超搞笑）
  const glasses = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.24, 0.14), hairMat);
  glasses.position.set(0, 1.08, 0.52);
  player.add(glasses);

  // 小短手
  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.72, 0.26), shirtMat);
  leftArm.position.set(-0.68, 0.12, 0.05);
  leftArm.rotation.z = 0.28;
  player.add(leftArm);

  const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.72, 0.26), shirtMat);
  rightArm.position.set(0.68, 0.12, 0.05);
  rightArm.rotation.z = -0.28;
  player.add(rightArm);

  // 黑色西装小短腿（失衡时疯狂乱蹬）
  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.28, -0.52, 0);
  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.74, 0.34), pantsMat);
  leftLeg.position.y = -0.34;
  leftLegPivot.add(leftLeg);
  player.add(leftLegPivot);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.28, -0.52, 0);
  const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.74, 0.34), pantsMat);
  rightLeg.position.y = -0.34;
  rightLegPivot.add(rightLeg);
  player.add(rightLegPivot);

  // 超大纯白多羽片翅膀（每侧 5 片分层大羽片，轮廓极醒目）
  function buildWing(sign) {
    const root = new THREE.Group();
    root.position.set(sign * 0.42, 0.34, -0.34);

    const armBar = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.2, 0.22), wingMat);
    armBar.position.set(sign * 0.85, 0.08, 0);
    root.add(armBar);

    const feathers = [];
    const count = 5;
    for (let i = 0; i < count; i++) {
      const len = 1.65 + i * 0.32;
      const mat = i >= 3 ? wingTipMat : wingMat;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(len, 0.11, 0.56 - i * 0.04), mat);
      mesh.position.set(sign * (0.65 + i * 0.42), -0.02 - i * 0.04, -0.15 - i * 0.14);
      mesh.rotation.y = -sign * (0.12 + i * 0.08);
      root.add(mesh);
      feathers.push(mesh);
    }

    // 翅下白色气流反馈环（拍翅成功时亮起）
    const gust = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.92, 16),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide })
    );
    gust.rotation.x = Math.PI / 2;
    gust.position.set(sign * 1.5, -0.5, -0.1);
    root.add(gust);

    // 抬翅过猛微弱阻力提示
    const dragWarn = new THREE.Mesh(
      new THREE.RingGeometry(0.35, 0.72, 14),
      new THREE.MeshBasicMaterial({ color: 0xff6b81, transparent: true, opacity: 0, side: THREE.DoubleSide })
    );
    dragWarn.rotation.x = Math.PI / 2;
    dragWarn.position.set(sign * 1.4, 0.55, -0.1);
    root.add(dragWarn);

    return { root, feathers, gust, dragWarn };
  }

  // 相机从 -Z 朝 +Z 看：屏幕左 = +X，屏幕右 = -X
  const leftWing = buildWing(1);
  const rightWing = buildWing(-1);
  player.add(leftWing.root);
  player.add(rightWing.root);

  // --- 静态世界：晴朗地面、写字楼峡谷、起点 18F 窗口+老板彩蛋、终点「下班自由！」平台 ---
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(260, COURSE_LENGTH + 200),
    new THREE.MeshLambertMaterial({ color: 0x9be28d })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, 0, COURSE_LENGTH * 0.5);
  scene.add(ground);

  // 写字楼下方城市大道
  const road = new THREE.Mesh(
    new THREE.PlaneGeometry(CANYON_HALF_WIDTH * 2.1, COURSE_LENGTH + 120),
    new THREE.MeshLambertMaterial({ color: 0x62738c })
  );
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0.08, COURSE_LENGTH * 0.5);
  scene.add(road);

  // 左右两排干净浅色 Low-Poly 写字楼
  const bldgColors = [0xdbe9f6, 0xeef5fc, 0xfff5e4, 0xd4e6f5, 0xe7eff8];
  const winMat = new THREE.MeshLambertMaterial({ color: 0x5ca4e6 });
  for (let z = -10; z < COURSE_LENGTH - 12; z += 18) {
    for (let side = -1; side <= 1; side += 2) {
      const h = 34 + ((Math.abs(z * 13 + side * 7)) % 22);
      const w = 10 + ((Math.abs(z * 5)) % 5);
      const d = 14;
      const color = bldgColors[Math.abs(Math.floor(z / 18) + (side > 0 ? 2 : 0)) % bldgColors.length];
      const bldg = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        new THREE.MeshLambertMaterial({ color })
      );
      const bx = side * (CANYON_HALF_WIDTH + w * 0.5 + 0.6);
      bldg.position.set(bx, h * 0.5, z);
      scene.add(bldg);

      // 朝向峡谷一侧的简洁蓝色大玻璃条
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.18, h - 6, d - 2.4), winMat);
      strip.position.set(side * (CANYON_HALF_WIDTH + 0.55), h * 0.5 + 1, z);
      scene.add(strip);
    }
  }

  // 起点 18F 写字楼跳台窗口 + 低模老板彩蛋
  const launchLedge = new THREE.Mesh(
    new THREE.BoxGeometry(6.5, 0.7, 4.2),
    new THREE.MeshLambertMaterial({ color: 0xeaf2fb })
  );
  launchLedge.position.set(0, 12.2, -3.2);
  scene.add(launchLedge);

  const boss = new THREE.Group();
  boss.position.set(1.9, 13.3, -3.6);
  const bossBody = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.1, 0.6), pantsMat);
  const bossHead = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 8), skinMat);
  bossHead.position.y = 0.88;
  const bossArm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.75, 0.24), pantsMat);
  bossArm.position.set(-0.55, 0.52, 0.2);
  bossArm.rotation.z = 0.8;
  boss.add(bossBody, bossHead, bossArm);
  scene.add(boss);

  // 低模圆润白云
  const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  for (let i = 0; i < 18; i++) {
    const cg = new THREE.Group();
    const s = 1.2 + (i % 3) * 0.55;
    const c1 = new THREE.Mesh(new THREE.SphereGeometry(2.2 * s, 10, 8), cloudMat);
    const c2 = new THREE.Mesh(new THREE.SphereGeometry(1.6 * s, 10, 8), cloudMat);
    c2.position.set(1.9 * s, -0.3, 0.2);
    const c3 = new THREE.Mesh(new THREE.SphereGeometry(1.5 * s, 10, 8), cloudMat);
    c3.position.set(-1.8 * s, -0.4, -0.2);
    cg.add(c1, c2, c3);
    cg.position.set((i % 2 === 0 ? -1 : 1) * (12 + (i * 7) % 24), 26 + (i * 5) % 14, i * 20);
    scene.add(cg);
  }

  // 300m 终点：「下班自由！」海蓝草绿平台 + 醒目彩虹拱门
  const finishGroup = new THREE.Group();
  finishGroup.position.set(0, 12.5, COURSE_LENGTH + 4);
  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(20, 1.4, 18),
    new THREE.MeshLambertMaterial({ color: 0x2ed573 })
  );
  finishGroup.add(deck);
  const archMat = new THREE.MeshLambertMaterial({ color: 0xff4757 });
  const pillarL = new THREE.Mesh(new THREE.BoxGeometry(1.2, 10, 1.2), archMat);
  pillarL.position.set(-7.5, 5.5, -4);
  const pillarR = new THREE.Mesh(new THREE.BoxGeometry(1.2, 10, 1.2), archMat);
  pillarR.position.set(7.5, 5.5, -4);
  const beam = new THREE.Mesh(
    new THREE.BoxGeometry(16.8, 2.2, 1.4),
    new THREE.MeshLambertMaterial({ color: 0xffd32a })
  );
  beam.position.set(0, 10.6, -4);
  finishGroup.add(pillarL, pillarR, beam);
  scene.add(finishGroup);

  // --- 动态元素：加速环、障碍、可视化白色横风丝、羽毛粒子 ---
  const ringMeshes = [];
  const obsMeshes = [];
  const windLines = [];
  const feathersPool = [];
  const dynamicGroup = new THREE.Group();
  scene.add(dynamicGroup);

  const featherGeo = new THREE.BoxGeometry(0.42, 0.05, 0.18);
  const featherMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  for (let i = 0; i < 42; i++) {
    const m = new THREE.Mesh(featherGeo, featherMat);
    m.visible = false;
    scene.add(m);
    feathersPool.push({ mesh: m, life: 0, vx: 0, vy: 0, vz: 0, rx: 0, rz: 0 });
  }
  let featherCursor = 0;

  function spawnFeathers(x, y, z, count, spread) {
    const sx = -x;
    for (let i = 0; i < count; i++) {
      const f = feathersPool[featherCursor];
      featherCursor = (featherCursor + 1) % feathersPool.length;
      f.mesh.position.set(
        sx + (Math.random() - 0.5) * 1.4,
        y + (Math.random() - 0.5) * 0.8,
        z + (Math.random() - 0.5) * 0.8
      );
      f.vx = (Math.random() - 0.5) * spread;
      f.vy = (Math.random() - 0.2) * spread * 0.7;
      f.vz = (Math.random() - 0.5) * spread * 0.6;
      f.rx = (Math.random() - 0.5) * 8;
      f.rz = (Math.random() - 0.5) * 8;
      f.life = 0.75 + Math.random() * 0.55;
      f.mesh.visible = true;
    }
  }

  function rebuildCourseMeshes(course) {
    while (dynamicGroup.children.length > 0) {
      dynamicGroup.remove(dynamicGroup.children[0]);
    }
    ringMeshes.length = 0;
    obsMeshes.length = 0;
    windLines.length = 0;

    // 亮金色发光加速环
    for (let i = 0; i < course.rings.length; i++) {
      const r = course.rings[i];
      const mat = new THREE.MeshLambertMaterial({ color: 0xffd32a, emissive: 0x6b4700 });
      const torus = new THREE.Mesh(new THREE.TorusGeometry(r.r, 0.26, 10, 26), mat);
      torus.position.set(-r.x, r.y, r.z);
      dynamicGroup.add(torus);
      ringMeshes.push({ data: r, mesh: torus, mat });
    }

    // 跳色障碍
    for (let i = 0; i < course.obstacles.length; i++) {
      const o = course.obstacles[i];
      const g = new THREE.Group();
      if (o.type === 'ac') {
        const box = new THREE.Mesh(
          new THREE.BoxGeometry(o.w, o.h, o.d),
          new THREE.MeshLambertMaterial({ color: 0xc8d6e5 })
        );
        const fan = new THREE.Mesh(
          new THREE.BoxGeometry(0.18, 1.4, 0.28),
          new THREE.MeshLambertMaterial({ color: 0x2f3542 })
        );
        fan.position.set(o.x < 0 ? -o.w * 0.52 : o.w * 0.52, 0, 0);
        g.add(box, fan);
        g.userData.fan = fan;
      } else if (o.type === 'gondola') {
        const basket = new THREE.Mesh(
          new THREE.BoxGeometry(o.w, o.h, o.d),
          new THREE.MeshLambertMaterial({ color: 0xff7f27 })
        );
        const ropeMat = new THREE.MeshBasicMaterial({ color: 0x2f3542 });
        const ropeL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 18, 0.08), ropeMat);
        ropeL.position.set(-o.w * 0.42, 9.5, 0);
        const ropeR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 18, 0.08), ropeMat);
        ropeR.position.set(o.w * 0.42, 9.5, 0);
        g.add(basket, ropeL, ropeR);
      } else {
        // 呆萌圆滚滚大鸽子
        const body = new THREE.Mesh(
          new THREE.SphereGeometry(0.95, 10, 8),
          new THREE.MeshLambertMaterial({ color: 0xdfe6ee })
        );
        const beak = new THREE.Mesh(
          new THREE.ConeGeometry(0.26, 0.6, 6),
          new THREE.MeshLambertMaterial({ color: 0xffa502 })
        );
        beak.rotation.x = -Math.PI / 2;
        beak.position.set(0, 0.1, -1.1);
        g.add(body, beak);
      }
      g.position.set(-o.x, o.y, o.z);
      dynamicGroup.add(g);
      obsMeshes.push({ data: o, group: g });
    }

    // 清晰可见的白色流动横风丝线
    const windMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.72 });
    for (let i = 0; i < course.winds.length; i++) {
      const w = course.winds[i];
      for (let k = 0; k < 10; k++) {
        const line = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.1, 0.1), windMat);
        const lz = w.zStart + (k / 10) * (w.zEnd - w.zStart);
        const ly = 11 + (k % 5) * 2.4;
        const lx = ((k * 3.7) % 16) - 8;
        line.position.set(lx, ly, lz);
        dynamicGroup.add(line);
        windLines.push({ mesh: line, dir: w.force >= 0 ? -1 : 1 });
      }
    }
  }

  let shakeTime = 0;
  function triggerShake(duration) {
    shakeTime = Math.max(shakeTime, duration);
  }

  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function updateVisuals(state, dt) {
    // 更新主角位姿（屏幕左=+X，屏幕右=-X；roll>0 表示屏幕顺时针向右倾）
    player.position.set(-state.x, state.y, state.z);
    player.rotation.set(state.pitch, 0, state.roll);

    // 左右翅膀 1:1 绝对角度映射（+1 抬翅 +52°，-1 压翅 -52°）
    const lRad = state.leftAngle * 0.92;
    const rRad = state.rightAngle * 0.92;
    leftWing.root.rotation.z = lRad;
    rightWing.root.rotation.z = -rRad;

    // 下压张开兜风、上抬略收拢
    const lSpread = state.leftVel < -0.5 ? 1.08 : 0.92;
    const rSpread = state.rightVel < -0.5 ? 1.08 : 0.92;
    leftWing.root.scale.set(lSpread, 1, 1);
    rightWing.root.scale.set(rSpread, 1, 1);

    // 气流与抬翅阻力环可视化
    leftWing.gust.material.opacity = state.leftBoostFlash > 0 ? state.leftBoostFlash * 4.5 : 0;
    rightWing.gust.material.opacity = state.rightBoostFlash > 0 ? state.rightBoostFlash * 4.5 : 0;
    leftWing.dragWarn.material.opacity = state.leftDragFlash > 0 ? state.leftDragFlash * 4.0 : 0;
    rightWing.dragWarn.material.opacity = state.rightDragFlash > 0 ? state.rightDragFlash * 4.0 : 0;

    // 红领带随风狂甩 + 失衡小短腿乱蹬
    const panic = Math.min(1, Math.abs(state.roll) * 1.15 + (state.phase === 'crashed' ? 1 : 0));
    const kickSpeed = 10 + panic * 18;
    const kickAmp = 0.25 + panic * 0.85;
    leftLegPivot.rotation.x = Math.sin(state.elapsed * kickSpeed) * kickAmp;
    rightLegPivot.rotation.x = -Math.sin(state.elapsed * kickSpeed) * kickAmp;
    tiePivot.rotation.x = 0.65 + Math.sin(state.elapsed * 16) * (0.25 + panic * 0.4);
    tiePivot.rotation.z = Math.cos(state.elapsed * 13) * (0.2 + panic * 0.5);

    // 加速环状态
    for (let i = 0; i < ringMeshes.length; i++) {
      const rm = ringMeshes[i];
      rm.mesh.rotation.z += dt * (rm.data.passed ? 3.5 : 1.1);
      if (rm.data.passed) {
        rm.mat.color.setHex(0x2ed573);
        rm.mat.emissive.setHex(0x0f5c2d);
      }
    }

    // 动态障碍位置与风扇旋转
    for (let i = 0; i < obsMeshes.length; i++) {
      const om = obsMeshes[i];
      const pos = getObstaclePos(om.data, state.elapsed);
      om.group.position.set(-pos.x, pos.y, pos.z);
      if (om.group.userData.fan) {
        om.group.userData.fan.rotation.x += dt * 11;
      }
    }

    // 横风白丝流动
    for (let i = 0; i < windLines.length; i++) {
      const wl = windLines[i];
      wl.mesh.position.x += wl.dir * dt * 15;
      if (wl.mesh.position.x > 9) wl.mesh.position.x = -9;
      if (wl.mesh.position.x < -9) wl.mesh.position.x = 9;
    }

    // 羽毛粒子更新
    for (let i = 0; i < feathersPool.length; i++) {
      const f = feathersPool[i];
      if (f.life <= 0) continue;
      f.life -= dt;
      if (f.life <= 0) {
        f.mesh.visible = false;
        continue;
      }
      f.vy -= 3.2 * dt;
      f.mesh.position.x += f.vx * dt;
      f.mesh.position.y += f.vy * dt;
      f.mesh.position.z += f.vz * dt;
      f.mesh.rotation.x += f.rx * dt;
      f.mesh.rotation.z += f.rz * dt;
    }

    // 正后方 3D 追尾相机（带速度 FOV 拉远与撞击震动）
    const targetFov = state.boostTimer > 0 ? 67 : 58;
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 7);
    camera.updateProjectionMatrix();

    let camX = -state.x * 0.72;
    let camY = state.y + 2.35;
    let camZ = state.z - 8.6;
    if (state.phase === 'title') {
      camX = Math.sin(performance.now() * 0.0007) * 1.4;
      camY = 15.8;
      camZ = -8.4;
    }
    if (shakeTime > 0) {
      shakeTime = Math.max(0, shakeTime - dt);
      camX += (Math.random() - 0.5) * 0.65;
      camY += (Math.random() - 0.5) * 0.65;
    }

    camera.position.x += (camX - camera.position.x) * Math.min(1, dt * 9);
    camera.position.y += (camY - camera.position.y) * Math.min(1, dt * 9);
    camera.position.z += (camZ - camera.position.z) * Math.min(1, dt * 12);
    camera.lookAt(-state.x * 0.65, state.y + 0.6, state.z + 12);

    renderer.render(scene, camera);
  }

  // 合成 9:16 竖版翻车高光海报（小红书发笔记 / 评论配图）
  function capturePoster({ dist, remain, cleared, elapsed, reason }) {
    const pw = 540;
    const ph = 960;
    const off = document.createElement('canvas');
    off.width = pw;
    off.height = ph;
    const g = off.getContext('2d');

    // 绘制当前 3D 实机画面（居中裁切铺满 9:16）
    const sw = canvas.width;
    const sh = canvas.height;
    const scale = Math.max(pw / sw, ph / sh);
    const dw = sw * scale;
    const dh = sh * scale;
    g.drawImage(canvas, (pw - dw) * 0.5, (ph - dh) * 0.5, dw, dh);

    // 顶部暗角 + 标题条
    const topGrad = g.createLinearGradient(0, 0, 0, 210);
    topGrad.addColorStop(0, 'rgba(15, 32, 60, 0.78)');
    topGrad.addColorStop(1, 'rgba(15, 32, 60, 0)');
    g.fillStyle = topGrad;
    g.fillRect(0, 0, pw, 210);

    g.fillStyle = '#ffd32a';
    g.font = 'bold 22px sans-serif';
    g.textAlign = 'center';
    g.fillText('假如你有一个翅膀 · 实机挑战', pw * 0.5, 58);

    g.fillStyle = '#ffffff';
    g.font = '900 34px sans-serif';
    g.fillText('假如长了翅膀，但没给说明书', pw * 0.5, 108);

    // 底部战绩印章卡片
    const botGrad = g.createLinearGradient(0, ph - 260, 0, ph);
    botGrad.addColorStop(0, 'rgba(15, 32, 60, 0)');
    botGrad.addColorStop(1, 'rgba(15, 32, 60, 0.88)');
    g.fillStyle = botGrad;
    g.fillRect(0, ph - 260, pw, 260);

    g.fillStyle = cleared ? '#2ed573' : '#ff2e4c';
    g.fillRect(42, ph - 168, pw - 84, 72);
    g.fillStyle = '#ffffff';
    g.font = '900 30px sans-serif';
    const stamp = cleared
      ? '🏁 ' + elapsed.toFixed(2) + ' 秒逃离写字楼！'
      : '💥 飞出 ' + dist + 'm · 差 ' + remain + 'm 下班';
    g.fillText(stamp, pw * 0.5, ph - 122);

    g.fillStyle = 'rgba(255,255,255,0.92)';
    g.font = 'bold 20px sans-serif';
    g.fillText(reason || '左手控左翅右手控右翅，你能活过 3 秒吗？', pw * 0.5, ph - 52);

    try {
      return off.toDataURL('image/jpeg', 0.84);
    } catch (e) {
      return '';
    }
  }

  return {
    rebuildCourseMeshes,
    updateVisuals,
    spawnFeathers,
    triggerShake,
    capturePoster,
    resize,
  };
}
