import { createScenery } from './scenery.js';
import { theme as palette } from './theme.js';
import * as THREE from 'three';
import portraitUrl from '../assets/sakura-portrait.png';
import { group, mesh, ball, box, facet, cylinder, batch, canvasMap } from '../../shared/src/shapes.js';

const skin = 0xffdbc1, cream = 0xfff7eb, chestnut = 0x844236;
const rose = 0xe55c80, ruby = 0xba395e, gold = 0xffbc4a;

// 将正面五官投在头部曲面上，避免小尺寸下眼球、睫毛与脸颊穿插。
function makeFace(head) {
  const portrait = canvasMap(512, 512, g => {
    const oval = (x,y,w,h,color,angle=0) => {
      g.fillStyle = color;
      g.beginPath();
      g.ellipse(x,y,w,h,angle,0,2*Math.PI);
      g.fill();
    };
    const shape = (path, color) => {
      g.fillStyle = color;
      g.fill(new Path2D(path));
    };
    const glow = g.createRadialGradient(253,234,65,256,230,285);
    glow.addColorStop(0,'#fff0d8');
    glow.addColorStop(.7,'#ffddc0');
    glow.addColorStop(1,'#ecab91');
    g.fillStyle = glow;
    g.fillRect(0,0,512,512);
    for (const side of [1,-1]) {
      g.save();
      if (side < 0) { g.translate(512,0); g.scale(-1,1); }
      oval(110,342,47,21,'#ffabb0',.09);
      for (let i=0;i<3;i++) oval(93+i*15,342,3,10,'#f87d89',.52);
      shape('M95 211 Q136 169 192 207 Q153 195 95 211','#794231');
      shape('M65 245 Q80 262 95 255 Q153 205 206 280 Q201 318 153 319 Q97 319 87 275 Z','#46222a');
      shape('M95 289 Q111 236 170 255 Q193 264 199 297 Q162 337 113 311 Z','#fffaf3');
      oval(153,284,36,39,'#4c2727');
      oval(155,296,28,23,'#a65332');
      oval(155,279,20,24,'#311c27');
      oval(139,269,11,12,'#ffffff');
      oval(168,303,6,5,'#ffdf9d');
      g.restore();
    }
    oval(256,335,8,4,'#f3ae8a');
    shape('M217 361 Q256 368 295 361 C294 422 219 422 217 361','#942d43');
    shape('M228 390 Q255 368 284 390 Q256 414 228 390','#ff8583');
  });
  const geo = new THREE.SphereGeometry(1, 24, 16);
  const {position, uv} = geo.attributes;
  for (let i=0;i<position.count;i++) {
    const x=position.getX(i), y=position.getY(i);
    uv.setXY(i,.5+x*.5,.5+y*.5);
    position.setX(i,x*(1+Math.min(0,y+.38)*.29));
  }
  mesh(head,geo,new THREE.MeshBasicMaterial({map:portrait}),0,0,.09,.68,.615,.585);
}

// 沿弧线逐段改变截面宽度，做出刘海、耳边碎发和卷翘的马尾。
function lock(parent, color, points) {
  const verts = [], indices = [];
  const axis = new THREE.Vector3(0,0,1);
  const centers = points.map(([x,y,z]) => new THREE.Vector3(x,y,z));
  const sides = 9;
  points.forEach((p,i) => {
    const tangent = centers[Math.min(i+1,points.length-1)].clone()
      .sub(centers[Math.max(i-1,0)]).normalize();
    const across = tangent.clone().cross(axis).normalize();
    const depth = across.clone().cross(tangent);
    for (let j=0;j<sides;j++) {
      const a = j*2*Math.PI/sides;
      const v = centers[i].clone().addScaledVector(across,p[3]*Math.cos(a))
        .addScaledVector(depth,p[4]*Math.sin(a));
      verts.push(v.x,v.y,v.z);
      if (i) {
        const u=i*sides+j, w=i*sides+(j+1)%sides;
        indices.push(u-sides,u,w, u-sides,w,w-sides);
      }
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  mesh(parent, geo, color, 0,0,0);
}

function flower(parent,x,y,z,size,petal) {
  const root = group(parent,x,y,z);
  root.scale.setScalar(size);
  for (let j=0;j<5;j++) {
    const a = j*2*Math.PI/5;
    ball(root,petal,.47*Math.sin(a),.47*Math.cos(a),0,.68,1,.44).rotation.z = -a;
  }
  ball(root,gold,0,0,0,.77,.77,.69);
}

function bow(parent,x,y,z,size) {
  const root=group(parent,x,y,z);
  root.scale.setScalar(size);
  for (const s of [-1,1]) {
    facet(root,rose,s*.19,.035,0,.4,.33,.21).rotation.z=s*.28;
    box(root,ruby,s*.157,-.165,0,.14,.32,.052).rotation.z=s*.52;
  }
  ball(root,0xff9eac,0,0,.045,.18,.2,.22);
}

function hairstyle(head) {
  ball(head,0x73382d,0,.17,-.17,1.58,1.42,1.37);
  ball(head,chestnut,0,.47,-.01,1.42,.86,1.18);
  lock(head,0x9f5340,[[.18,.52,.42,.02,.01],[.02,.61,.475,.16,.12],
    [-.19,.54,.51,.246,.17],[-.37,.36,.525,.22,.18],[-.56,.23,.445,.166,.14],
    [-.735,.1,.332,.09,.09],[-.7,-.08,.32,.002,.002]]);
  lock(head,0xbc6d46,[[.11,.68,.56,0,0],[-.12,.61,.666,.064,.02],
    [-.32,.4,.702,.049,.018],[-.54,.263,.587,.002,.002]]);
  lock(head,chestnut,[[.03,.5,.395,.02,.02],[.25,.565,.48,.158,.135],
    [.422,.42,.504,.188,.15],[.54,.231,.437,.139,.13],[.74,.04,.25,.002,.002]]);
  for (const s of [-1,1]) {
    ball(head,skin,s*.625,-.114,.03,.21,.27,.235);
    ball(head,gold,s*.69,-.236,.145,.089,.106,.086);
    lock(head,0x874333,[[s*.57,.34,.25,.115,.12],[s*.62,.055,.25,.105,.122],
      [s*.612,-.115,.255,.062,.076],[s*.68,-.34,.182,.05,.055],[s*.55,-.57,.19,0,0]]);
  }
  flower(head,.54,.358,.628,.157,0xffb6cc);
  bow(head,.175,.833,.218,1.14);
  batch(head);
  const tail=group(head,.21,.804,-.35);
  lock(tail,0x814033,[[0,-.15,0,.025,.03],[.03,.108,-.09,.21,.21],
    [.24,.188,-.218,.24,.25],[.436,.122,-.32,.286,.296],
    [.603,-.068,-.41,.32,.32],[.686,-.38,-.51,.311,.319],
    [.663,-.705,-.54,.232,.22],[.717,-.868,-.562,.163,.15],
    [.876,-.958,-.563,.079,.09],[1.075,-.897,-.57,0,0]]);
  lock(tail,0xb56540,[[.06,.188,-.27,.01,.01],[.37,.108,-.559,.1,.083],
    [.496,-.245,-.79,.12,.085],[.535,-.562,-.798,.084,.067],
    [.61,-.718,-.761,.04,.038],[.717,-.846,-.651,0,0]]);
  bow(tail,-.195,.025,-.52,1.2);
  batch(tail);
  return tail;
}

function decorateWing(cover) {
  for (const side of [-1,1]) flower(cover,.87,.063,side*.505,.204,0xffce64);
}

// 正面只在办公室镜头可见。锚点取原画下巴，马尾的额外宽度不影响面部居中。
function openingPortrait(player, head) {
  let ready = false;
  const map = new THREE.TextureLoader().load(portraitUrl, () => { ready = true; });
  map.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({ map, alphaTest: .15, fog: false });
  const sprite = new THREE.Sprite(material);
  sprite.center.set(164 / 384, 19 / 328);
  sprite.scale.set(2.04, 2.04 * 328 / 384, 1);
  sprite.position.set(0, .49, .118);
  sprite.visible = false;
  player.add(sprite);
  return (opening, time) => {
    sprite.visible = opening && ready;
    head.visible = !sprite.visible;
    if (sprite.visible) material.rotation = .045 + .05 * Math.sin(time * 4);
  };
}

function makeSakura(player) {
  const head = group(player,0,1.026,.042);
  makeFace(head);
  const ponytail = hairstyle(head);
  const suit = group(player);
  cylinder(suit,skin,0,.444,0,.248,.26,.24);
  mesh(suit,new THREE.CylinderGeometry(.367,.285,.67,12),cream,0,.075,0,1,1,.81);
  for (const s of [-1,1]) {
    box(suit,0xfffefa,s*.143,.323,.24,.259,.19,.074).rotation.z=s*.5;
  }
  bow(suit,0,.204,.321,.745);
  for (const y of [-.048,-.17]) ball(suit,gold,0,y,.254,.06,.06,.06);
  // 交替收进下摆顶点，裙面和底盖沿相同角度生成褶裥。
  const pleats = 16;
  const skirt = new THREE.CylinderGeometry(.31,.581,.49,pleats * 2);
  const pos = skirt.attributes.position;
  for (let i=0;i<pos.count;i++) {
    if (pos.getY(i)<0 && Math.cos(pleats*Math.atan2(pos.getX(i),pos.getZ(i))) < 0) {
      pos.setX(i,pos.getX(i)*.88);
      pos.setZ(i,pos.getZ(i)*.88);
    }
  }
  skirt.computeVertexNormals();
  mesh(suit,skirt,0xe16a89,0,-.489,0,1,1,.87);
  cylinder(suit,ruby,0,-.25,0,.66,.11,.56);
  box(suit,0xff97ae,-.295,.014,.156,.072,.845,.12).rotation.z=-.189;
  const purse=group(suit,-.485,-.385,.21);
  purse.rotation.z=-.2;
  box(purse,rose,0,0,0,.365,.268,.18);
  box(purse,0xffadc5,0,.058,.091,.38,.16,.05);
  box(purse,gold,0,-.018,.135,.086,.079,.047);
  batch(suit);
  const legs=[], arms=[];
  for (const s of [1,-1]) {
    const leg=group(player,s*.148,-.55,0);
    cylinder(leg,skin,0,-.29,0,.217,.594,.211);
    cylinder(leg,cream,0,-.583,0,.236,.285,.227);
    ball(leg,ruby,0,-.752,.074,.269,.224,.44);
    box(leg,0x732f46,0,-.824,.076,.25,.067,.39);
    ball(leg,gold,s*.123,-.72,.079,.058,.065,.075);
    batch(leg);
    legs.push(leg);
    const arm=group(player,s*.361,.276,0);
    ball(arm,cream,0,-.087,0,.318,.413,.34);
    cylinder(arm,0xffe1cc,0,-.202,0,.31,.091,.315);
    cylinder(arm,skin,0,-.436,0,.183,.447,.187);
    ball(arm,skin,0,-.669,.045,.24,.288,.269);
    batch(arm);
    arms.push(arm);
  }
  return { head, ponytail, legs, arms, updatePortrait: openingPortrait(player, head) };
}

export const theme = { ...palette, createScenery, makeAvatar: makeSakura, decorateWing };
