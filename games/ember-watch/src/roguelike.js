import { batch } from './facets.js';
import { createWatcher } from './watchers.js';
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
  campCard('knockback','震退','✴','强化蓝图',12,1,'满蓄命中震退附近狼群，可打断扑击、啃障与呼援。'),
  campCard('frost_pool','霜池','❄','防线',12,1,'雪道中段的池面持续减缓过境敌人。'),
  campCard('arbalest','重弩手','➶','同伴',16,1,'优先射击披甲兽，对披甲兽造成 2 点破甲伤（普通目标 1 伤）。'),
  campCard('collector','晶石采集员','✦','同伴',16,1,'每守完一夜，额外带回 8 晶石。'),
  campCard('drummer','战鼓手','♫','同伴',16,1,'周期性擂鼓，加快全体同伴出手。'),
  campCard('crow_scout','拾晶鸦','🐦','同伴',16,1,'每次拾取最多 3 颗晶石。独立啄击，每拾 3 颗强化下一击。'),
  campCard('sharp_spear','锋锐磨矛','⚔','进阶强化',14,99,'直击标枪伤害 +1（范围爆炸 +0.5），可无限叠加。'),
  campCard('war_rally','全军鼓舞','🚩','进阶强化',14,99,'全体同伴攻击速度 +10%，可无限叠加。'),
  {
    id: 'frost_hunter',
    tag: '可见同伴',
    icon: '❄️',
    name: '霜晶猎手',
    cost: 16,
    maxStacks: 1,
    desc: () => '优先狙击未减速影狼并溅射冰霜减速周围目标。',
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
    desc: () => '取矛冷却由 0.6 秒降至 0.35 秒，可更快连续出手。',
  },
  {
    id: 'spear_pouch',
    tag: '弹药储备',
    icon: '🏹',
    name: '矛袋',
    cost: 8,
    maxStacks: 2,
    desc: () => '矛袋容量 +1，回矛速度 +15%，立即补充 1 支。',
  },
  {
    id: 'torch_thrower',
    tag: '可见同伴',
    icon: '☄️',
    name: '火把掷手',
    cost: 16,
    maxStacks: 1,
    desc: () => '定时投出火把在狼群中炸开小范围火焰。',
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
  return createWatcher('frost_hunter',createFrostSpearMesh());
}

export function createTorchThrowerVisual() {
  return createWatcher('torch_thrower',createTorchMesh());
}

export function createSupportAlly(id) {
  return createWatcher(id);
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

function stoneMaterial() {
  return new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide,toneMapped:false});
}

export function createFrostPoolVisual() {
  const root=new THREE.Group();
  root.position.set(0,.082,-12);
  const mat=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,transparent:true,opacity:.66,depthWrite:false,toneMapped:false});
  const {face,finish}=batch(root,mat);
  const point=(i,r)=>[3.5*r*Math.cos(i*Math.PI/10),0,3.1*r*Math.sin(i*Math.PI/10)];
  for(let i=0;i<20;i++){
    const a=point(i,.944),b=point(i+1,.944);
    const inner=point(i,.43+.11*Math.cos(i*2));
    const next=point(i+1,.43+.11*Math.cos((i+1)*2));
    face(i%2 ? 0x439ac9 : 0x60bcd4,[0,0,0],inner,next);
    face([0x89d8fc,0x6eb6ec,0x86d8e8][i%3],inner,a,b,next);
    face(i%2 ? 0xdbffff : 0x93eaff,a,point(i,1),point(i+1,1),b);
    if(i%3===0) face(0xecffff,a,point(i+.26,.943),inner);
  }
  const sheet=finish();
  sheet.castShadow=sheet.receiveShadow=false;
  return root;
}

export function createFlameGateVisual() {
  const root = new THREE.Group();
  root.position.set(0, 0, FLAME_GATE_CONFIG.z);

  const {height:h, halfWidth:w}=FLAME_GATE_CONFIG;
  const basalt=0x383649, copper=0xc47742, ember=0xff8d2b, snow=0xc8dded;
  const stone=stoneMaterial();
  const {box,face,finish}=batch(root,stone);
  const fire=batch(root,new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false,side:THREE.DoubleSide}));
  // Light sits along the edges so the central lane keeps its contrast.
  for(const s of [-1,1]){
    const x=s*w;
    box(basalt,x,0,0,.66,h,.72,0,.73);
    box(0x56475a,x,0,0,1.05,1.53,1,0,.8);
    box(copper,x,1.48,0,.95,.13,.92);
    fire.box(ember,x-s*.18,1.61,.37,.058,h-2.36,.03);
    for (const y of [2.4,h-2.15,h-.58]){
      box(copper,x,y,0,.84,.29,.85);
      fire.box(ember,x,y+.12,0,.87,.075,.88);
    }
    face(copper,[x,h-2.3,.32],[x-s*1.9,h,.32],[x-s*1.3,h,.32],[x,h-1.42,.32]);
    box(basalt,x,h-.26,0,1.37,.63,1.2,0,.74);
    box(copper,x,h+.36,0,1.15,.12,1.08);
    fire.round(0xff6d23,x,h+.48,0,.38,1.06,.34,.025,6,s*.13);
    fire.round(0xffe792,x,h+.48,.19,.192,.74,.2,.025,6,-s*.08);
    fire.round(ember,x+s*.27,h+.48,0,.15,.59,.17,.01,6,s*.12);
  }
  box(basalt,0,h-.35,0,w*2,.51,.71);
  fire.box(ember,0,h-.35,.37,w*2-.56,.068,.06);
  box(snow,0,h+.16,0,w*2,.13,.79);
  for(const [size,z,color] of [[.86,.48,copper],[.67,.49,basalt],[.42,.5,ember]]){
    face(color,[-size,h,z],[0,h+size*1.3,z],[size,h,z],[0,h-size*1.3,z]);
  }
  fire.face(0xff9d22,[0,h+.42,.53],[.31,h,.53],[0,h-.42,.53],[-.31,h,.53]);
  fire.face(0xffedac,[0,h+.22,.54],[.15,h,.54],[0,h-.22,.54],[-.15,h,.54]);
  fire.finish().castShadow=false;
  finish();
  const veil=new THREE.ShaderMaterial({
    transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,side:THREE.DoubleSide,
    uniforms:{time:{value:0}},
    vertexShader:`
      varying vec2 v;
      void main(){
        v=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 v;
      uniform float time;
      void main(){
        float d=min(min(v.x,1.-v.x),1.-v.y);
        float wave=sin(v.y*29.-time*3.+v.x*7.)*.12;
        float light=.012+(.45+wave)*pow(1.-d,19.);
        gl_FragColor=vec4(1.,.32,.035,light);
      }`,
  });
  const curtain=new THREE.Mesh(new THREE.PlaneGeometry(2*w-.47,h-.26),veil);
  curtain.position.y=(h-.26)/2;
  root.add(curtain);
  const gateLight=new THREE.PointLight(0xff7722,4.6,16,1.5);
  gateLight.position.set(0,h*.65,.6);
  root.add(gateLight);
  function update(elapsed) {
    gateLight.intensity=4.2+Math.sin(elapsed*8)*.56;
    veil.uniforms.time.value=elapsed;
  }
  return {root,update};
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

  const halves=[-1,1].map(s=>{
    const half=new THREE.Group();
    half.rotation.order='YXZ';
    half.position.set(0,.56,0);
    root.add(half);
    const {box,round,finish}=batch(half,stoneMaterial());
    box(0x79412c,s*2.32,0,0,4.64,.25,.29);
    box(0xb8d9eb,s*2.32,.25,0,4.64,.052,.32);
    for(let j=0;j<5;j++){
      const x=s*(.47+j*.92);
      const h=.86+.13*Math.sin(j*4);
      round(0x643522,x,-.53,-.08,.23,h,.135,.89,6);
      round(0xe7c292,x,h-.53,-.08,.21,.24,.122,.03,6);
      box(0x41404b,x,-.02,.146,.42,.299,.07);
      box(0xd49857,x,.077,.195,.17,.087,.019);
    }
    finish();
    return half;
  });
  const [leftHalf,rightHalf]=halves;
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
  return { root, triggerRattle, update, bite, get bites(){return bites;} };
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
export function createFlameShockwave(scene, pos, radius = 3.8, color = 0xff7b29) {
  const geo = new THREE.RingGeometry(color===0xff7b29 ? .25 : .53, .58, 40);
  const mat = new THREE.MeshBasicMaterial({
    color,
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
