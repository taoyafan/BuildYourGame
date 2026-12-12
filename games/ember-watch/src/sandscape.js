import { addTerritoryLight } from './sand-light.js';
import * as THREE from '../node_modules/three/build/three.module.min.js';

// Static scenery is batched by stretch of the route, not by tree or stone.
const snow=0xb5d3eb, ice=0x86abc9, shale=0x465979, rock=0x647796;
const timber=0x804130, beam=0x402837, gold=0xffb53c, windowLight=0xffdc76;
const tau=2*Math.PI;
function batch(parent, material) {
  const points=[], colors=[], tint=new THREE.Color();
  function face(color,a,b,c,d) {
    tint.setHex(color);
    if (color===windowLight || color===gold) tint.multiplyScalar(3.2);
    points.push(...a,...b,...c);
    if (d) points.push(...c,...d,...a);
    for (let i=0;i<(d ? 6 : 3);i++) colors.push(tint.r,tint.g,tint.b);
  }
  // Footprints run clockwise in the x/z plane. Each tier can taper or lean.
  function loft(color,base,tiers) {
    let prev;
    for (const [y,scale,dx=0,dz=0] of tiers) {
      const next=base.map(([x,z])=>[x*scale+dx,y,z*scale+dz]);
      if (prev) for (let i=0;i<base.length;i++) {
        const j=(i+1)%base.length;
        face(color,prev[i],next[i],next[j],prev[j]);
      }
      prev=next;
    }
    for (let i=2;i<prev.length;i++) face(color,prev[0],prev[i],prev[i-1]);
  }
  function box(color,x,y,z,w,h,d,angle=0,taper=1) {
    const c=Math.cos(angle), s=Math.sin(angle);
    const base=[[-w,-d],[w,-d],[w,d],[-w,d]].map(([a,b])=>[(a*c-b*s)/2,(b*c+a*s)/2]);
    loft(color,base,[[y,1,x,z],[y+h,taper,x,z]]);
  }
  function round(color,x,y,z,w,h,d,taper=1,n=7,lean=0) {
    const base=Array.from({length:n},(_,i)=>[w*Math.cos(i*tau/n),d*Math.sin(i*tau/n)]);
    loft(color,base,[[y,1,x,z],[y+h,taper,x+lean,z]]);
  }
  function finish() {
    const geom=new THREE.BufferGeometry();
    geom.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
    geom.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    geom.computeVertexNormals();
    const mesh=new THREE.Mesh(geom,material);
    mesh.castShadow=mesh.receiveShadow=true;
    parent.add(mesh);
    return mesh;
  }
  return { face,loft,box,round,finish };
}

export const island = new THREE.Vector3(-3.45,0,-20.1);
export function buildSandscape(world,positions) {
  world.background=new THREE.Color(0x060a13);
  world.fog=new THREE.Fog(0x466389,21,36);
  world.add(new THREE.HemisphereLight(0xb9d7ff,0x9696bc,1.45));
  const sun=new THREE.DirectionalLight(0xffe3c1,2.55);
  sun.position.set(-22,32,-18);
  sun.target.position.set(0,0,-26);
  sun.castShadow=true;
  // A single shadow pass for the entire stationary landscape, independent of camera movement.
  sun.shadow.camera.up.set(0,0,-1);
  Object.assign(sun.shadow.camera,{left:-10,right:10,top:37,bottom:-37,near:8,far:75});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(1024,2048);
  sun.shadow.bias=-.00065;
  sun.shadow.normalBias=.037;
  sun.shadow.autoUpdate=false;
  sun.shadow.needsUpdate=true;
  world.add(sun,sun.target);
  const material=new THREE.MeshLambertMaterial({vertexColors:true,toneMapped:false,side:THREE.DoubleSide});
  const light=addTerritoryLight(material,positions);
  let seed=387;
  function rand() {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  }
  let {box,round,face,loft,finish}=batch(world,material);
  function pine(x,z,h) {
    round(beam,x,0,z,h*.056,h*.34,h*.056);
    for (let j=0;j<3;j++) {
      const r=h*(.305-.064*j), y=h*(.19+.225*j);
      round([0x103e42,0x146456,0x258578][j],x,y,z,r,h*.4,r,.015,7);
      round(j===2 ? 0xe4f3ff : snow,x,y+.115*h,z,r*.764,h*.325,r*.764,.01,7);
    }
  }
  function crag(x,z,w,h,d,white=true) {
    const base=Array.from({length:7},(_,i)=>{
      const a=tau*(i+.18*rand())/7;
      return [w*Math.cos(a),d*Math.sin(a)];
    });
    const dx=x+w*(rand()-.5)*.48;
    loft(rand()<.5 ? rock : shale,base,[[-.08,1,x,z],[h*.74,.87,dx,z],[h,.62,dx,z]]);
    if (white) loft(snow,base,[[h*.82,.84,dx,z],[h*1.04,.64,dx,z]]);
  }
  function lamp(x,y,z) {
    box(beam,x,y,z,.15,.66,.15);
    box(0x372436,x,y+.62,z,.4,.1,.4);
    box(windowLight,x,y+.72,z,.27,.38,.27);
    box(beam,x,y+1.1,z,.47,.2,.47,0,.22);
    box(gold,x,y+1.3,z,.09,.1,.09);
  }
  function pennant(x,y,z) {
    box(beam,x,y,z,.065,1.25,.065);
    round(gold,x,y+1.25,z,.07,.13,.07,.2);
    face(0xc33538,[x,y+1.2,z],[x-.85,y+1.03,z-.06],[x,y+.74,z]);
    box(gold,x-.17,y+.87,z,.05,.28,.04);
  }
  function watchtower(x,z,h) {
    box(shale,x,0,z,1.45,h*.43,1.45,0,.84);
    box(rock,x,h*.43,z,1.47,.16,1.47);
    const y=h*.43+.16;
    box(timber,x,y,z,1.22,.96,1.22);
    for(const s of [-1,1]) {
      for(const t of [-1,1]) box(beam,x+.58*s,y,z+.58*t,.13,1,.13);
      box(windowLight,x+.155*s,y+.29,z+.62,.24,.45,.03);
      box(gold,x+.62,y+.29,z+.155*s,.03,.45,.24);
    }
    box(beam,x,y+.93,z,1.8,.16,1.8);
    box(0x294369,x,y+1.09,z,1.88,1.06,1.88,0,.04);
    box(0xe2f1ff,x,y+1.32,z,1.58,.9,1.58,0,.04);
    pennant(x,y+2.1,z);
  }
  function cabin(x,z) {
    box(rock,x,0,z,2.2,.32,1.88);
    box(timber,x,.3,z,2,1,1.66);
    for (const s of [-1,1]) {
      box(beam,x+s*.91,.26,z+.83,.14,1.1,.14);
      box(windowLight,x+s*.58,.62,z+.843,.36,.42,.05);
      box(beam,x+s*.58,.62,z+.88,.055,.42,.05);
    }
    box(beam,x,.31,z+.85,.54,.84,.05);
    box(timber,x,1.27,z,2,.93,1.67,0,.02);
    for(const s of [-1,1]) {
      const a=x+s*1.27;
      const roof=(y,t,color)=>{
        const b=[a,1.12+y,z-1.1], c=[a,1.12+y,z+1.1], d=[x,2.28+y,z+1.1], e=[x,2.28+y,z-1.1];
        const top=p=>[p[0],p[1]+t,p[2]];
        if(s===-1) face(color,top(b),top(c),top(d),top(e));
        else face(color,top(e),top(d),top(c),top(b));
        face(color,b,c,top(c),top(b)); face(color,c,d,top(d),top(c));
      };
      roof(0,.15,beam); roof(.15,.18,snow);
    }
    box(shale,x+.59,1.68,z-.4,.36,.97,.4);
    box(ice,x+.59,2.65,z-.4,.46,.12,.5);
    lamp(x-1.15,0,z+1.22);
  }

  // Carved snow shelves flank the river. The water sits below the bridge deck.
  const river=-17.4;
  box(0x115070,0,-1.02,river,34,.1,13);
  for(let i=0;i<80;i++) {
    const x=rand()*22-11,z=river+rand()*9-4.5;
    round(i%7 ? 0x20698b : 0x73c1d2,x,-.92,z,.13+rand()*.88,.01,.024+rand()*.04,1,5);
    if (i%5===0) round(0xa7dfef,x,-.915,z,.22+rand()*.43,.075,.25,.88,6);
  }
  for(const side of [-1,1]) {
    const far=side===1 ? 20 : -78;
    let last;
    for(let x=-16;x<=16;x++) {
      const z=river+side*(4.3+rand()*.93);
      const edge=[[x,-1.1,z-side*.55],[x,-.3,z-side*.28],[x,0,z],[x,0,far]];
      if(last) for(let i=0;i<3;i++) {
        const color=[0x436489,ice,snow][i];
        if(side===1) face(color,last[i],last[i+1],edge[i+1],edge[i]);
        else face(color,edge[i],edge[i+1],last[i+1],last[i]);
      }
      last=edge;
    }
  }
  finish();
  ({box,round,face,loft,finish}=batch(world,material));
  box(0x384765,0,-.94,river,3.28,1,12.44);
  for(let i=0;i<16;i++) {
    const z=river+(i-7.5)*.77;
    const cut=.45+.13*Math.sin(i*2.3);
    for(const s of [-1,1]) {
      const w=3*(s===1 ? cut : 1-cut);
      box([0x9495a4,0x858fa3,0x939dae,0x808699][(i+(s+1))%4],s*(1.5-w*.5),.055,z,w-.022,.13,.748);
    }
  }
  for(const s of [-1,1]) {
    const x=1.61*s;
    box(shale,x,.02,river,.3,.43,12.3);
    for(let i=-4;i<=4;i++) box(0x8791a6,x,.45,river+i*1.36,.37,.13,1.33);
    for(const dz of [-5.85,-2.1,2.1,5.85]) {
      box(0x485774,x,-.95,river+dz,.62,1.73,.61,0,.82);
      box(ice,x,.78,river+dz,.63,.13,.63);
      lamp(x,.91,river+dz);
    }
  }
  const bridge=finish();
  const landmarks=[];
  for (let i=0;i<positions.length;i++) {
    if(i===3) continue;
    ({box,round,face,loft,finish}=batch(world,material));
    const {x,z}=positions[i];
    const valley=i>=5;
    for(const s of [-1,1]) {
      for(let j=0;j<14;j++) {
        const dx=3.8+rand()*4.6, dz=rand()*6-3;
        const px=x+s*dx,pz=z+dz;
        if(Math.abs(pz-river)<5.65 || (pz < -19 && pz > -23 && px<0)) continue;
        if(valley && j%3) crag(px,pz,1+rand()*1.24,1+(dx-3)*.64+rand(),1.44);
        else pine(px,pz,1.36+rand()*2.45);
      }
      for(let j=0;j<7;j++) {
        const px=x+s*(2.8+rand()*2.8), pz=z+rand()*5-2.5;
        if(Math.abs(pz-river)>5.4) crag(px,pz,.15+rand()*.47,.12+rand()*.43,.44);
      }
    }
    finish();
    ({box,round,face,loft,finish}=batch(world,material));
    if(i===0) {
      cabin(-2.46,-.83); watchtower(2.32,.12,1.7);
      for(let j=0;j<26;j++) pine(rand()*14-7,3+rand()*5,1.2+rand()*2.7);
      for(const s of [-1,1]) for(let j=0;j<6;j++) {
        const px=s*(1.65+j*.26);
        box(timber,px,0,1.75,.235,.6+rand()*.22,.22);
        box(beam,px,.3,1.88,.26,.1,.07);
      }
    } else if(i===1) {
      cabin(x+2.24,z-.96);
      for(const [dx,dz] of [[-2.65,-1.47],[-3.32,.04]]) {
        box(0xb24f32,x+dx,0,z+dz,1.65,1.17,1.54,0,.12);
        box(0xffc879,x+dx,.71,z+dz,.76,.51,.72,0,.28);
        box(beam,x+dx,0,z+dz+.57,.49,.64,.42,0,.12);
      }
      for(let j=0;j<7;j++) round(shale,x-1.87+.4*Math.sin(j),0,z+.39*Math.cos(j),.14,.23,.13);
      round(gold,x-1.87,0,z,.33,.86,.27,.01,6,.14);
      round(windowLight,x-1.87,.06,z+.14,.21,.58,.2,.01,6,-.06);
    } else if (i===2) {
      pine(-2.8,z+.66,2.64); pine(-3.64,z+1.89,1.75);
      pine(3.46,z+.81,2.25); pine(2.65,z+2,1.49);
    } else if (i===4 || i===8) {
      for(const s of [-1,1]) watchtower(x+s*2.38,z-(i===4?.64:0),i===4?1.9:3.9);
    } else if (i===5) {
      for(const s of [-1,1]) {
        crag(x+s*3,z-.25,1.25,2.6,1.62); lamp(x+s*1.67,0,z+.6);
      }
    } else if (i===6 || i===7) {
      for(const s of [-1,1]) {
        box(timber,x+s*1.75,0,z-1.3,.38,2.32,.45);
        box(beam,x+s*1.75,.26,z-1.3,.46,.23,.5);
        lamp(x+s*1.74,.32,z-.86);
        if(i===6) box(beam,x+s*.59,.02,z,.096,.082,4.58);
        else watchtower(x+s*2.88,z-1.3,1.7);
      }
      box(timber,x,2.32,z-1.3,4.35,.32,.54);
      box(snow,x,2.64,z-1.3,4.4,.12,.56);
      if(i===6) for(let n=-4;n<=4;n++) box(timber,x,.013,z+n*.54,1.68,.054,.17);
      else pennant(x,2.75,z-1.3);
    } else if (i===9) {
      for(let j=0;j<14;j++) crag(x+rand()*9-4.5,z-4-rand()*4,2,3+rand()*3,2);
      for(const s of [-1,1]) {
        crag(x+s*2.7,z-1.8,1.5,3.16,1.48,false);
        for(let j=0;j<4;j++) round(j%2 ? 0x954589 : 0xba72d2,x+s*(1.63+.42*j),0,z+.3-.7*j,.42,1.28+j*.57,.45,.01,5,.48*s);
      }
    }
    landmarks[i]=finish();
  }
  // The challenge beacon has its own silhouette and never counts as a main post.
  ({box,round,face,loft,finish}=batch(world,material));
  const {x,z}=island;
  round(shale,x,-1.03,z,1.5,1.05,1.4,.9,8);
  round(snow,x,.02,z,1.36,.16,1.27,.94,8);
  round(0x51426d,x,.18,z,.94,.26,.94,.86,8);
  round(0xdca2ff,x,.44,z,.75,.08,.75,1,8);
  for(const s of [-1,1]) round(0x9164d2,x+s*.59,.48,z,.27,1.03,.28,.01,5,.21*s);
  round(0x8763db,x,.54,z,.03,.66,.03,16,6);
  round(0xc9b1ff,x,1.2,z,.48,.87,.48,.018,6);
  const challenge=finish();
  // The island is independent of the main-route light, even in the same river.
  challenge.material=material.clone();
  let previous=-1;
  return (cleared,islandLight,spread=1,next=1)=>{
    light(cleared,spread,next);
    challenge.material.color.setScalar(.23+.77*islandLight);
    if(previous===cleared) return;
    previous=cleared;
    landmarks.forEach((mesh,i)=>{ mesh.visible=i<=cleared; });
    bridge.visible=cleared>=2;
    challenge.visible=cleared>=5;
    sun.shadow.needsUpdate=true;
  };
}
