import * as THREE from '../node_modules/three/build/three.module.min.js';
import { batch } from './facets.js';
import { createNightWatch } from './night-watch.js';
import { TAU, halo, keep, mix, skin, tube } from './soft-mesh.js';
import { BRASS, FLEECE, LEATHER, hoop, litMat, propMat, robe, sleeve } from './watch-tailoring.js';

// The one who sets the pace: a drum at the belt and two gold-headed mallets held up in plain sight.
const PLUM=0x962d60, WINE=0x541a3c, GOLD=0xffbf4a;
const DRUM={y:.36,z:-.66,r:.43,h:.38};

function drum(clay) {
  const {sheet,blob,limb}=clay, {y,z,r,h}=DRUM, n=14;
  const ring=(k,q)=>Array.from({length:n},(_,i)=>{const a=-(i+.5)*TAU/n;return [r*q*Math.cos(a),y+h*k,z+r*q*Math.sin(a)];});
  clay.hard([ring(0,.01),ring(0,1),ring(1,1)],(i,j)=>i===0?0x4a1a16:mix([0xb63a2c,0x932a22,0xc64a36],0,j));
  sheet(24,3,(u,v)=>[r*(1-v)*.99*Math.cos(u*TAU),y+h+.012+.05*v*(2-v),z+r*(1-v)*.99*Math.sin(u*TAU)],(u,v)=>[0xfff0d0,.86+.16*v]);
  for(const k of [.04,.98]) hoop(clay,[0,y+h*k,z],[1,0,0],[0,0,1],r,.042,BRASS[0],{U:24});
  for(let i=0;i<8;i++) {
    const a=(i+.5)*TAU/8, x=(r+.012)*Math.cos(a), w=z+(r+.012)*Math.sin(a);
    limb([[x,y+.03,w,.022],[x,y+h-.03,w,.022]],5,2,()=>[BRASS[1],1.1]);
    for(const k of [.04,.98]) blob([x*1.07,y+h*k,z+(w-z)*1.07],[.045,.045,.045],BRASS[2],7,4);
  }
}
function coat(clay) {
  robe(clay,{color:PLUM,under:WINE,hem:0xd9b27a,wide:.55,shoulder:.4});
  drum(clay);
  const {limb,blob}=clay;
  // Straps run from the drum over both shoulders and cross on the back.
  for(const s of [-1,1]) {
    limb([[s*.3,.62,-.5,.048,.02],[s*.33,.92,-.24,.048,.02],[s*.28,.97,.1,.048,.02],[s*.06,.78,.42,.048,.022],[-s*.2,.6,.5,.048,.022],[-s*.44,.46,.3,.048,.022]],6,14,()=>[LEATHER,1.05],{across:[1,.6*s,0]});
  }
  blob([0,.735,.475],[.055,.055,.03],BRASS[0],8,5);
}
// One raised arm; the other is its mirror image.
const arm=clay=>sleeve(clay,PLUM,[[.05,-.08,.06],[.24,-.17,-.1],[.27,-.04,-.27],[.27,.06,-.34]],.95);

let mallet;
function buildMallet() {
  const g=new THREE.Group(), stick=batch(g,propMat,new Map(BRASS.map(tone=>[tone,1.7])));
  skin(stick.face,tube([[0,0,-.2,.004],[0,0,-.19,.034],[0,0,.3,.03]],6),(i,j)=>mix([0x8a4c2b,0x6d3820],i,j));
  skin(stick.face,tube([[0,0,.25,.036],[0,0,.27,.052],[0,0,.31,.05],[0,0,.32,.03]],7),(i,j)=>mix(BRASS,i,j));
  const ball=batch(g,litMat);
  skin(ball.face,tube([[0,0,.3,.02],[0,0,.34,.085],[0,0,.41,.118],[0,0,.48,.085],[0,0,.52,.01]],9),(i,j)=>[[0xb5701c,0xc98222],[0xe09a2e,0xf0ae3c],[0xffc654,0xffd877],[0xffe49a,0xfff0c0]][i][j%2]);
  for(const m of [stick.finish(),ball.finish()]) m.receiveShadow=false;
  const head=new THREE.Group();
  head.name='head';head.position.z=.41;
  const aura=halo(GOLD);
  aura.scale.setScalar(.62);
  head.add(aura);g.add(head);
  g.traverse(part=>{if(part.isMesh) keep(part.geometry);});
  return g;
}
const look={
  cloth:{coat:PLUM,under:WINE,trim:FLEECE,scarf:0xd08a24,wrap:0xf2bd55,stitch:0xd9b27a,lining:0x2b0f20,glove:LEATHER,snow:false},
  light:[1,.72,.34], shade:[.13,.09,.14], haloColor:GOLD, coat, sleeve:arm, twin:true, headHeight:.86, phase:3.4,
  // A gold tassel in place of a gem.
  charm(face) {
    skin(face,tube([[0,.02,0,.014],[0,-.01,0,.05],[0,-.05,0,.056],[0,-.07,0,.036]],7),(i,j)=>[0xffe08a,0xffc24a][j%2]);
    skin(face,tube([[0,-.07,0,.036],[0,-.2,0,.068],[0,-.21,0,.01]],7),(i,j)=>[0xf2a52e,0xd4821c,0xffc65a][(i+j)%3]);
  },
  // The mallets tick over in turn, then both come down together on a call.
  pose(torso,head,arm,follow,late,other,t) {
    const beat=Math.sin(t*4.4);
    torso.rotation.x=-.1*follow;torso.rotation.y=.03*beat;
    head.rotation.x-=.08*follow;
    arm.rotation.x=.07*beat-.85*follow;other.rotation.x=-.07*beat-.85*follow;
    arm.rotation.z=.75*follow;other.rotation.z=-.75*follow;
  },
  hold:{at:[.27,.1,-.35],lean:[.2,.95,-.22],reach:1,glow:'head',fixed:true,light:[0,0,0],stir:(_,t)=>1.15+.1*Math.sin(t*4.4)},
};
export const createDrummer=()=>createNightWatch(look,(mallet??=buildMallet()).clone());