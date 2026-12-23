import * as THREE from '../node_modules/three/build/three.module.min.js';
import { batch } from './facets.js';
import { createNightWatch } from './night-watch.js';
import { TAU, along, halo, keep, mix, skin, smooth, tube } from './soft-mesh.js';

const EMBER=0xff7a1e;
const stickMat=keep(new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide,toneMapped:false}));
const shellMat=keep(new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.BackSide,toneMapped:false}));
const coreMat=keep(new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false}));
const sparkMat=keep(new THREE.MeshBasicMaterial({color:0xff9a24,toneMapped:false}));
// One curling tongue along +Y, fat near the root and pinched into a hooked tip.
function tongue(face,{x=0,z=0,y=0,h,r,lean=0,leanZ=0,curl=0,tones,n=6}) {
  const profile=[[0,.42],[.13,.88],[.29,1],[.48,.76],[.67,.45],[.84,.2],[1,.012]];
  const path=profile.map(([u,k])=>[
    x+lean*u*u+curl*Math.sin(u*Math.PI*1.7)*r, y+h*u, z+leanZ*u*u+curl*.5*Math.sin(u*Math.PI*1.3)*r, r*k,
  ]);
  skin(face,tube(path,n),i=>tones[Math.min(tones.length-1,Math.floor(i*tones.length/6))]);
}

// Nested shells: the outer two show only their far walls, so every view angle
// reads as a pale core inside orange inside a red rim.
function createFlame() {
  const flame=new THREE.Group();
  flame.name='flame';
  const shell=batch(flame,shellMat), core=batch(flame,coreMat);
  const rim=[0xff5a12,0xf83c10,0xe9270f], mid=[0xffb01f,0xff8f16,0xff7412], hot=[0xfffbe0,0xffef9a,0xffd23c];
  tongue(shell.face,{h:.62,r:.19,lean:-.05,curl:.34,tones:rim,n:7});
  tongue(shell.face,{x:.1,z:.03,y:.02,h:.42,r:.1,lean:.13,curl:-.3,tones:rim});
  tongue(shell.face,{x:-.1,z:-.03,y:.02,h:.37,r:.098,lean:-.15,curl:.3,tones:rim});
  tongue(shell.face,{x:.01,z:-.09,y:.01,h:.33,r:.085,leanZ:-.12,curl:.2,tones:mid});
  tongue(shell.face,{x:-.01,z:.09,y:.01,h:.35,r:.085,leanZ:.12,curl:-.2,tones:mid});
  tongue(shell.face,{y:.015,h:.48,r:.142,lean:-.025,curl:.3,tones:mid,n:7});
  tongue(shell.face,{x:.085,y:.03,h:.29,r:.07,lean:.08,curl:-.2,tones:mid});
  tongue(shell.face,{x:-.085,y:.03,h:.25,r:.068,lean:-.09,curl:.2,tones:mid});
  tongue(core.face,{y:.02,h:.39,r:.085,lean:-.02,curl:.32,tones:hot});
  for(const m of [shell.finish(),core.finish()]) m.castShadow=m.receiveShadow=false;
  for(const [x,y,z,s] of [[.19,.5,.03,.024],[-.2,.43,-.05,.03]]) {
    const spark=new THREE.Mesh(new THREE.OctahedronGeometry(s),sparkMat);
    spark.position.set(x,y,z);spark.scale.y=1.7;
    flame.add(spark);
  }
  const aura=halo(EMBER);
  aura.position.y=.22;aura.scale.setScalar(1.15);
  flame.add(aura);
  return flame;
}

let model;
function buildTorch() {
  const wood=[0x8a4a26,0x75391f], cup=[0xffae42,0xe07f26,0xffc46a,0xc96a20], coal=[0x5b2d1d,0x6d3822];
  const g=new THREE.Group(), stick=batch(g,stickMat,new Map(cup.map(tone=>[tone,2.1])));
  skin(stick.face,tube([[0,0,-.27,.05],[0,0,.2,.058]]),(i,j)=>mix(wood,i,j));
  // A brass basket holds the fire, with a brass cap on the butt.
  skin(stick.face,tube([[0,0,-.31,.02],[0,0,-.3,.066],[0,0,-.235,.07],[0,0,-.23,.05]],8),(i,j)=>mix(cup,i,j));
  skin(stick.face,tube([[0,0,.17,.056],[0,0,.18,.08],[0,0,.22,.08],[0,0,.24,.07],[0,0,.36,.135],[0,0,.37,.1]],8),(i,j)=>mix(cup,i,j));
  skin(stick.face,tube([[0,0,.35,.11],[0,0,.385,.02]],7),(i,j)=>mix(coal,i,j));
  stick.finish().receiveShadow=false;
  g.add(createFlame());
  g.traverse(part=>{if(part.isMesh) keep(part.geometry);});
  return g;
}

// The torch points along +Z. In flight the fire streams back over the handle.
export function createTorchMesh({flying=false}={}) {
  model??=buildTorch();
  const torch=model.clone(), flame=torch.getObjectByName('flame');
  flame.position.z=flying?.46:.35;
  flame.rotation.x=flying?-Math.PI/2:Math.PI/2;
  return torch;
}

// The stoutest of the watch: a barrel coat over short legs, with a thick fleece laid across round shoulders.
const RED=0xd02a2c, WINE=0x7a1f2e, FLEECE=0xf0cf9c, BOOT=0x4a2c24;
function coat({sheet,blob,limb,hard}) {
  for(const s of [-1,1]) {
    blob([s*.2,.09,-.06],[.17,.12,.23],BOOT,10,5);
    blob([s*.2,.2,-.01],[.165,.09,.165],0x5c382d,10,4);
  }
  sheet(24,2,(u,v)=>{
    const a=u*TAU, r=along([[0,.4],[.3,.47],[1,.44]],v)*(1+.03*(1-v)*Math.cos(8*a));
    return [r*Math.cos(a),.19+.2*v,r*.9*Math.sin(a)];
  },(u,v)=>[WINE,.75+.3*v+.1*Math.cos(8*u*TAU)]);
  // The coat hangs a little open at the front and folds over the belt.
  const at=(a,v,grow=0)=>{
    const r=along([[0,.565],[.2,.575],[.36,.53],[.62,.52],[.84,.46],[1,.3]],v)*(1+.035*(1-v)*Math.cos(7*a+.4))+grow;
    return [r*Math.cos(a),.27+.02*Math.cos(3*a+1)+.73*v,r*.89*Math.sin(a)];
  };
  sheet(32,8,(u,v)=>{
    const a=u*TAU;
    if(v>0) return at(a,(v-.125)/.875);
    const [x,y,z]=at(a,0);return [x*.88,y+.05,z*.88];
  },(u,v)=>v===0?[0x3a1219,1]:v<.15?[0xe08a35,1]:[RED,(1.04-.1*v)*(1+.13*(1-v)*Math.cos(7*u*TAU+.4))]);
  for(const s of [-1,1]) {
    const seam=-Math.PI/2+s*.16;
    limb([0,.25,.5,.75].map(v=>[...at(seam,v,.008),.04,.024]),9,8,(u,v)=>[FLEECE,1-.25*smooth(.7,1,v)],{across:[1,0,0]});
  }
  sheet(28,2,(u,v)=>{
    const a=u*TAU, k=.548+.022*Math.sin(v*Math.PI);
    return [k*Math.cos(a),.485+.13*v,k*.89*Math.sin(a)];
  },()=>[0x4e2a20,1]);
  // Fleece in soft uneven rolls, heaviest over the shoulders and parted under the chin.
  for(let i=0;i<11;i++) {
    const a=-Math.PI/2+(i+.5+(i%2)*.12)*TAU/11, side=Math.abs(Math.cos(a)), front=Math.max(0,-Math.sin(a));
    const r=.4+.07*side, size=.145+.035*side-.03*front;
    blob([r*Math.cos(a),.855+.03*side-.05*front+(i%2)*.02,r*.86*Math.sin(a)],[size*1.05,size*.86,size],FLEECE,9,5);
  }
  // The free arm: a short puffed sleeve and an oversized mitten.
  limb([[-.42,.8,-.04,.13],[-.55,.66,-.14,.155],[-.56,.55,-.24,.14]],12,5,()=>[RED,.95]);
  limb([[-.56,.585,-.2,.1],[-.56,.555,-.24,.172],[-.555,.52,-.28,.172],[-.55,.5,-.3,.1]],12,5,u=>[FLEECE,.95+.07*Math.sin(u*TAU*4)]);
  blob([-.535,.43,-.33],[.125,.135,.13],BOOT,10,6);
  blob([-.435,.46,-.37],[.05,.075,.055],BOOT,8,6);
  // Three stubby spares stand in a row across the back.
  for(const [i,x] of [-.21,0,.21].entries()) {
    const lean=x*.12, up=(k,r)=>[x+lean*k,.4+.5*k+(i===1?.05:0),.55-.03*k,r];
    hard(tube([up(0,.004),up(.02,.058),up(.72,.063)],7),(a,b)=>mix([0x8d5230,0x75401f],a,b));
    hard(tube([up(.3,.06),up(.31,.078),up(.42,.078),up(.43,.06)],8),(a,b)=>mix([0xffc24a,0xe08f26,0xffd777],a,b));
    hard(tube([up(.7,.062),up(.76,.09),up(1.02,.094),up(1.12,.05),up(1.13,.004)],7),(a,b)=>a===2?0xf2d3a0:mix([0xd9ab74,0xc08a58],a,b));
  }
}

const look={
  cloth:{coat:RED,under:0x86202e,trim:0xf0c884,scarf:0xffb52b,stitch:0xe08a35,lining:0x3a1219,glove:0x40261f},
  light:[1,.56,.2], shade:[.13,.09,.12], haloColor:EMBER, coat, headHeight:.86,
  // A live ember.
  charm(face) {
    skin(face,tube([[0,.01,0,.012],[0,-.03,0,.05],[0,-.045,0,.052],[0,-.05,0,.03]],6),()=>0x3b2a2c);
    skin(face,tube([[0,-.045,0,.03],[0,-.085,0,.062],[0,-.125,0,.05],[0,-.18,0,.004]],6),(i,j)=>[[0xffc24a,0xffa92e],[0xfff0a8,0xffd560],[0xff9a2c,0xff7a1c]][i][j%2]);
  },
  // The torch is held high, leaning out and ahead.
  hold:{at:[.225,.42,-.29],lean:[.3,.9,-.34],reach:1.12,glow:'flame',light:[0,.2,0],stir(fire,t) {
    fire.scale.set(1+.06*Math.sin(t*13),1+.1*Math.sin(t*10)+.06*Math.sin(t*23),1+.06*Math.cos(t*11));
    fire.rotation.y=.35*Math.sin(t*3.1);
    return 3.7+.22*Math.sin(t*10)+.12*Math.sin(t*23);
  }},
};
export const createTorchbearer=(torch=createTorchMesh())=>createNightWatch(look,torch);
