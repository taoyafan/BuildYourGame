import * as THREE from '../node_modules/three/build/three.module.min.js';
import { textureCanvas } from './viewport.js';
import { batch } from './facets.js';

function randomStream(seed) {
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}

// A single sky texture behind the 3D ridgelines, shared by all ten posts.
export function addNightSky(scene) {
  const canvas=textureCanvas(), w=canvas.width=1536, h=canvas.height=896;
  const g=canvas.getContext('2d'), random=randomStream(122);
  const sky=g.createLinearGradient(0,0,0,h);
  for (const [at,color] of [[0,'#080f26'],[.3,'#0c1a37'],[.55,'#163756'],[.78,'#4286a1'],[1,'#ffbd98']]) sky.addColorStop(at,color);
  g.fillStyle=sky; g.fillRect(0,0,w,h);
  for(let i=0;i<1300;i++) {
    const x=random()*w,y=random()*h,r=.26+random()**4*1.6;
    g.fillStyle='rgba(221,250,255,'+(.18+random()*.74)+')';
    g.beginPath(); g.arc(x,y,r,0,2*Math.PI); g.fill();
    if(i%46===0) {g.fillRect(x-.6,y-5,1.2,10); g.fillRect(x-4,y-.6,8,1.2);}
  }
  for(let band=0;band<2;band++) {
    const curtain=g.createLinearGradient(0,-240,0,28);
    const rgb=band?'94,246,210':'122,162,248';
    for(const [at,a] of [[0,0],[.56,.13],[.86,.5],[.91,.66],[1,0]]) curtain.addColorStop(at,'rgba('+rgb+','+a+')');
    g.fillStyle=curtain;
    for(let x=0;x<w;x+=2) {
      const v=(x-w/2)/120;
      const y=444-76*band+Math.sin(v+band*.38)*86+Math.cos(v*1.7)*32+Math.sin(v*4)*8;
      g.save(); g.translate(x,y); g.transform(1,0,.15,1,0,0);
      g.globalAlpha=(.48+.25*Math.sin(v*3.8)+.19*random())*(band?1:.62);
      g.fillRect(0,-240,2.1,268); g.restore();
    }
  }
  g.globalAlpha=1;
  const x=665,y=533,r=47;
  const halo=g.createRadialGradient(x,y,0,x,y,216);
  for (const [at,c] of [[0,'#fffbd9'],[.22,'#fffad998'],[.34,'#fff3cc48'],[1,'#d3faff00']]) halo.addColorStop(at,c);
  g.fillStyle=halo; g.fillRect(x-216,y-216,432,432);
  g.beginPath();g.arc(x,y,r,0,2*Math.PI);g.fillStyle='#fff8d9';g.fill();
  g.fillStyle='#eddabb66';
  for(let i=0;i<12;i++){
    const a=random()*6.28,d=random()*34;
    g.beginPath();g.arc(x+Math.sin(a)*d,y+Math.cos(a)*d,random()*7,0,2*Math.PI);g.fill();
  }
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  const backdrop=new THREE.Mesh(new THREE.PlaneGeometry(168,98),new THREE.MeshBasicMaterial({map,fog:false,toneMapped:false}));
  backdrop.position.set(0,45,-85);
  backdrop.name='night-sky';
  scene.add(backdrop);

  const ridges=batch(scene,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,fog:false,toneMapped:false}));
  for(let layer=0;layer<3;layer++) {
    const z=-74+layer*11;
    const base=[0x426b8e,0x2c517a,0x1a375c][layer];
    const light=[0x89b3cc,0x5e90b2,0x355a83][layer];
    for(let i=-5;i<=5;i++) {
      const x=i*12+random()*8-4;
      const y=8+Math.min(12,Math.abs(x)*.56)+random()*5-layer*3.3;
      const peak=[x,y,z], mid=[x+random()*9-5,-1,z+5];
      const left=[x-15,-1,z-2], right=[x+16,-1,z-2];
      const slope=(to,f)=>peak.map((a,j)=>a+(to[j]-a)*f);
      const a=slope(left,.26), b=slope(mid,.49), c=slope(right,.22);
      ridges.face(layer===0?0xb2d0dc:light,peak,b,c);
      ridges.face(layer===0?0xe2edf4:layer===1?0x83abce:0x4d7897,a,peak,b);
      ridges.face(layer===0?0x688caf:layer===1?0x41648b:0x2a4b72,left,a,b,mid);
      ridges.face(base,mid,b,c,right);
    }
  }
  ridges.finish().castShadow=false;
}

const snow=0xcce7ff, stone=0x5f7798, slate=0x354663, bark=0x482b31, beam=0x9e5634;
const gold=0xffad35, fire=0xff8222, banner=0xb03535;
const glow=new Map([[gold,13],[fire,4],[0x93e7ff,1.55],[0xca70ff,1.42]]);
export function buildBattleRoute(scene) {
  const material=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide,toneMapped:false});
  material.shadowSide=THREE.BackSide;
  const sky=scene.getObjectByName('night-sky');
  const lampCanvas=textureCanvas();
  lampCanvas.width=lampCanvas.height=64;
  const ctx=lampCanvas.getContext('2d');
  const light=ctx.createRadialGradient(32,32,0,32,32,32);
  light.addColorStop(0,'#fff7bf'); light.addColorStop(.21,'#ff9e4080'); light.addColorStop(1,'#ff761000');
  ctx.fillStyle=light; ctx.fillRect(0,0,64,64);
  const halos=new THREE.Points(new THREE.BufferGeometry(),new THREE.PointsMaterial({
    map:new THREE.CanvasTexture(lampCanvas),size:3.3,transparent:true,depthWrite:false,
    fog:false,blending:THREE.AdditiveBlending,toneMapped:false,
  }));
  scene.add(halos);
  // The haze is behind the spawn line. Keep moving targets and drops crisp.
  const mist=new THREE.Mesh(new THREE.PlaneGeometry(74,15),new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{tint:{value:new THREE.Color()}},
    vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 v;uniform vec3 tint;
      void main(){
        float crest=.38+.045*sin(v.x*33.)+.029*sin(v.x*63.);
        float a=(1.-smoothstep(.06,crest+.22,v.y))*.49;
        gl_FragColor=vec4(tint,a);
        #include <colorspace_fragment>
      }`
  }));
  mist.position.set(0,6,-37);
  scene.add(mist);
  let previous, terrain;
  return function setPost(id) {
    if(previous===id) return;
    previous=id;
    if(terrain){scene.remove(terrain); terrain.geometry.dispose();}
    const {box,round,face,finish}=batch(scene,material,glow);
    const random=randomStream(148+id), lamps=[];
    const bridge=id>=3 && id<=5, valley=id>=6;
    if(sky) sky.material.color.setHex(id===10 ? 0xff89ae : valley ? 0xddacff : 0xffffff);
    scene.fog.color.setHex(valley?0x34335c:0x234568);
    scene.fog.density=valley ? .019 : .017;
    function pine(x,z,h) {
      round(bark,x,-.75,z,h*.045,h*.48+.75,h*.045,.6,6);
      for(let i=0;i<4;i++){
        const y=h*(.125+i*.187), r=h*(.29-.046*i);
        round(i%2?0x174150:0x133448,x,y,z,r,h*.37,r,.018,7);
        round(i===3?0xd9f2ff:0xa8cde8,x,y+h*.095,z,r*.815,h*.297,r*.815,.008,7);
      }
    }
    function cliff(x,z,h,r) {
      const lean=(random()-.5)*r*.65;
      round(random()>.5?stone:slate,x,-1,z,r,h+1,r*.96,.68,7,lean);
      round(snow,x+lean,h-.25,z,r*.73,.42,r*.72,.76,7);
    }
    function lantern(x,y,z) {
      lamps.push(x,y+1.95,z+.31);
      box(bark,x,y,z,.22,1.68,.22);
      box(beam,x,y+1.5,z,.68,.14,.68);
      box(gold,x,y+1.64,z,.44,.62,.44);
      box(bark,x,y+2.26,z,.78,.37,.78,0,.14);
      box(snow,x,y+2.39,z,.56,.27,.56,0,.1);
    }
    function tower(x,z,h) {
      lamps.push(x,h+1.61,z+1.82);
      box(slate,x,-1,z,3.8,h+1,3.8,0,.8);
      box(stone,x,h,z,3.85,.5,3.85);
      box(beam,x,h+.5,z,3.32,2.28,3.32);
      for(const s of [-1,1]){
        box(bark,x+s*1.46,h+.5,z+1.6,.29,2.4,.29);
        box(gold,x+s*.39,h+1.12,z+1.68,.63,.99,.09);
        box(fire,x-Math.sign(x)*1.68,h+1.12,z+s*.39,.08,.99,.63);
      }
      box(bark,x,h+2.78,z,4.65,.36,4.65);
      box(slate,x,h+3.14,z,4.9,2.7,4.9,0,.05);
      box(snow,x,h+3.65,z,4.2,2.32,4.2,0,.035);
      box(bark,x,h+5.8,z,.12,2.47,.12);
      face(banner,[x,h+8.2,z],[x-2.95,h+7.6,z-.38],[x,h+7,z]);
    }

    // Keep the center lane flat and leave the approach unobstructed.
    for(const s of [-1,1]) {
      for(let i=0;i<25;i++) {
        const z=-3-i*2.27+random(), x=s*(8.6+random()*3.5);
        if(valley) cliff(x,z,4+random()*7,2+random()*2.1);
        else if(!bridge || z<-34) pine(x,z,5+random()*6);
        if(i%3===0) pine(s*(13+random()*4),z,8+random()*9);
      }
      for(let i=0;i<26;i++){
        const z=-5-random()*45;
        if(!bridge || z<-35) cliff(s*(6.45+random()*2.55),z,.09+random()*.67,.53+random()*1.25);
      }
      for(let i=0;i<40;i++){
        const z=-random()*40;
        const x=s*(3.15+random()*2.24);
        round(i%3?0x96b8db:0xe2f2ff,x,-.02,z,.08+random()*.24,.032,.15+random()*.55,1,5);
      }
      if(!bridge) {
        for(const z of [-13,-24,-36]) {
          const x=s*(5.35-z*.02);
          box(stone,x,0,z,1.28,.57,1.2,0,.75);
          lantern(x,.57,z);
        }
      }
    }
    if(id===1 || id===2) {
      tower(-7.8,-31,3.2);
      if(id===2) tower(8.1,-25,2);
    }
    if(bridge) {
      const start=id===3?-23:id===4?3:9;
      const end=id===5?-15:start-32;
      for(let z=start;z>end;z-=2){
        for(let j=0;j<4;j++) box([0x8796b3,0x869fbb,0x8595ab][Math.floor(random()*3)],(j-1.5)*2.7,.001,z-1,2.682,.032,1.97);
      }
      for(const s of [-1,1]) {
        const x=s*5.49;
        box(0x225676,s*15,0,(start+end)/2,19,.022,start-end);
        box(slate,x,0,(start+end)/2,.5,.71,start-end);
        for(let z=start;z>=end;z-=6) {
          box(stone,x,0,z,.96,1.14,.96,0,.85);
          box(snow,x,1.14,z,1,.13,1);
          lantern(x,1.27,z);
        }
        tower(s*6.9,end-2.3,4.5);
      }
    }
    if(id===7 || id===8) {
      for(const z of id===7?[-24,-31,-38]:[-32]){
        for(const s of [-1,1]) {
          box(beam,s*5.25,0,z,.77,6.6,.86);
          box(bark,s*5.25,5.4,z,.98,.54,1);
          lantern(s*4.82,1,z+.65);
        }
        box(bark,0,6.5,z,12,.82,1.12);
        box(snow,0,7.32,z,12,.25,1.17);
      }
    }
    if(id===8 || id===9) {
      tower(-6.9,-23,5); tower(6.9,-23,5);
    }
    if(id===6 || id===10) for(const s of [-1,1]){
      for(let i=0;i<18;i++){
        const z=-16-random()*28;
        round(id===10?0xca70ff:0x93e7ff,s*(5.65+random()*2),0,z,.34,1+random()*4,.54,.01,5,s*.72);
      }
    }
    for(let i=0;i<29;i++){
      const x=-28+i*1.94;
      pine(x,-50-random()*6,2.4+random()*5);
    }
    mist.material.uniforms.tint.value.setHex(valley?0x8b75ae:0x87b4d2);
    // A different silhouette at each vanishing point.
    const far=-45;
    if(id===1) {
      for(const x of [-3,2.6]){
        box(bark,x,0,far,3.3,2.7,3);
        box(snow,x,2.5,far,4.3,2.1,4,.08,.04);
        box(gold,x,1,far+1.55,.85,.9,.1);
        lamps.push(x,1.4,far+1.7);
      }
    } else if(id===2) {
      box(stone,0,.05,far,10,.53,10);
      for(const s of [-1,1]) for(let j=0;j<3;j++) lantern(s*4,.46,far+j*3);
    } else if(id===5 || id>=9){
      for(const s of [-1,1]){
        cliff(s*6,far,10,4.7);
        for(let j=0;j<4;j++) round(id===5?0x93e7ff:0xca70ff,s*(2+j*.97),0,far+3,.6,2+j*1.63,.6,.015,5,-s);
      }
      if(id>=9){
        box(0x11132b,0,0,far,7,5,1);
        for(const s of [-1,1]) face(0xd792ff,[s*.72,2,far+1],[s*2,2.75,far+1],[s*1.7,2,far+1]);
      }
    } else if(id===6){
      for(const s of [-1,1]){ box(bark,s*3.6,0,far,.86,6,1); lantern(s*2.9,0,far+1); }
      box(beam,0,5.8,far,9.2,1,1); box(snow,0,6.8,far,9.4,.3,1.2);
    } else {
      const h=id===8?7:id===4?5:3;
      for(const s of [-1,1]) tower(s*4.3,far,h);
      if(id!==8){
        box(stone,0,h,far,8,1.6,2);
        box(snow,0,h+1.6,far,8,.23,2.2);
        for(let j=-2;j<=2;j++) box(slate,j*1.3,h+1.8,far,.72,.67,1.6);
      }
    }
    halos.geometry.dispose();
    halos.geometry=new THREE.BufferGeometry();
    halos.geometry.setAttribute('position',new THREE.Float32BufferAttribute(lamps,3));
    terrain=finish();
  };
}
