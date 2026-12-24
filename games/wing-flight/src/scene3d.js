import * as THREE from 'three';
import { CANYON_HALF_WIDTH } from './flight-physics.js';

// 程序化生成写字楼玻璃幕墙纹理（整齐窗格 + 随机暖光办公室窗户）
function makeBuildingTexture(baseHex, winHex, litHex) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = baseHex;
  g.fillRect(0, 0, 128, 256);

  const cols = 4;
  const rows = 10;
  const padX = 8;
  const padY = 6;
  const cw = (128 - padX * (cols + 1)) / cols;
  const ch = (256 - padY * (rows + 1)) / rows;

  for (let r = 0; r < rows; r++) {
    // 楼层浅色腰线
    g.fillStyle = 'rgba(255,255,255,0.22)';
    g.fillRect(0, padY + r * (ch + padY) - 3, 128, 2);
    for (let col = 0; col < cols; col++) {
      const x = padX + col * (cw + padX);
      const y = padY + r * (ch + padY);
      const isLit = ((r * 7 + col * 13) % 5) === 0;
      g.fillStyle = isLit ? litHex : winHex;
      g.fillRect(x, y, cw, ch);
      // 玻璃斜向高光反光
      g.fillStyle = 'rgba(255,255,255,0.24)';
      g.fillRect(x + 2, y + 2, cw * 0.35, ch - 4);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 程序化生成城市 CBD 柏油大道纹理（双黄线 + 白色车道虚线 + 两侧人行道）
function makeRoadTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');

  // 两侧浅灰人行道
  g.fillStyle = '#c8d2dc';
  g.fillRect(0, 0, 256, 256);
  // 中间深灰柏油马路
  g.fillStyle = '#3d4654';
  g.fillRect(28, 0, 200, 256);
  // 路缘白线
  g.fillStyle = '#eef3f8';
  g.fillRect(34, 0, 4, 256);
  g.fillRect(218, 0, 4, 256);
  // 中央双黄线
  g.fillStyle = '#ffd32a';
  g.fillRect(124, 0, 3, 256);
  g.fillRect(130, 0, 3, 256);
  // 左右车道白色虚线
  g.fillStyle = '#ffffff';
  for (let y = 12; y < 256; y += 64) {
    g.fillRect(80, y, 4, 34);
    g.fillRect(172, y, 4, 34);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 22);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createScene3D(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x6ec7ff);
  scene.fog = new THREE.Fog(0x93daff, 75, 240);

  const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.2, 360);
  camera.position.set(0, 16.5, -10);

  // 晴朗暖阳三点光
  const hemi = new THREE.HemisphereLight(0xf2faff, 0x6f86a6, 1.2);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xfff5dc, 1.3);
  sun.position.set(28, 56, -20);
  scene.add(sun);

  const rim = new THREE.DirectionalLight(0xaad8ff, 0.45);
  rim.position.set(-22, 18, 25);
  scene.add(rim);

  // --- 主角：升级版丑萌打工小人 + 双层 9 片灵动大白翅膀 ---
  const player = new THREE.Group();
  scene.add(player);

  const skinMat = new THREE.MeshLambertMaterial({ color: 0xffd7ba });
  const blushMat = new THREE.MeshLambertMaterial({ color: 0xff9aa2 });
  const shirtMat = new THREE.MeshLambertMaterial({ color: 0xf8fbff });
  const vestMat = new THREE.MeshLambertMaterial({ color: 0x34495e });
  const pantsMat = new THREE.MeshLambertMaterial({ color: 0x222d40 });
  const shoeMat = new THREE.MeshLambertMaterial({ color: 0x161c26 });
  const tieMat = new THREE.MeshLambertMaterial({ color: 0xff2e4c });
  const hairMat = new THREE.MeshLambertMaterial({ color: 0x1e2533 });
  const lensMat = new THREE.MeshLambertMaterial({ color: 0xdff4ff });
  const wingMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const wingMidMat = new THREE.MeshLambertMaterial({ color: 0xf0f8ff });
  const wingTipMat = new THREE.MeshLambertMaterial({ color: 0xfff7df });

  // 圆润躯干（白衬衫 + 领口 + 深蓝背带感西装下摆）
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.54, 1.12, 12), shirtMat);
  torso.position.y = 0.04;
  player.add(torso);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.545, 0.55, 0.16, 12), pantsMat);
  belt.position.y = -0.42;
  player.add(belt);

  // 随风狂甩的立体尖头红领带
  const tiePivot = new THREE.Group();
  tiePivot.position.set(0, 0.48, 0.44);
  const tieKnot = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.14), tieMat);
  const tieBody = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.62, 0.08), tieMat);
  tieBody.position.y = -0.34;
  const tieTip = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.24, 4), tieMat);
  tieTip.rotation.x = Math.PI;
  tieTip.rotation.y = Math.PI / 4;
  tieTip.position.y = -0.76;
  tiePivot.add(tieKnot, tieBody, tieTip);
  player.add(tiePivot);

  // 大圆头 + 圆耳 + 发型 + 黑框眼镜与反光镜片
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.56, 16, 14), skinMat);
  head.position.y = 1.06;
  player.add(head);

  const earL = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), skinMat);
  earL.position.set(0.54, 1.04, 0);
  const earR = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), skinMat);
  earR.position.set(-0.54, 1.04, 0);
  player.add(earL, earR);

  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.585, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.54), hairMat);
  hair.position.set(0, 1.1, -0.05);
  player.add(hair);

  // 眼镜框 + 双镜片 + 腮红
  const glassesBar = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.08, 0.12), hairMat);
  glassesBar.position.set(0, 1.1, 0.5);
  const lensL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.1), lensMat);
  lensL.position.set(0.22, 1.07, 0.52);
  const lensR = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.1), lensMat);
  lensR.position.set(-0.22, 1.07, 0.52);
  const blushL = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), blushMat);
  blushL.position.set(0.34, 0.9, 0.44);
  const blushR = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), blushMat);
  blushR.position.set(-0.34, 0.9, 0.44);
  player.add(glassesBar, lensL, lensR, blushL, blushR);

  // 圆润小短手（白袖子 + 小圆手）
  function buildArm(sign) {
    const g = new THREE.Group();
    g.position.set(sign * 0.62, 0.28, 0.06);
    g.rotation.z = -sign * 0.34;
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.12, 0.56, 8), shirtMat);
    sleeve.position.y = -0.24;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), skinMat);
    hand.position.y = -0.56;
    g.add(sleeve, hand);
    return g;
  }
  player.add(buildArm(1), buildArm(-1));

  // 西装小短腿 + 小黑皮鞋（失衡时疯狂乱蹬）
  function buildLeg(sign) {
    const pivot = new THREE.Group();
    pivot.position.set(sign * 0.24, -0.48, 0);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.62, 8), pantsMat);
    leg.position.y = -0.3;
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.44), shoeMat);
    shoe.position.set(0, -0.64, 0.08);
    pivot.add(leg, shoe);
    return pivot;
  }
  const leftLegPivot = buildLeg(1);
  const rightLegPivot = buildLeg(-1);
  player.add(leftLegPivot, rightLegPivot);

  // 翅膀背部底座
  const wingMount = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), vestMat);
  wingMount.scale.set(1.2, 0.9, 0.55);
  wingMount.position.set(0, 0.26, -0.42);
  player.add(wingMount);

  // 双层 9 片弧形灵动大白翅膀（主羽 5 片 + 副羽 4 片，带羽梢波浪弹性）
  function buildWing(sign) {
    const root = new THREE.Group();
    root.position.set(sign * 0.34, 0.32, -0.44);

    // 翼骨
    const bone = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 1.9, 8), wingMat);
    bone.rotation.z = -sign * Math.PI * 0.5;
    bone.position.set(sign * 0.95, 0.12, 0);
    root.add(bone);

    const feathers = [];
    // 上层 5 片主飞羽（扇形展开）
    for (let i = 0; i < 5; i++) {
      const len = 1.6 + i * 0.36;
      const mat = i >= 3 ? wingTipMat : wingMat;
      const fg = new THREE.Group();
      fg.position.set(sign * (0.45 + i * 0.38), 0.1 - i * 0.04, -0.06 - i * 0.1);
      const blade = new THREE.Mesh(new THREE.BoxGeometry(len, 0.11, 0.44 - i * 0.03), mat);
      blade.position.set(sign * len * 0.42, 0, -0.08);
      blade.rotation.y = -sign * (0.08 + i * 0.08);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.22 - i * 0.015, 0.55, 6), mat);
      tip.rotation.z = -sign * Math.PI * 0.5;
      tip.position.set(sign * (len * 0.9 + 0.18), 0, -0.14 - i * 0.04);
      fg.add(blade, tip);
      root.add(fg);
      feathers.push({ group: fg, idx: i });
    }
    // 下层 4 片蓬松副羽
    for (let i = 0; i < 4; i++) {
      const len = 1.15 + i * 0.24;
      const sub = new THREE.Mesh(new THREE.BoxGeometry(len, 0.09, 0.36), wingMidMat);
      sub.position.set(sign * (0.6 + i * 0.32), -0.08 - i * 0.04, -0.26 - i * 0.1);
      sub.rotation.y = -sign * (0.18 + i * 0.08);
      root.add(sub);
    }

    const gust = new THREE.Mesh(
      new THREE.RingGeometry(0.5, 1.05, 18),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide })
    );
    gust.rotation.x = Math.PI / 2;
    gust.position.set(sign * 1.65, -0.5, -0.12);
    root.add(gust);

    const dragWarn = new THREE.Mesh(
      new THREE.RingGeometry(0.35, 0.72, 14),
      new THREE.MeshBasicMaterial({ color: 0xff6b81, transparent: true, opacity: 0, side: THREE.DoubleSide })
    );
    dragWarn.rotation.x = Math.PI / 2;
    dragWarn.position.set(sign * 1.4, 0.55, -0.1);
    root.add(dragWarn);

    return { root, feathers, gust, dragWarn, sign };
  }

  // 相机从 -Z 朝 +Z 看：屏幕左 = +X，屏幕右 = -X
  const leftWing = buildWing(1);
  const rightWing = buildWing(-1);
  player.add(leftWing.root);
  player.add(rightWing.root);

  // --- 无尽城市 CBD 街区：城市水泥地 + 柏油双黄线大道 + 穿梭小汽车 ---
  const cityGround = new THREE.Mesh(
    new THREE.PlaneGeometry(280, 560),
    new THREE.MeshLambertMaterial({ color: 0xbfc9d4 })
  );
  cityGround.rotation.x = -Math.PI / 2;
  cityGround.position.set(0, 0, 140);
  scene.add(cityGround);

  const roadTex = makeRoadTexture();
  const road = new THREE.Mesh(
    new THREE.PlaneGeometry(CANYON_HALF_WIDTH * 2.15, 560),
    new THREE.MeshLambertMaterial({ map: roadTex })
  );
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0.08, 140);
  scene.add(road);

  // 路上行驶的彩色低模小汽车（彻底告别“河流”错觉，强化高空城市场景）
  const carColors = [0xff4757, 0xffd32a, 0x1e90ff, 0xffffff, 0x2ed573, 0xff7f27];
  const cars = [];
  const CAR_SPAN = 320;
  for (let i = 0; i < 14; i++) {
    const cg = new THREE.Group();
    const cMat = new THREE.MeshLambertMaterial({ color: carColors[i % carColors.length] });
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.72, 3.3), cMat);
    body.position.y = 0.56;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.58, 1.75), lensMat);
    cabin.position.set(0, 1.12, -0.15);
    cg.add(body, cabin);
    const lane = (i % 2 === 0 ? -3.4 : 3.4);
    cg.position.set(lane, 0.1, i * 23);
    scene.add(cg);
    cars.push({ group: cg, speed: i % 2 === 0 ? 14 : -12 });
  }

  // 程序化玻璃幕墙写字楼（4 套不同配色 + 天台女儿墙/水箱/招牌灯箱）
  const bldgMats = [
    new THREE.MeshLambertMaterial({ map: makeBuildingTexture('#dce8f5', '#4b90d6', '#fff2b2') }),
    new THREE.MeshLambertMaterial({ map: makeBuildingTexture('#e8eff7', '#3f7ec2', '#ffe999') }),
    new THREE.MeshLambertMaterial({ map: makeBuildingTexture('#f4ede1', '#5a9be0', '#fff4c2') }),
    new THREE.MeshLambertMaterial({ map: makeBuildingTexture('#d2e2f2', '#396fa8', '#ffd88a') }),
  ];
  const roofMat = new THREE.MeshLambertMaterial({ color: 0x9aa9bc });
  const signColors = [0xff4757, 0x1e90ff, 0xffa502, 0x2ed573];

  const BLDG_STEP = 18;
  const BLDG_PAIRS = 16;
  const BLDG_SPAN = BLDG_STEP * BLDG_PAIRS;
  const bldgPairs = [];
  for (let i = 0; i < BLDG_PAIRS; i++) {
    const z = -10 + i * BLDG_STEP;
    const pair = new THREE.Group();
    pair.position.z = z;
    for (let side = -1; side <= 1; side += 2) {
      const h = 34 + ((Math.abs(i * 13 + side * 7)) % 22);
      const w = 10 + ((Math.abs(i * 5)) % 5);
      const d = 14.5;
      const mat = bldgMats[Math.abs(i + (side > 0 ? 2 : 0)) % bldgMats.length];
      const bx = side * (CANYON_HALF_WIDTH + w * 0.5 + 0.6);

      const bldg = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      bldg.position.set(bx, h * 0.5, 0);
      pair.add(bldg);

      // 天台女儿墙与设备箱
      const parapet = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 1.0, d + 0.5), roofMat);
      parapet.position.set(bx, h + 0.5, 0);
      pair.add(parapet);

      // 楼体亮色霓虹/企业招牌灯箱（增加写字楼识别度）
      if ((i + (side > 0 ? 1 : 0)) % 2 === 0) {
        const sign = new THREE.Mesh(
          new THREE.BoxGeometry(0.45, 2.2, 6.2),
          new THREE.MeshBasicMaterial({ color: signColors[(i + (side > 0 ? 1 : 0)) % signColors.length] })
        );
        sign.position.set(side * (CANYON_HALF_WIDTH + 0.45), 14 + (i % 3) * 4, 0);
        pair.add(sign);
      }
    }
    scene.add(pair);
    bldgPairs.push(pair);
  }

  // 起点：公司 18F 开放式办公阳台（去掉会挡住镜头的顶梁，保留脚下地板、两侧立柱、工位与老板）
  const officeGroup = new THREE.Group();
  officeGroup.position.set(0, 12.2, -3.5);
  const floorDeck = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.7, 5.2), new THREE.MeshLambertMaterial({ color: 0xe8eef5 }));
  officeGroup.add(floorDeck);
  const frameMat = new THREE.MeshLambertMaterial({ color: 0x3b4a5e });
  const frameL = new THREE.Mesh(new THREE.BoxGeometry(0.35, 5.2, 0.35), frameMat);
  frameL.position.set(-3.9, 2.8, 2.3);
  const frameR = new THREE.Mesh(new THREE.BoxGeometry(0.35, 5.2, 0.35), frameMat);
  frameR.position.set(3.9, 2.8, 2.3);
  officeGroup.add(frameL, frameR);
  // 工位办公桌 + 电脑显示器
  const desk = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.0, 1.2), new THREE.MeshLambertMaterial({ color: 0xd9a97c }));
  desk.position.set(-1.8, 0.85, -0.4);
  const monitor = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.7, 0.12), new THREE.MeshBasicMaterial({ color: 0x8be9fd }));
  monitor.position.set(-1.8, 1.75, -0.4);
  officeGroup.add(desk, monitor);
  // 挥手喊你回来加班的老板
  const boss = new THREE.Group();
  boss.position.set(2.0, 1.1, -0.3);
  const bossBody = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 1.1, 10), pantsMat);
  const bossHead = new THREE.Mesh(new THREE.SphereGeometry(0.44, 12, 10), skinMat);
  bossHead.position.y = 0.88;
  const bossArm = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.72, 8), pantsMat);
  bossArm.position.set(-0.55, 0.52, 0.2);
  bossArm.rotation.z = 0.85;
  boss.add(bossBody, bossHead, bossArm);
  officeGroup.add(boss);
  scene.add(officeGroup);

  // 低模圆润白云（随玩家 z 无限循环）
  const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const clouds = [];
  const CLOUD_SPAN = 360;
  for (let i = 0; i < 16; i++) {
    const cg = new THREE.Group();
    const s = 1.2 + (i % 3) * 0.55;
    const c1 = new THREE.Mesh(new THREE.SphereGeometry(2.2 * s, 10, 8), cloudMat);
    const c2 = new THREE.Mesh(new THREE.SphereGeometry(1.6 * s, 10, 8), cloudMat);
    c2.position.set(1.9 * s, -0.3, 0.2);
    const c3 = new THREE.Mesh(new THREE.SphereGeometry(1.5 * s, 10, 8), cloudMat);
    c3.position.set(-1.8 * s, -0.4, -0.2);
    cg.add(c1, c2, c3);
    cg.position.set((i % 2 === 0 ? -1 : 1) * (12 + (i * 7) % 24), 27 + (i * 5) % 10, i * 22);
    scene.add(cg);
    clouds.push(cg);
  }

  // --- 动态元素：双层发光加速环、可视化白色横风丝、羽毛粒子 ---
  const ringMeshes = [];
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
    windLines.length = 0;

    // 双层发光金色加速环 + 半透明气流光盘
    for (let i = 0; i < course.rings.length; i++) {
      const r = course.rings[i];
      const rg = new THREE.Group();
      const outerMat = new THREE.MeshLambertMaterial({ color: 0xffd32a, emissive: 0x805400 });
      const outer = new THREE.Mesh(new THREE.TorusGeometry(r.r, 0.28, 12, 28), outerMat);
      const innerMat = new THREE.MeshBasicMaterial({ color: 0xfff3a1, transparent: true, opacity: 0.7 });
      const inner = new THREE.Mesh(new THREE.TorusGeometry(r.r * 0.82, 0.08, 8, 22), innerMat);
      const disc = new THREE.Mesh(
        new THREE.CircleGeometry(r.r * 0.82, 20),
        new THREE.MeshBasicMaterial({ color: 0xffeaa7, transparent: true, opacity: 0.14, side: THREE.DoubleSide })
      );
      rg.add(outer, inner, disc);
      rg.position.set(-r.x, r.y, r.z);
      dynamicGroup.add(rg);
      ringMeshes.push({ data: r, group: rg, outerMat, innerMat, disc });
    }

    // 清晰可见的白色流动横风丝线
    const windMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.76 });
    for (let i = 0; i < course.winds.length; i++) {
      const w = course.winds[i];
      for (let k = 0; k < 10; k++) {
        const line = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.11, 0.11), windMat);
        const lz = w.zStart + (k / 10) * (w.zEnd - w.zStart);
        const ly = 10 + (k % 5) * 2.4;
        const lx = ((k * 3.7) % 16) - 8;
        line.position.set(lx, ly, lz);
        dynamicGroup.add(line);
        windLines.push({ mesh: line, dir: w.force >= 0 ? -1 : 1 });
      }
    }
  }

  let shakeTime = 0;
  let smoothPitch = 0.05;
  let smoothSpreadL = 0.96;
  let smoothSpreadR = 0.96;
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
    // 无尽城市双向循环推进（重开或复活回到低 z 时也会立刻拉回玩家身边，不会跑远）
    cityGround.position.z = state.z + 140;
    road.position.z = state.z + 140;
    roadTex.offset.y = -state.z * 0.04;
    for (let i = 0; i < bldgPairs.length; i++) {
      while (bldgPairs[i].position.z < state.z - 28) bldgPairs[i].position.z += BLDG_SPAN;
      while (bldgPairs[i].position.z > state.z + BLDG_SPAN - 28) bldgPairs[i].position.z -= BLDG_SPAN;
    }
    for (let i = 0; i < clouds.length; i++) {
      while (clouds[i].position.z < state.z - 40) clouds[i].position.z += CLOUD_SPAN;
      while (clouds[i].position.z > state.z + CLOUD_SPAN - 40) clouds[i].position.z -= CLOUD_SPAN;
    }
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i];
      c.group.position.z += c.speed * dt;
      while (c.group.position.z < state.z - 35) c.group.position.z += CAR_SPAN;
      while (c.group.position.z > state.z + CAR_SPAN - 35) c.group.position.z -= CAR_SPAN;
    }

    // 主角位姿（俯仰角平滑插值，彻底消除硬跳抖动）
    player.position.set(-state.x, state.y, state.z);
    const targetPitch = state.isDiving ? -0.45 : state.pitch;
    smoothPitch += (targetPitch - smoothPitch) * Math.min(1, dt * 10);
    player.rotation.set(smoothPitch, 0, state.roll);

    // 左右翅膀 1:1 绝对角度 + 外侧主羽波浪弹性延迟
    const lRad = state.leftAngle * 0.92;
    const rRad = state.rightAngle * 0.92;
    leftWing.root.rotation.z = lRad;
    rightWing.root.rotation.z = -rRad;

    const lFlex = Math.max(-0.32, Math.min(0.32, -state.leftVel * 0.055));
    const rFlex = Math.max(-0.32, Math.min(0.32, -state.rightVel * 0.055));
    for (let i = 0; i < leftWing.feathers.length; i++) {
      leftWing.feathers[i].group.rotation.z = lFlex * (i * 0.25);
      rightWing.feathers[i].group.rotation.z = -rFlex * (i * 0.25);
    }

    const targetSpreadL = state.isDiving ? 0.64 : (state.leftVel < -0.6 ? 1.06 : 0.96);
    const targetSpreadR = state.isDiving ? 0.64 : (state.rightVel < -0.6 ? 1.06 : 0.96);
    smoothSpreadL += (targetSpreadL - smoothSpreadL) * Math.min(1, dt * 12);
    smoothSpreadR += (targetSpreadR - smoothSpreadR) * Math.min(1, dt * 12);
    leftWing.root.scale.set(smoothSpreadL, 1, 1);
    rightWing.root.scale.set(smoothSpreadR, 1, 1);

    leftWing.gust.material.opacity = state.leftBoostFlash > 0 ? state.leftBoostFlash * 4.5 : 0;
    rightWing.gust.material.opacity = state.rightBoostFlash > 0 ? state.rightBoostFlash * 4.5 : 0;
    leftWing.dragWarn.material.opacity = state.leftDragFlash > 0 ? state.leftDragFlash * 4.0 : 0;
    rightWing.dragWarn.material.opacity = state.rightDragFlash > 0 ? state.rightDragFlash * 4.0 : 0;

    // 红领带狂甩 + 失衡小短腿乱蹬
    const panic = Math.min(1, Math.abs(state.roll) * 1.15 + (state.phase === 'crashed' ? 1 : 0));
    const kickSpeed = 10 + panic * 18;
    const kickAmp = 0.25 + panic * 0.85;
    leftLegPivot.rotation.x = Math.sin(state.elapsed * kickSpeed) * kickAmp;
    rightLegPivot.rotation.x = -Math.sin(state.elapsed * kickSpeed) * kickAmp;
    tiePivot.rotation.x = 0.65 + Math.sin(state.elapsed * 16) * (0.25 + panic * 0.4);
    tiePivot.rotation.z = Math.cos(state.elapsed * 13) * (0.2 + panic * 0.5);

    // 加速环动画
    for (let i = 0; i < ringMeshes.length; i++) {
      const rm = ringMeshes[i];
      rm.group.rotation.z += dt * (rm.data.passed ? 4.0 : 1.2);
      if (rm.data.passed) {
        rm.outerMat.color.setHex(0x2ed573);
        rm.outerMat.emissive.setHex(0x0f5c2d);
        rm.innerMat.color.setHex(0x7bed9f);
        rm.disc.visible = false;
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

    // 正后方 3D 追尾相机
    const targetFov = state.boostTimer > 0 ? 67 : (state.isDiving ? 63 : 58);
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

  return {
    rebuildCourseMeshes,
    updateVisuals,
    spawnFeathers,
    triggerShake,
    resize,
  };
}

