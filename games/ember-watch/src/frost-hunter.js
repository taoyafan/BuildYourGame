import * as THREE from '../node_modules/three/build/three.module.min.js';
import { batch } from './facets.js';
import { createNightWatch } from './night-watch.js';
import { halo, keep, mix, skin, tube } from './soft-mesh.js';

const FROST=0x2fc4ff;
const woodMat=keep(new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide,toneMapped:false}));
const iceMat=keep(new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,toneMapped:false}));
const deep=[0x1a7fc0,0x2aa3dc], clear=[0x4fd2f7,0xa6f1ff,0x2fb4ea,0x7fe4ff,0xe4fdff], tip=[0xbdf6ff,0xf2ffff,0x7fe0fb,0xd6fbff,0xffffff];

// One faceted shard from a narrow foot through a wide shoulder to a point. Ice is lit from within, so facets carry their own tones.
function shard(face,from,to,r,n=5) {
  const at=(k,w)=>[...from.map((x,q)=>x+(to[q]-x)*k),r*w];
  skin(face,tube([at(0,.4),at(.3,1),at(.62,.82),at(1,.015)],n),(i,j)=>i===0?deep[j%2]:(i===1?clear:tip)[j%5]);
}

let staff, bolt;
function buildStaff() {
  const g=new THREE.Group(), pole=batch(g,woodMat);
  skin(pole.face,tube([[0,0,-.74,.026],[0,0,-.7,.036],[0,0,.3,.042]]),(i,j)=>mix([0x8a5532,0x744326],i,j));
  skin(pole.face,tube([[0,0,.22,.03],[0,0,.25,.066],[0,0,.36,.09],[0,0,.38,.03]],7),(i,j)=>mix([0xc9d6e6,0x93a7c4],i,j));
  pole.finish().receiveShadow=false;
  const crystal=new THREE.Group(), chips=new THREE.Group();
  crystal.name='crystal';chips.name='chips';
  crystal.position.z=.34;crystal.rotation.x=Math.PI/2;
  const ice=batch(crystal,iceMat);
  // One tall crystal; the small ones break out at different heights so it never reads as a flower.
  shard(ice.face,[0,0,0],[-.03,.8,.01],.125);
  shard(ice.face,[.03,.06,.02],[.29,.47,.06],.066);
  shard(ice.face,[-.03,.02,-.02],[-.21,.25,-.07],.056);
  shard(ice.face,[.01,.03,-.04],[.09,.4,-.25],.06);
  shard(ice.face,[-.02,.05,.03],[-.12,.33,.2],.054);
  ice.finish();
  const loose=batch(chips,iceMat);
  for(const [x,y,z,s] of [[.25,.7,.05,.03],[-.27,.5,.09,.044],[.03,.56,-.3,.03]]) shard(loose.face,[x,y-s*1.5,z],[x,y+s*2,z],s,4);
  loose.finish();
  crystal.add(chips);
  for(const mesh of [...crystal.children,...chips.children]) mesh.castShadow=mesh.receiveShadow=false;
  const aura=halo(FROST);
  aura.position.y=.3;aura.scale.setScalar(1.25);
  crystal.add(aura);
  g.add(crystal);
  g.traverse(part=>{if(part.isMesh) keep(part.geometry);});
  return g;
}
// The staff points along +Z. Only its crystal leaves on a throw, then grows back.
export const createFrostStaff=()=>(staff??=buildStaff()).clone();

function buildBolt() {
  const g=new THREE.Group(), ice=batch(g,iceMat);
  shard(ice.face,[0,0,-.42],[0,0,.86],.1);
  shard(ice.face,[.03,.02,-.12],[.15,.07,-.6],.045,4);
  shard(ice.face,[-.03,.02,-.16],[-.14,.09,-.56],.042,4);
  shard(ice.face,[0,-.03,-.14],[.01,-.15,-.62],.042,4);
  const mesh=ice.finish();
  mesh.castShadow=mesh.receiveShadow=false;
  keep(mesh.geometry);
  const aura=halo(FROST);
  aura.scale.setScalar(.95);
  g.add(aura);
  return g;
}
// The ice lance in flight, tip along +Z.
export const createIceBolt=()=>(bolt??=buildBolt()).clone();

const look={
  cloth:{coat:0x2468dc,under:0x1c3280,trim:0xe2eefa,scarf:0x93d4fa,stitch:0x6fbdf0,lining:0x0e1738,glove:0x2b2c48},
  light:[.34,.78,1], shade:[.06,.13,.19], haloColor:FROST, phase:1.7,
  // Ice javelins strapped across the back.
  gear({hard}) {
    for(const [x,y,lean] of [[.05,.08,0],[.17,.02,.05],[.28,-.06,.1]]) {
      const at=(k,r)=>[x+k*(.17+lean),.4+y+k*.56,.55-k*.1,r];
      hard(tube([at(0,.004),at(.01,.028),at(.72,.03)],6),(i,j)=>mix([0x6a4a3c,0x563a30],i,j));
      hard(tube([at(.68,.03),at(.8,.078),at(.94,.066),at(1.26,.003)],5),(i,j)=>mix([0x8fe4fb,0xd8f9ff,0x5cc4ec],i,j));
    }
  },
  // A drop of ice.
  charm(face) {
    skin(face,tube([[0,.01,0,.012],[0,-.03,0,.046],[0,-.05,0,.03]],6),()=>0x9fb4d0);
    skin(face,tube([[0,-.045,0,.028],[0,-.095,0,.06],[0,-.14,0,.044],[0,-.215,0,.003]],6),(i,j)=>[[0x5fd6f8,0x3bb9ea],[0xe6fdff,0x9feeff],[0x8fe9ff,0x4fcdf5]][i][j%2]);
  },
  // The staff stands nearly upright beside the body, clear of the face.
  hold:{at:[.245,.42,-.3],lean:[.13,.97,-.12],reach:1.05,glow:'crystal',loose:'crystal',light:[0,.3,0],stir(crystal,t) {
    const chips=crystal.getObjectByName('chips');
    chips.rotation.y=t*.8;chips.position.y=.03*Math.sin(t*2.1);
    return 2.7+.25*Math.sin(t*2.4);
  }},
};
export const createFrostHunter=(weapon=createFrostStaff())=>createNightWatch(look,weapon);
