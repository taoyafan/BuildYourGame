// Offline orthographic renderer for our small Three.js props. Run from the game directory.
import * as T from 'three';
import {writeFileSync,mkdirSync} from 'node:fs';
import {deflateSync} from 'node:zlib';
import {createWatcher} from '../src/watchers.js';
import {createSpearMesh,styleSpear} from '../src/spear.js';
import {createSpikeBarricadeVisual,createFrostPoolVisual,createFlameGateVisual,createSnareTrapsVisual} from '../src/roguelike.js';

const gold=0xffb23f,cream=0xffedab,red=0xe54823,wood=0x894326,iron=0x465976,ice=0x5adeff,white=0xf3fcff;
const items=[];
let root;
function item(id,yaw=.42,tilt=.32,roll=0){
  root=new T.Group();
  root.rotation.set(tilt,yaw,roll,'ZXY');
  items.push({id,root});
}
function mesh(geo,color,x,y,z){
  const m=new T.Mesh(geo,new T.MeshBasicMaterial({color}));
  root.add(m);m.position.set(x,y,z);return m;
}
function box(c,x,y,z,w,h,d){return mesh(new T.BoxGeometry(w,h,d),c,x,y,z);}
function pole(c,x,y,z,r,h,t=1){return mesh(new T.CylinderGeometry(t*r,r,h,8),c,x,y,z);}
function ring(c,x,y,z,r,t){return mesh(new T.TorusGeometry(r,t,6,16),c,x,y,z);}
function gem(c,x,y,z,r){const m=mesh(new T.OctahedronGeometry(r),c,x,y,z);m.scale.y=1.48;return m;}
function flame(x,y,z,r){
  gem(red,x,y,z,r);
  gem(gold,x,y,z+r*.53,r*.71);
  gem(cream,x,y-.22*r,z+r*.92,r*.42);
}
// These two already carry a finished face and weapon. The lamp repeats the weapon light on their cloth.
for(const [id,at,hue] of [['torch_thrower',[.55,1.62,.75],[1,.56,.2]],['frost_hunter',[.55,1.8,.6],[.34,.78,1]]]) {
  item(id,-.5,.14);
  const watcher=createWatcher(id);
  watcher.update(0,.6);
  watcher.root.rotation.y=Math.PI;
  root.add(watcher.root);
  Object.assign(items.at(-1),{crop:.36,lamp:{at,hue}});
}
for(const id of ['arbalest','collector','drummer']){
  item(id,-.44,.19);
  const model=createWatcher(id).root;
  if(id==='arbalest')model.children[0].children.at(-1).visible=false;
  model.rotation.y=Math.PI;
  root.add(model);
  // Hood lining and glowing eyes read even at 32 pixels.
  const mask=mesh(new T.IcosahedronGeometry(.205,1),0x17223c,0,1.429,.203);
  mask.scale.set(.93,.87,.57);
  for(const s of [-1,1]) box(cream,s*.083,1.439,.31,.061,.062,.028);
  pole(gold,0,1.2,.275,.065,.11);
  if(id==='arbalest'){
    box(wood,-.22,.86,.43,.205,.18,.68);box(gold,-.22,.89,.71,.91,.083,.1);gem(white,-.22,.94,.82,.128);
  }
  if(id==='collector'){
    for(let j=-1;j<=1;j++) gem(ice,j*.17-.15,.92,.45,j===0 ? .21 : .155);
    box(wood,-.15,.7,.38,.68,.24,.39);box(gold,-.15,.8,.39,.72,.065,.41);
  }
  if(id==='drummer'){
    pole(red,0,.83,.49,.374,.42);pole(cream,0,1.06,.49,.38,.057);
    for(const y of [.64,1])pole(gold,0,y,.49,.39,.054);
  }
  items.at(-1).crop=.36;
}
item('crow_scout',-.74,.32);
const bird=createWatcher('crow_scout').root;
bird.rotation.y=Math.PI;
bird.children[0].children.slice(0,2).forEach((wing,i)=>wing.rotation.z=i===0?-.72:.72);
root.add(bird);gem(ice,0,1.27,.53,.123);
item('spike_barricade',-.54,.4);
const fence=createSpikeBarricadeVisual().root;fence.position.z=0;fence.scale.set(.62,1,.93);root.add(fence);
item('flame_gate',-.32,.15);
const gate=createFlameGateVisual().root;gate.position.z=0;root.add(gate);flame(0,4,.3,1.7);
item('snare_traps',.49,.55);
const trap=createSnareTrapsVisual().root.children[1];trap.position.set(0,0,0);trap.scale.y=1.7;root.add(trap);
pole(gold,0,0,0,.21,.09);
item('frost_pool',.25,.54);
const pool=createFrostPoolVisual();pool.position.z=0;root.add(pool);
for(const j of [-1,0,1])gem(ice,j*.9,.98,-.5,j===0?1:.61);
item('magnet',-.48,.32,-.55);
mesh(new T.TorusGeometry(.63,.264,8,12,Math.PI),red,0,0,0).rotation.z=Math.PI;
for(const s of [-1,1]){
  box(red,s*.63,.32,0,.52,.67,.52);
  box(white,s*.63,.852,0,.52,.398,.52);
  box(gold,s*.63,.65,0,.556,.1,.552);
}
gem(ice,0,.7,0,.24);
item('hook',-.21,.12,-.48);
mesh(new T.TorusGeometry(.5,.142,7,14,Math.PI*1.17),white,0,0,0).rotation.z=Math.PI*.87;
pole(iron,-.45,.59,0,.129,1.12);ring(gold,-.45,1.24,0,.24,.103);pole(gold,-.45,.86,0,.18,.19);
pole(white,.5,.36,0,.19,.55,.02);
for(const id of ['spear','blast','lance','knockback','triple_volley','rapid_pierce','sharp_spear','swift_throw']){
  item(id,.26,.1,-.8);
  for(const j of id==='triple_volley'?[-1,0,1]:[0]){
    const x=j*.64,y=-Math.abs(j)*.38;
    // The in-game spear, thickened so shaft and head survive at icon size.
    const spear=createSpearMesh();
    styleSpear(spear,id);
    spear.position.set(x,y,0);spear.rotation.x=-Math.PI/2;spear.scale.set(2.5,2.5,1.4);
    if(id==='blast'||id==='lance') {
      const head=spear.getObjectByName('tip'), hue=new T.Color(id==='blast'?0xff5a30:0x8fd4ff);
      head.geometry=head.geometry.clone();
      const c=head.geometry.attributes.color;
      for(let k=0;k<c.count;k++) {const l=c.getX(k)*.35+c.getY(k)*.65;c.setXYZ(k,hue.r*(.4+l),hue.g*(.4+l),hue.b*(.4+l));}
    }
    root.add(spear);
    if(id==='blast')for(const s of [-1,1])gem(gold,s*.31,.71,0,.135);
    if(id==='lance') for(const s of [-1,1])pole(gold,s*.4,.67,0,.12,.78,.01);
  }
  if(id==='knockback'||id==='rapid_pierce') for(let i=0;i<2;i++)ring(id==='knockback'?gold:ice,0,.36-.47*i,0,1-i*.24,.083).rotation.x=1.29;
  if(id==='swift_throw')for(const s of [-1,1])for(let j=0;j<2;j++) box(ice,s*(.36+j*.23),-.17-j*.23,0,.09,1-j*.34,.06);
  if(id==='sharp_spear') gem(gold,.38,.83,.32,.24);
}
item('spear_pouch',.42,.28,-.39);
pole(wood,0,0,0,.55,1.4);
for(const y of [-.55,.56])pole(gold,0,y,0,.585,.13);
for(const j of [-1,0,1])gem(cream,j*.31,1.05-Math.abs(j)*.17,0,.212);
for(const id of ['torch_haste','torch_radius','campfire_heal']){
  item(id,.33,.23);
  for(const s of [-1,1]) box(wood,0,0,0,2,.36,.36).rotation.y=s*.67;
  flame(0,1,0,.708);
  if(id==='torch_radius')ring(gold,0,.5,0,1.1,.09).rotation.x=1.3;
  if(id==='torch_haste')for(const s of [-1,1]) flame(s*.77,.66,.12,.33);
  if(id==='campfire_heal'){box(white,.21,.6,.87,.9,.28,.17);box(white,.21,.6,.87,.28,.9,.17);}
}
item('war_rally',.36,.18);
pole(gold,-.7,.2,0,.074,2.7);box(red,.09,.81,0,1.6,1.18,.09);gem(gold,.07,.8,.07,.32);
item('watchtower',-.5,.26);
box(iron,0,.72,0,1.37,1.48,1.37);box(wood,0,1.46,0,1.91,.19,1.91);
box(cream,0,1.92,0,1.31,.72,1.31);
for(const s of [-1,1]) for(const k of [-1,1]) box(wood,s*.65,1.89,k*.65,.14,.9,.14);
pole(0x3873ae,0,2.61,0,1.43,.83,0);
gem(gold,0,3,0,.21);
item('wagon',-.58,.28);
box(wood,0,.64,0,3,.36,1.49);
for(const s of [-1,1]){
  box(0xb45330,0,1.1,s*.76,3,.65,.12);box(gold,0,1.39,s*.77,3.06,.115,.14);
  for(const k of [-1,1]){
    const x=k*.99,z=s*.927;
    ring(iron,x,.527,z,.495,.124);
    for(let i=0;i<4;i++)box(0xe1973a,x,.527,z,.08,.928,.103).rotation.z=i*Math.PI/4;
    gem(cream,x,.52,z+s*.074,.143);
  }
}
for(let j=0;j<7;j++){
  const part=pole(j%2?0xba4532:0xffdd95,j*.41-1.23,1.45,0,1.05,.42);
  part.scale.x=.83;part.rotation.z=Math.PI/2;
}
box(wood,1.48,1,0,.18,.77,1.66);
box(iron,1.45,1.43,.02,.07,1.3,1.26);
box(gold,1.54,1.28,.05,.34,.62,1.26);
box(wood,1.57,1.29,0,.4,.64,.137);
box(cream,1.42,1.51,.85,.36,.48,.28);
item('tent',-.57,.18);
pole(0x337288,0,.86,0,1.69,1.86,.06);
pole(white,0,1.62,0,.63,.47,.06);
mesh(new T.ConeGeometry(.61,1.41,4),gold,0,.49,.99);
pole(gold,0,2,0,.057,.61);
box(red,.34,2.23,0,.7,.34,.04);

const w=160,h=128,cols=5,W=w*cols,H=h*Math.ceil(items.length/cols),aa=3;
const pixels=Buffer.alloc((W*4+1)*H);
const sun=new T.Vector3(-.4,.78,.56).normalize();
const blend=([a,b,c],u,v,w)=>new T.Color(a.r*u+b.r*v+c.r*w,a.g*u+b.g*v+c.g*w,a.b*u+b.b*v+c.b*w).getHex();
function draw({root,crop=0,lamp},ix){
  root.updateMatrixWorld();
  const glow=lamp&&new T.Vector3(-lamp.at[0],lamp.at[1],lamp.at[2]).applyMatrix4(root.matrixWorld), ray=new T.Vector3();
  const tris=[],bounds=new T.Box3();
  root.traverse(m=>{
    if(!m.isMesh||!m.visible||m.count===0||!m.parent.visible||m.material.isShaderMaterial)return;
    const g=m.geometry.index?m.geometry.toNonIndexed():m.geometry;
    const {position,color,normal}=g.attributes, soft=m.geometry.userData.smooth&&!m.material.isMeshBasicMaterial;
    const turn=new T.Matrix3().getNormalMatrix(m.matrixWorld);
    for(let i=0;i<position.count;i+=3){
      const vs=[0,1,2].map(k=>new T.Vector3().fromBufferAttribute(position,i+k).applyMatrix4(m.matrixWorld));
      const base=color?new T.Color().fromBufferAttribute(color,i):m.material.color.clone();
      const n=new T.Triangle(...vs).getNormal(new T.Vector3());
      if(m.material.side===T.BackSide&&n.z>0)continue;
      if(soft){
        if(n.z<0)continue;
        const shades=[0,1,2].map(k=>{
          const c=new T.Color().fromBufferAttribute(color,i+k), q=new T.Vector3().fromBufferAttribute(normal,i+k).applyMatrix3(turn).normalize();
          c.multiplyScalar(.5+Math.max(0,q.dot(sun))*.62);
          c.b+=.025*(1-Math.max(0,q.z));
          if(glow){
            const d=ray.subVectors(glow,vs[k]).length(), w=1.5*Math.max(0,(q.dot(ray)/d+.4)/1.4)/(1+d*d*1.5);
            c.r*=1+w*lamp.hue[0];c.g*=1+w*lamp.hue[1];c.b*=1+w*lamp.hue[2];
          }
          return c;
        });
        tris.push([vs,shades]);
        vs.forEach(v=>bounds.expandByPoint(v));
        continue;
      }
      if(n.z<0)n.negate();
      if(!(color&&m.material.isMeshBasicMaterial)){
        const k=.44+Math.max(0,n.dot(sun))*.91;
        base.multiplyScalar(k);
        base.b+=.09*(1-n.z);
      }
      const value=base.getHex();
      tris.push([vs,value]);
      vs.forEach(v=>bounds.expandByPoint(v));
    }
  });
  const size=bounds.getSize(new T.Vector3());
  const cx=bounds.min.x+size.x/2,cy=bounds.max.y-size.y*(1-crop)/2;
  const scale=.935*aa*Math.min(w/size.x,h/(size.y*(1-crop)));
  const stride=w*aa,len=h*aa*stride,z=new Float32Array(len).fill(-Infinity),rgb=new Uint32Array(len);
  for(const [vs,c] of tris){
    const [a,b,d]=vs.map(v=>({x:(v.x-cx)*scale+w*aa/2,y:(cy-v.y)*scale+h*aa/2,z:v.z}));
    const det=(b.y-d.y)*(a.x-d.x)+(d.x-b.x)*(a.y-d.y);
    if(Math.abs(det)<.0001)continue;
    for(let y=Math.max(0,Math.ceil(Math.min(a.y,b.y,d.y)));y<=Math.min(h*aa-1,Math.max(a.y,b.y,d.y));y++){
      for(let x=Math.max(0,Math.ceil(Math.min(a.x,b.x,d.x)));x<=Math.min(stride-1,Math.max(a.x,b.x,d.x));x++){
        const u=((b.y-d.y)*(x-d.x)+(d.x-b.x)*(y-d.y))/det;
        const v=((d.y-a.y)*(x-d.x)+(a.x-d.x)*(y-d.y))/det;
        if(u<0||v<0||u+v>1)continue;
        const depth=u*a.z+v*b.z+(1-u-v)*d.z,p=y*stride+x;
        if(depth>z[p]){
          z[p]=depth;
          rgb[p]=Array.isArray(c)?blend(c,u,v,1-u-v):c;
        }
      }
    }
  }
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const p=(Math.floor(ix/cols)*h+y)*(W*4+1)+(ix%cols*w+x)*4+1;
    let r=0,g=0,b=0,count=0;
    for(let j=0;j<aa;j++)for(let k=0;k<aa;k++){
      const i=(y*aa+j)*stride+x*aa+k;
      if(z[i]===-Infinity)continue;
      const c=rgb[i]; r+=c>>16;g+=(c>>8)&255;b+=c&255;count++;
    }
    if(count){pixels[p]=r/count;pixels[p+1]=g/count;pixels[p+2]=b/count;pixels[p+3]=255*count/(aa*aa);}
  }
}
items.forEach(draw);
function chunk(type,data){
  const block=Buffer.alloc(12+data.length);
  block.writeUInt32BE(data.length);block.write(type,4);data.copy(block,8);
  let crc=-1;
  for(const b of block.subarray(4,-4)){
    crc^=b;
    for(let k=0;k<8;k++) crc=crc&1 ? (crc>>>1)^0xedb88320 : crc>>>1;
  }
  block.writeUInt32BE((crc^-1)>>>0,block.length-4);
  return block;
}
const header=Buffer.alloc(13);
header.writeUInt32BE(W);header.writeUInt32BE(H,4);header[8]=8;header[9]=6;
mkdirSync('assets',{recursive:true});
writeFileSync('assets/items.png',Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),
  chunk('IHDR',header),chunk('IDAT',deflateSync(pixels,{level:9})),chunk('IEND',Buffer.alloc(0))]));
console.log(items.map(o=>o.id).join(' '));
