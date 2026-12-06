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
    const feature=landmark(id);
    feature.scale.setScalar(id<=2?2:2.5);
    feature.position.set(0,id>=3&&id<=5?-0.76:0,id===4?-6:id===5?3:-17);
    if(id===1 || id===2) feature.position.x=-6;
    root.add(feature);
    if(id===3 || id===4) {
      // Bridge deck stays above water; the snow ground is the bank.
      part(root,'box',0x42667a,0,0.012,feature.position.z,42,0.03,13);
      feature.position.y=-0.18;
    }
    if(id===2) {
      part(root,'cone',0xffa548,-9,1.1,-16,1.1,2.2,1.1);
      for(let i=0;i<7;i++) pine(root,7+i%2,-6-i*3,3+i%3);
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
    if(id<10) {
      const next=landmark(id+1);
      next.position.set(-3,0,-40);
      next.scale.setScalar(2);
      root.add(next);
    }
  };
}

export function createSandTable(renderer,posts,onSelect) {
  const world=new THREE.Scene();
  world.background=new THREE.Color(0x172534);
  world.fog=new THREE.FogExp2(0x172534,0.023);
  world.add(new THREE.HemisphereLight(0xe7f6ff,0x50513c,2.1));
  const sun=new THREE.DirectionalLight(0xffd6aa,2.3);
  sun.position.set(-9,15,7); world.add(sun);
  const camera=new THREE.OrthographicCamera(-7,7,10,-10,0.1,120);
  const positions=[], lights=[], targets=[];
  for(let i=0;i<posts.length;i++) {
    const z=-i*5.8, x=Math.sin(i*1.1)*2.4;
    const pos=new THREE.Vector3(x,0,z);
    positions.push(pos);
    part(world,'rock',i<5?0x91a9a9:0x657282,x,-1.3,z,13,3.3,9);
    const g=landmark(i+1);
    g.position.copy(pos); g.scale.setScalar(0.66); world.add(g);
    if(i<5) for(let j=0;j<4;j++) pine(world,x+(j%2?4.2:-4),z+j-2,1.6+j*0.24);
    const beacon=part(world,'cone',0xffb450,x,1.4,z,0.48,1.6,0.48);
    lights.push(beacon);
    const target=part(world,'log',stone,x,0,z,3.8,3.4,3.8);
    target.visible=false; target.userData.index=i; targets.push(target);
    if(i>0) {
      const prev=positions[i-1], length=pos.distanceTo(prev);
      const trail=part(world,'box',0xb1976d,(x+prev.x)/2,0.16,(z+prev.z)/2,0.48,0.13,length);
      trail.rotation.y=Math.atan2(x-prev.x,z-prev.z);
    }
  }
  const ring=new THREE.Mesh(new THREE.RingGeometry(1.27,1.39,40),new THREE.MeshBasicMaterial({color:0xffdc92,side:THREE.DoubleSide}));
  ring.rotation.x=-Math.PI/2; world.add(ring);
  const ray=new THREE.Raycaster();
  let current=0, focus=0, selected=0, active=false, press=null, zoom=1, departure=null;
  const canvas=renderer.domElement;
  function pick(i) {
    selected=i; focus=i; ring.position.copy(positions[i]); ring.position.y=0.37; onSelect(i);
  }
  canvas.addEventListener('pointerdown',e=>{
    if(!active || departure) return;
    press={id:e.pointerId,x:e.clientX,y:e.clientY,focus};
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove',e=>{
    if(press && press.id===e.pointerId) focus=THREE.MathUtils.clamp(press.focus+(e.clientY-press.y)/80,0,posts.length-1);
  });
  canvas.addEventListener('pointerup',e=>{
    if(!press || e.pointerId!==press.id) return;
    if(Math.hypot(e.clientX-press.x,e.clientY-press.y)<10) {
      const rect=canvas.getBoundingClientRect();
      ray.setFromCamera({x:2*(e.clientX-rect.left)/rect.width-1,y:1-2*(e.clientY-rect.top)/rect.height},camera);
      const hit=ray.intersectObjects(targets,false)[0];
      if(hit) pick(hit.object.userData.index);
    }
    press=null;
  });
  canvas.addEventListener('pointercancel',()=>{press=null;});
  canvas.addEventListener('wheel',e=>{
    if(active && !departure) focus=THREE.MathUtils.clamp(focus+Math.sign(e.deltaY)*0.6,0,posts.length-1);
  });
  return {
    get active(){return active;},
    show(index,cleared,from=index) {
      active=true; zoom=1; departure=null; current=from;
      lights.forEach((b,i)=>{b.visible=i<cleared;});
      pick(index);
    },
    select:pick,
    depart(callback){ if(!departure) { focus=selected; departure=callback; } },
    render(dt) {
      current=THREE.MathUtils.lerp(current,focus,1-Math.exp(-7*dt));
      const aspect=canvas.clientWidth/Math.max(1,canvas.clientHeight);
      if(departure) zoom+=dt*1.4;
      const half=Math.max(5,4.8/aspect)/zoom;
      camera.top=half; camera.bottom=-half; camera.left=-half*aspect; camera.right=half*aspect;
      camera.updateProjectionMatrix();
      const z=-current*5.8, x=Math.sin(current*1.1)*2.4;
      camera.position.set(x+5,16,z+13); camera.lookAt(x,0,z+1.5);
      renderer.render(world,camera);
      if(departure && zoom>=1.65) { const go=departure; active=false; press=null; departure=null; go(); }
    }
  };
}
