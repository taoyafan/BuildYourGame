import * as THREE from '../node_modules/three/build/three.module.min.js';
import { batch } from './facets.js';
import { createNightWatch } from './night-watch.js';
import { halo, keep, mix, skin, tube } from './soft-mesh.js';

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
  const g=new THREE.Group(), stick=batch(g,stickMat);
  const wood=[0x8a4a26,0x75391f], head=[0x5b2d1d,0x6d3822];
  skin(stick.face,tube([[0,0,-.3,.032],[0,0,.27,.042]]),(i,j)=>mix(wood,i,j));
  skin(stick.face,tube([[0,0,.25,.03],[0,0,.27,.07],[0,0,.37,.092],[0,0,.385,.02]],7),(i,j)=>mix(head,i,j));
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

const look={
  cloth:{coat:0xd02a2c,under:0x86202e,trim:0xf0c884,scarf:0xffb52b,stitch:0xe08a35,lining:0x3a1219,glove:0x40261f},
  light:[1,.56,.2], shade:[.13,.09,.12], haloColor:EMBER,
  // Spare torches strapped across the back.
  gear({hard}) {
    for(const [x,y,lean] of [[.06,.05,0],[.18,.02,.05],[.29,-.03,.1]]) {
      const at=(k,r)=>[x+k*(.17+lean),.42+y+k*.5,.55-k*.1,r];
      hard(tube([at(0,.004),at(.01,.034),at(.72,.036)],6),(i,j)=>mix([0x8d5230,0x75401f],i,j));
      hard(tube([at(.66,.04),at(.72,.07),at(.98,.078),at(1.1,.05),at(1.12,.004)],7),(i,j)=>i===2?0xe8bd76:mix([0xcf9a58,0xb87f43],i,j));
    }
  },
  // A live ember.
  charm(face) {
    skin(face,tube([[0,.01,0,.012],[0,-.03,0,.05],[0,-.045,0,.052],[0,-.05,0,.03]],6),()=>0x3b2a2c);
    skin(face,tube([[0,-.045,0,.03],[0,-.085,0,.062],[0,-.125,0,.05],[0,-.18,0,.004]],6),(i,j)=>[[0xffc24a,0xffa92e],[0xfff0a8,0xffd560],[0xff9a2c,0xff7a1c]][i][j%2]);
  },
  // The torch is held high, leaning out and ahead.
  hold:{at:[.225,.42,-.29],lean:[.3,.9,-.34],reach:1.05,glow:'flame',light:[0,.2,0],stir(fire,t) {
    fire.scale.set(1+.06*Math.sin(t*13),1+.1*Math.sin(t*10)+.06*Math.sin(t*23),1+.06*Math.cos(t*11));
    fire.rotation.y=.35*Math.sin(t*3.1);
    return 3.7+.22*Math.sin(t*10)+.12*Math.sin(t*23);
  }},
};
export const createTorchbearer=(torch=createTorchMesh())=>createNightWatch(look,torch);
