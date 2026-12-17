import * as T from 'three';
import { CLOUD_GATE, REALMS, clamp, ease, realmAt } from './course.js';
import { placeArt, skyProbe } from './art-kit.js';
import { makeFoothill } from './world-terrain.js';

const shellVertex=`
  varying vec3 world;
  void main(){
    world=(modelMatrix*vec4(position,1.0)).xyz;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
  }`;
const horizonShader=`
  varying vec3 world;
  uniform sampler2D matte,sunset;
  uniform float realm;
  uniform vec3 atmosphere, zenith;
  float hash(vec2 v){return fract(sin(dot(v,vec2(127.1,311.7)))*43758.5453);}
  void main(){
    vec3 ray=normalize(world-cameraPosition);
    float yaw=atan(ray.x,-ray.z);
    float elev=asin(clamp(ray.y,-1.0,1.0));
    vec2 uv=clamp(vec2(.59+yaw*.52,.49+elev*.80),vec2(.003),vec2(.997));
    vec3 morning=texture2D(matte,uv).rgb;
    vec3 amber=texture2D(sunset,uv).rgb;
    float sunglow=exp(-length(vec2(yaw-.08,elev-.15))*2.45);
    float horizon=1.0-smoothstep(-.08,.49,elev);
    float night=smoothstep(1.41,2.00,realm)*(1.0-smoothstep(2.21,2.86,realm));
    float gold=smoothstep(2.26,3.0,realm)*(1.0-smoothstep(3.35,4.0,realm));
    float summit=smoothstep(3.26,4.0,realm);
    vec3 col=mix(morning,amber,smoothstep(.06,.85,realm));
    vec3 starscape=mix(zenith,atmosphere,clamp(horizon*.86,0.0,1.0));
    vec2 cells=vec2(yaw,elev)*146.0;
    float h=hash(floor(cells));
    float star=(1.0-smoothstep(.016,.105+.09*h,length(fract(cells)-vec2(.5,h*.45+.21))))*step(.962,h)*smoothstep(-.04,.29,elev);
    starscape*=mix(vec3(.44,.52,.91),vec3(.85,.83,1.0),horizon);
    starscape+=vec3(.79,.87,1.0)*star*.73;
    col=mix(col,starscape,night*.96);
    col=mix(col,amber*vec3(1.23,1.09,.84)+vec3(.21,.121,.047)*sunglow,gold*.85);
    vec3 silver=mix(morning*vec3(.88,.91,1.08),mix(zenith,atmosphere,horizon),.65);
    silver+=vec3(.45,.48,.62)*pow(sunglow,3.0)*.29;
    col=mix(col,silver,summit);
    gl_FragColor=vec4(col,1.0);
    #include <colorspace_fragment>
  }`;
function seeded(seed) {
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}

export function stairMeshes(scene, steps, kit) {
  const prototype=kit.get('JadeStair');
  const marks=[],dummy=new T.Object3D(),local=new T.Matrix4(),pages=[];
  const jade=[0xc1cdc0,0xefe3c5,0xbecedc,0xe6d2aa,0xe1e0ef];
  const farGeo=new T.BoxGeometry(.951,.207,.943);
  const farStone=new T.MeshLambertMaterial({color:0xb5c9bb});
  prototype.updateMatrixWorld(true);
  const base=prototype.matrixWorld.clone().invert();
  for(let start=0;start<steps.length;start+=5){
    const row=steps.slice(start,start+5);
    const page={s:row[0].s,end:row[row.length-1].s,near:[],far:null};
    const far=new T.InstancedMesh(farGeo,farStone,row.length);
    row.forEach((step,i)=>{
      dummy.position.set(step.x,step.y-.127,-step.s);
      dummy.scale.set(step.width,1,step.depth);dummy.updateMatrix();
      far.setMatrixAt(i,dummy.matrix);
    });
    scene.add(far);page.far=far;pages.push(page);
  }
  prototype.traverse((child)=>{
    if(!child.isMesh)return;
    const g=child.geometry.clone();
    local.multiplyMatrices(base,child.matrixWorld);
    g.applyMatrix4(local);
    for(let start=0;start<steps.length;start+=5){
      const row=steps.slice(start,start+5);
      const lot=new T.InstancedMesh(g,child.material,row.length);
      lot.receiveShadow=true;
      row.forEach((step,i)=>{
        dummy.position.set(step.x,step.y,-step.s);
        dummy.scale.set(step.width,1,step.depth);
        dummy.updateMatrix();
        lot.setMatrixAt(i,dummy.matrix);
        if(child.material.name==='PaleJade'){
          lot.setColorAt(i,new T.Color(step.gate ? 0xfce6b8 : jade[Math.floor(realmAt(step.i).start/8)]).multiplyScalar(step.i<5?.86:1));
        }
      });
      scene.add(lot);pages[Math.floor(start/5)].near.push(lot);
    }
  });
  for(const p of steps){
    const mark=new T.Mesh(new T.RingGeometry(.205,.217,40),
      new T.MeshBasicMaterial({color:p.gate?0xc28245:0x728076,side:T.DoubleSide}));
    mark.position.set(p.x,p.y+.008,-p.s);mark.rotation.x=-Math.PI/2;
    scene.add(mark);marks.push(mark);
  }
  return {marks, update(s, low){
    for(const page of pages){
      const near=page.s-s<(low?21:28) && s-page.end<11;
      page.far.visible=!near && s-page.end<12;
      for(const batch of page.near)batch.visible=near;
    }
    for(const p of steps)marks[p.i].visible=(p.s-s<20&&p.s-s>-9);
  }};
}

function wisps(scene,photo){
  const canvas=document.createElement('canvas');
  canvas.width=256;canvas.height=128;
  const ctx=canvas.getContext('2d');
  const random=seeded(1613);
  for(let j=0;j<19;j++){
    const x=32+j*(184/18)+(random()-.5)*12;
    const y=60-13*Math.sin(j*.27)+(random()-.5)*24;
    const r=16+random()*16;
    const g=ctx.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,'rgba(255,255,255,.58)');
    g.addColorStop(.47,'rgba(255,255,255,.24)');
    g.addColorStop(.74,'rgba(255,255,255,.08)');
    g.addColorStop(1,'rgba(255,255,255,0)');
    ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);
  }
  // Color the moving plume from the cloud photograph, preserving the soft procedural edge.
  ctx.globalCompositeOperation='source-in';
  ctx.drawImage(photo,646,424,683,237,0,0,256,128);
  ctx.globalCompositeOperation='source-over';
  const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;
  const specs=[
    [-5.4,2.33,-14.6,15.7,4.11], [6.8,3.86,-17.8,17.2,5.4],
    [-5.28,6.93,-22.13,19,5.77], [5.53,7.11,-23.78,19.1,5.42],
    [-8.32,5.45,-28.2,21,5.2], [10.2,7.57,-28.5,17,4.7],
    [-13.5,11.2,-47,25,6.9], [13.8,15,-61,19,5.4],
    [-18.1,19.9,-77,26,7.4], [15.4,26.5,-94,23,7.3],
    [-13.7,33.0,-111,25,7.6], [17.7,31.5,-125,30,8.65],
    [-16.4,42.0,-140,27,6.3], [17.29,54,-155,29,7.7],
  ];
  return specs.map(([x,y,z,w,h],i)=>{
    const sprite=new T.Sprite(new T.SpriteMaterial({map:tex,transparent:true,depthWrite:false,opacity:.46,fog:true,toneMapped:false}));
    sprite.position.set(x,y,z);sprite.scale.set(w,h,1);scene.add(sprite);
    return {sprite,x,y,phase:i*.82};
  });
}

const COLORS=[
  [0xd4e1e4,0x6e91a5,0xf8e9cc,0xbcdce6,0x7c7f67,0xe9efeb],
  [0xe2bd9a,0x927b88,0xffd294,0xead0bc,0x767567,0xffdfbb],
  [0x7a84bb,0x202b58,0xc5d9ff,0xb3bfec,0x596084,0x9baccf],
  [0xedca9b,0x86634f,0xffd58d,0xf3d4ae,0x8c6d59,0xffd9a6],
  [0xe9e3e9,0x879ebd,0xf8edfc,0xe9eafa,0x9a98a5,0xf6f2ff],
].map((sub)=>sub.map((c)=>new T.Color(c)));

function flameMap(){
  const c=document.createElement('canvas');c.width=c.height=64;
  const ctx=c.getContext('2d'),g=ctx.createRadialGradient(32,32,1,32,32,31);
  g.addColorStop(0,'rgba(255,242,208,.98)');g.addColorStop(.15,'rgba(255,210,133,.55)');
  g.addColorStop(.4,'rgba(255,161,65,.14)');g.addColorStop(1,'rgba(255,160,40,0)');
  ctx.fillStyle=g;ctx.fillRect(0,0,64,64);
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t;
}
function touchGlow(scene,map,x,y,z,scale=.61,tint=0xffd295){
  const b=new T.Sprite(new T.SpriteMaterial({map,color:tint,transparent:true,depthWrite:false,opacity:.75,blending:T.AdditiveBlending,toneMapped:false}));
  b.position.set(x,y,z);b.scale.set(scale,scale,1);scene.add(b);return b;
}

function moonPortal(g,p){
  const jade=new T.MeshStandardMaterial({color:0x7999a8,metalness:.28,roughness:.35});
  const light=new T.MeshStandardMaterial({color:0xb1c9d6,emissive:0x83abcf,emissiveIntensity:.38,roughness:.5});
  const origin=new T.Vector3(p.x,p.y+1.72,-p.s-.38);
  const ring=new T.Mesh(new T.TorusGeometry(1.65,.105,12,76,Math.PI*2),jade);
  ring.position.copy(origin);g.add(ring);
  for(const sign of [-1,1]){
    const edge=new T.Mesh(new T.TorusGeometry(1.65+sign*.073,.025,8,64),light);
    edge.position.copy(origin);edge.position.z+=.094;g.add(edge);
    const base=new T.Mesh(new T.CylinderGeometry(.238,.32,.41,18,2),jade);
    base.position.set(p.x+sign*.86,p.y+.205,-p.s-.38);g.add(base);
  }
  const tiers=[.44,.56,.71];
  for(let i=0;i<tiers.length;i++){
    const arc=new T.Mesh(new T.TorusGeometry(tiers[i],.023,7,39,Math.PI*.9),light);
    arc.position.copy(origin);arc.position.y+=.84;arc.rotation.z=.12+i*.19;g.add(arc);
  }
}

function starPond(g,steps){
  const bob=steps[16],end=steps[24],sceneCenter=(bob.s+end.s)*.5;
  const pond=new T.Mesh(new T.PlaneGeometry(72,44),new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{clock:{value:0}},
    vertexShader:`varying vec2 p;void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
    fragmentShader:`varying vec2 p;uniform float clock;
      float f(vec2 x){return fract(sin(dot(x,vec2(51.72,145.25)))*43756.3);}
      void main(){
        vec2 q=p-.5;float limit=(1.0-smoothstep(.21,.50,length(q*vec2(.89,1.0))));
        float waves=sin(p.y*241.0+sin(p.x*110.0+clock*.31)*3.48+clock*1.2);
        float breakup=sin(p.x*61.0+p.y*38.0+clock*.30)*.5+.5;
        float crest=pow(max(0.0,waves),7.0)*smoothstep(.29,.91,breakup);
        float lines=crest*(.30+.35*sin(p.x*18.0+sin(p.y*40.0)*3.61));
        vec2 c=p*vec2(128.0,84.0);
        float tw=f(floor(c));float gleam=step(.979,tw)*(1.0-smoothstep(.07,.38,length(fract(c)-.5)))*(.56+.44*sin(clock*1.72+tw*82.0));
        vec3 col=mix(vec3(.075,.116,.248),vec3(.31,.43,.68),(.37+.42*lines+.48*gleam));
        gl_FragColor=vec4(col,limit*(.66+.21*lines));
        #include <colorspace_fragment>
      }`,
  }));
  pond.rotation.x=-Math.PI*.5;pond.position.set(0,bob.y-1.14,-sceneCenter);g.add(pond);
  const rand=seeded(792551),points=[];
  for(let i=0;i<185;i++)points.push((rand()-.5)*48,bob.y+.5+rand()*21,-bob.s-3-rand()*34);
  const geom=new T.BufferGeometry();
  geom.setAttribute('position',new T.Float32BufferAttribute(points,3));
  const stars=new T.Points(geom,new T.PointsMaterial({color:0xb3c9fd,size:.042,transparent:true,opacity:.69,depthWrite:false,blending:T.AdditiveBlending}));
  g.add(stars);
  return (time)=>{
    pond.material.uniforms.clock.value=time;
    stars.material.opacity=.62+.128*Math.sin(time*1.13);
  };
}

function largeGate(scene,asset,at,heat,flames,flanking,mask) {
  const p=at,sz=heat;
  const portal=placeArt(scene,asset,p.x,p.y,-p.s-.39,sz,sz,sz,0,flanking);
  portal.name='HeavenlyGate'+p.i;
  const lanterns=[];
  for(const sign of [-1,1])lanterns.push(touchGlow(scene,flames,p.x+sign*.935*sz,p.y+1.85*sz,-p.s-.285,.67*sz));
  const independent=new Map();
  portal.traverse((part)=>{
    if(!part.isMesh)return;
    if(!independent.has(part.material)){
      const source=part.material,m=source.clone();
      m.onBeforeCompile=source.onBeforeCompile;
      m.customProgramCacheKey=source.customProgramCacheKey;
      independent.set(source,m);
    }
    part.material=independent.get(part.material);
  });
  mask.push({node:portal,s:p.s,materials:[...independent.values()],lanterns,last:1});
  return portal;
}

function goldPalace(g,kit,steps,flames,mask){
  const p=steps[24],next=steps[28],gate=kit.get('MountainGate');
  largeGate(g,gate,p,1.095,flames,true,mask);
  const sandstone=new T.MeshStandardMaterial({color:0xbda98a,metalness:.16,roughness:.64});
  for(const side of [-1,1]){
    const portal=placeArt(g,gate,p.x+side*3.73,p.y-.59,-p.s-3.6,1.14,1.19,1.02,side*.14,false);
    placeArt(g,kit.get('JadeStair'),p.x+side*3.73,p.y-.57,-p.s-3.6,3.63,2.36,2.81,side*.14,false);
    portal.traverse((o)=>{if(o.isMesh && (o.material.name==='RoofGlaze'||o.material.name==='PaleJade')){
      o.material=new T.MeshStandardMaterial({color:o.material.name==='RoofGlaze'?0x9a6a48:0xc6ae84,roughness:.51,metalness:.21});
    }});
    placeArt(g,kit.get('JadeStair'),side*4.15,next.y-5.39,-next.s,3.0,2.16,2.96,side*.13,false);
    for(let i=0;i<3;i++){
      const x=side*(3.42+i*.64),y=next.y-3.45+i*.47,z=-next.s+(i-1)*.71;
      const pylon=new T.Mesh(new T.CylinderGeometry(.23,.38,4+i*.35,14),sandstone);
      pylon.position.set(x,y,z);g.add(pylon);
      touchGlow(g,flames,x,y+2.07+i*.175,z,.83);
    }
  }
}

function summit(g,steps,kit){
  const base=steps[32],last=steps[steps.length-1];
  const marble=new T.MeshStandardMaterial({color:0xd9ddeb,roughness:.37,metalness:.08});
  const crescent=new T.Mesh(new T.TorusGeometry(3.17,.079,12,112,Math.PI*1.68),new T.MeshStandardMaterial({
    color:0xf4e8e3,emissive:0xb7c6ff,emissiveIntensity:.47,roughness:.32,metalness:.16,
  }));
  crescent.position.set(0,last.y+2.9,-last.s-3.8);
  crescent.rotation.z=.07;g.add(crescent);
  const moon=new T.Mesh(new T.SphereGeometry(.89,28,18),new T.MeshBasicMaterial({color:0xfff4e3,toneMapped:false}));
  moon.position.set(.55,last.y+4.0,-last.s-8.1);g.add(moon);
  const deck=new T.Mesh(new T.CylinderGeometry(2.12,1.76,.28,60,2),marble);
  deck.position.set(last.x,last.y-.172,-last.s);g.add(deck);
  const ring=new T.Mesh(new T.RingGeometry(1.61,1.653,64),new T.MeshBasicMaterial({color:0xad884f,side:T.DoubleSide}));
  ring.rotation.x=-Math.PI*.5;ring.position.set(last.x,last.y-.029,-last.s);g.add(ring);
  const arch=kit.get('MountainGate');
  for(const sign of [-1,1]){
    placeArt(g,arch,base.x+sign*3.66,base.y-1.29,-base.s-6.5,.89,.89,.89,sign*.31,false);
    placeArt(g,kit.get('JadeStair'),base.x+sign*3.66,base.y-1.27,-base.s-6.5,3.25,1.60,1.97,sign*.31,false);
    const plinth=new T.Mesh(new T.CylinderGeometry(.17,.26,1.64,13),marble);
    plinth.position.set(last.x+sign*1.8,last.y+.48,-last.s-.15);g.add(plinth);
  }
}

export function makeScenery(scene, steps, kit) {
  scene.environment=skyProbe();
  scene.environmentIntensity=.69;
  const sky=new T.Mesh(new T.SphereGeometry(220,32,19),new T.ShaderMaterial({
    uniforms:{matte:{value:kit.panorama},sunset:{value:kit.sunset},realm:{value:0},atmosphere:{value:COLORS[0][0].clone()},zenith:{value:COLORS[0][1].clone()}},
    vertexShader:shellVertex,fragmentShader:horizonShader,side:T.BackSide,depthWrite:false,fog:false,
  }));
  sky.frustumCulled=false;sky.renderOrder=-12;scene.add(sky);
  const fog=new T.FogExp2(COLORS[0][0],.0101);scene.fog=fog;
  const mist=wisps(scene,kit.panorama.image),foot=makeFoothill(scene,steps,kit);
  const sanctuary=REALMS.map(()=>new T.Group());
  sanctuary.forEach((o,i)=>{o.name='Realm'+i;scene.add(o);});
  const gate=kit.get('MountainGate'),pine=kit.get('WindPine'),cliff=kit.get('RidgeCleft'),lamp=flameMap();
  const initial=steps[CLOUD_GATE],occluders=[];
  largeGate(sanctuary[0],gate,initial,1.04,lamp,true,occluders);
  placeArt(sanctuary[0],cliff,-7.75,5.63,-23.95,3.23,4.90,4.01,.68,false);
  placeArt(sanctuary[0],pine,-7.45,6.73,-24.39,1.92,1.92,1.92,.82,false);
  for(const [n,a,b,c] of [[0,-12,3.7,38],[1,-14.8,9,46],[1,18.5,8.8,53]]){
    placeArt(sanctuary[n],cliff,a,b,-c,4.62,8.8,6.32,n+.72,false);
  }
  moonPortal(sanctuary[2],steps[16]);
  const animatePond=starPond(sanctuary[2],steps);
  goldPalace(sanctuary[3],kit,steps,lamp,occluders);
  summit(sanctuary[4],steps,kit);
  const hemi=new T.HemisphereLight(0xc9e6f0,0x6e6860,1.16);
  scene.add(hemi);
  const sun=new T.DirectionalLight(0xffeedc,2.68);sun.position.set(9,15,-9);sun.castShadow=true;
  sun.shadow.mapSize.set(512,512);
  sun.shadow.camera.left=-4.6;sun.shadow.camera.right=4.6;
  sun.shadow.camera.top=4.9;sun.shadow.camera.bottom=-4.9;
  sun.shadow.camera.near=8;sun.shadow.camera.far=32;sun.shadow.normalBias=.023;sun.shadow.bias=-.00029;
  scene.add(sun,sun.target);
  const edge=new T.DirectionalLight(0xc0d6de,.66);
  edge.position.set(3.2,6.0,4.1);scene.add(edge);
  const offset=new T.Vector3(),target=new T.Vector3();

  return {
    update(time,camera,low,point){
      const s=point.s;
      let phase=0;
      for(const realm of REALMS.slice(1)){
        const origin=steps[realm.start].s;
        phase+=ease(clamp((s-origin+1.46)/6.94,0,1));
      }
      const aa=Math.floor(phase),bb=Math.min(4,aa+1),frac=phase-aa;
      const blend=(col,j)=>col.copy(COLORS[aa][j]).lerp(COLORS[bb][j],frac);
      sky.position.copy(camera.position);
      sky.material.uniforms.realm.value=phase;
      blend(sky.material.uniforms.atmosphere.value,0);blend(sky.material.uniforms.zenith.value,1);
      blend(fog.color,0);
      fog.density=.0106+.0042*Math.sin(Math.PI*clamp((s-initial.s+4.2)/11,0,1));
      foot.visible=s<initial.s+11;
      const sAt=(i)=>i<REALMS.length?steps[REALMS[i].start].s:steps[steps.length-1].s;
      sanctuary.forEach((o,i)=>{o.visible=(sAt(i)-s<(i<2?33:i===2?15:14)&&s-sAt(i+1)<25);});
      // Keep the roof while approaching/passing the gate. Translucent return only
      // matters while the camera still trails on the other side of its arch.
      for(const blocker of occluders){
        const d=s-blocker.s;
        const alpha=d<=.84 || d>=8.0 ? 1 : 1-ease(clamp((d-.84)/1.20,0,1));
        blocker.node.visible=alpha>.008;
        for(const light of blocker.lanterns)light.material.opacity=alpha*.75;
        if(alpha===blocker.last)continue;
        blocker.last=alpha;
        for(const mat of blocker.materials){
          const transparent=alpha<.995;
          if(mat.transparent!==transparent){mat.transparent=transparent;mat.needsUpdate=true;}
          mat.depthWrite=!transparent;mat.opacity=alpha;
        }
      }
      if(sanctuary[2].visible)animatePond(time);

      let k=0;
      for(const {sprite,x,y,phase:wind} of mist){
        const distance=-sprite.position.z-s;
        sprite.visible=distance>-13&&distance<49&&(!low||(k%3!==2));
        sprite.position.x=x+.67*Math.sin(time*.38+wind);
        sprite.position.y=y+.14*Math.sin(time*.42+wind);
        sprite.material.opacity=(k===2||k===3?.71:.48)+.08*Math.sin(time*.59+wind);
        blend(sprite.material.color,5);k++;
      }
      sun.castShadow=!low;
      const night=clamp(1-Math.abs(phase-2)*1.12,0,1);
      hemi.intensity=(low?1.65:1.19)-night*.18;
      sun.intensity=2.67-night*.94;
      edge.intensity=.63-night*.23;
      blend(sun.color,2);blend(hemi.color,3);blend(hemi.groundColor,4);
      target.set(point.x,point.y,-point.s);offset.set(8.7,15,-9.2).add(target);
      sun.target.position.copy(target);sun.position.copy(offset);
      const cloud=Math.pow(Math.max(0,1.0-Math.abs(s-(initial.s-1.3))/4.91),1.37);
      return low ? cloud*.17 : cloud*.25;
    },
  };
}
