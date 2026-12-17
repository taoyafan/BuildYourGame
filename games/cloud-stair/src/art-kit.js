import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

function textureFromImage(uri) {
  return new Promise((resolve, reject) => {
    const img=new Image();
    img.onload=()=>{
      const m=new T.Texture(img);
      m.colorSpace=T.SRGBColorSpace;
      m.minFilter=T.LinearMipmapLinearFilter;
      m.magFilter=T.LinearFilter;
      m.needsUpdate=true;
      resolve(m);
    };
    img.onerror=()=>reject(Error('Local landscape asset could not be read'));
    img.src=uri;
  });
}

// A tiny generated grayscale map feeds the material shaders, not the room silhouettes.
function mineralMap() {
  const size=192, map=new Uint8Array(size*size);
  function hash(x,y){let r=Math.imul(x+53,1310969)^Math.imul(y+81,12736199);r^=r>>>15;r=Math.imul(r,16849);return (r>>>0)/4294967295;}
  function noise(x,y,scale,seed){
    x*=scale;y*=scale;
    let i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j;
    const R=(a,b)=>hash((scale+(i+a)%scale)%scale+seed,(scale+(j+b)%scale)%scale-seed);
    u=u*u*(3-2*u);v=v*v*(3-2*v);
    return (R(0,0)*(1-u)+R(1,0)*u)*(1-v)+(R(0,1)*(1-u)+R(1,1)*u)*v;
  }
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=x/size,v=y/size;
    const lobes=noise(u,v,5,12),striations=noise(u,v,17,-2),grain=noise(u,v,55,7);
    const fleck=hash(x,y)*.06;
    const vein=Math.pow(.5+.5*Math.sin((u*3+v*2+lobes*.14+striations*.083)*Math.PI*2),24);
    map[y*size+x]=Math.round(255*Math.min(1,.44+lobes*.21+striations*.15+grain*.17+fleck-vein*.24));
  }
  const texture=new T.DataTexture(map,size,size,T.RedFormat);
  texture.wrapS=T.RepeatWrapping;texture.wrapT=T.RepeatWrapping;
  texture.minFilter=T.LinearMipmapLinearFilter;texture.magFilter=T.LinearFilter;texture.generateMipmaps=true;
  texture.needsUpdate=true;
  return texture;
}

const surfaces={
  PaleJade:[.65,.92,.036,.63,0],
  DarkJade:[.62,.76,.050,.41,0],
  RoofGlaze:[.43,1.20,.018,.55,0],
  WarmTimber:[.67,.42,.038,.62,1],
  SmokedTimber:[.53,.44,.031,.55,1],
  GreyStone:[.82,1.37,.070,.91,0],
  SoftMoss:[.57,1.14,.045,1.25,0],
  PineNeedle:[.27,.61,.007,1.5,0],
  PineTips:[.29,.86,.008,1.5,0],
};

function detailSurface(original, texture, terrain, jade) {
  const spec=surfaces[original.name];
  if(!spec)return original;
  const bright=original.name==='PaleJade';
  const glazed=original.name==='RoofGlaze';
  const rock=original.name==='GreyStone';
  const foliage=original.name==='PineNeedle'||original.name==='PineTips';
  const photo=bright?jade:rock?terrain:null;
  const mat=(bright||glazed)
    ? new T.MeshPhysicalMaterial({
        color:original.color.clone(),name:original.name,roughness:spec[3],metalness:original.metalness,
        clearcoat:bright?.31:.22,clearcoatRoughness:bright?.27:.37,
      })
    : original;
  if(bright)mat.color.set(0xc9cdb8);
  if(glazed)mat.color.set(0x3e625e);
  if(rock)mat.color.set(0x6d7974);
  if(foliage){
    mat.side=T.DoubleSide;
    mat.envMapIntensity=.32;
    return mat;
  }
  mat.envMapIntensity=bright?.74:glazed?.88:.47;
  mat.onBeforeCompile=(shader)=>{
    shader.uniforms.artMinerals={value:texture};
    if(photo)shader.uniforms.artAlbedo={value:photo};
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\nvarying vec3 vArtP; varying vec3 vArtN;')
      .replace('#include <begin_vertex>',`#include <begin_vertex>
vArtP=position;
        #ifdef USE_INSTANCING
          vArtP.xz+=instanceMatrix[3].xz*.11;
        #endif
        vArtN=normal;`);
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>',`#include <common>
        varying vec3 vArtP;
        varying vec3 vArtN;
        uniform sampler2D artMinerals;
        ${photo?'uniform sampler2D artAlbedo;':''}
        vec2 cloudSurfaceUV() {
          vec3 n=abs(normalize(vArtN));
          vec2 uv=(n.y>=max(n.x,n.z)?vArtP.xz:(n.x>n.z?vArtP.zy:vArtP.xy));
          return ${spec[4] ? 'uv*vec2(2.86,.20)' : 'uv'};
        }
        vec3 jadeRelief(vec3 p,vec3 n,float height,float side) {
          vec3 sx=dFdx(p),sy=dFdy(p),r1=cross(sy,n),r2=cross(n,sx);
          float det=dot(sx,r1)*side;
          if(abs(det)<1e-9)return n;
          vec3 grad=sign(det)*(dFdx(height)*r1+dFdy(height)*r2);
          return normalize(abs(det)*n-grad);
        }`)
      .replace('#include <color_fragment>',`#include <color_fragment>
        vec2 artUv=cloudSurfaceUV()*${spec[1].toFixed(3)}+.08;
        float artVein=texture2D(artMinerals,artUv).r;
        float artFine=texture2D(artMinerals,artUv*4.2+vec2(.28,.11)).r;
        float artMark=clamp((artVein-.68)*1.34 + (artFine-.65)*.37,-.46,.40);
        diffuseColor.rgb*=1.0+artMark*${spec[0].toFixed(3)};
        ${photo?`vec3 stoneColor=texture2D(artAlbedo,cloudSurfaceUV()*${bright?'1.11':'.59'}+vec2(.32,.33)).rgb;
          diffuseColor.rgb*=mix(vec3(1.0),clamp(stoneColor*${bright?'1.72':'2.5'}+vec3(.18),vec3(.47),vec3(1.39)),${bright?'.85':'.89'});`:''}
        ${bright?'diffuseColor.rgb*=mix(vec3(.88,.97,.96),vec3(1.05,1.0,.93),smoothstep(.45,.83,artVein));':''}`)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        if (dot(vViewPosition,vViewPosition)<144.0) normal=jadeRelief(-vViewPosition,normal,(artVein*.69+artFine*.31)*${spec[2].toFixed(4)},faceDirection);`);
  };
  mat.customProgramCacheKey=()=>original.name+'-shanmen-relief-2';
  return mat;
}

function readModel(loader,key,url){
  const inline=globalThis.__CLOUD_STAIR_INLINE__;
  if(!inline||!inline[key])return loader.loadAsync(url);
  const str=atob(inline[key]),data=new Uint8Array(str.length);
  for(let i=0;i<str.length;i++)data[i]=str.charCodeAt(i);
  return loader.parseAsync(data.buffer,'');
}

export async function loadArtKit() {
  const inline=globalThis.__CLOUD_STAIR_INLINE__;
  const [gltf, panorama, sunset, hero, terrain, jade]=await Promise.all([
    readModel(new GLTFLoader(),'shanmen','./assets/shanmen-kit.glb'),
    textureFromImage(inline && inline.panorama ? 'data:image/jpeg;base64,'+inline.panorama : './assets/sea-of-clouds.jpg'),
    textureFromImage(inline && inline.sunset ? 'data:image/jpeg;base64,'+inline.sunset : './assets/dawn-clouds.jpg'),
    readModel(new GLTFLoader(),'wanderer','./assets/wanderer.glb'),
    textureFromImage(inline && inline.terrain ? 'data:image/jpeg;base64,'+inline.terrain : './assets/cliff-albedo.jpg'),
    textureFromImage(inline && inline.jade ? 'data:image/jpeg;base64,'+inline.jade : './assets/jade-albedo.jpg'),
  ]);
  for(const map of [terrain,jade]){
    map.wrapS=T.RepeatWrapping;map.wrapT=T.RepeatWrapping;map.anisotropy=3;map.needsUpdate=true;
  }
  const texture=mineralMap(), lookup=new Map(), models=new Map();
  gltf.scene.traverse((o)=>{
    if(!o.isMesh)return;
    const name=o.material.name;
    if(!lookup.has(name))lookup.set(name,detailSurface(o.material,texture,terrain,jade));
    o.material=lookup.get(name);
  });
  for(const name of ['JadeStair','MountainGate','RidgeRock','RidgeCleft','WindPine']){
    const model=gltf.scene.getObjectByName(name);
    if(!model)throw Error('Missing authored mesh: '+name);
    models.set(name,model);
  }
  return { get:(name)=>models.get(name), panorama, sunset, terrain, jade, avatar:hero.scene };
}

export function skyProbe() {
  const c=document.createElement('canvas');c.width=128;c.height=64;
  const ctx=c.getContext('2d');
  const gradient=ctx.createLinearGradient(0,0,0,64);
  gradient.addColorStop(0,'#6a8e99');
  gradient.addColorStop(.46,'#e3eee6');
  gradient.addColorStop(.58,'#dfd5bc');
  gradient.addColorStop(1,'#57655d');
  ctx.fillStyle=gradient;ctx.fillRect(0,0,128,64);
  const sun=ctx.createRadialGradient(29,25,1,29,25,17);
  sun.addColorStop(0,'#fff5d6');sun.addColorStop(.25,'#fff0ce');sun.addColorStop(1,'#fff4df00');
  ctx.fillStyle=sun;ctx.fillRect(8,5,43,41);
  const env=new T.CanvasTexture(c);env.colorSpace=T.SRGBColorSpace;env.mapping=T.EquirectangularReflectionMapping;
  return env;
}

export function placeArt(scene, asset, x, y, z, sx=1, sy=sx, sz=sx, angle=0, shadow=false) {
  const clone=asset.clone(true);
  clone.position.set(x,y,z);clone.scale.set(sx,sy,sz);clone.rotation.y=angle;
  clone.traverse((child)=>{if(child.isMesh){child.castShadow=shadow;child.receiveShadow=shadow;}});
  scene.add(clone);
  return clone;
}
