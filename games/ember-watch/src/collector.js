import * as THREE from '../node_modules/three/build/three.module.min.js';
import { batch } from './facets.js';
import { createNightWatch } from './night-watch.js';
import { halo, keep, mix, skin, tube } from './soft-mesh.js';
import { BRASS, FLEECE, LEATHER, block, hoop, litMat, robe, sleeve } from './watch-tailoring.js';

// The smallest of the watch under the largest load: goggles on the brow and a crate of crystals on the back.
const OCHRE=0xe0911f, UMBER=0x7a4318, TEAL=0x2fb8a6, GEM=0x4fdcff;
const PACK={y:.76,z:.66,w:.84,h:.66,d:.4};

function crate(clay) {
  const {y,z,w,h,d}=PACK, plank=[0x7d4527,0x693820,0x8c5230], frame=[0x55301f,0x47261a,0x613a26];
  block(clay,[0,y,z],[w-.05,h-.05,d-.05],plank);
  for(const k of [-1,0,1]) block(clay,[0,y+k*h*.3,z+d/2-.01],[w-.08,h*.27,.03],k?plank:[plank[2],plank[0]]);
  // Crossed braces inside a heavy frame; brass caps every corner.
  for(const s of [-1,1]) {
    block(clay,[s*.2,y,z+d/2+.015],[.07,h*.86,.035],frame,{roll:s*.72});
    block(clay,[s*(w/2-.035),y,z],[.09,h,d+.02],frame);
    block(clay,[0,y+s*(h/2-.035),z],[w,.09,d+.02],frame);
    for(const k of [-1,1]) for(const q of [-1,1]) block(clay,[s*(w/2-.05),y+k*(h/2-.05),z+q*(d/2-.04)],[.18,.18,.15],BRASS);
  }
  block(clay,[0,y,z+d/2+.035],[.14,h+.02,.04],[LEATHER,0x472519,0x6a3e2b]);
  block(clay,[0,y-.05,z+d/2+.06],[.2,.17,.03],BRASS);
  block(clay,[0,y-.05,z+d/2+.075],[.1,.08,.02],[LEATHER,LEATHER]);
}
function coat(clay) {
  const {limb,blob}=clay;
  robe(clay,{color:OCHRE,under:UMBER,hem:0xeccb92,wide:.5,shoulder:.37});
  crate(clay);
  for(const s of [-1,1]) {
    limb([[s*.3,.95,.36,.05,.025],[s*.34,.98,.02,.05,.025],[s*.31,.78,-.34,.05,.025],[s*.35,.5,-.36,.05,.025],[s*.42,.44,.1,.05,.025]],6,12,()=>[LEATHER,1],{across:[1,0,0]});
    block(clay,[s*.26,.42,-.44],[.15,.13,.07],BRASS,{turn:s*.5});
    blob([s*.26,.42,-.485],[.025,.025,.02],0x8a5518,6,4);
  }
  sleeve(clay,OCHRE,[[-.36,.78,-.08],[-.5,.62,-.2],[-.38,.6,-.4],[-.25,.66,-.46]],.92);
}
const arm=clay=>sleeve(clay,OCHRE,[[.36,.78,-.08],[.5,.62,-.2],[.38,.6,-.4],[.25,.66,-.46]].map(p=>[p[0]-.31,p[1]-.82,p[2]+.1]),.92);
function goggles(clay) {
  const {limb,blob}=clay, tilt=[0,.78,.62];
  for(const s of [-1,1]) {
    const c=[s*.158,.625,-.235], u=[.97,0,s*.22];
    hoop(clay,c,u,tilt,.118,.036,BRASS[0]);
    blob([c[0],c[1]-.012,c[2]+.012],[.1,.085,.07],0x4aa5d8,12,6);
    blob([c[0]-.03,c[1]+.035,c[2]-.055],[.03,.022,.014],0xe6fbff,7,4);
  }
  limb([[-.05,.64,-.29,.03],[.05,.64,-.29,.03]],6,2,()=>[BRASS[1],1]);
  limb([[.26,.61,-.2,.055,.02],[.4,.55,-.02,.055,.02],[.4,.5,.16,.055,.02],[.24,.46,.35,.055,.02],[0,.44,.42,.055,.02],
    [-.24,.46,.35,.055,.02],[-.4,.5,.16,.055,.02],[-.4,.55,-.02,.055,.02],[-.26,.61,-.2,.055,.02]],6,24,()=>[LEATHER,1.05],{across:[0,1,-.3]});
}

let load;
function buildLoad() {
  const g=new THREE.Group(), gems=new THREE.Group();
  gems.name='gems';g.add(gems);
  const ice=batch(gems,litMat), tones=[[0x1f8fd0,0x2fb0e8,0x1a7cc0],[0x59d5fb,0xa9efff,0x37b9ee,0x83e2ff],[0xc9f8ff,0xffffff,0x7fe0ff,0xdffcff]];
  for(const [x,z,h,r,lean] of [[0,0,.66,.15,0],[-.25,.03,.45,.115,-.1],[.25,.02,.42,.115,.12],[.12,-.1,.34,.08,.05],[-.12,.11,.34,.085,-.04]])
    skin(ice.face,tube([[x,0,z,r*.7],[x+lean*.55,h*.56,z,r],[x+lean,h,z,.003]],6),(i,j)=>mix(tones[i+1],i,j));
  const mesh=ice.finish();
  mesh.castShadow=mesh.receiveShadow=false;
  keep(mesh.geometry);
  const aura=halo(GEM);
  aura.position.y=.34;aura.scale.setScalar(1.3);
  gems.add(aura);
  return g;
}
const look={
  cloth:{coat:OCHRE,under:UMBER,trim:FLEECE,scarf:0x1f8f84,wrap:TEAL,stitch:0xeccb92,lining:0x3a2210,glove:LEATHER,tail:'short',snow:false},
  light:[.36,.86,1], shade:[.12,.1,.09], haloColor:GEM, coat, hat:goggles, sleeve:arm, headHeight:.9, headScale:1.1, phase:2.6, charmAt:[0,.2,.53],
  charm(face) {
    skin(face,tube([[0,.01,0,.012],[0,-.03,0,.04],[0,-.05,0,.03]],6),()=>0xd98a22);
    skin(face,tube([[0,-.045,0,.028],[0,-.095,0,.058],[0,-.18,0,.003]],5),(i,j)=>[[0x4fc8f2,0x35a4dc],[0xe0fbff,0x93e8ff]][i][j%2]);
  },
  hold:{at:[0,PACK.y+PACK.h/2-.04,PACK.z],lean:[0,0,1],reach:1,glow:'gems',fixed:true,worn:true,light:[0,.35,0],stir:(_,t)=>1.7+.18*Math.sin(t*1.9)},
};
export const createCollector=()=>createNightWatch(look,(load??=buildLoad()).clone());