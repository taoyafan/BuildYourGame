import * as THREE from 'three';
import { box, ball, cylinder, facet, group, canvasMap, mesh } from '../../shared/src/shapes.js';
import { variation, BLOCK_LENGTH } from '../../shared/src/blocks.js';

const sail = new THREE.ConeGeometry(.5, 1, 1, 3);
const rim = new THREE.TorusGeometry(1, .025, 5, 36);
const tau = 2 * Math.PI;
const up = new THREE.Vector3(0, 1, 0);
function beam(root, color, a, b, width) {
  const axis = new THREE.Vector3().subVectors(b, a);
  const mid = a.clone().lerp(b, .5);
  const bar = box(root, color, mid.x, mid.y, mid.z, width, axis.length(), width);
  bar.quaternion.setFromUnitVectors(up, axis.normalize());
}
const point = (x, y, z) => new THREE.Vector3(x,y,z);

function wheel(root, x, z, night) {
  const wheel = group(root, x, 12.5, z);
  wheel.rotation.y = -.32 * Math.sign(x);
  const trim = night ? 0x70dfff : 0xfff1d9;
  for (const side of [-1, 1]) {
    beam(wheel, trim, point(side*5,-12,0), point(0,0,0), .66);
    mesh(wheel, rim, trim, 0,0,side*.36, 10,10,10);
  }
  for (let i = 0; i < 16; i++) {
    const a = i*tau/16, dx = Math.cos(a)*10, dy = Math.sin(a)*10;
    beam(wheel, trim, point(0,0,0), point(dx,dy,0), .12);
    const color = [0xff5486,0xffc047,0x57e2ef,0xbd83ff][i%4];
    box(wheel, color, dx,dy-.63,0, 1.54,1.35,1.48);
    box(wheel, night ? 0xffefb2 : 0x633e79, dx,dy-.41,-.04, 1.57,.63,1.5);
    box(wheel, color, dx,dy+.05,0, 1.85,.25,1.7);
  }
  ball(wheel, 0xff6588,0,0,0,3,3,2);
  ball(wheel, 0xffda64,0,0,-1,1.7,1.7,1);
}

function palm(root,x,z,seed,night) {
  const tree = group(root,x,.38,z);
  tree.scale.setScalar(.72 + .58*variation(seed));
  cylinder(tree, night ? 0x523456 : 0xb36b52, 0,3,0,.43,6,.43).rotation.z = -.12;
  for(let i=0;i<8;i++) {
    const leaf = group(tree,.36,6,0);
    leaf.rotation.y = i*tau/8 + seed;
    leaf.rotation.z = i%2 ? -.08 : .42;
    const color = night ? 0x165e71 : i%2 ? 0x009f81 : 0x55cf72;
    facet(leaf,color,1.04,.25,0,2.83,.46,1.28).rotation.z = .28;
    facet(leaf,color,2.88,.04,0,2.62,.38,1.08).rotation.z = -.53;
  }
  ball(tree,0xff9953,.45,5.7,0,.8,.84,.78);
}

function boat(root, x, z, seed, night) {
  const hull = group(root,x,.35,z);
  hull.rotation.y = variation(seed)*1.5 - .75;
  hull.scale.setScalar(.8 + variation(seed+9)*.72);
  facet(hull,0xfff5dd,0,.14,0,6.4,1.32,2.36);
  box(hull,0xe05076,0,.44,0,4.8,.38,1.65);
  cylinder(hull,0xfffadc,0,3.6,0,.11,6.7,.11);
  for (const s of [-1,1]) {
    const flag = mesh(hull,sail,s<0 ? 0xffad60 : 0xfff6de, s*.99,3.62,0,2.36,s<0?4.6:6,.36);
    flag.rotation.z = s*.25;
  }
  box(hull,night?0xffed86:0xff5d7b,.45,6.82,0,1,.42,.1);
}

function water(root, plan, distant, sea) {
  const night = plan.kind !== 'beach';
  const {start,variant} = plan;
  const mid = start + BLOCK_LENGTH/2;
  box(root,sea,0,-.34,mid,460,.64,BLOCK_LENGTH);
  const colors = night ? [0x5368bc,0x386bb0,0x76dafa,0xf29eda] : [0xabf7ff,0x72ebec,0xfff9cf,0x5adee7];
  for(let i=0;i<(distant ? 12 : 138);i++) {
    const n = variant*211+i;
    const x = (variation(n+78)-.5)*100;
    const z = start + variation(n+91)*BLOCK_LENGTH;
    box(root,colors[i%4],x,.01,z,.55+variation(n)*4,.025,.1+variation(n+1)*.36);
  }
  if (plan.kind === 'bridge') {
    bridge(root,plan);
    return;
  }
  const side = night ? -1 : 1;
  box(root,night?0x594477:0x4fe4dd,side*34,.035,mid,40,.036,108);
  box(root,night?0x8971a1:0xffdc9a,side*44,.16,mid,51,.32,108);
  box(root,night?0xc8bbff:0xfff9d6,side*18.4,.115,mid,.65,.12,108);
  for(let i=0;i<7;i++) {
    const z = start + 6 + i*15;
    const seed = variant*17+i;
    palm(root,side*(20+variation(seed)*5),z,seed,night);
    if(!distant && i%2===0) {
      const x = side*(14 + variation(seed+4)*3);
      cylinder(root,0xffefd1,x,1.6,z,.12,3.2,.12);
      facet(root,i%4 ? 0xff617c : 0xffb948,x,3,z,4.1,1.35,4.1);
      cylinder(root,0xfff1e6,x,3.46,z,1.86,.15,1.86);
    }
  }
  if(variant%2===0) wheel(root,side*18,start+83,night);
  else {
    const x = side*21;
    cylinder(root,0xfff5da,x,7,mid,3.8,14,3.8);
    for(const y of [4,10]) cylinder(root,0xff6163,x,y,mid,3.94,2.9,3.94);
    cylinder(root,0x34345d,x,14,mid,5,.6,5);
    cylinder(root,0xffed85,x,15.2,mid,2.8,2,2.8);
    facet(root,0xf64859,x,16.7,mid,4.7,1.7,4.7);
  }
  for(let i=0;i<3;i++) {
    if(!distant) boat(root,-side*(14+variation(i+variant)*15),start+14+i*34,i+variant,night);
    facet(root,night?0x32376d:0x61b4ac,-side*(56+i*8),0,start+i*43,40,15+i*7,37);
  }
}

function roadSpan(plan) {
  const edge = plan.seafront ? 13 + plan.half : 0;
  return { centerZ: plan.start+54-(plan.seafront || 0)*edge/2, length: BLOCK_LENGTH-edge };
}

function bridge(root,plan) {
  const mid = plan.start+54;
  const {centerZ,length} = roadSpan(plan);
  box(root,0x26234e,0,.22,centerZ,21,.48,length);
  for(const {side:s,front,width,height,depth} of plan.lots) {
    const x = s*(front+width/2);
    box(root,0x525095,x,height/2,mid,width,height,depth);
    box(root,0xff70be,x,18,mid-1.54,.35,36,.14);
    box(root,0x6eefff,s*10,.78,centerZ,.32,.5,length);
    for(let i=-9;i<=9;i++) {
      if (Math.abs(mid+6*i-centerZ)>length/2) continue;
      const y = 3+30*(1-Math.abs(i)/9)**2;
      box(root,0x737ad5,x,y/2,mid+6*i,.14,y,.14);
      ball(root,0xffdd88,x,y,mid+6*i,.77,.77,.77);
      if(i<9 && mid+6*(i+1)<=centerZ+length/2) {
        const end = 3+30*(1-Math.abs(i+1)/9)**2;
        beam(root,0x76efff,point(x,y,mid+6*i),point(x,end,mid+6*i+6),.21);
      }
      box(root,0xffe8ba,s*3,.48,mid+6*i,.17,.04,2.7);
    }
  }
  box(root,0x726dc1,0,32,mid,22,2,3);
  box(root,0x78efff,0,31,mid-1.55,22,.27,.13);
}

function windows(kind) {
  const map = canvasMap(192,384,(g,w,h) => {
    g.fillStyle = ['#202251','#211746','#293666'][kind];
    g.fillRect(0,0,w,h);
    for(let i=0;i<12;i++) for(let j=0;j<24;j++) {
      const v = variation(i*79+j+28*kind);
      g.fillStyle = v<.55 ? '#3a4179' : v<.73 ? '#ffe299' : ['#6be4ff','#ff8ec5','#9687ff'][kind];
      g.fillRect(i*16+2,j*16+3,kind===1?13:10,9);
    }
  });
  return new THREE.MeshBasicMaterial({map});
}

function nightCity(root, plan, walls, distant) {
  const center = plan.kind==='center';
  const {centerZ,length} = roadSpan(plan);
  const mid = plan.start+54;
  box(root,center ? 0x151839 : 0x30204e,0,-.12,mid,180,.23,108);
  for(const side of [-1,1]) {
    const trim = center ? 0x6dcfff : 0xff74bb;
    box(root,trim,side*7,.08,centerZ,.18,.08,length);
    for(let i=0;i<18 && !distant;i++) {
      if (Math.abs(plan.start+3+6*i-centerZ)>length/2-2) continue;
      box(root,0xffe2a4,side*3,.025,plan.start+3+6*i,.13,.04,2.5);
      if (i%3) continue;
      const z=plan.start+i*6;
      cylinder(root,0x383769,side*7.5,2.6,z,.13,5.2,.13);
      ball(root,0xffd796,side*7.5,5.3,z,.76,.76,.76);
    }
    for(let i=0;i<4;i++) {
      if (Math.abs(plan.start+i*28-centerZ)>length/2-11) continue;
      const h=22 + variation(plan.start+side+i)*53;
      box(root,walls[i%3],side*50,h/2,plan.start+i*28,24,h,22);
    }
  }
  for(const lot of plan.lots) {
    const {side,seed,height:h,width:w,z,depth:d,front} = lot;
    const x = side*(front+w/2);
    const light = center ? 0x50e6ff : seed%2 ? 0xff62ae : 0xa183ff;
    box(root,distant ? 0x303069 : walls[Math.floor(variation(seed)*3)],x,h/2,z,w,h,d);
    box(root,light,x,h,z,w+.3,.46,d+.3);
    box(root,light,side*front,h/2,z-d/2,.25,h,.25);
    if (distant) continue;
    if (center) {
      box(root,0x484686,x,h+2,z,w*.62,4,d*.6);
      cylinder(root,0x97bbfc,x,h+6,z,.25,10,.25);
      ball(root,0xff4e78,x,h+11,z,.88,.88,.88);
    } else {
      box(root,0x201840,side*front,10,z,1,10,3);
      for(let i=0;i<4;i++) box(root,light,side*(front-.12),7+i*2,z-1.55,.87,1.29,.15);
    }
  }
  if(center && !plan.seafront) {
    const z=plan.cross;
    box(root,0x52469d,0,29,z,82,2.7,4);
    box(root,0x78efff,0,28,z-2.12,82,.3,.27);
  }
}

// 近景和远景同时保留，按飞行距离把晚霞过渡到星空。
function skyLayer(night) {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=512;
  const g=canvas.getContext('2d');
  const gradient=g.createLinearGradient(0,0,0,188);
  const colors=night ? ['#100f3e','#32378b','#9459aa','#f0a5cd'] : ['#399fdf','#89dafa','#ffb9c3','#ffe4ab'];
  colors.forEach((color,i)=>gradient.addColorStop(i/3,color));
  g.fillStyle=gradient;
  g.fillRect(0,0,512,512);
  if(night) {
    g.fillStyle='#fffad8';
    for(let i=0;i<100;i++) {
      const x=variation(i)*512, y=variation(i+123)*142;
      g.fillRect(x,y,i%6?1:2,1.4);
      if(i%11===0) g.fillRect(x+.5,y-2,1,5);
    }
  }
  for(let i=0;i<14;i++) {
    const x=variation(i+82)*512,y=46+variation(i+41)*87;
    g.fillStyle=night?'#f4adfa22':'#fff0ddaa';
    g.beginPath();
    g.moveTo(x-44,y);
    g.lineTo(x+29,y-2);
    g.lineTo(x+10,y-7);
    g.lineTo(x-18,y-5);
    g.fill();
  }
  return canvas;
}

// 背景纹理铺满屏幕，圆盘和光晕按实际视口比例反向缩放。
function drawOrb(g, aspect, darkness, opacity) {
  const moon = darkness > .5;
  const height = Math.abs(darkness * 2 - 1);
  const radius = moon ? 15 : 21;
  g.save();
  g.globalAlpha = opacity * Math.min(1, height * 3);
  g.translate(moon ? 367 : 143, 154 - height * (moon ? 80 : 58));
  g.scale(1 / aspect, 1);
  const glow=g.createRadialGradient(0,0,radius,0,0,66);
  glow.addColorStop(0,moon?'#bcaaffbb':'#ffed9daa');
  glow.addColorStop(1,'#ffccdd00');
  g.fillStyle=glow;
  g.fillRect(-66,-66,132,132);
  g.fillStyle=moon?'#fff6d9':'#fff5b9';
  g.beginPath();
  g.arc(0,0,radius,0,tau);
  g.fill();
  g.restore();
}

// 一个周期十个街区，日出、日落之间留出完整的白昼和夜晚。
function darknessAt(z) {
  const cycle = (z / (10 * BLOCK_LENGTH)) % 1;
  return THREE.MathUtils.smoothstep(Math.abs(cycle - .5), .10, .34);
}

export function createScenery(scene) {
  const office=scene.background, fog=scene.fog.color.clone();
  const day=skyLayer(false), night=skyLayer(true);
  const backdrop=canvasMap(512,512,()=>{});
  const peach=new THREE.Color(0xffc7bd), violet=new THREE.Color(0x494080);
  const deep = new THREE.Color(0x112657), clear = new THREE.Color(0x22bfe0);
  const sea = new THREE.MeshBasicMaterial({ map: canvasMap(1,1,g => {
    g.fillStyle = '#fff';
    g.fillRect(0,0,1,1);
  }) });
  let previous=-1, previousAspect, walls;
  return {
    build(root,plan,distant) {
      if(plan.water) water(root,plan,distant,sea);
      else nightCity(root,plan,walls ??= [0,1,2].map(windows),distant);
    },
    sky(course,z,aspect) {
      const stage=course?.stage ?? 1;
      const dusk=stage===1 ? Math.min(1,Math.max(0,(z-142)/75)) :
        stage===2 ? 1+Math.min(1,Math.max(0,(z-260)/166)) : 1+darknessAt(z);
      const key=Math.round(dusk*48);
      if(previous===key && previousAspect===aspect) return;
      previousAspect=aspect;
      const darkness=Math.max(0,key/48-1);
      sea.color.copy(clear).lerp(deep,darkness);
      previous=key;
      if(!key) {
        scene.background=office;
        scene.fog.color.copy(fog);
        return;
      }
      const g=backdrop.image.getContext('2d');
      g.globalAlpha=1;
      g.drawImage(key<=48 ? office.image : day,0,0,512,512);
      g.globalAlpha=key<=48 ? key/48 : (key-48)/48;
      g.drawImage(key<=48 ? day : night,0,0);
      const twilight = 1-Math.abs(2*darkness-1);
      if(twilight>0) {
        g.save();
        g.globalAlpha=.55*twilight;
        const warm=g.createLinearGradient(0,42,0,166);
        warm.addColorStop(0,'#ff876400');
        warm.addColorStop(1,'#ff9662');
        g.fillStyle=warm;
        g.fillRect(0,0,512,512);
        g.restore();
      }
      drawOrb(g, aspect, darkness, Math.min(1,key/48));
      backdrop.needsUpdate=true;
      scene.background=backdrop;
      scene.fog.color.copy(key<=48?fog:peach).lerp(key<=48?peach:violet,g.globalAlpha);
    }
  };
}
