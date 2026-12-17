import * as T from 'three';
import { CLOUD_GATE, clamp } from './course.js';
import { placeArt, skyProbe } from './art-kit.js';

const shellVertex=`
  varying vec3 world;
  void main(){
    world=(modelMatrix*vec4(position,1.0)).xyz;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
  }`;
const horizonShader=`
  varying vec3 world;
  uniform sampler2D matte;
  uniform float warmth;
  void main(){
    vec3 ray=normalize(world-cameraPosition);
    float yaw=atan(ray.x,-ray.z);
    float elevation=asin(ray.y);
    vec2 uv=vec2(.58+yaw*.49,.50+elevation*.79);
    vec3 dawn=texture2D(matte,clamp(uv,vec2(.003),vec2(.997))).rgb;
    vec3 rose=vec3(1.10,.77,.64);
    vec3 light=vec3(1.0,.71,.43);
    float sun=exp(-length(vec2(yaw-.07,elevation-.10))*2.4);
    vec3 col=mix(dawn,dawn*rose+light*(sun*.15+max(0.,.22-elevation)*.055),warmth*.90);
    gl_FragColor=vec4(col,1.0);
    #include <colorspace_fragment>
  }`;

function seeded(seed) {
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}
const rng=seeded(17072);

export function stairMeshes(scene, steps, kit) {
  const prototype=kit.get('JadeStair');
  const marks=[],dummy=new T.Object3D(),local=new T.Matrix4(),pages=[];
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
          lot.setColorAt(i,new T.Color(step.gate?0xfce4ad:step.i%3===0?0xe0ebe0:0xf0eee2));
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
    [-6.4,-1.64,-5.8,14,5.8], [5.2,.45,-13,12.8,4.9],
    [-7.7,2.02,-15,17,5.9], [8.0,5.35,-23,16,4.5],
    [-6.8,7.25,-27,21,5.2], [10.3,8.4,-28.5,17,4.7],
    [-15.5,11.2,-55,25,6.9], [11.8,15,-64,18,5.1],
    [-18.1,18.9,-76,26,7.4], [15.4,23.1,-88,23,7.3],
  ];
  return specs.map(([x,y,z,w,h],i)=>{
    const sprite=new T.Sprite(new T.SpriteMaterial({map:tex,transparent:true,depthWrite:false,opacity:.46,fog:true,toneMapped:false}));
    sprite.position.set(x,y,z);sprite.scale.set(w,h,1);scene.add(sprite);
    return {sprite,x,y,phase:i*.82};
  });
}

function pointLightHint(scene,x,y,z,sz=.13) {
  const sprite=new T.Sprite(new T.SpriteMaterial({map:pointLightHint.texture, color:0xffd197, transparent:true,opacity:.75,depthWrite:false,depthTest:true, blending:T.AdditiveBlending,toneMapped:false}));
  sprite.position.set(x,y,z);
  sprite.scale.set(sz,sz,1);
  scene.add(sprite);
}
function flameAtlas() {
  const c=document.createElement('canvas');c.width=c.height=64;
  const ctx=c.getContext('2d');
  const g=ctx.createRadialGradient(32,32,1,32,32,31);
  g.addColorStop(0,'rgba(255,240,202,1)');g.addColorStop(.13,'rgba(255,207,121,.52)');g.addColorStop(.4,'rgba(255,161,57,.13)');g.addColorStop(1,'rgba(255,160,40,0)');
  ctx.fillStyle=g;ctx.fillRect(0,0,64,64);
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;
  return t;
}

export function makeScenery(scene, steps, kit) {
  scene.environment=skyProbe();
  scene.environmentIntensity=.86;
  const sky=new T.Mesh(new T.SphereGeometry(220,36,22),new T.ShaderMaterial({
    uniforms:{matte:{value:kit.panorama},warmth:{value:0}},
    vertexShader:shellVertex,fragmentShader:horizonShader,side:T.BackSide,depthWrite:false,fog:false,
  }));
  sky.frustumCulled=false;sky.renderOrder=-12;scene.add(sky);
  const fog=new T.FogExp2(0xc8d9d6,.0124);scene.fog=fog;
  const fogCool=new T.Color(0xc8d9d6),fogWarm=new T.Color(0xe4bda6);
  const mistCool=new T.Color(0xdfede7),mistWarm=new T.Color(0xffdab9);
  const wispy=wisps(scene,kit.panorama.image);

  const rock=kit.get('RidgeRock'),cleft=kit.get('RidgeCleft'),pine=kit.get('WindPine'),gate=kit.get('MountainGate');
  const isles=[
    [-5.03,-.59,-4.8,3.38,4.02,3.21,1.37],
    [-6.18,.46,-6.7,2.14,2.65,2.69,.80],
    [-8.79,2.48,-16.3,4.2,4.92,4.1,1.61],
    [6.68,2.02,-24.34,2.01,4.4,3.49,.89],
    [-15.1,7.42,-34.2,5.03,6.8,4.34,1.26],
    [15.65,13.5,-55.1,4.91,7.4,5.15,.86],
    [-13.77,19.7,-69.5,4.43,7.81,4.8,.98],
  ];
  for(let i=0;i<isles.length;i++){
    const [x,y,z,sx,sy,sz,foliage]=isles[i];
    placeArt(scene,i%2?cleft:rock,x,y,z,sx,sy,sz,rng()*6.2,false);
    placeArt(scene,pine,x-sx*.22,y+sy*.27,z+.12,foliage,foliage,foliage,rng()*6.28,false);
    if(i<3)placeArt(scene,pine,x+sx*.25,y+sy*.23,z-sz*.16,foliage*.70,foliage*.71,foliage*.70,rng()*6.28,false);
  }
  pointLightHint.texture=flameAtlas();
  for(const [i,p] of [steps[CLOUD_GATE],steps[steps.length-1]].entries()){
    const xy=i ? .9 : .94, z=-p.s-.48;
    placeArt(scene,gate,p.x,p.y,z,xy,xy,xy,0,true);
    for(const sign of [-1,1]){
      pointLightHint(scene,p.x+sign*.935*xy,p.y+1.85*xy,z+.103,.57);
    }
  }
  // A rocky overlook behind the gate frames it rather than covering the walking line.
  placeArt(scene,cleft,-7.8,5.23,-31.6,2.15,3.75,3.18,.78,false);
  placeArt(scene,pine,-7.9,6.26,-31.42,1.42,1.42,1.42,2.9,false);
  const hemi=new T.HemisphereLight(0xc9e6f0,0x6e6860,1.21);
  scene.add(hemi);
  const sun=new T.DirectionalLight(0xffeedc,2.6);
  sun.position.set(10,14,-9);sun.castShadow=true;
  sun.shadow.mapSize.set(640,640);
  sun.shadow.camera.left=-4.8;sun.shadow.camera.right=4.8;
  sun.shadow.camera.top=4.5;sun.shadow.camera.bottom=-4.5;
  sun.shadow.camera.near=9;sun.shadow.camera.far=30;
  sun.shadow.normalBias=.021;
  sun.shadow.bias=-.00021;
  scene.add(sun,sun.target);
  const paleLight=new T.Color(0xffeedc),redLight=new T.Color(0xffbf92);
  const blueBounce=new T.Color(0xc9e6f0),roseBounce=new T.Color(0xd7c7d1);
  const keyPosition=new T.Vector3(10,14,-9);
  const target=new T.Vector3();
  let oldTheme=-2;
  return {
    update(time,theme,camera,low,point) {
      hemi.intensity=low?1.69:1.21;
      sky.position.copy(camera.position);
      const t=clamp(theme,0,1);
      sun.castShadow=!low;
      target.set(point.x,point.y,-point.s);
      sun.target.position.copy(target);
      sun.position.copy(keyPosition).add(target);
      for(const {sprite,x,y,phase} of wispy){
        sprite.visible=!low||Math.round(phase*10)%3!==2;
        sprite.position.x=x+.87*Math.sin(time*.16+phase);
        sprite.position.y=y+.19*Math.sin(time*.29+phase);
        sprite.material.opacity=.56+.11*Math.sin(time*.31+phase);
      }
      if(Math.abs(oldTheme-t)<.001)return;
      oldTheme=t;
      sky.material.uniforms.warmth.value=t;
      fog.color.copy(fogCool).lerp(fogWarm,t);
      sun.color.copy(paleLight).lerp(redLight,t);
      hemi.color.copy(blueBounce).lerp(roseBounce,t);
      for(const {sprite} of wispy)sprite.material.color.copy(mistCool).lerp(mistWarm,t);
    },
  };
}
