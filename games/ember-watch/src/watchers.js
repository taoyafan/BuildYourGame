import * as THREE from '../node_modules/three/build/three.module.min.js';
import { batch } from './facets.js';
import { createTorchbearer } from './torchbearer.js';

const leather=0x502e28, dark=0x1a1929, wool=0xffe2b0;
const uniforms={
  frost_hunter:[0x285095,0x8eeaff,0x477aba],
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
  if(role==='frost_hunter') {
    for(const s of [-1,1]) round(0x79ecff,s*.18,1.47,-.055,.066,.28,.062,.01,5,s*.063);
    face(trim,[0,1.02,.266],[.075,.865,.278],[0,.67,.331],[-.075,.865,.278]);
  } else if(role==='collector') {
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

// Each occupied slot brings its own lookout. The root stays at deck height,
// so hand effects and ally actions follow the same position as the model.
export function stationWatcher(watcher,slot) {
  const {root}=watcher;
  const s=Math.sign(slot.x), h=slot.y;
  root.position.copy(slot);
  for(const part of root.children) part.scale.multiplyScalar(.78);
  // On the right-hand deck the outer arm falls off a portrait screen.
  if(s>0) watcher.useLeftHand?.();
  const tower=batch(root,new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide,toneMapped:false}));
  const slate=0x485670, frost=0xc0ddf1, timber=0x593337, beam=0x9b5431, brass=0xe5a753;
  const {box,face}=tower;
  // The footing sits outboard, leaving a clear view underneath the inner deck.
  box(slate,s*.48,-h,.04,.68,h-.57,.8,0,.78);
  box(0x303c55,s*.48,-.84,.04,.68,.13,.83);
  box(timber,s*.27,-.61,0,.73,.43,.91);
  for(const side of [-1,1]){
    box(beam,s*.27+side*.32,-.72,.43,.093,.59,.14);
    box(timber,side*.396,-.19,0,.09,.51,.94);
    box(frost,side*.396,.32,0,.1,.05,.96);
    box(beam,side*.39,-.26,.434,.105,.67,.112);
    box(brass,side*.39,.29,.434,.13,.085,.15);
  }
  box(timber,0,-.25,0,.98,.21,1);
  box(frost,0,-.065,0,1,.065,1.02);
  box(brass,0,-.235,.505,.99,.046,.022);
  box(beam,0,0,-.44,.87,.32,.085);
  box(frost,0,.32,-.44,.9,.062,.114);
  // Cloth pennant and a small amber diamond on the front of each balcony.
  face(0x992a30,[-.235,-.18,.53],[.235,-.18,.53],[.235,-.7,.56],[-.235,-.7,.56]);
  face(0xb73833,[-.235,-.7,.56],[.235,-.7,.56],[0,-.88,.58]);
  face(0xffc556,[0,-.29,.59],[.103,-.47,.59],[0,-.64,.59],[-.103,-.47,.59]);
  const platform=tower.finish();
  platform.scale.x=.89;
  platform.receiveShadow=false;
  return root;
}
