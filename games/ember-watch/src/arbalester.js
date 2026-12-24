import * as THREE from '../node_modules/three/build/three.module.min.js';
import { batch } from './facets.js';
import { createNightWatch } from './night-watch.js';
import { TAU, along, halo, keep, mix, skin, smooth, tube } from './soft-mesh.js';
import { BRASS, FLEECE, LEATHER, litMat, peg, propMat, quill, robe, sleeve } from './watch-tailoring.js';

// The broad-shouldered one: leather pauldrons, a quiver across the back and a crossbow wider than the body.
const GREEN=0x2f6b41, DEEP=0x1c3d2a, HIDE=0x7a4329, GLINT=0x7ff2e2;

function pauldron({sheet,blob},s) {
  const at=(u,v)=>{
    const a=(u-.5)*Math.PI*1.3, b=.12+v*1.4, r=.25+.025*smooth(.75,1,v);
    return [s*(.39+r*Math.sin(b)*Math.cos(a)*1.1),.69+r*Math.cos(b)*1.05,-.03+r*1.1*Math.sin(b)*Math.sin(a)];
  };
  sheet(12,5,at,(u,v)=>v>.95?[BRASS[0],1.1]:[HIDE,1.2-.3*v],{closed:false});
  blob(at(.5,.55),[.042,.042,.042],BRASS[0],7,4);
}
function coat(clay) {
  const {blob,limb,sheet}=clay;
  robe(clay,{color:GREEN,under:DEEP,hem:0xcfa873,wide:.57,shoulder:.45});
  sheet(26,2,(u,v)=>{
    const a=u*TAU, k=.535+.02*Math.sin(v*Math.PI);
    return [k*Math.cos(a),.5+.1*v,k*.89*Math.sin(a)];
  },()=>[LEATHER,1]);
  for(let i=0;i<9;i++) {
    const a=-Math.PI/2+(i+.5)*TAU/9, side=Math.abs(Math.cos(a));
    blob([.36*Math.cos(a),.9+.02*side,.31*Math.sin(a)],[.14,.1,.13],FLEECE,9,5);
  }
  for(const s of [-1,1]) pauldron(clay,s);
  // The quiver hangs from the left shoulder, fletching out past the hood.
  const up=(k,r)=>[-.12-.27*k,.42+.62*k,.55-.05*k,r];
  limb([[.4,.92,.12,.045,.02],[.2,.72,.44,.045,.02],[-.02,.52,.52,.045,.02]],6,6,()=>[LEATHER,.9],{across:[.5,-.8,0]});
  peg(clay,[up(-.02,.004),up(0,.105),up(.9,.15),up(.92,.1)],[HIDE,0x63341f,0x8a4e30],9);
  for(const k of [.1,.86]) peg(clay,[up(k,.1),up(k+.01,.128+.05*k),up(k+.1,.135+.05*k),up(k+.11,.1)],BRASS,9);
  for(const [i,[dx,dz]] of [[-.07,.03],[.02,-.05],[.07,.05],[-.02,.08]].entries()) {
    const top=1.36+.05*(i%2), foot=up(.8,0);
    const from=[foot[0]+dx*.6,foot[1],foot[2]+dz*.6], to=[from[0]-.2+dx,top,from[2]+dz];
    peg(clay,[[...from,.016],[...to,.016]],[0x8b5a36,0x6e4327],5);
    const along2=k=>from.map((v,q)=>v+(to[q]-v)*k);
    for(const w of [[.05,.02,0],[0,.01,.05]]) quill(clay,along2(.62),along2(1.04),w,[0xfff0d2,0xe8cfa0],{fold:0,U:2,V:4});
  }
}
function hat(clay) {
  // A green plume pinned to the left side of the brim.
  quill(clay,[-.33,.5,-.2],[-.6,.8,.1],[.07,.05,.07],[0x37a55f,0x6be39a],{bend:[.07,.1,-.03],fold:.35,V:8});
  clay.blob([-.345,.5,-.235],[.05,.05,.035],BRASS[0],8,5);
}
// Both hands stay on the stock, so they recoil together with the bow.
function grip(clay) {
  const local=p=>[p[0]-.31,p[1]-.82,p[2]+.1];
  sleeve(clay,GREEN,[[.4,.78,-.1],[.5,.6,-.28],[.32,.56,-.47],[.19,.56,-.56]].map(local),.95);
  sleeve(clay,GREEN,[[-.4,.78,-.1],[-.5,.6,-.34],[-.33,.55,-.56],[-.2,.53,-.67]].map(local),.95);
}

let bow;
function buildCrossbow() {
  const g=new THREE.Group(), wood=batch(g,propMat), oak=[0x8a4c2b,0x6d3820,0x9c5a34], dark=[0x5f311d,0x4c2517];
  const beam=(points,tones,n=6)=>skin(wood.face,tube(points,n),(i,j)=>mix(tones,i,j));
  // The stock runs along +Z and ends in a brass shoe.
  beam([[0,-.02,-.42,.03],[0,-.02,-.4,.085],[0,-.01,-.12,.07],[0,0,.36,.08],[0,0,.37,.03]],oak,6);
  wood.box(BRASS[0],0,-.1,.32,.2,.21,.14);wood.box(BRASS[2],0,.1,.33,.13,.05,.1);
  wood.box(dark[0],0,-.2,-.08,.05,.14,.07);
  for(const s of [-1,1]) {
    beam([[s*.06,0,.36,.075],[s*.3,.03,.35,.07],[s*.56,.05,.25,.055],[s*.8,.045,.06,.04]],s>0?oak:[oak[1],oak[0],oak[2]],6);
    beam([[s*.74,.047,.11,.05],[s*.75,.047,.1,.07],[s*.85,.044,.02,.066],[s*.87,.044,.0,.02]],BRASS,6);
    beam([[s*.3,.03,.35,.076],[s*.31,.03,.35,.085],[s*.36,.034,.335,.083],[s*.37,.034,.33,.072]],BRASS,6);
    beam([[s*.83,.05,.02,.013],[0,.075,-.1,.013]],[0xe8e2d2,0xc9c2b0],4);
  }
  wood.finish().receiveShadow=false;
  const bolt=new THREE.Group(), shaft=batch(bolt,propMat), tip=batch(bolt,litMat);
  bolt.name='bolt';bolt.position.y=.1;
  skin(shaft.face,tube([[0,0,-.12,.018],[0,0,.42,.02]],5),(i,j)=>mix([0x9a6a40,0x7c5230],i,j));
  for(const [x,y] of [[.055,0],[0,.055],[-.055,0]]) shaft.face(0xffefcf,[0,0,-.13],[x,y,-.12],[x,y,-.02],[0,0,.05]);
  skin(tip.face,tube([[0,0,.39,.02],[0,0,.44,.062],[0,0,.64,.002]],4),(i,j)=>[[0x37b7c4,0x2a93ad],[0xd9fffa,0x8ff5ea]][i][j%2]);
  for(const m of [shaft.finish(),tip.finish()]) m.castShadow=m.receiveShadow=false;
  const aura=halo(GLINT);
  aura.position.z=.52;aura.scale.setScalar(.6);
  bolt.add(aura);g.add(bolt);
  g.traverse(part=>{if(part.isMesh) keep(part.geometry);});
  return g;
}
export const createCrossbow=()=>(bow??=buildCrossbow()).clone();

const look={
  cloth:{coat:GREEN,under:DEEP,trim:FLEECE,scarf:0xcf8a24,wrap:0xf0ab38,stitch:0xcfa873,lining:0x14251b,glove:LEATHER,tail:'short',snow:false},
  light:[.62,.95,.8], shade:[.13,.13,.1], haloColor:GLINT, coat, hat, sleeve:grip, headHeight:.86, phase:.9, charmAt:[0,.2,.53],
  // A sliver of the same cold light as the bolt.
  charm(face) {
    skin(face,tube([[0,.01,0,.012],[0,-.03,0,.045],[0,-.05,0,.03]],6),()=>0xd98a22);
    skin(face,tube([[0,-.045,0,.028],[0,-.09,0,.055],[0,-.17,0,.003]],5),(i,j)=>[[0x4fd8cc,0x35b3b0],[0xe0fffa,0x93f4e6]][i][j%2]);
  },
  pose(torso,head,arm,follow,late) {
    torso.rotation.x=.1*follow;torso.rotation.y=0;
    head.rotation.x-=.05*late;
    arm.rotation.x=.03*follow;
    arm.position.z=-.1+.15*follow;
  },
  hold:{at:[-.31,-.23,-.5],lean:[0,.07,-1],reach:1,glow:'bolt',loose:'bolt',light:[0,.1,.5],stir:(_,t)=>1.1+.12*Math.sin(t*2.6)},
};
export const createArbalester=(weapon=createCrossbow())=>createNightWatch(look,weapon);