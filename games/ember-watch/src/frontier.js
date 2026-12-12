import { CHALLENGE_BEACON_STAGE } from './campaign.js';
import { buildSandscape, island } from './sandscape.js';
import { textureCanvas } from './viewport.js';
import * as THREE from '../node_modules/three/build/three.module.min.js';

const materialCache = new Map();
const shapes = {
  box:new THREE.BoxGeometry(), rock:new THREE.DodecahedronGeometry(0.65,0),
  cone:new THREE.ConeGeometry(0.65,1,6), log:new THREE.CylinderGeometry(0.48,0.52,1,7),
};
function part(parent,shape,color,x,y,z,w,h,d) {
  if (!materialCache.has(color)) materialCache.set(color,new THREE.MeshStandardMaterial({color,flatShading:true,roughness:0.86}));
  const obj=new THREE.Mesh(shapes[shape],materialCache.get(color));
  obj.position.set(x,y,z);
  obj.scale.set(w,h,d);
  parent.add(obj);
  return obj;
}
const wood=0x805c43, stone=0x687989, slate=0x3d485c, snow=0xcfdfdc;
function pine(g,x,z,size) {
  part(g,'log',wood,x,size*0.32,z,size*0.15,size*0.64,size*0.15);
  part(g,'cone',0x264d50,x,size*0.72,z,size*0.72,size,size*0.72);
  part(g,'cone',snow,x,size*1.04,z,size*0.46,size*0.64,size*0.46);
}
function tower(g,x,z) {
  part(g,'box',stone,x,1.3,z,1.35,2.6,1.35);
  part(g,'box',wood,x,2.8,z,1.7,0.46,1.7);
  part(g,'cone',slate,x,3.5,z,1.8,1.2,1.8);
}
function bridge(g) {
  part(g,'box',stone,0,0.16,0,3.6,0.34,7.6);
  for(const x of [-1.85,1.85]) {
    part(g,'box',slate,x,0.65,0,0.28,0.42,7.8);
    for(const z of [-3.5,0,3.5]) part(g,'box',stone,x,0.65,z,0.5,1.3,0.5);
  }
}
export function landmark(id) {
  const g=new THREE.Group();
  if(id<=2) {
    for(const x of [-1.8,1.8]) {
      part(g,'box',wood,x,0.45,0,0.3,0.9,2.4);
      pine(g,x*1.5,-1.4,id===2?2.6:1.6);
    }
    part(g,'cone',0xfba749,0,0.65,0,0.8,1.3,0.8);
  } else if(id<=5) {
    bridge(g);
    if(id!==4) tower(g,-2.5,id===3?2.4:-2.4);
    if(id===5) tower(g,2.5,-2.4);
  } else {
    for(const side of [-1,1]) {
      for(let i=0;i<3;i++) part(g,'rock',i%2?slate:stone,side*(2.9+i*0.3),0.9+i*0.2,i*2-2,2.7,3.5+i,2.8);
      if(id===7 || id===8) part(g,'box',wood,side*1.85,1.8,0,0.45,3.6,0.55);
      if(id===9) tower(g,side*2.1,0);
      if(id===10) part(g,'cone',0x986ea4,side*2,1,-0.5,0.65,2.7,0.7);
    }
    if(id===7 || id===8) part(g,'box',wood,0,3.6,0,4.1,0.5,0.65);
  }
  return g;
}
export function buildBattleRoute(scene) {
  const root=new THREE.Group();
  scene.add(root);
  return function setPost(id) {
    root.clear();
    if (id >= 3 && id <= 5) {
      const deck = new THREE.Group();
      bridge(deck);
      deck.scale.set(3.3, 1, 4);
      // Wolves walk at y=0 and crystal halos sit at .05. Keep stone between them.
      deck.position.set(0, -.30, id === 3 ? -40 : id === 4 ? -10 : 21);
      root.add(deck);
      for (const side of [-1, 1]) {
        part(root, 'box', 0x42667a, side * 15, .012, deck.position.z, 18, .018, 30);
        if (id === 5) tower(root, side * 8, 2);
      }
    } else {
      const feature = landmark(id);
      feature.scale.setScalar(id <= 2 ? 1.15 : 1.5);
      feature.position.set(id <= 2 ? -11 : -14, 0, -21);
      root.add(feature);
    }
    if(id===2) {
      part(root,'cone',0xffa548,-9,1.1,-16,1.1,2.2,1.1);
      for(let i=0;i<7;i++) pine(root,11+i%2,-6-i*3,2+i%3);
    }
    if(id>=6) {
      for(let i=0;i<12;i++) for(const side of [-1,1])
        part(root,'rock',i%2?stone:slate,side*(9+i%4),1,-i*4,6,5+i%5,6);
      scene.fog.color.setHex(0x202339);
      scene.background.setHex(0x202339);
    } else {
      scene.fog.color.setHex(0x101e36);
      scene.background.setHex(0x0d1729);
    }
    if(id<10 && id!==3 && id!==4) {
      const next=landmark(id+1);
      next.position.set(12,0,-43);
      next.scale.setScalar(1.2);
      root.add(next);
    }
  };
}

function stationMarker(index,challenge=false) {
  const canvas=textureCanvas();
  canvas.width=192; canvas.height=216;
  const ctx=canvas.getContext('2d');
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,depthTest:false,depthWrite:false,fog:false,toneMapped:false}));
  sprite.userData.index=index;
  sprite.renderOrder=4;
  function paint(lit,selected,stars) {
    const accent=lit ? '#ffd37a' : challenge ? '#debcff' : '#fff3c8';
    ctx.clearRect(0,0,192,216);
    const fill=ctx.createLinearGradient(0,12,0,195);
    fill.addColorStop(0,challenge ? '#593f80' : lit ? '#1a6363' : '#9a5029');
    fill.addColorStop(1,challenge ? '#211939' : lit ? '#09273c' : '#4a1e1a');
    ctx.beginPath(); ctx.moveTo(96,8); ctx.lineTo(171,44); ctx.lineTo(171,137);
    ctx.lineTo(96,195); ctx.lineTo(21,137); ctx.lineTo(21,44); ctx.closePath();
    ctx.strokeStyle='#15253a99'; ctx.lineWidth=14; ctx.stroke();
    ctx.fillStyle=fill; ctx.fill();
    ctx.strokeStyle=accent; ctx.lineWidth=selected?9:5; ctx.stroke();
    ctx.textAlign='center'; ctx.fillStyle='#fff5d4';
    ctx.font=challenge?'bold 51px sans-serif':'bold 74px sans-serif';
    ctx.fillText(challenge?'挑战':String(index+1),96,103);
    ctx.fillStyle=accent;
    ctx.font='bold 35px sans-serif';
    ctx.fillText(challenge ? (lit?'已亮':CHALLENGE_BEACON_STAGE+' 关') : lit ? '★'.repeat(stars)+'☆'.repeat(3-stars) : '可守',96,148);
    const size=selected ? 2.15 : 1.81;
    sprite.scale.set(size,size*1.125,1);
    texture.needsUpdate=true;
  }
  return {sprite,paint};
}

function glowTexture() {
  const canvas=textureCanvas();
  canvas.width=canvas.height=96;
  const g=canvas.getContext('2d'), fill=g.createRadialGradient(48,48,0,48,48,48);
  fill.addColorStop(0,'#ffefaaff'); fill.addColorStop(.25,'#ffb83391'); fill.addColorStop(1,'#ff850000');
  g.fillStyle=fill; g.fillRect(0,0,96,96);
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  return texture;
}

export function createSandTable(renderer,posts,onSelect,mapActionAt) {
  const world=new THREE.Scene();
  const camera=new THREE.OrthographicCamera(-7,7,10,-10,.1,120);
  const positions=posts.map((_,i)=>new THREE.Vector3(i>=2 && i<=4 ? 0 : Math.sin(i*1.1)*2.4,.26,-i*5.8));
  const revealLandscape=buildSandscape(world,positions);
  const canvas=renderer.domElement, ray=new THREE.Raycaster();
  const glow=glowTexture();
  function halo() {
    const s=new THREE.Sprite(new THREE.SpriteMaterial({map:glow,transparent:true,depthWrite:false,
      toneMapped:false,blending:THREE.AdditiveBlending}));
    s.renderOrder=2; world.add(s);
    return s;
  }
  function ringAt(radius) {
    const r=new THREE.Mesh(new THREE.RingGeometry(radius-.07,radius,64),
      new THREE.MeshBasicMaterial({color:0xffdf84,transparent:true,depthWrite:false,toneMapped:false}));
    r.rotation.x=-Math.PI/2;
    world.add(r);
    return r;
  }
  const ring=ringAt(1.17), wave=ringAt(1), spark=halo();
  const shardShape=new THREE.OctahedronGeometry(.28);
  const shardMat=new THREE.MeshBasicMaterial({color:0xffc344,toneMapped:false});
  const targetShape=new THREE.CylinderGeometry(1.4,1.4,1.5,8);
  const dotShape=new THREE.CylinderGeometry(.095,.095,.045,6);
  const baseShape=new THREE.CylinderGeometry(.41,.53,.2,8);
  const baseMat=new THREE.MeshLambertMaterial({color:0x424362,toneMapped:false});
  const dots=[],targets=[];
  const challenge=posts.length;
  const stations=[...positions,island].map((pos,i)=>{
    const special=i===challenge;
    const {sprite,paint}=stationMarker(i,special);
    sprite.position.copy(pos); sprite.position.y=special ? 4.27 : 3.03;
    const target=new THREE.Mesh(targetShape,shardMat);
    target.position.copy(pos); target.position.y=.8;
    target.visible=false; target.userData.index=i;
    const base=special ? null : new THREE.Mesh(baseShape,baseMat);
    if(base) {
      base.position.copy(pos);
      base.position.y=i>=2 && i<=4 ? .255 : .09;
      world.add(base);
    }
    const shard=new THREE.Mesh(shardShape,shardMat);
    shard.position.copy(pos); shard.position.y=special?2.26:.68;
    shard.scale.y=1.68;
    const flame=halo();
    flame.position.copy(shard.position);
    world.add(target,sprite,shard);
    if(i>0 && !special) {
      const trail=new THREE.InstancedMesh(dotShape,shardMat,7);
      const matrix=new THREE.Matrix4(), point=new THREE.Vector3();
      for(let j=2;j<=8;j++) {
        point.lerpVectors(positions[i-1],pos,j/10);
        trail.setMatrixAt(j-2,matrix.makeTranslation(point.x,point.y,point.z));
      }
      trail.computeBoundingSphere();
      dots[i]=trail; world.add(trail);
    }
    return {sprite,paint,target,shard,flame,base};
  });
  let current=0,focus=0,selected=0,active=false,press=null,zoom=1,departure=null;
  let completed=0,stars=[],challengeLit=false,time=0,sequence=null,pan=0;
  const last=()=>Math.min(completed,posts.length-1);
  const focusOf=i=>i===challenge ? -island.z/5.8 : i;
  function repaint() {
    targets.length=0;
    stations.forEach(({sprite,paint,target,shard,flame,base},i)=>{
      const special=i===challenge;
      const open=special ? completed>=5 : i<=completed;
      const lit=special ? challengeLit : i<completed;
      sprite.visible=open;
      if(base) base.visible=open;
      if(dots[i]) {
        dots[i].visible=open;
        dots[i].count=7;
      }
      flame.visible=shard.visible=open && (lit || !special);
      if(!open) return;
      targets.push(sprite,target);
      paint(lit,i===selected,stars[i]||0);
    });
    ring.position.copy(selected===challenge ? island : positions[selected]);
    if(selected===challenge) ring.position.y=.22;
  }
  function finishSequence() {
    if(!sequence) return;
    const done=sequence.done;
    sequence=null;
    revealLandscape(completed,Number(challengeLit));
    wave.visible=spark.visible=false;
    ring.visible=true;
    repaint();
    done?.();
  }
  function pick(i) {
    finishSequence();
    selected=i===challenge && completed>=5 ? i : THREE.MathUtils.clamp(i,0,last());
    focus=focusOf(selected);
    repaint();
    onSelect(selected);
  }
  canvas.addEventListener('pointerdown',e=>{
    if(!active || departure || e.isPrimary===false || e.button!==0) return;
    finishSequence();
    press={id:e.pointerId,x:e.clientX,y:e.clientY,focus,action:mapActionAt(e.clientX,e.clientY)};
    try {canvas.setPointerCapture(e.pointerId);} catch {}
  });
  canvas.addEventListener('pointermove',e=>{
    if(press && !press.action && press.id===e.pointerId)
      focus=THREE.MathUtils.clamp(press.focus+(e.clientY-press.y)/80,0,last());
  });
  window.addEventListener('pointerup',e=>{
    if(!press || e.pointerId!==press.id) return;
    const start=press;
    press=null;
    if(Math.hypot(e.clientX-start.x,e.clientY-start.y)>=10) return;
    if(start.action) {
      if(mapActionAt(e.clientX,e.clientY)===start.action) start.action();
      return;
    }
    const rect=canvas.getBoundingClientRect();
    ray.setFromCamera({x:2*(e.clientX-rect.left)/rect.width-1,y:1-2*(e.clientY-rect.top)/rect.height},camera);
    const hit=ray.intersectObjects(targets,false)[0];
    if(hit) pick(hit.object.userData.index);
  });
  function cancelPress(e) {
    if(press && (e.pointerId===undefined || press.id===e.pointerId)) press=null;
  }
  window.addEventListener('pointercancel',cancelPress);
  canvas.addEventListener('lostpointercapture',cancelPress);
  window.addEventListener('blur',cancelPress);
  document.addEventListener('visibilitychange',()=>{if(document.hidden) press=null;});
  canvas.addEventListener('wheel',e=>{
    if(!active || departure) return;
    finishSequence();
    focus=THREE.MathUtils.clamp(focus+Math.sign(e.deltaY)*.6,0,last());
  });

  function animateLight(dt) {
    const pulse=.5+.5*Math.sin(time*3);
    ring.material.opacity=.74+.26*pulse;
    stations.forEach(({shard,flame},i)=>{
      if(!flame.visible) return;
      const next=i===completed && i!==challenge;
      shard.rotation.y=time*1.6;
      shard.scale.x=shard.scale.z=next ? .52 : 1;
      shard.scale.y=next ? .95 : 1.68;
      flame.scale.setScalar(next ? 1.12+.75*pulse : 1.88+.22*pulse);
      flame.material.opacity=next ? .26+.32*pulse : .8;
    });
    if(!sequence) return;
    if(sequence.waiting()) {
      stations[sequence.from].shard.scale.setScalar(0);
      stations[sequence.from].flame.scale.setScalar(0);
      return;
    }
    const {from}=sequence;
    sequence.age+=dt;
    const t=sequence.age;
    const start=stations[from],end=stations[selected];
    const travel=THREE.MathUtils.smoothstep(t,.48,1.54);
    const size=THREE.MathUtils.smoothstep(t,0,.34);
    const spread=THREE.MathUtils.smoothstep(t,0,.93);
    if(from===challenge) revealLandscape(completed,spread);
    else revealLandscape(completed,Number(challengeLit),spread,THREE.MathUtils.smoothstep(travel,.25,.98));
    start.flame.scale.setScalar(size*(2.4+3.4*Math.sin(Math.min(1,t)*Math.PI)));
    start.shard.scale.multiplyScalar(size);
    wave.visible=t<.95;
    wave.position.copy(start.shard.position); wave.position.y=.31;
    wave.scale.setScalar(.18+2.22*Math.min(1,t/.95));
    wave.material.opacity=Math.max(0,1-t/.95);
    if(from!==selected) {
      current=THREE.MathUtils.lerp(from,selected,travel);
      end.sprite.visible=end.base.visible=travel>.72;
      end.flame.visible=end.shard.visible=travel>.82;
      dots[selected].count=THREE.MathUtils.clamp(Math.floor(travel*10)-1,0,7);
      spark.visible=t>.35 && travel<1;
      spark.position.lerpVectors(start.shard.position,end.shard.position,travel);
      spark.position.y+=.45*Math.sin(Math.PI*travel);
      spark.scale.setScalar(2.26);
    }
    ring.visible=travel>.8;
    if(t>=1.65) finishSequence();
  }
  return {
    get active(){return active;},
    show(index,cleared,from=index,ratings=[],options={}) {
      finishSequence();
      active=true; completed=cleared; stars=ratings; challengeLit=Boolean(options.challengeLit);
      press=null; zoom=1; departure=null;
      wave.visible=spark.visible=false; ring.visible=true;
      const mainIgnition=options.ignite && from!==challenge;
      revealLandscape(completed,Number(challengeLit && !(options.ignite && from===challenge)),
        mainIgnition ? 0 : 1,mainIgnition ? 0 : 1);
      current=from===challenge && completed>=5 ? focusOf(from) : THREE.MathUtils.clamp(from,0,last());
      pan=from===challenge && completed>=5 ? island.x : 0;
      pick(index);
      if(options.ignite) {
        sequence={from,age:0,waiting:options.waiting||(()=>false),done:options.done};
        ring.visible=false;
        if(from!==selected) {
          const next=stations[selected];
          next.sprite.visible=next.shard.visible=next.flame.visible=next.base.visible=false;
          dots[selected].count=0;
        }
      }
    },
    hide(){finishSequence(); active=false; press=null; departure=null;},
    select:pick,
    depart(callback){if(!departure){finishSequence(); press=null; focus=focusOf(selected); departure=callback;}},
    render(dt) {
      time+=dt;
      if(!sequence) current=THREE.MathUtils.lerp(current,focus,1-Math.exp(-7*dt));
      animateLight(dt);
      const aspect=window.innerWidth/Math.max(1,window.innerHeight);
      if(departure) zoom+=dt*1.4;
      const half=Math.max(5,4.8/aspect)/zoom;
      camera.top=half; camera.bottom=-half; camera.left=-half*aspect; camera.right=half*aspect;
      camera.updateProjectionMatrix();
      const z=-current*5.8, lower=Math.floor(current);
      const islandWeight=selected===challenge ? 1-THREE.MathUtils.smoothstep(Math.abs(current-focusOf(challenge)),0,1) : 0;
      pan=THREE.MathUtils.lerp(pan,island.x*islandWeight,1-Math.exp(-7*dt));
      const x=pan+THREE.MathUtils.lerp(positions[lower].x,positions[Math.min(lower+1,posts.length-1)].x,current-lower);
      camera.position.set(x+5,16,z+13); camera.lookAt(x,0,z+1.5);
      renderer.render(world,camera);
      if(departure && zoom>=1.65) {const go=departure; active=false; press=null; departure=null; go();}
    }
  };
}
