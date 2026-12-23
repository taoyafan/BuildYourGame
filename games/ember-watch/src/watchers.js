import * as THREE from '../node_modules/three/build/three.module.min.js';
import { batch } from './facets.js';
import { createFrostHunter } from './frost-hunter.js';
import { createTorchbearer } from './torchbearer.js';
import { halo, keep } from './soft-mesh.js';

const leather=0x502e28, dark=0x1a1929, wool=0xffe2b0;
const uniforms={
  arbalest:[0x11615a,0xc8eae1,0x408673],
  collector:[0xb56d20,0xffdb75,0xe8a840],
  drummer:[0x843465,0xffae85,0xb25975],
};

function makeRaven(material) {
  const root=new THREE.Group(), bird=new THREE.Group();
  root.add(bird);
  const night=0x202037, tip=0x61ffe9;
  const glow=new Map([[tip,3]]);
  const body=batch(bird,material,glow);
  body.round(night,0,-.24,0,.13,.31,.32,1.48);
  body.round(0x25416a,0,.07,0,.2,.15,.36,.31);
  body.round(night,0,.06,-.19,.18,.27,.16,.65);
  body.face(0x41769a,[-.15,-.07,.22],[.15,-.07,.22],[.2,-.25,.58],[-.2,-.25,.58]);
  body.face(0xffb938,[-.1,.22,-.29],[.1,.22,-.29],[0,.11,-.52]);
  const wings=[];
  for(const s of [-1,1]) {
    body.box(tip,.156*s,.19,-.23,.038,.048,.076);
    const wing=new THREE.Group();
    wing.position.set(.13*s,.02,0);
    bird.add(wing);
    const w=batch(wing,material,glow);
    for(let i=0;i<4;i++){
      const z=-.21+i*.127;
      w.face(i%2?0x344370:0x253356,[0,0,z],[s*(.7-.1*i),.15,z+.24],[0,0,z+.19]);
    }
    w.face(tip,[0,.016,.12],[s*.56,.152,.2],[s*.16,.06,.097]);
    w.finish();
    wings.push(wing);
  }
  body.finish();
  const home=new THREE.Vector3(0,1.26,0);
  let path=[], clock=0, reached=0, visit=null;
  bird.position.copy(home);
  return {root,triggerThrow(){},get flying(){return path.length>0;},fly(points,onVisit=null){
    if(path.length || !points.length) return false;
    path=[bird.position.clone(),...points.map(p=>p.clone().sub(root.position)),home];
    clock=reached=0; visit=onVisit;
    return true;
  },update(dt,t){
    if(path.length){
      clock+=dt/.16;
      const leg=Math.floor(clock);
      while(reached<Math.min(leg,path.length-2)) {
        visit?.(reached);
        reached++;
      }
      if(leg>=path.length-1) {path=[];visit=null;bird.rotation.y=0;}
      else {
        const a=path[leg],b=path[leg+1],k=clock-leg;
        bird.position.lerpVectors(a,b,k);
        bird.position.y+=Math.sin(k*Math.PI)*.48;
        bird.rotation.y=Math.atan2(a.x-b.x,a.z-b.z);
      }
    }
    if(!path.length) bird.position.set(0,1.26+.085*Math.sin(t*3),0);
    wings[0].rotation.z=.43*Math.sin(t*8);
    wings[1].rotation.z=-wings[0].rotation.z;
  }};
}

// The player sees these figures from above and behind. A split hem, cowl,
// scarf and a different pack silhouette keep their roles legible at small sizes.
export function createWatcher(role,prop) {
  if(role==='torch_thrower') return createTorchbearer(prop);
  if(role==='frost_hunter') return createFrostHunter(prop);
  const material=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide,toneMapped:false});
  if(role==='crow_scout') return makeRaven(material);
  const [coat,trim,fold]=uniforms[role]||uniforms.arbalest;
  const glow=new Map([[trim,2.1],[0x79ecff,3.6]]);
  const root=new THREE.Group(), torso=new THREE.Group();
  root.add(torso);
  const {box,round,face,loft,finish}=batch(torso,material,glow);
  for(const s of [-1,1]) {
    box(dark,s*.125,.03,0,.167,.37,.21);
    box(leather,s*.125,.02,-.04,.18,.13,.31);
    box(0x86452a,s*.125,.24,0,.18,.066,.24);
  }
  const cut=[[-.32,-.18],[.32,-.18],[.4,.05],[.31,.33],[.13,.29],[0,.36],[-.13,.29],[-.31,.33],[-.4,.05]];
  loft(coat,cut,[[.26,1],[.88,.68,0,-.036],[1.15,.88,0,-.061]]);
  loft(trim,cut,[[.29,.994],[.34,.975]]);
  for(const s of [-1,1]) {
    face(fold,[0,1.1,.246],[s*.13,.31,.302],[s*.293,.29,.327]);
    round(coat,s*.305,.81,-.055,.103,.31,.13,1.22);
    round(wool,s*.28,1.02,-.05,.164,.185,.22,.54);
    round(leather,s*.33,.71,-.081,.097,.16,.115);
  }
  round(coat,0,.99,-.07,.36,.24,.25,.55,8);
  round(trim,0,1.155,-.06,.335,.135,.27,.84,9);
  face(trim,[-.17,1.25,.18],[-.29,.86,.31],[-.12,.93,.265],[.02,1.21,.2]);
  // Faceted hood and a contrasting turned-up edge.
  round(coat,0,1.26,-.065,.206,.213,.195,1.16,9);
  round(fold,0,1.47,-.065,.241,.149,.226,.65,9);
  round(coat,0,1.619,-.065,.157,.058,.148,.22,9);
  if(role==='collector') {
    box(leather,0,.51,.295,.5,.5,.26);
    box(0xd18c40,0,.81,.3,.52,.15,.31);
    box(trim,0,.747,.462,.104,.135,.035);
    for(const s of [-1,0,1]) round(0x79ecff,s*.14,.96,.31,.088,s===0 ? .32 : .2,.07,.01,5,s*.07);
  } else if(role==='drummer') {
    for(const y of [.53,.89]) round(trim,0,y,.32,.267,.064,.25,1,10);
    round(0xaf4142,0,.59,.32,.236,.32,.23,1,10);
  } else {
    box(leather,0,.55,.299,.22,.5,.18);
    for(let i=-1;i<=1;i++) box(trim,i*.067,1.04,.308,.036,.21+.055*i,.036);
  }
  finish();
  const arm=new THREE.Group();
  arm.position.set(.335,1.055,-.125);
  torso.add(arm);
  const hand=batch(arm,material,glow);
  hand.round(leather,0,-.06,-.152,.097,.178,.197,1,7);
  if(role==='arbalest') {
    hand.box(leather,0,.14,-.34,.126,.146,.78);
    for(const s of [-1,1]) hand.box(trim,.168*s,.22,-.52,.4,.07,.085,s*.4);
  }
  hand.finish();
  if(prop) {
    prop.position.set(.028,.18,-.22);
    prop.rotation.set(1.16,Math.PI,0);
    prop.scale.setScalar(.81);
    arm.add(prop);
  }
  let swing=0;
  return {root,triggerThrow(){swing=1;},update(dt,t){
    swing=Math.max(0,swing-dt*3.2);
    torso.position.y=Math.sin(t*2.6)*.012;
    torso.rotation.y=-.11*Math.sin(swing*Math.PI);
    arm.rotation.x=.025*Math.sin(t*2.3)+1.21*Math.sin(swing*Math.PI);
    if(prop) prop.visible=swing<.35;
  }};
}

const postMat=keep(new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide,toneMapped:false}));
const timber=0x9a4a2a, beam=0xc9682f, plank=0x5f2f2b, brace=0x7a3b33, stone=0x66708f, snow=0xe4eeff, snowEdge=0xb9cdf2, brass=0xffb03c, amber=0xffc53d;
const postGlow=new Map([[brass,2],[amber,5],[snow,1.5],[snowEdge,1.3],[0xd23a30,2],[beam,1.12],[timber,1.2],[plank,1.3],[brace,1.3]]);

// A timber post on splayed legs. Walls stop short of the ground, so wolves stay visible underneath.
function buildPost({face,loft,box},s,h) {
  const W=.47, foot=.57;
  // A soft drift: wide base, rounded shoulder, slightly off-centre crown.
  const drift=(x,y,z,w,d,t,lean=0)=>{
    const base=[[-.5,-.34],[-.3,-.5],[.3,-.5],[.5,-.3],[.5,.32],[.28,.5],[-.32,.5],[-.5,.3]].map(([a,b])=>[a*w,b*d]);
    loft(snowEdge,base,[[y-.015,.96,x,z],[y+t*.4,1.04,x,z]]);
    loft(snow,base,[[y+t*.4,1.04,x,z],[y+t*.8,.8,x+lean*.4,z],[y+t,.42,x+lean,z]]);
  };
  const slab=(color,[ax,az,ay],[bx,bz,by],w,d)=>{
    const ring=(x,y,z)=>[[-w,-d],[w,-d],[w,d],[-w,d]].map(([a,b])=>[x+a/2,y,z+b/2]);
    const a=ring(ax,ay,az),b=ring(bx,by,bz);
    for(let i=0;i<4;i++) face(color,a[i],a[(i+1)%4],b[(i+1)%4],b[i]);
  };
  for(const x of [-1,1]) for(const z of [-1,1]) {
    slab(z>0?beam:timber,[x*foot,z*foot,-h+.1],[x*(W-.03),z*(W-.03),-.2],.17,.17);
    box(stone,x*foot,-h-.05,z*foot,.31,.23,.31,0,.8);
    drift(x*foot,-h+.17,z*foot,.27,.27,.07);
    // Corner blocks tie the beams together and carry the railing.
    box(beam,x*W,-.25,z*W,.21,.21,.21);
    box(timber,x*W,-.04,z*W,.15,.27,.15);
    if(!(x===s&&z>0)) drift(x*W,.23,z*W,.21,.21,.1,.02*x);
  }
  for(const z of [-1,1]) {
    box(beam,0,-.22,z*W,.78,.15,.15);
    box(timber,0,.08,z*W,.8,.1,.09);
    drift(0,.18,z*W,.74,.15,.06);
    box(beam,0,-.8,z*(W+.05),.92,.11,.11);
    drift(z*.2,-.69,z*(W+.05),.36,.13,.045);
    // Dark boards with a cross brace.
    box(plank,0,-.7,z*(W-.05),.82,.5,.05);
  }
  for(const x of [-1,1]) {
    box(beam,x*W,-.22,0,.15,.15,.78);
    box(timber,x*W,.08,0,.09,.1,.8);
    drift(x*W,.18,0,.15,.74,.06);
    box(plank,x*(W-.05),-.7,0,.05,.5,.82);
    for(const k of [-1,1]) slab(brace,[x*(W+.01),k*.34,-.68],[x*(W+.01),-k*.34,-.24],.05,.09);
  }
  box(plank,0,-.12,0,.86,.1,.86);
  box(0x9c5a38,0,-.03,0,.84,.03,.84);
  // The star banner hangs on the player's side.
  const z=W+.09;
  box(brass,0,-.26,z,.56,.045,.045);
  for(const x of [-1,1]) box(brass,x*.29,-.275,z,.05,.075,.075);
  const cloth=(k,dz,tail)=>[[-.21*k,-.27],[.21*k,-.27],[.21*k,-.71-tail],[0,-.6-tail],[-.21*k,-.71-tail]].map(([x,y])=>[x,y,z+dz]);
  for(const [color,k,dz,tail] of [[brass,1,.012,.02],[0xd23a30,.8,.022,-.02]]) {
    const [a,b,c,d,e]=cloth(k,dz,tail);
    face(color,a,b,c,d);face(color,a,d,e);
  }
  const star=(r,a)=>[r*Math.sin(a),-.45+r*Math.cos(a)*1.15,z+.032];
  for(let i=0;i<8;i++) face(brass,[0,-.45,z+.05],star(i%2?.03:.1,i*Math.PI/4),star(i%2?.1:.03,(i+1)*Math.PI/4));
  // A lantern stands on the outer corner, clear of the companion.
  const lx=s*W;
  box(beam,lx,.2,W,.23,.06,.23);
  box(amber,lx,.26,W,.15,.23,.15,0,1.15);
  for(const x of [-1,1]) for(const k of [-1,1]) box(timber,lx+x*.085,.26,W+k*.085,.035,.24,.035);
  box(beam,lx,.49,W,.26,.06,.26);
  drift(lx,.55,W,.25,.25,.11,.02*s);
}

// Each occupied slot brings its own lookout. The root stays at deck height,
// so hand effects and ally actions follow the same position as the model.
export function stationWatcher(watcher,slot) {
  const {root}=watcher;
  const s=Math.sign(slot.x), h=slot.y;
  root.position.copy(slot);
  for(const part of root.children) part.scale.multiplyScalar(.78);
  // On the right-hand deck the outer arm falls off a portrait screen.
  if(s>0) watcher.useLeftHand?.();
  const tower=batch(root,postMat,postGlow);
  buildPost(tower,s,h);
  const platform=tower.finish();
  platform.receiveShadow=false;
  const lamp=halo(0xffa23a);
  lamp.position.set(s*.47,.44,.47);lamp.scale.setScalar(.85);
  root.add(lamp);
  return root;
}
