import * as THREE from '../node_modules/three/build/three.module.min.js';
import { batch } from './facets.js';
import { createNightWatch } from './night-watch.js';
import { charmAt, frostCostume, frostHood } from './frost-costume.js';
import { halo, keep, skin, tube } from './soft-mesh.js';

const FROST=0x2fc4ff;
const staffMat=keep(new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide,toneMapped:false}));
const iceMat=keep(new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,toneMapped:false}));
const deep=[0x1a7fc0,0x2aa3dc], clear=[0x4fd2f7,0xa6f1ff,0x2fb4ea,0x7fe4ff,0xe4fdff], tip=[0xbdf6ff,0xf2ffff,0x7fe0fb,0xd6fbff,0xffffff];

// One faceted shard from a narrow foot through a wide shoulder to a point. Ice is lit from within, so facets carry their own tones.
function shard(face,from,to,r,n=5) {
  const at=(k,w)=>[...from.map((x,q)=>x+(to[q]-x)*k),r*w];
  skin(face,tube([at(0,.4),at(.3,1),at(.62,.82),at(1,.015)],n),(i,j)=>i===0?deep[j%2]:(i===1?clear:tip)[j%5]);
}

let staff, bolt;
function buildStaff() {
  const g=new THREE.Group(), pole=batch(g,staffMat);
  const shaft=(color,...rings)=>skin(pole.face,tube(rings.map(([z,r])=>[0,0,z,r]),9),()=>color);
  shaft(0x354379,[-1.13,.036],[.42,.042]);
  shaft(0xd4defb,[-1.15,.002],[-1.14,.059],[-1.07,.056],[-1.06,.04],[-.24,.04],[-.23,.052],[-.18,.052],[-.17,.04]);
  shaft(0xd4defb,[.36,.045],[.38,.079],[.45,.09],[.46,.04]);
  pole.finish().receiveShadow=false;
  const crystal=new THREE.Group();
  crystal.name='crystal';
  crystal.position.z=.435;crystal.rotation.x=Math.PI/2;
  const ice=batch(crystal,iceMat);
  // The centre lance grows back between the permanent prongs.
  shard(ice.face,[0,0,0],[0,.68,0],.117,6);
  const fork=batch(g,iceMat);
  for(const s of [-1,1]) shard(fork.face,[s*.036,0,.445],[s*.246,s*.1,.82],.075);
  for(const mesh of [ice.finish(),fork.finish()]) mesh.castShadow=mesh.receiveShadow=false;
  const aura=halo(FROST);
  aura.position.y=.3;aura.scale.setScalar(1.25);
  crystal.add(aura);
  g.add(crystal);
  g.traverse(part=>{if(part.isMesh) keep(part.geometry);});
  return g;
}
// The staff points along +Z.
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
  cloth:{coat:0x304bc2,trim:0xcbdafa,glove:0x252541},
  light:[.31,.68,1], shade:[.12,.16,.25], haloColor:FROST, phase:1.7,
  costume:frostCostume, hood:frostHood, charmAt, headScale:.875, headHeight:1.18, castWind:1,
  pose(torso,head,arm,follow,late) {
    torso.rotation.x=-.22*follow;
    head.rotation.x+=.07*follow;
    arm.rotation.x+=.16*follow;
    arm.position.set(.32+.02*follow,.71+.43*follow,.012-.26*follow);
    arm.rotation.y=.12*late;
  },
  // A drop of ice.
  charm(face) {
    skin(face,tube([[0,.01,0,.012],[0,-.03,0,.046],[0,-.05,0,.03]],6),()=>0x9fb4d0);
    skin(face,tube([[0,-.045,0,.028],[0,-.095,0,.06],[0,-.14,0,.044],[0,-.215,0,.003]],6),(i,j)=>[[0x5fd6f8,0x3bb9ea],[0xe6fdff,0x9feeff],[0x8fe9ff,0x4fcdf5]][i][j%2]);
  },
  // The staff stands nearly upright beside the body, clear of the face.
  hold:{at:[.22,.455,-.265],lean:[.03,1,-.014],reach:1,glow:'crystal',loose:'crystal',light:[0,.3,0],
    stir:(_,t)=>2.35+.22*Math.sin(t*2.4)},
};
export const createFrostHunter=(weapon=createFrostStaff())=>createNightWatch(look,weapon);
