import * as THREE from '../node_modules/three/build/three.module.min.js';
import { addArmorVisual, createProceduralWolf } from './wolf.js';
import { createWatcher } from './watchers.js';
import { createSpearMesh, igniteSpearMesh } from './spear.js';
import {
  BARRICADE_CONFIG, createFrostSpearMesh, createTorchMesh, createFrostPoolVisual, createSpikeBarricadeVisual, createFlameShockwave,
} from './roguelike.js';

const SPECS={
  torch_thrower:['strike',0xff9953,'群攻 · 火把落点炸开'],
  spike_barricade:['field',0xffc48a,'防线 · 拦住中路冲锋'],
  frost_hunter:['strike',0x84defe,'控场 · 冰矛减速'],
  knockback:['signal',0xe0bdff,'震退 · 打断扑击与呼援'],
  blast:['strike',0xffb862,'范围 · 命中爆开火焰'],
  magnet:['loot',0x8df1ee,'收集 · 同时吸回附近晶石'],
  lance:['armor',0xffd079,'破甲 · 正面命中不受甲板减伤'],
  arbalest:['strike',0xffe29d,'支援 · 自动瞄准披甲兽'],
  collector:['delivery',0xffd68a,'经营 · 进营额外带回晶石'],
  frost_pool:['field',0x9cdfff,'防线 · 减缓穿过霜池的狼'],
  drummer:['signal',0xffd494,'鼓舞 · 同伴出手更快'],
};
export const showcaseDetail = id => SPECS[id]?.[2] || '';

const clamp=THREE.MathUtils.clamp;
const tau=Math.PI*2;
const vec=(x,y,z)=>new THREE.Vector3(x,y,z);
const material=(color,extra={})=>new THREE.MeshStandardMaterial({color,flatShading:true,roughness:.82,...extra});
const glow=(color,opacity)=>new THREE.MeshBasicMaterial({
  color, transparent:true, opacity, depthWrite:false, toneMapped:false, side:THREE.DoubleSide,
  blending:THREE.AdditiveBlending,
});
function mesh(parent,geometry,paint,x=0,y=0,z=0){
  const item=new THREE.Mesh(geometry,paint);
  item.position.set(x,y,z); parent.add(item); return item;
}
const block=(parent,paint,x,y,z,w,h,d)=>mesh(parent,new THREE.BoxGeometry(w,h,d),paint,x,y,z);
function stagedModel(model){
  // These projectile factories may share material with the live battle. The showcase owns its copies.
  const own=new Map();
  model.traverse(o=>{
    if(!o.material) return;
    const copy=m=>{
      if(!own.has(m)) own.set(m,m.clone());
      return own.get(m);
    };
    o.material=Array.isArray(o.material)?o.material.map(copy):copy(o.material);
  });
  return model;
}
function disposeTree(root) {
  const geometries=new Set(), paints=new Set(), skeletons=new Set();
  root.traverse(o=>{
    if(o.geometry) geometries.add(o.geometry);
    if(o.skeleton) skeletons.add(o.skeleton);
    for(const m of Array.isArray(o.material)?o.material:o.material?[o.material]:[]) paints.add(m);
  });
  for(const item of [...skeletons,...geometries,...paints]) item.dispose?.();
  root.clear();
}
function ring(parent,color,r,y,x,z,opacity=.37){
  const edge=mesh(parent,new THREE.RingGeometry(r*.93,r,40),glow(color,opacity),x,y,z);
  edge.rotation.x=-Math.PI/2;
  return edge;
}
function pedestal(group,x,z,accent){
  mesh(group,new THREE.CylinderGeometry(.95,1.17,.25,8),material(0x304762),x,.12,z);
  mesh(group,new THREE.CylinderGeometry(.91,.98,.105,8),material(0xc4ddeb),x,.29,z);
  return ring(group,accent,.93,.349,x,z,.44);
}

function gearProp(id) {
  const root=new THREE.Group();
  const pale=material(0xe1ebf8,{metalness:.44});
  const dark=material(0x3b3346), brass=material(0xc08143);
  if(id==='magnet'){
    const arc=mesh(root,new THREE.TorusGeometry(.48,.145,5,15,Math.PI),material(0xdb553b));
    arc.rotation.z=Math.PI;
    for(const x of [-.48,.48]){
      block(root,pale,x,.165,0,.28,.33,.29);
      block(root,pale,x,.39,0,.28,.15,.29);
    }
  } else if(id==='arbalest'){
    block(root,dark,0,0,0,.11,.14,.86);
    const arc=mesh(root,new THREE.TorusGeometry(.46,.038,5,12,Math.PI),brass,0,0,.12);
    arc.rotation.x=Math.PI/2;
    block(root,pale,0,.075,.08,.028,.028,.65);
    block(root,pale,0,.04,.12,.8,.025,.025);
  }
  return root;
}
function sceneDressing(stage,accent){
  const ground=[material(0x9cbcd4),material(0xa2c3dc),material(0x8badc7),material(0xb4d0e3)];
  mesh(stage,new THREE.CylinderGeometry(5.2,5.8,.4,12),material(0x3c5d80),0,-.255,0);
  mesh(stage,new THREE.CylinderGeometry(5.0,5.3,.15,12),ground[1],0,-.058,0);
  const stones=[material(0x597591),material(0x7893ab),material(0xa7c5d7)];
  for(let i=0;i<17;i++){
    const a=i*2.399, r=3.5+.6*Math.sin(i*2.17);
    const size=.2+.13*(i%4);
    const rock=mesh(stage,new THREE.DodecahedronGeometry(size,0),stones[i%3],r*Math.sin(a),size*.33,r*Math.cos(a));
    rock.scale.y=.47;rock.rotation.set(i*.41,i*.72,0);
  }
  const bough=material(0x325b72), ice=material(0x8facbf), stem=material(0x4a4160);
  for(const [x,z,h] of [[-3.05,-2.9,1.5],[-2.05,-3.7,1.85],[2.98,-2.9,1.35],[3.35,-1.7,.97]]){
    mesh(stage,new THREE.CylinderGeometry(.05,.09,h,5),stem,x,h*.49,z);
    for(let j=0;j<3;j++){
      mesh(stage,new THREE.ConeGeometry(h*(.23-.034*j),h*.53,5),j===2?ice:bough,x,h*(.44+.22*j),z);
    }
  }
  // Subtle dashed direction markers, not another bright combat effect.
  const dashes=material(0x809fba);
  for(let i=0;i<13;i++) block(stage,dashes,-2.8+i*.44,.025,.64,.21,.021,.075);
  return glow(accent,.7);
}

export function createUnlockShowcase(id) {
  const spec=SPECS[id];
  if(!spec||id==='collector') return null;
  const [kind,accent]=spec, stage=new THREE.Scene();
  stage.background=new THREE.Color(0x122338);
  stage.fog=new THREE.FogExp2(0x172a40,.042);
  stage.add(new THREE.HemisphereLight(0xe2f3ff,0x8395ac,2.1));
  const key=new THREE.DirectionalLight(0xffe0bd,2.0);
  key.position.set(-3,8,5);stage.add(key);
  const edge=new THREE.DirectionalLight(0x86c8ff,1.55);
  edge.position.set(3,3,-5);stage.add(edge);
  const camera=new THREE.OrthographicCamera(-4,4,3.4,-3.4,.1,35);
  const screen=new THREE.Vector2(),oldPort=new THREE.Vector4(),oldScissor=new THREE.Vector4();
  const sparkPaint=sceneDressing(stage,accent);
  const left=vec(-2.05,.34,.49), hitPoint=vec(1.43,.47,-.14);
  const armorDemo=kind==='armor';
  const baseRing=armorDemo?null:pedestal(stage,left.x,left.z,accent);
  const armorAim=vec(0,0,0),armorRay=vec(0,0,0),armorTail=vec(0,0,0);
  const frostDemo=id==='frost_hunter', frostHit=1.26, frostSprint=1.38, frostSlow=.17;
  const frostTrail=[];
  if(frostDemo){
    const crystal=new THREE.OctahedronGeometry(.075,0);
    for(let i=0;i<8;i++){
      const p=mesh(stage,crystal,glow(i%2?0xc0fbff:0x79d9ff,.50));
      p.visible=false;frostTrail.push(p);
    }
  }
  const emberShardPaint=material(accent,{emissive:accent,emissiveIntensity:.42});
  const shards=[];
  const shardGeo=new THREE.OctahedronGeometry(.088,0);
  for(let i=0;i<30;i++){
    const s=mesh(stage,shardGeo,i%3?sparkPaint:emberShardPaint);
    s.visible=false; shards.push({s,tag:i*2.399});
  }
  const sparks=new Float32Array(26*3),snowGeo=new THREE.BufferGeometry();
  snowGeo.setAttribute('position',new THREE.BufferAttribute(sparks,3));
  const snow=new THREE.Points(snowGeo,new THREE.PointsMaterial({
    color:0xd5eaff,size:.039,opacity:.3,transparent:true,depthWrite:false,
  }));
  snow.frustumCulled=false;stage.add(snow);

  let actor, product, prop, barrier, field, age=0, cast=false, hits=0, effectTime=-4, disposed=false;
  const wolves=[],volley=[],gems=[],waves=[];
  if(['torch_thrower','frost_hunter','arbalest','drummer'].includes(id)){
    const equip=id==='torch_thrower'?stagedModel(createTorchMesh()):id==='frost_hunter'?stagedModel(createFrostSpearMesh()):
      id==='arbalest'?gearProp('arbalest'):null;
    actor=createWatcher(id,equip);
    actor.root.position.copy(left);
    actor.root.scale.setScalar(1.17);
    // Give the coat and throwing arm a side/front outline, rather than hiding both behind the rig.
    actor.root.rotation.y=-1.18;
    stage.add(actor.root);
  }
  if(id==='spike_barricade'){
    barrier=createSpikeBarricadeVisual();
    barrier.root.position.set(-.48,.015,.18);
    barrier.root.rotation.y=.88;
    stage.add(barrier.root);
  }
  if(id==='frost_pool'){
    field=createFrostPoolVisual();
    field.position.set(.12,.023,-.17);field.scale.set(.60,1,.54);stage.add(field);
  }
  if(id==='magnet'){
    prop=gearProp(id);prop.position.copy(left).add(vec(0,.78,0));prop.rotation.y=.33;
    prop.scale.setScalar(1.25);stage.add(prop);
  }
  if(id==='drummer'){
    const drum=mesh(stage,new THREE.CylinderGeometry(.36,.36,.42,10),material(0x995951),-1.88,.82,.91);
    mesh(stage,new THREE.CylinderGeometry(.36,.36,.045,10),material(0xe9cf95),drum.position.x,1.04,drum.position.z);
    for(const [i,x,z] of [[0,-1.1,-1.27],[1,-.05,1.16]]){
      const unit=createWatcher(i?'frost_hunter':'torch_thrower',stagedModel(i?createFrostSpearMesh():createTorchMesh()));
      unit.root.position.set(x,.04,z);unit.root.scale.setScalar(.8);unit.root.rotation.y=-1.18;
      stage.add(unit.root);
      const shot=stagedModel(i?createFrostSpearMesh():createTorchMesh({flying:true}));
      stage.add(shot);
      volley.push({unit,shot,from:vec(x,1.04,z),target:vec(1.42+i*.64,.68,-.1+i*.29)});
    }
  }
  if(kind==='strike' || armorDemo || id==='knockback'){
    product=stagedModel(id==='torch_thrower'?createTorchMesh({flying:true}):id==='frost_hunter'||id==='arbalest'?createFrostSpearMesh():createSpearMesh({charged:true}));
    if(id==='blast') igniteSpearMesh(product);
    if(id==='blast' || id==='knockback'){
      prop=stagedModel(createSpearMesh({charged:true}));
      if(id==='blast') igniteSpearMesh(prop);
      prop.position.set(left.x,.92,left.z);prop.rotation.set(-.49,.62,.21);prop.scale.setScalar(1.26);
      stage.add(prop);
    }
    stage.add(product);
  }
  if(kind==='loot'){
    const crystalPaint=material(0x91f2ff,{emissive:0x46d6ff,emissiveIntensity:.94});
    for(let i=0;i<4;i++){
      const p=vec(.36+(i%2)*.87,.4,(i>1?-.59:.85)+(i%2)*.15);
      const gem=mesh(stage,new THREE.OctahedronGeometry(.21+i*.011,0),crystalPaint);
      gems.push({gem,p});
    }
  } else {
    const count=armorDemo?1:kind==='field'||id==='frost_hunter'||id==='arbalest'?2:3;
    const armored=id==='lance'||id==='arbalest';
    for(let i=0;i<count;i++){
      const visual=createProceduralWolf({style:'shadow',variant:armored&&i===0?'elite':'normal',enableEyeLight:false});
      visual.root.rotation.y=-1.36;
      stage.add(visual.root);
      if(armored&&i===0)addArmorVisual(visual);
      wolves.push({visual,x:frostDemo?(i?1.13:1.55):.68+.67*i,z:frostDemo?(i?.98:-.88):i%2?.69:-.45-i*.18,dead:null});
    }
  }
  const emitAt=vec(0,0,0);
  function addWave(position,r,color=accent){waves.push(createFlameShockwave(stage,position,r,color));}
  function shatter(w){
    if(!w || w.dead!==null) return;
    w.dead=age;
    w.visual.fracture(id!=='frost_hunter');
    w.visual.setFlash(.85);
    emitAt.copy(w.visual.root.position);emitAt.y=.85; effectTime=age;
    addWave(emitAt,.85+(id==='blast'?1.05:.38));
  }
  const tour=armorDemo?4.6:kind==='loot'?2.95:3.18;
  function reset(){
    age=0; cast=false; hits=0; effectTime=-4;
    for(const {visual} of wolves){
      visual.clearFracture();visual.setFlash(0);visual.root.visible=true;visual.root.scale.setScalar(1);
    }
    for(const w of wolves) w.dead=null;
    for(const {s} of shards) s.visible=false;
    for(const speck of frostTrail) speck.visible=false;
    if(product) product.visible=false;
    for(const a of volley) a.shot.visible=false;
  }
  const v=vec(0,0,0), target=vec(0,0,0), fireFrom=vec(left.x+.28,left.y+1.12,left.z), arrive=vec(left.x,.97,left.z);
  function travel(shot,from,to,u,arc){
    shot.visible=u>=0&&u<1;
    if(!shot.visible) return;
    shot.position.copy(from).lerp(to,u);
    shot.position.y+=Math.sin(u*Math.PI)*arc;
    v.copy(to);v.y+=Math.sin(u*Math.PI)*arc*.45;shot.lookAt(v);
  }
  function update(dt){
    if(disposed) return;
    age+=dt;
    if(age>=tour) reset();
    for(let i=waves.length-1;i>=0;i--){
      if(!waves[i].update(dt)){waves[i].dispose();waves.splice(i,1);}
    }
    if(baseRing)baseRing.material.opacity=.33+.13*Math.sin(age*4.6);
    actor?.update(dt,age);
    const force=kind==='signal'||kind==='field', contact=kind==='field'?1.02:1.26;
    if(!cast && age>=.53 && (actor || kind==='signal')){
      cast=true;actor?.triggerThrow();
      if(id==='drummer') addWave(actor.root.position,3.95,0xffd08a);
    }
    const individual=id==='arbalest';
    if(armorDemo){
      const w=wolves[0], piercing=age>=2.3, phase=age%2.3, hit=phase>=1.11, after=Math.max(0,phase-1.11);
      w.visual.root.position.set(.88+Math.sin(Math.min(1,after*5)*Math.PI)*.075,0,0);
      w.visual.root.rotation.y=-1.32;
      w.visual.update(dt,'idle');
      w.visual.setFlash(hit?Math.max(0,(piercing?.76:.29)-after*3):0);
      w.visual.attachNode.updateWorldMatrix(true,false);
      armorAim.set(0,.15,.235);w.visual.attachNode.localToWorld(armorAim);
      armorRay.copy(armorAim).sub(fireFrom).normalize();
      // compare contact at the same point; place the spear origin behind its tip.
      armorTail.copy(armorAim).addScaledVector(armorRay,-.86);
      if(!hit) travel(product,fireFrom,armorTail,(phase-.53)/.58,.18);
      else {
        product.visible=after<.34;
        product.position.copy(armorTail).addScaledVector(armorRay,after*(piercing?4.8:-2.1));
        if(!piercing)product.position.y-=after*1.15;
        v.copy(product.position).add(armorRay);product.lookAt(v);
        if(!piercing)product.rotateY(-after*3.4);
      }
      for(const [i,{s}] of shards.entries()){
        s.visible=hit && after<.22 && i<(piercing?3:5);
        if(!s.visible)continue;
        const u=after/.22;
        s.position.copy(armorAim);
        s.position.x+=(piercing?1:-1)*u*(.13+.20*(i%2));
        s.position.y+=(.13+(i%3)*.09)*Math.sin(u*Math.PI*.75);
        s.position.z+=(i-2)*.10*u;
        s.scale.setScalar(Math.max(.04,(1-u)*.5));
      }
    }else if(product){
      const second=individual && age>=1.59;
      if(second && age-dt<1.59) actor?.triggerThrow();
      const w=wolves[second?1:0];
      if(w) target.set(w.x+(frostDemo?1.10-frostHit*frostSprint:.26),.72,w.z);
      travel(product,fireFrom,kind==='strike'&&w?target:hitPoint,(age-(second?1.75:.66))/.60,id==='torch_thrower'?1.04:.48);
    }
    if(frostDemo && age>=frostHit && hits===0){
      const w=wolves[0];hits=1;
      addWave(vec(w.x+1.1-frostHit*frostSprint,.25,w.z),1.24);
    }
    if(!frostDemo && (kind==='strike'||id==='drummer') && age>=1.25){
      const cadence=individual?1.10:id==='drummer'?.12:.075;
      const want=Math.min(wolves.length,1+Math.floor((age-1.25)/cadence));
      while(hits<want) shatter(wolves[hits++]);
    }
    if(kind==='field'||id==='knockback'){
      if(age>=contact && hits===0){
        hits=1;addWave(kind==='field'?vec(.06,.18,0):hitPoint,kind==='field'?1.71:2.85);barrier?.triggerRattle();
      }
      if(barrier){
        barrier.update(dt);
        barrier.root.position.z+=.15-BARRICADE_CONFIG.z;
      }
    }
    for(const [i,w] of armorDemo?[]:wolves.entries()){
      const root=w.visual.root;
      if(frostDemo){
        // Watch the back-lane wolf sprint in, then keep running much more slowly after impact.
        const target=i===0, slowed=target && hits>0, after=Math.max(0,age-frostHit);
        const moved=target?(slowed?frostHit*frostSprint+after*frostSlow:age*frostSprint):age*.84;
        root.position.set(w.x+1.1-moved,0,w.z);
        w.visual.update(slowed?dt*.44:dt,'run',{speed:target?(slowed?7:16):11});
        w.visual.setFlash(slowed?Math.max(0,.88-after*3.8):0);
        if(slowed) for(const [j,part] of frostTrail.entries()){
          const p=((after*1.35+j*.153)%1);
          part.visible=true;
          part.position.set(root.position.x+.2+p*.99,.09+Math.sin(p*Math.PI)*.31,w.z+Math.sin(j*2.4)*.35);
          part.rotation.set(j*.45,after+j,after*3);
          part.scale.setScalar(.65+Math.sin(p*Math.PI)*.65);
          part.material.opacity=.53*(1-p);
        }
        continue;
      }
      if(w.dead!==null){
        const since=age-w.dead, k=clamp(since/.37,0,1);
        if(k>=1){root.visible=false;continue;}
        root.position.x+=dt*1.48;
        root.position.y=Math.sin(k*Math.PI)*.35;
        root.scale.setScalar(1-k*.78);
        w.visual.setFlash(.88*(1-k));
        w.visual.update(dt,'idle');
        continue;
      }
      const approach=kind==='field'?Math.min(age,1.02)+Math.max(0,age-1.02)*(id==='frost_pool'?.24:.015):Math.min(age,1.1)*.38;
      const push=id==='knockback'&&age>contact?Math.sin(Math.min(1,(age-contact)/.8)*Math.PI*.5)*.88:0;
      root.position.set(w.x+.65-approach+push,0,w.z);
      const blocked=kind==='field'&&age>1;
      w.visual.update(blocked&&id==='frost_pool'?dt*.30:dt,blocked&&id==='spike_barricade'?'idle':'run');
      if(force && age>contact && age<contact+.25) w.visual.setFlash(Math.max(0,.31-(age-contact)*1.23));
      else w.visual.setFlash(0);
    }
    for(const [i,{unit,shot,from,target}] of volley.entries()){
      const swing=.78+.12*i;
      if(age>=swing && age-dt<swing) unit.triggerThrow();
      unit.update(dt,age);
      travel(shot,from,target,(age-swing)/.54,.35);
    }
    if(kind==='loot'){
      if(age>.74 && hits===0 && age-dt<.74){cast=true;actor?.triggerThrow();addWave(arrive,2.38);}
      for(const [i,{gem,p}] of gems.entries()){
        const u=clamp((age-.83-i*.116)/.72,0,1);
        gem.position.copy(p).lerp(arrive,u*u);
        gem.position.y+=.11*Math.sin(age*3+i)+.62*Math.sin(Math.PI*u);
        gem.rotation.set(age*.73+i,age*3.1+i,0);
        gem.scale.setScalar(u>.82?Math.max(.04,(1-u)/.18):1);
        gem.visible=u<1;
      }
      if(prop){prop.position.y=1.12+.08*Math.sin(age*5);prop.rotation.y=.39+.15*Math.sin(age*2.5);}
      if(age>1.87 && hits===0){hits=1;effectTime=age;emitAt.copy(arrive);addWave(arrive,.84);}
    }
    for(const [i,{s,tag}] of armorDemo?[]:shards.entries()){
      const k=(age-effectTime)/.69;
      s.visible=k>=0&&k<1;
      if(!s.visible) continue;
      const speed=.66+(i%7)*.31;
      const r=k*speed;
      s.position.set(emitAt.x+Math.cos(tag)*r,emitAt.y+Math.sin(Math.PI*k)*( .21+(i%6)*.16),emitAt.z+Math.sin(tag)*r);
      s.scale.setScalar((1-k)*(.6+(i%5)*.27));
      s.rotation.set(tag+k*4,k*5,tag*.35);
    }
    for(let i=0;i<26;i++){
      sparks[3*i]=-4.1+(i*.827)%8.2+Math.sin(age+i)*.16;
      sparks[3*i+1]=.3+(i*.629-age*.25+8)%5.1;
      sparks[3*i+2]=-3.7+(i*1.125)%7.4;
    }
    snowGeo.attributes.position.needsUpdate=true;
  }
  reset();update(0);

  return {
    update,
    armorReadout:armorDemo?()=>{const piercing=age>=2.3;return {piercing,damage:age%2.3<1.11?0:piercing?2:1};}:null,
    render(renderer,rect){
      if(disposed || !rect || rect.w<2 || rect.h<2) return;
      renderer.getSize(screen);
      const aspect=rect.w/rect.h, halfH=armorDemo?Math.max(1.85,2.55/aspect):Math.max(2.38,3.55/aspect);
      camera.left=-halfH*aspect; camera.right=halfH*aspect; camera.top=halfH; camera.bottom=-halfH;
      if(armorDemo){
        camera.position.set(-2.5,2.25,7.8);
        camera.lookAt(.04,1.0,0);
      }else{
        camera.position.set(1.75+Math.sin(age*.95)*.4,3.75,8.25);
        camera.lookAt(0,.76,0);
      }
      camera.updateProjectionMatrix();
      renderer.getViewport(oldPort); renderer.getScissor(oldScissor);
      const wasScissor=renderer.getScissorTest(), oldClear=renderer.autoClear;
      try{
        const bottom=screen.y-rect.y-rect.h;
        renderer.setViewport(rect.x,bottom,rect.w,rect.h);
        renderer.setScissor(rect.x,bottom,rect.w,rect.h);
        renderer.setScissorTest(true); renderer.autoClear=true;
        renderer.render(stage,camera);
      } finally {
        renderer.autoClear=oldClear;
        renderer.setViewport(oldPort);
        renderer.setScissor(oldScissor);
        renderer.setScissorTest(wasScissor);
      }
    },
    dispose(){
      if(disposed) return;
      disposed=true;
      for(const w of waves) w.dispose();
      waves.length=0;
      disposeTree(stage);
    },
  };
}
