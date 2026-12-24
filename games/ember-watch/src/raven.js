import * as THREE from '../node_modules/three/build/three.module.min.js';
import { batch } from './facets.js';
import { TAU, along, halo, keep, mix, sculpt, skin, smooth, tube } from './soft-mesh.js';
import { BRASS, block, hoop, litMat, peg, quill } from './watch-tailoring.js';

// The gem-picking raven, facing -Z. A big round head, a crystal on the collar and teal wing tips that show from behind.
const NIGHT=0x262d68, DUSK=0x1a1f4a, TEAL=0x35d3c4, SLATE=0x6c6e82;
const plume=keep(new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide,toneMapped:false}));
plume.onBeforeCompile=shader=>{
  // Keep the indigo readable on the side away from the moon.
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>','outgoingLight+=diffuseColor.rgb*vec3(.34,.36,.44);\n#include <opaque_fragment>');
};

function body(clay) {
  const {sheet,blob,limb}=clay;
  sheet(20,9,(u,v)=>{
    const a=u*TAU, r=along([[0,.02],[.12,.2],[.4,.31],[.72,.25],[1,.17]],v), z=along([[0,.16],[.4,.03],[1,-.06]],v);
    return [r*Math.cos(a),.2+.68*v,z+r*.98*Math.sin(a)];
  },(u,v)=>[Math.sin(u*TAU)<-.2?0x36418c:NIGHT,.82+.22*v+.06*Math.cos(u*TAU*6)]);
  // Overlapping breast and back feathers break up the smooth body.
  for(const [n,y,r,l] of [[7,.52,.3,.2],[7,.68,.275,.19],[6,.82,.215,.17]]) for(let i=0;i<n;i++) {
    const a=(i+(y>.6?.5:0))*TAU/n, x=Math.cos(a), z=Math.sin(a);
    quill(clay,[x*r*.92,y+.06,z*r*.92-.03],[x*r*1.1,y-l,z*r*1.1+.01],[-z*.1,0,x*.1],[z<-.3?0x3f4b9e:0x313b86,z<-.3?0x33407f:0x27418a],{fold:.3});
  }
  // A fan of tail feathers with lit ends.
  for(let i=-2;i<=2;i++) quill(clay,[i*.03,.36,.22],[i*.17,.02+.03*Math.abs(i),.74-.05*Math.abs(i)],[.085,.02*i,0],[NIGHT,i%2?0x2a8fb0:TEAL],{fold:.2});
  for(const s of [-1,1]) {
    limb([[s*.12,.26,.02,.07],[s*.13,.13,-.01,.036],[s*.13,.04,-.02,.034]],7,4,(u,v)=>v<.3?[DUSK,1]:[SLATE,1]);
    for(const [dx,dz] of [[-.07,-.13],[0,-.16],[.07,-.13],[0,.1]]) limb([[s*.13,.04,-.02,.03],[s*.13+dx*.7,.035,-.02+dz*.7,.034],[s*.13+dx,.012,-.02+dz,.008]],6,3,()=>[SLATE,.95]);
  }
  hoop(clay,[0,.855,-.055],[1,0,0],[0,.16,.99],.2,.036,0x8a4a2a);
  for(const s of [-1,1]) blob([s*.12,.83,-.235],[.028,.028,.02],BRASS[0],6,4);
  hoop(clay,[0,.79,-.275],[1,0,0],[0,1,0],.04,.016,BRASS[0],{U:12,V:5});
}
function skull(clay) {
  const {sheet,blob}=clay;
  sheet(20,9,(u,v)=>{
    const a=u*TAU, b=(v-.5)*Math.PI, r=Math.cos(b);
    return [.29*r*Math.cos(a),.18+.26*Math.sin(b),-.02+.27*r*Math.sin(a)];
  },(u,v)=>[NIGHT,.86+.24*v]);
  // Cheek tufts and a swept crest.
  for(const s of [-1,1]) {
    for(const [y,l] of [[.2,.17],[.1,.15]]) quill(clay,[s*.24,y,-.05],[s*(.25+l),y-.09,.08],[0,.075,.03],[0x323d8a,DUSK],{fold:.3});
    blob([s*.135,.2,-.215],[.088,.1,.06],0x141736,12,6);
  }
  for(const [x,h,z,w] of [[0,.38,.17,.07],[-.07,.32,.12,.06],[.07,.32,.12,.06],[.02,.27,.26,.06]])
    quill(clay,[x*.5,.4,-.02],[x*1.8,.4+h*.62,z+.05],[w,0,.02],[0x3a469b,TEAL],{bend:[0,.07,.02],fold:.3});
}
function beak(face) {
  const tones=[0x8b8da0,0x6c6e82,0xa3a5b6,0x585a6e];
  skin(face,tube([[0,.18,-.2,.115],[0,.17,-.31,.104],[0,.13,-.43,.066],[0,.03,-.53,.004]],6),(i,j)=>mix(tones,i,j));
  skin(face,tube([[0,.075,-.2,.07],[0,.055,-.33,.045],[0,.035,-.42,.004]],5),()=>0x4b4d60);
}
function eyes({sheet}) {
  for(const s of [-1,1]) for(const [rx,ry,lift,hex,dx,dy] of [[.056,.076,.006,0xffb92b,0,0],[.047,.066,.01,0xffe04f,0,0],[.017,.022,.015,0xfffbe0,-.012,.026]])
    sheet(12,2,(u,v)=>{
      // Wrapped around the socket, so the rim never sinks into it.
      const x=dx+rx*v*Math.cos(u*TAU), y=dy+ry*v*Math.sin(u*TAU);
      return [s*.135+x,.2+y,-.215-.06*Math.sqrt(1-(x/.088)**2-(y/.1)**2)-lift];
    },()=>[hex,1]);
}
// The wing is modelled open along +X; the bird folds it at rest.
function wing(clay) {
  const s=1;
  clay.limb([[0,0,0,.07,.05],[s*.2,.04,-.02,.085,.05],[s*.4,.01,.02,.05,.035]],8,5,(u,v)=>[NIGHT,1.05-.1*v]);
  for(let i=0;i<6;i++) {
    const k=i/5, from=[s*(.12+.3*k),.01,.02], a=1.45-1.25*k, l=.46+.17*k;
    quill(clay,from,[from[0]+s*l*Math.cos(a),-.03-.02*i,from[2]+l*Math.sin(a)],[s*.09*Math.sin(a),.012,-.09*Math.cos(a)],[i%2?0x2a357c:0x35429a,i>1?TEAL:0x2f8fb4],{fold:.16});
  }
  for(let i=0;i<4;i++) {
    const k=i/3, from=[s*(.06+.3*k),.045,-.01], a=1.35-.8*k, l=.3;
    quill(clay,from,[from[0]+s*l*Math.cos(a),.02,from[2]+l*Math.sin(a)],[s*.08*Math.sin(a),.01,-.08*Math.cos(a)],[0x3f4da8,0x2c3988],{fold:.2});
  }
}
// A snowy post to sit on, tall enough to clear the railing.
function perch(clay) {
  peg(clay,[[0,0,0,.004],[0,.0,0,.13],[0,.3,0,.105],[0,.31,0,.01]],[0x8a4a2b,0x6c3721,0x9b5a35],7);
  block(clay,[0,.34,0],[.62,.1,.14],[0x9b5a35,0x7b4227,0xb06a40]);
  for(const s of [-1,1]) block(clay,[s*.3,.34,0],[.05,.13,.17],BRASS);
}

let shapes;
function shapesOnce() {
  if(shapes) return shapes;
  const bench=new THREE.Group(), soft=build=>{const clay=sculpt(bench);build(clay);return keep(clay.finish().geometry);};
  const hard=build=>{const b=batch(bench);build(b.face);return keep(b.finish().geometry);};
  return shapes={
    body:soft(body), skull:soft(skull), eyes:soft(eyes), wing:soft(wing), perch:soft(perch), beak:hard(beak),
    gem:hard(face=>skin(face,tube([[0,.02,0,.01],[0,-.05,0,.075],[0,-.22,0,.003]],6),(i,j)=>[[0xc9f8ff,0x7fe0ff,0xffffff],[0x4fd2f7,0x2fb0e8,0x9bebff]][i][j%3])),
  };
}
const PERCH=.39, REST=[.28,-.95], LEG=.16;
export function createRaven() {
  const kit=shapesOnce(), root=new THREE.Group(), post=new THREE.Group(), bird=new THREE.Group(), trunk=new THREE.Group(), head=new THREE.Group();
  const wear=(parent,shape,paint=plume)=>{
    const mesh=new THREE.Mesh(shape,paint);
    mesh.castShadow=paint===plume;
    parent.add(mesh);
    return mesh;
  };
  root.add(bird,post);bird.add(trunk);trunk.add(head);
  wear(post,kit.perch);wear(trunk,kit.body);wear(head,kit.skull);wear(head,kit.beak);wear(head,kit.eyes,litMat);
  head.position.set(0,.88,-.07);
  const gem=wear(trunk,kit.gem,litMat), glow=halo(0x4fdcff);
  gem.position.set(0,.76,-.29);
  glow.position.set(0,-.09,-.03);glow.scale.setScalar(.6);
  gem.add(glow);
  const wings=[-1,1].map(s=>{
    const w=new THREE.Group();
    w.position.set(s*.2,.76,.02);
    w.scale.x=s;
    w.userData.side=s;
    trunk.add(w);
    wear(w,kit.wing);
    return w;
  });
  let path=[], clock=0, reached=0, visit=null, air=0;
  const home=new THREE.Vector3(0,PERCH,0);
  const pose=t=>{
    const flap=Math.sin(t*22);
    for(const w of wings) {
      // At rest the wings hang half open, so their teal tips frame the body from behind.
      w.rotation.set(0,w.userData.side*-REST[0]*(1-air),w.userData.side*(REST[1]*(1-air)+(.1+.75*flap)*air+.03*Math.sin(t*1.9)*(1-air)));
    }
    trunk.rotation.x=-1.0*air;
    trunk.position.set(0,.3*air+.012*Math.sin(t*2.4)*(1-air),.35*air);
    head.rotation.set(.75*air+.05*Math.sin(t*1.3)*(1-air),(1-air)*.42*Math.sin(Math.round(t*.55)*2.1),.0);
  };
  bird.position.copy(home);
  pose(0);
  return {root,triggerThrow(){},get flying(){return path.length>0;},fly(points,onVisit=null){
    if(path.length || !points.length) return false;
    path=[bird.position.clone(),...points.map(p=>p.clone().sub(root.position)),home];
    clock=reached=0; visit=onVisit;
    return true;
  },update(dt,t){
    if(path.length){
      clock+=dt/LEG;
      const leg=Math.floor(clock);
      while(reached<Math.min(leg,path.length-2)) {
        visit?.(reached);
        reached++;
      }
      if(leg>=path.length-1) {path=[];visit=null;bird.rotation.y=0;bird.position.copy(home);}
      else {
        const a=path[leg],b=path[leg+1],k=clock-leg;
        bird.position.lerpVectors(a,b,k);
        bird.position.y+=Math.sin(k*Math.PI)*.48;
        bird.rotation.y=Math.atan2(a.x-b.x,a.z-b.z);
      }
    }
    air=THREE.MathUtils.clamp(air+(path.length?dt/.09:-dt/.22),0,1);
    pose(t);
  }};
}