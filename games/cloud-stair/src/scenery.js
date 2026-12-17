import * as T from 'three';
import { CLOUD_GATE, clamp } from './course.js';

const mixColor = (a, b) => new T.Color(a).lerp(new T.Color(b), .5);
const shaderColor = '\n#include <colorspace_fragment>\n';
const color = (value) => ({ value: new T.Color(value) });
const PALETTE = [
  { zenith: 0x497a83, horizon: 0xcadfd5, cloudDark: 0x7b9ea2, cloudLight: 0xf5f0d7, fog: 0xbdcfca, sun: 0xffefd1 },
  { zenith: 0xae6073, horizon: 0xf4b786, cloudDark: 0xa8707c, cloudLight: 0xffdfab, fog: 0xe9b493, sun: 0xffdf95 },
];
const skyUniforms = {
  zenith: color(PALETTE[0].zenith), horizon: color(PALETTE[0].horizon), sun: color(PALETTE[0].sun),
  sunDir: { value: new T.Vector3(-.22, .122, -.97).normalize() },
};
const cloudUniforms = {
  tint: color(PALETTE[0].cloudDark), shine: color(PALETTE[0].cloudLight),
  mist: color(PALETTE[0].fog), clock: { value: 0 }, detail: { value: 1 },
};
const planarVertex = `
  varying vec3 world;
  void main(){
    world=(modelMatrix*vec4(position,1.0)).xyz;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
  }`;
const skyFragment = `
  varying vec3 world;
  uniform vec3 zenith, horizon, sun, sunDir;
  float hash(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
  void main(){
    vec3 ray=normalize(world-cameraPosition);
    float h=smoothstep(-.10,.31,ray.y);
    vec3 col=mix(horizon,zenith,h);
    float d=length(ray-sunDir);
    col=mix(col,sun,exp(-d*4.2)*.49+exp(-d*d*112.0)*.35);
    float a=1.0-smoothstep(.038,.047,d);
    col=mix(col,sun*1.22,a*.92);
    col+=(hash(gl_FragCoord.xy)-.5)*.008;
    gl_FragColor=vec4(col,1.0);
    ${shaderColor}
  }`;
// One opaque cloud sheet, not a screen-full of blended quads or volumetric raymarching.
const cloudFragment = `
  varying vec3 world;
  uniform vec3 tint,shine,mist;
  uniform float clock,detail;
  float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453123);}
  float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
    return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.0),f.x),f.y);}
  void main(){
    vec2 p=world.xz*vec2(.082,.061)+vec2(clock*.052,-clock*.026);
    p+=vec2(n(p*.45)*.46,n(p*.52+3.1)*.29);
    float f=n(p)*.63+n(p*2.29+3.3)*.26;
    float g=n(p+vec2(-.13,-.16))*.63+n(p*2.29+3.1)*.26;
    if(detail>.5)f+=n(p*5.19-7.2)*.11;
    float fold=smoothstep(.22,.70,f);
    float rim=smoothstep(.01,.10,f-g);
    vec3 col=mix(tint,shine,clamp(fold*.87+rim*.39,.0,1.0));
    float dist=length(world-cameraPosition);
    col=mix(col,mist,clamp(1.0-exp(-dist*dist*.000046),.0,.99));
    col+=(h(gl_FragCoord.xy)-.5)*.003;
    gl_FragColor=vec4(col,1.0);
    ${shaderColor}
  }`;

const rng = (start) => {
  let seed = start >>> 0;
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
};
const basic = (col) => new T.MeshBasicMaterial({ color: col, side: T.DoubleSide });
const matte = (col, roughness = .92) => new T.MeshStandardMaterial({ color: col, roughness, flatShading: true });
const boxGeo = new T.BoxGeometry(1, 1, 1);
const columnGeo = new T.CylinderGeometry(.43, .49, 1, 7);
const dummy = new T.Object3D();
const quat = new T.Quaternion();

function brick(parent, material, x, y, z, sx, sy, sz, ry = 0, geometry = boxGeo) {
  const mesh = new T.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.scale.set(sx, sy, sz);
  mesh.rotation.y = ry;
  parent.add(mesh);
  return mesh;
}

function bevelStone() {
  // Slightly chamfered corners keep the clean silhouette of the playable area.
  const shape = new T.Shape();
  const pts = [[-.46,-.5],[.46,-.5],[.5,-.43],[.5,.43],[.46,.5],[-.46,.5],[-.5,.43],[-.5,-.43]];
  pts.forEach(([x, y], i) => i ? shape.lineTo(x, y) : shape.moveTo(x, y));
  shape.closePath();
  const geo = new T.ExtrudeGeometry(shape, { depth: .2, bevelThickness:.035,bevelSize:.024,bevelSegments:1,steps:1,curveSegments:1 });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -.2345, 0);
  return geo;
}

export function stairMeshes(scene, steps) {
  const batch = (geometry, material, size = steps.length) => {
    const mesh = new T.InstancedMesh(geometry, material, size);
    scene.add(mesh);
    return mesh;
  };
  const clay = batch(bevelStone(), matte(0xe7e9cf, .45));
  const side = batch(boxGeo, matte(0x687f70));
  const line = batch(boxGeo, matte(0xc3a980, .64), steps.length * 2);
  const marks = [];
  const set = (mesh, index, x, y, z, sx, sy, sz) => {
    dummy.position.set(x,y,z);
    dummy.scale.set(sx,sy,sz);
    dummy.quaternion.copy(quat);
    dummy.updateMatrix();
    mesh.setMatrixAt(index,dummy.matrix);
  };
  steps.forEach((p) => {
    const z = -p.s;
    // The bevel slightly overhangs the block; judging uses the visible top, not its lower lip.
    set(clay,p.i,p.x,p.y,z,p.width/1.048,1,p.depth/1.048);
    clay.setColorAt(p.i,new T.Color(p.gate ? 0xf5e3a9 : p.i % 3 === 0 ? 0xdce7d0 : 0xf2f0df));
    set(side,p.i,p.x,p.y-.285,z,p.width*.895,.12,p.depth*.855);
    for(let j=0;j<2;j++)set(line,p.i*2+j,p.x,p.y-.159,z+(j?1:-1)*p.depth*.481,p.width*.86,.018,.013);
    const ring = new T.Mesh(new T.RingGeometry(.223,.242,36), new T.MeshBasicMaterial({ color: p.gate ? 0xc28245 : 0x889b88, side: T.DoubleSide }));
    ring.position.set(p.x,p.y+.004,z);
    ring.rotation.x = -Math.PI/2;
    scene.add(ring);
    marks.push(ring);
  });
  return marks;
}

function mountainRibbon(scene, random, depth, y, density, col, direction = 0) {
  // Layers of silhouette recede with engine fog. Points jitter just enough that the ridges don't read as triangles.
  const width = 232;
  const ridge = new T.Shape();
  ridge.moveTo(-width, -34);
  for(let i=-density;i<=density;i++){
    const u=i/density;
    const sway=Math.sin(i*.47)*.5+Math.sin(i*.93)*.28;
    const p=4+Math.pow(Math.max(0,.55+sway+random()*.34),2)*19 + Math.sin(i*.12)*7;
    ridge.lineTo(u*width,p);
  }
  ridge.lineTo(width,-34);
  ridge.closePath();
  const mesh = new T.Mesh(new T.ShapeGeometry(ridge), basic(col));
  mesh.position.set(-14,y,depth);
  mesh.rotation.y = direction;
  scene.add(mesh);
}

const leafGeo = new T.ConeGeometry(1, 1, 6);
const shardGeo = new T.DodecahedronGeometry(1, 0);
function pines(scene, facades, random, x, y, z, scale = 1) {
  const g=new T.Group();
  g.position.set(x,y,z); g.scale.setScalar(scale); scene.add(g);
  brick(g,facades.wood,0,.72,0,.13,1.45,.12);
  for(let i=0;i<4;i++){
    brick(g,facades.pine, (i%2?1:-1)*.12*(4-i), .62 + i*.42, 0, .88-i*.15,.75,.78-i*.13, random()*3,leafGeo);
  }
  return g;
}

function island(scene, facades, random, x,y,z,size, pine) {
  const g = new T.Group(); g.position.set(x,y,z); g.rotation.y=random()*6;scene.add(g);
  brick(g,facades.rock,0,-size*.34,0,size*.97,size*.68,size*.68,0,shardGeo);
  brick(g,facades.rock,x*.018,-size*.57,-size*.22,size*.57,size*.63,size*.35, .6,shardGeo);
  brick(g,facades.turf,0,.015,0,size*1.03,size*.245,size*.7,0,shardGeo);
  if(pine) {
    pines(g,facades,random,-size*.28,size*.13,0,size*.32);
    if(size>3.5)pines(g,facades,random,size*.21,size*.14,-size*.18,size*.22);
  }
  return g;
}

function roofGeometry(w, d, h) {
  const pos=[],idx=[];
  const sections=12;
  for(let i=0;i<=sections;i++){
    const x=i/sections*2-1;
    const upsweep=Math.pow(Math.abs(x),4)*h*.69;
    const eaveDepth=d*(.52+Math.pow(Math.abs(x),5)*.08);
    for(let j=0;j<=4;j++){
      const across=j/4*2-1;
      pos.push(x*w*.5, upsweep+h*Math.pow(1-Math.abs(across),1.55), across*eaveDepth);
      if(i&&j){
        const q=i*5+j;
        idx.push(q,q-1,q-6,q,q-6,q-5);
      }
    }
  }
  const geom=new T.BufferGeometry();
  geom.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geom.setIndex(idx);geom.computeVertexNormals();
  return geom;
}

function gate(scene, facades, x, y, z, wide, name, scale = 1) {
  const g=new T.Group();
  g.position.set(x,y,z);g.scale.setScalar(scale);scene.add(g);
  for(const sign of [-1,1]){
    const pillar=sign*wide*.406;
    brick(g,facades.turf,pillar,.081,0,.53,.162,.53);
    brick(g,facades.gold,pillar,.226,0,.42,.13,.42);
    brick(g,facades.lacquer,pillar,1.22,0,.38,2,.37,0,columnGeo);
    brick(g,facades.gold,pillar,1.9,0,.40,.074,.40);
    brick(g,facades.gold,pillar,2.13,0,.47,.092,.43);
  }
  brick(g,facades.lacquer,0,2.22,0,wide*.955,.18,.39);
  brick(g,facades.wood,0,2.48,0,wide*1.03,.116,.40);
  brick(g,facades.gold,0,2.51,-.027,wide*1.10,.05,.42);
  const roofGeo=roofGeometry(wide*1.24,1.125,.57);
  const roof=new T.Mesh(roofGeo,facades.roof);
  roof.position.y=2.52;g.add(roof);
  const eavePoints=[];
  for(const sign of [-1,1]){
    eavePoints.length=0;
    for(let i=0;i<=16;i++){
      const u=i/8-1;
      eavePoints.push(new T.Vector3(u*wide*1.24*.5,2.525+Math.pow(Math.abs(u),4)*.57*.69,sign*1.125*(.52+Math.pow(Math.abs(u),5)*.08)));
    }
    g.add(new T.Line(new T.BufferGeometry().setFromPoints(eavePoints), new T.LineBasicMaterial({color:0xb9965e})));
  }
  brick(g,facades.wood,0,2.15,.23,wide*.39,.28,.035);
  // A small cut geometric cloud emblem reads on the vertical sign even without font assets.
  for(const i of [-1,0,1]){
    const stamp=brick(g,facades.gold,i*.115,2.154,.254,.086,.065,.027);
    stamp.rotation.z=Math.PI*.25;
  }
  for(const sign of [-1,1]){
    brick(g,facades.wood,sign*wide*.265,2.03,.168,.024,.28,.025);
    brick(g,facades.light,sign*wide*.265,1.84,.168,.148,.18,.14,0,columnGeo);
    brick(g,facades.gold,sign*wide*.265,1.736,.168,.17,.026,.16);
  }
  g.name=name;
}

function lantern(scene, facades, x,y,z, direction=1) {
  const group = new T.Group(); group.position.set(x,y,z); scene.add(group);
  brick(group,facades.turf,0,.07,0,.32,.14,.32);
  brick(group,facades.wood,0,.38,0,.106,.59,.106);
  brick(group,facades.lacquer,0,.665,0,.255,.09,.255);
  brick(group,facades.light,0,.78,0,.18,.15,.165);
  brick(group,facades.wood,.018*direction,.875,0,.28,.05,.25);
}

function cloudBanks(scene){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
  const ctx=canvas.getContext('2d');
  const blobs=[[40,76,29],[51,67,33],[66,64,42],[80,68,35],[93,64,28],[72,51,33],[53,52,25],[64,42,23]];
  for(const [x,y,r] of blobs){
    const g=ctx.createRadialGradient(x,y,r*.065,x,y,r);
    g.addColorStop(0,'rgba(255,255,255,.76)');g.addColorStop(.52,'rgba(255,255,255,.40)');
    g.addColorStop(.77,'rgba(255,255,255,.13)');g.addColorStop(1,'rgba(255,255,255,0)');
    ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);
  }
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;
  const specs=[
    [-5.4,-.7,-2,12,2.7,1], [5.4,1,-14.7,12,3.5,.8],
    [-8,3.2,-22,14,3.3,1], [7.6,5.3,-26,14,4.7,.6],
    [-8.7,8.2,-27.8,19,4.7,.95], [11,9.1,-30,18,4.5,.9],
    [-17.2,10.3,-49,22,5.3,.6], [10.6,12.2,-51.5,15,4.8,1],
    [-13.6,15.7,-60,18,6,.7], [14,19.5,-72,20,6,1],
    [-15.6,24.5,-82,23,7,.7], [18,26.5,-91,26,7,1],
  ];
  return specs.map(([x,y,z,w,h,near],i)=>{
    const sprite=new T.Sprite(new T.SpriteMaterial({map:texture,color:0xffefd5,transparent:true,depthWrite:false,opacity:.48,fog:true}));
    sprite.position.set(x,y,z);
    sprite.scale.set(w,h,1);
    scene.add(sprite);
    return {sprite,x,near,phase:i*.73};
  });
}

export function makeScenery(scene, steps) {
  const random=rng(94173);
  const sky = new T.Mesh(new T.SphereGeometry(255,32,16),
    new T.ShaderMaterial({ uniforms: skyUniforms,vertexShader:planarVertex,fragmentShader:skyFragment,side:T.BackSide,depthWrite:false,fog:false }));
  sky.frustumCulled=false;sky.renderOrder=-10;scene.add(sky);
  const field = new T.Mesh(new T.PlaneGeometry(720,720),new T.ShaderMaterial({
    uniforms:cloudUniforms,vertexShader:planarVertex,fragmentShader:cloudFragment,depthWrite:true,
  }));
  field.rotation.x=-Math.PI/2;field.position.set(0,-2.6,-41);scene.add(field);
  const fog = new T.FogExp2(PALETTE[0].fog,.0081);scene.fog=fog;
  mountainRibbon(scene,random,-235,-7,47,0x78848c,-.03);
  mountainRibbon(scene,random,-192,-9,43,0x6b8486,.06);
  mountainRibbon(scene,random,-149,-11,40,0x6d8688,-.04);
  const facades={
    rock:matte(0x536966),turf:matte(0x6d8d79),pine:matte(0x335b51),
    wood:matte(0x473f36),lacquer:matte(0x995347),gold:matte(0xcda870,.54),
    roof:new T.MeshStandardMaterial({ color:0x365853, roughness:.78, side:T.DoubleSide,flatShading:true }),
    light:new T.MeshBasicMaterial({ color:0xffc772 })
  };
  island(scene,facades,random,-5.2,-1.0,-5.1,3.31,true);
  island(scene,facades,random,-13,1.2,-30,4.8,true);
  island(scene,facades,random,11.4,1.6,-23,2.92,true);
  island(scene,facades,random,-14.7,8.7,-58,5.35,true);
  island(scene,facades,random,13.5,13.1,-64,4.9,true);
  island(scene,facades,random,21,19,-85,5.6,true);
  island(scene,facades,random,-16.2,21,-93,4.4,true);
  for(let i=0;i<16;i++){
    const z=-17-random()*132;
    island(scene,facades,random,(i%2?1:-1)*(17+random()*37),z*-.285-6+random()*13,z,1.6+random()*3.9,i%3===0);
  }
  const banks=cloudBanks(scene);
  // Distant architecture and the two playable thresholds share the same swept eaves.
  gate(scene,facades,-14.7,9.6,-58,3.45,'远山飞檐',1.35);
  const thresholds=[steps[CLOUD_GATE],steps[steps.length-1]];
  thresholds.forEach((p,i)=>gate(scene,facades,p.x,p.y,-p.s-.43,i ? 3.03 : 2.96,i ? '赤霞观' : '青岚山门'));
  for(const k of [0,3,6,10,15,21]){
    const p=steps[k];
    const side=k%3===0 ? -1 : 1;
    lantern(scene,facades,p.x+(p.width*.5-.22)*side,p.y,-p.s+.19,side);
  }
  const ambience=new T.HemisphereLight(0xc5eee3,0x526761,2.04);
  scene.add(ambience);
  const sun=new T.DirectionalLight(0xffedd3,2.15);
  sun.position.set(-10,17,-12);scene.add(sun);

  const warmColors={};
  for(const k in PALETTE[0])warmColors[k]=[new T.Color(PALETTE[0][k]),new T.Color(PALETTE[1][k])];
  const sunTint=[new T.Color(0xffedd3),new T.Color(0xffc280)];
  const skyTint=[new T.Color(0xc5eee3),new T.Color(0xbab5c0)];
  const warmRock=mixColor(0x536966,0xc4796c),rockStart=new T.Color(0x536966);
  let lastTheme=-1;
  const into = (ref, k, f) => ref.copy(warmColors[k][0]).lerp(warmColors[k][1],f);
  return {
    update(time, theme, camera, low) {
      sky.position.copy(camera.position);
      cloudUniforms.clock.value=time;
      cloudUniforms.detail.value=low?0:1;
      banks.forEach(({sprite, x, phase, near},i)=>{
        sprite.visible=!low||i%2===0;
        sprite.position.x=x+Math.sin(time*.14+phase)*(.8+near*.38);
        sprite.material.opacity=(.34+near*.14)*(1+.12*Math.sin(time*.33+phase));
        sprite.material.color.copy(warmColors.cloudLight[0]).lerp(warmColors.cloudLight[1],theme);
      });
      if(Math.abs(lastTheme-theme)<.001)return;
      const t=clamp(theme,0,1);lastTheme=t;
      into(skyUniforms.zenith.value,'zenith',t);
      into(skyUniforms.horizon.value,'horizon',t);
      into(skyUniforms.sun.value,'sun',t);
      into(cloudUniforms.tint.value,'cloudDark',t);
      into(cloudUniforms.shine.value,'cloudLight',t);
      into(cloudUniforms.mist.value,'fog',t);
      into(fog.color,'fog',t);
      sun.color.copy(sunTint[0]).lerp(sunTint[1],t);
      ambience.color.copy(skyTint[0]).lerp(skyTint[1],t);
      facades.rock.color.copy(rockStart).lerp(warmRock,t);
    },
  };
}
