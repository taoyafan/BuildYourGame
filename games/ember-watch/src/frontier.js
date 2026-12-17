import { buildSandscape, island } from './sandscape.js';
import { textureCanvas } from './viewport.js';
import * as THREE from '../node_modules/three/build/three.module.min.js';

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
    ctx.font=challenge?'bold 41px sans-serif':'bold 74px sans-serif';
    ctx.fillText(challenge?'星辉岛':String(index+1),96,103);
    ctx.fillStyle=accent;
    ctx.font='bold 35px sans-serif';
    ctx.fillText(challenge ? (lit?'再战':'挑战') : lit ? '★'.repeat(stars)+'☆'.repeat(3-stars) : '可守',96,148);
    const size=selected ? 2.15 : 1.81;
    sprite.scale.set(size,size*1.125,1);
    texture.needsUpdate=true;
  }
  return {sprite,paint};
}

function glowTexture(violet=false) {
  const canvas=textureCanvas();
  canvas.width=canvas.height=96;
  const g=canvas.getContext('2d'), fill=g.createRadialGradient(48,48,0,48,48,48);
  fill.addColorStop(0,violet?'#f5dcff':'#ffefaaff');
  fill.addColorStop(.25,violet?'#b680ffb0':'#ffb83391');
  fill.addColorStop(1,violet?'#793cff00':'#ff850000');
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
  const glow=glowTexture(), violet=glowTexture(true);
  function halo(map=glow) {
    const s=new THREE.Sprite(new THREE.SpriteMaterial({map,transparent:true,depthWrite:false,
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
  const ring=ringAt(1.17), wave=ringAt(1), spark=halo(violet);
  // Each light leaves a soft taper behind it. Only the gold path becomes a road.
  const trails=[glow,violet].map(map=>Array.from({length:10},()=>{
    const light=halo(map);
    light.visible=false;
    return light;
  }));
  function streak(index,start,end,travel){
    trails[index].forEach((light,i)=>{
      const k=travel-i*.013;
      light.visible=k>0 && k<1;
      if(!light.visible) return;
      light.position.lerpVectors(start,end,k);
      light.position.y+=(index?1.7:1.2)*Math.sin(Math.PI*k);
      light.scale.setScalar(i===0?2.1:1.08-i*.08);
      light.material.opacity=(1-i*.072)*Math.min(1,(1-k)*9);
    });
  }
  const shardShape=new THREE.OctahedronGeometry(.28);
  const shardMat=new THREE.MeshBasicMaterial({color:0xffc344,toneMapped:false});
  const amethyst=new THREE.MeshBasicMaterial({color:0xe0bdff,toneMapped:false});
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
    const shard=new THREE.Mesh(shardShape,special?amethyst:shardMat);
    shard.position.copy(pos); shard.position.y=special?2.26:.68;
    shard.scale.y=1.68;
    const flame=halo(special?violet:glow);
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
  const beacons=Array.from({length:3},(_,n)=>{
    const pos=island.clone().add(new THREE.Vector3(n===0?0:n===1?-1.9:-2.4,0,-n*5.1));
    const group=new THREE.Group(), tier=n+1;group.position.copy(pos);group.position.y=.54;
    const deck=new THREE.Mesh(new THREE.CylinderGeometry(.94,1.32,.76,7),baseMat);
    deck.position.y=-.37;
    const snow=new THREE.Mesh(new THREE.CylinderGeometry(.97,.95,.13,7),new THREE.MeshLambertMaterial({color:0xafa9cc}));
    snow.position.y=.062;group.add(snow);
    const road=new THREE.InstancedMesh(dotShape,amethyst,4);
    const mat=new THREE.Matrix4();
    for(let j=0;j<4;j++)road.setMatrixAt(j,mat.makeTranslation((n===2?.13:.38)*(j+1),.12,.72*(j+1)));
    if(n>0)group.add(road);
    const lens=new THREE.Mesh(shardShape,amethyst);lens.position.y=.43;lens.scale.setScalar(.56);
    const glow=halo(violet);glow.position.y=.49;glow.scale.setScalar(.82);
    const {sprite,paint}=stationMarker(n,false);sprite.position.y=1.22;sprite.scale.multiplyScalar(.62);
    const target=new THREE.Mesh(targetShape,shardMat);target.visible=false;target.scale.setScalar(.50);target.position.y=.41;
    for(const hit of [sprite,target]){hit.userData.index=challenge;hit.userData.tier=tier;}
    group.add(deck,lens,glow,target,sprite);world.add(group);
    return {group,glow,sprite,target,lens,paint,tier,pos,road};
  });
  let challengeCleared=0, viewedTier=1;
  let current=0,focus=0,selected=0,active=false,press=null,zoom=1,departure=null;
  let completed=0,stars=[],challengeLit=false,challengeTried=false,time=0,sequence=null,pan=0;
  const last=()=>Math.min(completed,posts.length-1);
  const challengePos=()=>beacons[viewedTier-1].pos;
  const focusOf=i=>i===challenge ? -challengePos().z/5.8 : i;
  let targetX=0, vx=0, vz=0;
  function center(i){
    focus=focusOf(i);
    targetX=i===challenge?challengePos().x:positions[i].x;
    vx=vz=0;
  }
  // A rounded envelope around explored land. Only the camera can overscroll.
  function bound(x,z,drag){
    const near=3.25, far=-last()*5.8-3.25;
    const minX=completed>=5?-8.2:-3.6, maxX=3.9, r=2.55;
    const cx=THREE.MathUtils.clamp(x,minX+r,maxX-r);
    const cz=THREE.MathUtils.clamp(z,far+r,near-r);
    const len=Math.hypot(x-cx,z-cz);
    if(len<=r) return [x,z];
    const d=(r+(drag ? 1.45*Math.tanh((len-r)/2.5) : 0))/len;
    return [cx+(x-cx)*d,cz+(z-cz)*d];
  }
  function repaint() {
    targets.length=0;
    stations.forEach(({sprite,paint,target,shard,flame,base},i)=>{
      const special=i===challenge;
      if(special){sprite.visible=shard.visible=flame.visible=false;return;}
      const open=special ? completed>=5 : i<=completed;
      const lit=special ? challengeLit : i<completed;
      sprite.visible=open;
      if(base) base.visible=open;
      if(dots[i]) {
        dots[i].visible=open;
        dots[i].count=7;
      }
      flame.visible=shard.visible=open;
      if(!open) return;
      targets.push(sprite,target);
      paint(lit,i===selected,stars[i]||0);
    });
    for(const b of beacons){
      b.group.visible=completed>=5;
      const lit=b.tier<=challengeCleared, open=b.tier<=challengeCleared+1;
      b.paint(lit,selected===challenge&&b.tier===viewedTier,lit?1:0);
      b.sprite.material.opacity=open?1:.48;b.road.visible=open;b.lens.visible=open;b.glow.visible=open;
      b.glow.material.opacity=lit?.80:.22;
      if(b.group.visible&&open)targets.unshift(b.sprite,b.target);
    }
    ring.position.copy(selected===challenge ? challengePos() : positions[selected]);
    ring.material.color.setHex(selected===challenge?0xdcb3ff:0xffdf84);
    if(selected===challenge) ring.position.y=.53;
  }
  function finishSequence() {
    if(!sequence) return;
    const done=sequence.done;
    sequence=null;
    revealLandscape(completed,Number(challengeLit));
    wave.visible=spark.visible=false;
    for(const lights of trails) for(const light of lights) light.visible=false;
    ring.visible=true;
    repaint();
    done?.();
  }
  function pick(i,tier=0) {
    finishSequence();
    selected=i===challenge && completed>=5 ? i : THREE.MathUtils.clamp(i,0,last());
    if(selected===challenge&&tier)viewedTier=Math.min(challengeCleared+1,Math.max(1,tier));
    center(selected);
    repaint();
    onSelect(selected,tier);
  }
  canvas.addEventListener('pointerdown',e=>{
    if(!active || departure || e.isPrimary===false || e.button!==0) return;
    finishSequence();
    vx=vz=0;
    press={id:e.pointerId,x:e.clientX,y:e.clientY,startX:pan,z:-current*5.8,
      at:performance.now(),action:mapActionAt(e.clientX,e.clientY)};
    try {canvas.setPointerCapture(e.pointerId);} catch {}
  });
  canvas.addEventListener('pointermove',e=>{
    if(!press || press.action || press.id!==e.pointerId) return;
    const dx=e.clientX-press.x, dy=e.clientY-press.y;
    if(!press.drag && Math.hypot(dx,dy)<8) return;
    const scale=(camera.right-camera.left)/window.innerWidth;
    // Project screen right/up onto the snowy ground plane.
    const [x,z]=bound(press.startX-(.917*dx+.506*dy)*scale,
        press.z+(.399*dx-1.166*dy)*scale,true);
    const at=performance.now(), dt=Math.max(.008,(at-press.at)/1000);
    if(press.drag){
      vx=THREE.MathUtils.clamp(.55*vx+.45*(x-targetX)/dt,-16,16);
      vz=THREE.MathUtils.clamp(.55*vz+.45*(z+focus*5.8)/dt,-24,24);
    }
    press.at=at; press.drag=true; targetX=x; focus=-z/5.8;
  });
  window.addEventListener('pointerup',e=>{
    if(!press || e.pointerId!==press.id) return;
    const start=press;
    press=null;
    if(performance.now()-start.at>80) vx=vz=0;
    if(start.drag||Math.hypot(e.clientX-start.x,e.clientY-start.y)>=10) return;
    if(start.action) {
      if(mapActionAt(e.clientX,e.clientY)===start.action) start.action();
      return;
    }
    const rect=canvas.getBoundingClientRect();
    ray.setFromCamera({x:2*(e.clientX-rect.left)/rect.width-1,y:1-2*(e.clientY-rect.top)/rect.height},camera);
    const hit=ray.intersectObjects(targets,false)[0];
    if(hit) pick(hit.object.userData.index,hit.object.userData.tier);
  });
  function cancelPress(e) {
    if(press && (e.pointerId===undefined || press.id===e.pointerId)) {press=null;vx=vz=0;}
  }
  window.addEventListener('pointercancel',cancelPress);
  canvas.addEventListener('lostpointercapture',cancelPress);
  window.addEventListener('blur',cancelPress);
  document.addEventListener('visibilitychange',()=>{if(document.hidden) press=null;});
  canvas.addEventListener('wheel',e=>{
    if(!active || departure) return;
    finishSequence();
    focus=-bound(targetX,-focus*5.8-Math.sign(e.deltaY)*3.45,false)[1]/5.8;
  });

  function animateLight(dt) {
    const pulse=.5+.5*Math.sin(time*3);
    ring.material.opacity=.74+.26*pulse;
    stations.forEach(({shard,flame},i)=>{
      if(!flame.visible) return;
      if(i===challenge && challengeTried){
        shard.rotation.y=.4;
        shard.scale.setScalar(challengeLit?1:.57);
        shard.scale.y=challengeLit?1.68:1;
        flame.scale.setScalar(challengeLit?2:1.18);
        flame.material.opacity=challengeLit ? .78 : .28;
        return;
      }
      const next=i===challenge || i===completed;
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
    const {from,fork}=sequence;
    sequence.age+=dt;
    const t=sequence.age;
    const start=stations[from],end=stations[selected];
    const travel=THREE.MathUtils.smoothstep(t,.48,fork?1.83:1.54);
    const size=THREE.MathUtils.smoothstep(t,0,.34);
    const spread=THREE.MathUtils.smoothstep(t,0,.93);
    if(from===challenge) revealLandscape(completed,spread);
    else revealLandscape(completed,Number(challengeLit),spread,THREE.MathUtils.smoothstep(travel,.25,.98));
    start.flame.scale.setScalar(size*(2.4+3.4*Math.sin(Math.min(1,t)*Math.PI)));
    start.shard.scale.multiplyScalar(size);
    wave.visible=t<.95;
    wave.position.copy(start.shard.position); wave.position.y=from===challenge?.54:.31;
    wave.material.color.setHex(from===challenge?0xe2baff:0xffdf84);
    wave.scale.setScalar(.18+2.22*Math.min(1,t/.95));
    wave.material.opacity=Math.max(0,1-t/.95);
    if(from!==selected) {
      current=THREE.MathUtils.lerp(from,focus,travel);
      pan=THREE.MathUtils.lerp(positions[from].x,targetX,travel);
      end.sprite.visible=end.base.visible=travel>.72;
      end.flame.visible=end.shard.visible=travel>.82;
      dots[selected].count=THREE.MathUtils.clamp(Math.floor(travel*10)-1,0,7);
      streak(0,start.shard.position,end.shard.position,travel);
      if(fork){
        const branch=stations[challenge];
        streak(1,start.shard.position,branch.shard.position,travel);
        branch.sprite.visible=travel>.78;
        branch.flame.visible=branch.shard.visible=travel>.85;
        if(branch.flame.visible) branch.flame.scale.setScalar(1.5+2.4*Math.sin(Math.PI*THREE.MathUtils.smoothstep(t,1.5,2.45)));
      }
    } else if(from===challenge){
      spark.visible=t<1.38;
      spark.position.copy(start.shard.position);
      spark.position.y+=1.6*spread;
      spark.scale.set(.64,4.8*spread,1);
      spark.material.opacity=1-THREE.MathUtils.smoothstep(t,.78,1.38);
    }
    ring.visible=travel>.8;
    if(t>=(fork?2.45:1.65)) finishSequence();
  }
  return {
    get active(){return active;},
    show(index,cleared,from=index,ratings=[],options={}) {
      finishSequence();
      active=true; completed=cleared; stars=ratings; challengeLit=Boolean(options.challengeLit);
      challengeTried=challengeLit || Boolean(options.challengeTried);
      challengeCleared=options.challengeCleared||0;
      viewedTier=Math.min(3,challengeCleared+1,Math.max(1,options.challengeTier||1));
      press=null; zoom=1; departure=null;
      wave.visible=spark.visible=false; ring.visible=true;
      const mainIgnition=options.ignite && from!==challenge;
      revealLandscape(completed,Number(challengeLit && !(options.ignite && from===challenge)),
        mainIgnition ? 0 : 1,mainIgnition ? 0 : 1);
      current=from===challenge && completed>=5 ? focusOf(from) : THREE.MathUtils.clamp(from,0,last());
      pan=from===challenge && completed>=5 ? island.x : positions[current].x;
      pick(index);
      if(options.ignite) {
        const fork=from===4 && selected===5 && completed===5;
        if(fork){
          const branch=stations[challenge];
          branch.sprite.visible=branch.flame.visible=branch.shard.visible=false;
          // Keep both destinations in view above the bottom panel, with the main post selected.
          targetX=(island.x+positions[selected].x)/2;
          focus=(focusOf(challenge)+selected)/2+.39;
        }
        sequence={from,fork,age:0,waiting:options.waiting||(()=>false),done:options.done};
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
    depart(callback){if(!departure){finishSequence(); press=null; center(selected); departure=callback;}},
    render(dt) {
      time+=dt;
      if(!sequence){
        if(!press?.drag){
          const [x,z]=bound(targetX+vx*dt,-focus*5.8+vz*dt,false);
          targetX=x; focus=-z/5.8;
          const decay=Math.exp(-8*dt);
          vx*=decay; vz*=decay;
        }
        const k=1-Math.exp(-(press?.drag?25:9)*dt);
        current=THREE.MathUtils.lerp(current,focus,k);
        pan=THREE.MathUtils.lerp(pan,targetX,k);
      }
      animateLight(dt);
      const aspect=window.innerWidth/Math.max(1,window.innerHeight);
      if(departure) zoom+=dt*1.4;
      const half=Math.max(5,4.8/aspect)/zoom;
      camera.top=half; camera.bottom=-half; camera.left=-half*aspect; camera.right=half*aspect;
      camera.updateProjectionMatrix();
      const z=-current*5.8;
      const x=pan;
      camera.position.set(x+5,16,z+13); camera.lookAt(x,0,z+1.5);
      renderer.render(world,camera);
      if(departure && zoom>=1.65) {const go=departure; active=false; press=null; departure=null; go();}
    }
  };
}
