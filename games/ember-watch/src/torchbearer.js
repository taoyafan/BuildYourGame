import * as THREE from '../node_modules/three/build/three.module.min.js';
import { batch } from './facets.js';

const TAU=Math.PI*2;
const red=0xd02a2c, wine=0x86202e, cream=0xf0c884, amber=0xffb52b, stitch=0xe08a35, lining=0x3a1219, glove=0x40261f, snow=0xeef5ff, voidFace=0x08070d;
const mix=(tones,i,j)=>tones[(i*2+j)%tones.length];
const smooth=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
// Piecewise curve through [t,value] stops.
const along=(stops,t)=>{
  let i=1; while(i<stops.length-1&&t>stops[i][0]) i++;
  const [a,x]=stops[i-1],[b,y]=stops[i];
  return x+(y-x)*smooth(a,b,t);
};

// Rings are point loops of equal length. paint(i,j) picks the color of one facet, or null to leave a gap.
function skin(face,rings,paint) {
  for(let i=1;i<rings.length;i++) {
    const a=rings[i-1], b=rings[i];
    for(let j=0;j<a.length;j++) {
      const k=(j+1)%a.length, color=paint(i-1,j);
      if(color!=null) face(color,a[j],a[k],b[k],b[j]);
    }
  }
}
const loop=(n,at)=>Array.from({length:n},(_,j)=>at((j+.5)*TAU/n));
// Points are [x,y,z,radius]; every ring sits square to the path.
function tube(points,n=6) {
  const at=points.map(p=>new THREE.Vector3(p[0],p[1],p[2]));
  return points.map((p,i)=>{
    const t=at[Math.min(i+1,at.length-1)].clone().sub(at[Math.max(i-1,0)]).normalize();
    const u=Math.abs(t.x)>.8?new THREE.Vector3(0,0,1):new THREE.Vector3(1,0,0);
    u.addScaledVector(t,-u.dot(t)).normalize();
    const v=t.clone().cross(u);
    return loop(n,a=>at[i].clone().addScaledVector(u,p[3]*Math.cos(a)).addScaledVector(v,p[3]*Math.sin(a)).toArray());
  });
}

// Every thrown torch reuses one model. Scene cleanup disposes whatever it removes, which would
// drop the shader programs still used by the torch in hand, so these stay for the app's lifetime.
const keep=resource=>{resource.dispose=()=>{};return resource;};
const stickMat=keep(new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide,toneMapped:false}));
const shellMat=keep(new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.BackSide,toneMapped:false}));
const coreMat=keep(new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false}));
const sparkMat=keep(new THREE.MeshBasicMaterial({color:0xff9a24,toneMapped:false}));
let haloMat;
function flameHalo() {
  if(haloMat) return new THREE.Sprite(haloMat);
  const size=32, data=new Uint8Array(size*size*4);
  for(let i=0;i<size*size;i++) {
    const r=Math.hypot(i%size-15.5,Math.floor(i/size)-15.5)/15.5;
    data.set([255,122,30,Math.round(150*Math.max(0,1-r)**2)],i*4);
  }
  const map=new THREE.DataTexture(data,size,size);
  map.colorSpace=THREE.SRGBColorSpace;
  map.magFilter=map.minFilter=THREE.LinearFilter;
  map.needsUpdate=true;
  haloMat=keep(new THREE.SpriteMaterial({map,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false}));
  return new THREE.Sprite(haloMat);
}

// One curling tongue along +Y, fat near the root and pinched into a hooked tip.
function tongue(face,{x=0,z=0,y=0,h,r,lean=0,leanZ=0,curl=0,tones,n=6}) {
  const profile=[[0,.42],[.13,.88],[.29,1],[.48,.76],[.67,.45],[.84,.2],[1,.012]];
  const path=profile.map(([u,k])=>[
    x+lean*u*u+curl*Math.sin(u*Math.PI*1.7)*r, y+h*u, z+leanZ*u*u+curl*.5*Math.sin(u*Math.PI*1.3)*r, r*k,
  ]);
  skin(face,tube(path,n),i=>tones[Math.min(tones.length-1,Math.floor(i*tones.length/6))]);
}

// Nested shells: the outer two show only their far walls, so every view angle
// reads as a pale core inside orange inside a red rim.
function createFlame() {
  const flame=new THREE.Group();
  flame.name='flame';
  const shell=batch(flame,shellMat), core=batch(flame,coreMat);
  const rim=[0xff5a12,0xf83c10,0xe9270f], mid=[0xffb01f,0xff8f16,0xff7412], hot=[0xfffbe0,0xffef9a,0xffd23c];
  tongue(shell.face,{h:.62,r:.19,lean:-.05,curl:.34,tones:rim,n:7});
  tongue(shell.face,{x:.1,z:.03,y:.02,h:.42,r:.1,lean:.13,curl:-.3,tones:rim});
  tongue(shell.face,{x:-.1,z:-.03,y:.02,h:.37,r:.098,lean:-.15,curl:.3,tones:rim});
  tongue(shell.face,{x:.01,z:-.09,y:.01,h:.33,r:.085,leanZ:-.12,curl:.2,tones:mid});
  tongue(shell.face,{x:-.01,z:.09,y:.01,h:.35,r:.085,leanZ:.12,curl:-.2,tones:mid});
  tongue(shell.face,{y:.015,h:.48,r:.142,lean:-.025,curl:.3,tones:mid,n:7});
  tongue(shell.face,{x:.085,y:.03,h:.29,r:.07,lean:.08,curl:-.2,tones:mid});
  tongue(shell.face,{x:-.085,y:.03,h:.25,r:.068,lean:-.09,curl:.2,tones:mid});
  tongue(core.face,{y:.02,h:.39,r:.085,lean:-.02,curl:.32,tones:hot});
  for(const m of [shell.finish(),core.finish()]) m.castShadow=m.receiveShadow=false;
  for(const [x,y,z,s] of [[.19,.5,.03,.024],[-.2,.43,-.05,.03]]) {
    const spark=new THREE.Mesh(new THREE.OctahedronGeometry(s),sparkMat);
    spark.position.set(x,y,z);spark.scale.y=1.7;
    flame.add(spark);
  }
  const halo=flameHalo();
  halo.position.y=.22;halo.scale.setScalar(1.15);
  flame.add(halo);
  return flame;
}

let model;
function buildTorch() {
  const g=new THREE.Group(), stick=batch(g,stickMat);
  const wood=[0x8a4a26,0x75391f], head=[0x5b2d1d,0x6d3822];
  skin(stick.face,tube([[0,0,-.3,.032],[0,0,.27,.042]]),(i,j)=>mix(wood,i,j));
  skin(stick.face,tube([[0,0,.25,.03],[0,0,.27,.07],[0,0,.37,.092],[0,0,.385,.02]],7),(i,j)=>mix(head,i,j));
  stick.finish().receiveShadow=false;
  g.add(createFlame());
  g.traverse(part=>{if(part.isMesh) keep(part.geometry);});
  return g;
}

// The torch points along +Z. In flight the fire streams back over the handle.
export function createTorchMesh({flying=false}={}) {
  model??=buildTorch();
  const torch=model.clone(), flame=torch.getObjectByName('flame');
  flame.position.z=flying?.46:.35;
  flame.rotation.x=flying?-Math.PI/2:Math.PI/2;
  return torch;
}

// Soft cloth: indexed sheets with shared normals, merged into one mesh. `sway` is how far wind moves a vertex.
function sculpt(parent,material) {
  const pos=[], nor=[], col=[], sway=[], index=[], tint=new THREE.Color();
  const e1=new THREE.Vector3(), e2=new THREE.Vector3();
  function sheet(U,V,at,paint,{closed=true,wind=null}={}) {
    const cols=closed?U:U+1, base=pos.length/3, points=[], tris=[], middle=new THREE.Vector3();
    for(let j=0;j<=V;j++) for(let i=0;i<cols;i++) {
      const u=i/U, v=j/V, p=new THREE.Vector3(...at(u,v)), [hex,shade=1]=paint(u,v,p);
      points.push(p);middle.add(p);
      tint.setHex(hex).multiplyScalar(shade);
      pos.push(p.x,p.y,p.z);col.push(tint.r,tint.g,tint.b);sway.push(wind?wind(u,v):0);
    }
    middle.divideScalar(points.length);
    for(let j=0;j<V;j++) for(let i=0;i<U;i++) {
      const a=j*cols+i, b=j*cols+(i+1)%cols, c=a+cols, d=b+cols;
      tris.push([a,c,b],[b,c,d]);
    }
    // Coincident points share one normal, which closes seams and poles.
    const keys=points.map(p=>p.toArray().map(x=>Math.round(x*2e3)).join()), sums=new Map(keys.map(k=>[k,new THREE.Vector3()]));
    let outward=0;
    for(const [a,b,c] of tris) {
      const n=e1.subVectors(points[b],points[a]).cross(e2.subVectors(points[c],points[a])).clone();
      outward+=n.dot(e2.subVectors(points[a],middle));
      for(const k of new Set([keys[a],keys[b],keys[c]])) sums.get(k).add(n);
    }
    const side=outward<0?-1:1;
    for(const n of sums.values()) n.normalize().multiplyScalar(side);
    for(const k of keys) nor.push(...sums.get(k).toArray());
    for(const [a,b,c] of tris) index.push(base+a,base+(side>0?b:c),base+(side>0?c:b));
  }
  function blob([x,y,z],[rx,ry,rz],hex,U=9,V=5) {
    sheet(U,V,(u,v)=>{
      const a=u*TAU, b=(v-.5)*Math.PI;
      return [x+rx*Math.cos(b)*Math.cos(a),y+ry*Math.sin(b),z+rz*Math.cos(b)*Math.sin(a)];
    },(u,v)=>[hex,.78+.3*v]);
  }
  // Points are [x,y,z,width,thickness?]; the section is an ellipse square to the path.
  function limb(points,U,V,paint,{wind=null,across=null}={}) {
    const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(p[0],p[1],p[2])));
    const last=points.length-1;
    sheet(U,V,(u,v)=>{
      const f=v*last, i=Math.min(last-1,Math.floor(f)), k=smooth(0,1,f-i);
      const w=points[i][3]+(points[i+1][3]-points[i][3])*k;
      const t0=points[i][4]??points[i][3], t1=points[i+1][4]??points[i+1][3], h=t0+(t1-t0)*k;
      const c=curve.getPoint(v), t=curve.getTangent(v);
      const x=across?new THREE.Vector3(...across):Math.abs(t.x)>.8?new THREE.Vector3(0,0,1):new THREE.Vector3(1,0,0);
      x.addScaledVector(t,-x.dot(t)).normalize();
      const y=t.clone().cross(x), a=u*TAU;
      return c.addScaledVector(x,w*Math.cos(a)).addScaledVector(y,h*Math.sin(a)).toArray();
    },paint,{wind});
  }
  // Hard props keep one normal per face.
  function hard(rings,paint) {
    skin((hex,a,b,c,d)=>{
      const quad=[a,b,c,c,d,a].map(p=>new THREE.Vector3(...p));
      for(let k=0;k<6;k+=3) {
        const n=e1.subVectors(quad[k+1],quad[k]).cross(e2.subVectors(quad[k+2],quad[k])).normalize();
        tint.setHex(hex);
        for(let q=0;q<3;q++) {
          index.push(pos.length/3);
          pos.push(...quad[k+q].toArray());nor.push(n.x,n.y,n.z);col.push(tint.r,tint.g,tint.b);sway.push(0);
        }
      }
    },rings,paint);
  }
  function finish() {
    const g=new THREE.BufferGeometry();
    for(const [name,data,size] of [['position',pos,3],['normal',nor,3],['color',col,3],['sway',sway,1]])
      g.setAttribute(name,new THREE.Float32BufferAttribute(data,size));
    g.setIndex(index);
    g.userData.smooth=true;
    const mesh=new THREE.Mesh(g,material);
    mesh.castShadow=mesh.receiveShadow=true;
    parent.add(mesh);
    return mesh;
  }
  return {sheet,blob,limb,hard,finish};
}

// Lambert cloth lit by the torch it carries: warm wrap light near the flame, blue in the shade.
// Broad mottling in object space keeps the smooth surfaces from looking like plastic.
function clothMaterial(uniforms) {
  const material=new THREE.MeshLambertMaterial({vertexColors:true,toneMapped:false});
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms);
    shader.vertexShader='attribute float sway;\nuniform float clothTime;\nvarying vec3 clothAt;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      clothAt=position;
      transformed.x+=sway*.075*sin(clothTime*2.3+position.y*5.);
      transformed.z+=sway*.06*(1.+sin(clothTime*1.7+position.y*4.));`);
    shader.fragmentShader=`uniform vec4 torchLight;
      varying vec3 clothAt;
      float grain(vec3 p){return fract(sin(dot(p,vec3(12.99,78.23,37.72)))*4375.85);}
      float mottle(vec3 p){
        vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(mix(grain(i),grain(i+vec3(1,0,0)),f.x),mix(grain(i+vec3(0,1,0)),grain(i+vec3(1,1,0)),f.x),f.y),
          mix(mix(grain(i+vec3(0,0,1)),grain(i+vec3(1,0,1)),f.x),mix(grain(i+vec3(0,1,1)),grain(i+vec3(1,1,1)),f.x),f.y),f.z);
      }
      `+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 toFlame=(viewMatrix*vec4(torchLight.xyz,1.)).xyz+vViewPosition;
      float gap=length(toFlame);
      float warm=torchLight.w*clamp((dot(normal,toFlame/gap)+.4)/1.4,0.,1.)/(1.+gap*gap*1.5);
      float edge=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
      outgoingLight=outgoingLight*.88+diffuseColor.rgb*(vec3(1.,.56,.2)*warm+vec3(.13,.09,.12));
      outgoingLight+=vec3(.05,.1,.22)*min(vec3(1.),diffuseColor.rgb*3.)*edge*edge*edge*(1.-min(1.,warm));
      outgoingLight*=.87+.26*mottle(clothAt*9.);
      #include <opaque_fragment>`);
  };
  return material;
}

// Angle runs around the body; the face looks toward -Z.
const front=a=>Math.max(0,-Math.sin(a)), back=a=>Math.max(0,Math.sin(a));
const lumps=(a,b,seed)=>1+.06*Math.sin(a*9+seed)+.045*Math.sin(a*14+b*2+seed*2);

// Fleece roll around a closed loop. `at(a)` gives the centre and the outward direction; `across` is the other axis.
function fleece(sheet,at,across,wide,deep,seed=0,U=32) {
  sheet(U,6,(u,v)=>{
    const a=u*TAU, b=v*TAU, [c,o]=at(a), k=lumps(a,b,seed);
    return [0,1,2].map(q=>c[q]+o[q]*wide*k*Math.cos(b)+across[q]*deep*k*Math.sin(b));
  },(u,v)=>[cream,.94+.09*Math.sin(u*TAU*9+seed)]);
}

// The cape is a wide bell, so the bundled figure reads as a triangle under a big head.
const capeAt=(a,v,grow=0)=>{
  const hem=.4-.05*back(a)+.02*Math.cos(3*a+1), gather=Math.cos(7*a+.4)+.5*Math.cos(11*a+1.7);
  const r=along([[0,.545],[.3,.5],[.62,.39],[1,.25]],v)*(1+.05*(1-v)*gather)+grow;
  return [r*Math.cos(a),hem+(1.02-hem)*v,r*.9*Math.sin(a)];
};
function buildBody({sheet,blob,limb,hard}) {
  for(const s of [-1,1]) blob([s*.17,.1,-.09],[.135,.115,.2],glove,10,6);
  sheet(26,5,(u,v)=>{
    const a=u*TAU, r=along([[0,.32],[.2,.42],[.4,.44],[1,.38]],v)*(1+.05*(1-v)*Math.cos(8*a));
    return [r*Math.cos(a),along([[0,.27],[.2,.17],[.4,.22],[1,.56]],v),r*.9*Math.sin(a)];
  },(u,v)=>[wine,(v<.3?.5:1.05-.5*v)*(1+.16*Math.cos(8*u*TAU))]);
  sheet(34,7,(u,v)=>{
    const a=u*TAU;
    if(v>0) return capeAt(a,(v-1/7)*7/6);
    const [x,y,z]=capeAt(a,0);return [x*.86,y+.05,z*.86];
  },(u,v)=>v===0?[lining,1]:[v<.2?stitch:red,(1.04-.1*v)*(1+.16*(1-v)*Math.cos(7*u*TAU+.4))*(1-.5*smooth(.74,1,v))]);
  // A fleece placket closes the cape a little off centre.
  const seam=-Math.PI/2-.2;
  limb([.0,.3,.6,.86].map(v=>[...capeAt(seam,v,.012),.062,.032]),9,7,(u,v)=>[cream,.97-.35*smooth(.7,1,v)],{across:[1,0,0]});
  // The free arm peeks out from under the cape.
  limb([[-.33,.72,-.12,.1],[-.42,.56,-.24,.125],[-.4,.5,-.33,.12]],10,4,()=>[red,.85]);
  limb([[-.415,.535,-.27,.1],[-.41,.515,-.31,.15],[-.395,.49,-.36,.15],[-.385,.475,-.39,.09]],10,5,u=>[cream,.95+.08*Math.sin(u*TAU*4)]);
  blob([-.37,.45,-.44],[.1,.105,.115],glove,10,6);
  blob([-.285,.475,-.46],[.04,.055,.045],glove,8,5);
  // Spare torches strapped across the back.
  for(const [x,y,lean] of [[.06,.05,0],[.18,.02,.05],[.29,-.03,.1]]) {
    const at=(k,r)=>[x+k*(.17+lean),.42+y+k*.5,.55-k*.1,r];
    hard(tube([at(0,.004),at(.01,.034),at(.72,.036)],6),(i,j)=>mix([0x8d5230,0x75401f],i,j));
    hard(tube([at(.66,.04),at(.72,.07),at(.98,.078),at(1.1,.05),at(1.12,.004)],7),(i,j)=>i===2?0xe8bd76:mix([0xcf9a58,0xb87f43],i,j));
  }
  limb([[-.42,.66,.2,.03,.045],[-.1,.63,.5,.03,.045],[.28,.61,.54,.03,.045],[.5,.62,.2,.03,.045]],6,8,()=>[0x5a3322,1],{across:[0,0,1]});
}

function buildScarf({sheet,limb}) {
  // One broad cloth wound twice and pushed up to the eyes. The section is a flattened band, cut by slanting
  // creases; a round section reads as lips. The amber panel runs through both turns at the front.
  const seam=[4.02,5.62], groove=(x,w)=>Math.exp(-x*x/w);
  for(const [y,R,thick,tall,phase] of [[.925,.36,.085,.13,0],[1.085,.392,.095,.135,2.2]]) {
    const at=(a,v)=>{
      const b=(v-.5)*TAU, c=Math.cos(b), n=Math.sin(b), f=front(a);
      const crease=.3*groove(b-.45-.7*Math.sin(a+phase),.05)+.26*groove(b+.55-.6*Math.sin(a*2+1+phase),.045);
      const r=R+thick*(Math.sign(c)*Math.abs(c)**.6*(1-(c>0?crease:0))+.12*Math.sin(a*5+phase))+.03*f*f;
      return [[r*Math.cos(a),y+.02*Math.sin(a*2+phase)-.015*f*f+tall*n,-.045+r*Math.sin(a)],1-.75*crease];
    };
    for(const [from,to,U,tone] of [[seam[0],seam[1],14,amber],[seam[1],seam[0]+TAU,24,cream]])
      sheet(U,12,(u,v)=>at(from+(to-from)*u,v)[0],(u,v)=>[tone,at(from+(to-from)*u,v)[1]*(.88+.12*Math.sin((v-.5)*TAU))],{closed:false});
  }
  limb([[-.16,1.04,.3,.075,.055],[-.29,.98,.46,.1,.048],[-.38,.8,.58,.115,.034],[-.44,.6,.65,.12,.03],[-.52,.42,.73,.13,.028],[-.53,.4,.735,.1,.01]],8,12,
    (u,v)=>[v>.55&&v<.7||v>.8&&v<.93?amber:cream,.9+.14*Math.sin(u*TAU)],{wind:(u,v)=>v*v,across:[1,.1,-.25]});
}

const EYE_Y=.33;
const onFace=(x,y)=>-.1-.235*Math.sqrt(Math.max(0,1-(x/.35)**2-((y-.29)/.29)**2));
function buildHead({sheet}) {
  // A slouchy hood pulled low: the brim presses on the brow, the crown is broad, the tail slumps behind.
  const rows=[ // z, y, rx, ry, tilt, x
    [-.02,.29,.004,.004,0,0],[-.05,.29,.35,.28,0,0],[-.29,.23,.345,.27,0,0],[-.29,.25,.375,.34,0,0],[-.17,.31,.415,.39,0,0],
    [0,.35,.425,.385,.05,0],[.15,.365,.385,.355,.2,.005],[.27,.375,.29,.275,.4,.02],[.37,.36,.195,.185,.8,.05],[.44,.29,.125,.115,1.2,.085],
    [.475,.19,.083,.078,1.45,.115],[.48,.09,.055,.053,1.6,.135],[.475,.03,.03,.03,1.65,.14],
  ];
  const ease=(a,rim)=>rim*(.17*Math.cos(a)**2+.17*Math.max(0,-Math.sin(a)));
  sheet(26,rows.length-1,(u,v)=>{
    const j=Math.round(v*(rows.length-1)), [z,y,rx,ry,tilt,x]=rows[j], a=u*TAU+Math.PI/2;
    const rim=j<2?0:j<4?1:j===4?.5:0, slack=smooth(5,9,j);
    const w=1+.055*slack*Math.cos(5*a+.8)+.016*Math.cos(4*a+j);
    const h=ry*w*Math.sin(a);
    return [x+rx*w*Math.cos(a),y+h*Math.cos(tilt),z+h*Math.sin(tilt)+ease(a,rim)];
  },(u,v)=>{
    const j=Math.round(v*(rows.length-1)), a=u*TAU+Math.PI/2;
    if(j<3) return [lining,j===2?.7:.3];
    return [red,(.9+.16*Math.sin(a))*(1+.14*smooth(5,9,j)*Math.cos(5*a+.8))];
  });
  fleece(sheet,a=>[[.345*Math.cos(a),.25+.318*Math.sin(a),-.3+ease(a,1)],[Math.cos(a),Math.sin(a),.3]],[0,0,1],.066,.085,1,34);
  sheet(14,4,(u,v)=>{
    const r=v*.97, x=.35*r*Math.cos(u*TAU), y=.29+.29*r*Math.sin(u*TAU);
    return [x,y,onFace(x,y)];
  },()=>[voidFace,1]);
  // Snow settles on the crown in one soft, uneven drift.
  sheet(20,4,(u,v)=>{
    const a=u*TAU, t=(1-v)*(.72+.12*Math.sin(3*a+.6)+.09*Math.sin(5*a+2)), lift=1+.085*smooth(0,.5,v)-.03;
    return [.425*lift*Math.sin(t)*Math.cos(a),.35+.39*lift*Math.cos(t),.03+.33*lift*Math.sin(t)*Math.sin(a)];
  },(u,v)=>[snow,.86+.14*v]);
}
// Upright eyes sit close together in the gap between brim and scarf, wrapped around the face for the profile.
function buildEyes({sheet}) {
  const dot=(x0,y0,rx,ry,lift,paint)=>sheet(16,3,(u,v)=>{
    const x=x0+v*rx*Math.cos(u*TAU), y=y0+v*ry*Math.sin(u*TAU);
    return [x,y-EYE_Y,onFace(x,y)-lift];
  },paint);
  for(const s of [-1,1]) {
    dot(s*.108,EYE_Y,.052,.08,.006,(u,v)=>[v<.9?0xffe04f:0xffc02e,1]);
    dot(s*.108+.013,EYE_Y+.032,.018,.024,.012,()=>[0xfffbe0,1]);
  }
}

const HEAD=1.17;
// Sculpting takes several milliseconds, so every torchbearer shares one set of shapes.
let shapes;
function sculptShapes() {
  const bench=new THREE.Group();
  const shape=(...builders)=>{
    const clay=sculpt(bench);
    for(const build of builders) build(clay);
    return keep(clay.finish().geometry);
  };
  const ember=batch(bench);
  skin(ember.face,tube([[0,.01,0,.012],[0,-.03,0,.05],[0,-.045,0,.052],[0,-.05,0,.03]],6),()=>0x3b2a2c);
  skin(ember.face,tube([[0,-.045,0,.03],[0,-.085,0,.062],[0,-.125,0,.05],[0,-.18,0,.004]],6),(i,j)=>[[0xffc24a,0xffa92e],[0xfff0a8,0xffd560],[0xff9a2c,0xff7a1c]][i][j%2]);
  return {
    body:shape(buildBody,buildScarf), head:shape(buildHead), eyes:shape(buildEyes), sleeve:shape(buildSleeve),
    ember:keep(ember.finish().geometry),
  };
}
function buildSleeve({limb,blob}) {
  limb([[-.04,-.06,.04,.1],[.09,.02,-.07,.135],[.17,.15,-.17,.14],[.185,.2,-.2,.12]],11,6,(u,v)=>[red,.8+.25*v]);
  limb([[.175,.165,-.18,.11],[.185,.205,-.2,.165],[.195,.25,-.225,.165],[.2,.275,-.235,.09]],12,6,u=>[cream,.95+.08*Math.sin(u*TAU*4)]);
  blob([.215,.345,-.265],[.105,.115,.105],glove,10,6);
  blob([.135,.36,-.31],[.042,.062,.047],glove,8,5);
}

// Cloth carries its own wind and torchlight, so two figures on screen cannot share it.
// Scene cleanup disposes it; that returns it here with its shader still compiled.
const spareCloth=[];
function takeCloth() {
  const spare=spareCloth.pop();
  if(spare) {spare.spare=false;return spare;}
  const uniforms={clothTime:{value:0},torchLight:{value:new THREE.Vector4()}};
  const cloth={uniforms,material:clothMaterial(uniforms),spare:false};
  cloth.material.dispose=()=>{if(!cloth.spare){cloth.spare=true;spareCloth.push(cloth);}};
  return cloth;
}
const glowMat=keep(new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,toneMapped:false}));

export function createTorchbearer(prop) {
  shapes??=sculptShapes();
  const {uniforms,material}=takeCloth();
  const root=new THREE.Group(), torso=new THREE.Group(), head=new THREE.Group(), arm=new THREE.Group();
  const eyes=new THREE.Group(), charm=new THREE.Group();
  root.add(torso);torso.add(head,arm);head.add(eyes,charm);
  const wear=(parent,shape,paint=material)=>{
    const mesh=new THREE.Mesh(shape,paint);
    mesh.castShadow=mesh.receiveShadow=paint===material;
    parent.add(mesh);
  };
  wear(torso,shapes.body);wear(head,shapes.head);wear(arm,shapes.sleeve);
  wear(eyes,shapes.eyes,glowMat);wear(charm,shapes.ember,glowMat);
  head.position.set(0,.92,-.03);
  head.scale.setScalar(HEAD);
  eyes.position.y=EYE_Y;
  // A live ember hangs from the tip of the hood.
  charm.position.set(.142,.03,.475);
  const spark=flameHalo();
  spark.position.y=-.1;spark.scale.setScalar(.42);
  charm.add(spark);
  arm.position.set(.31,.82,-.1);
  const reach=1.05;
  if(prop) {
    prop.position.set(.225,.42,-.29);
    // Tip the +Z handle upright, leaning out and ahead.
    prop.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),new THREE.Vector3(.3,.9,-.34).normalize());
    prop.scale.setScalar(reach);
    arm.add(prop);
  }
  const fire=prop?.getObjectByName('flame'), at=new THREE.Vector3();
  let swing=0;
  return {root,triggerThrow(){swing=1;},useLeftHand(){torso.scale.x*=-1;},update(dt,t){
    uniforms.clothTime.value=t;
    swing=Math.max(0,swing-dt*3.2);
    const follow=Math.sin(swing*Math.PI), late=Math.sin(Math.min(1,swing*1.35)*Math.PI);
    const breath=Math.sin(t*2.2);
    torso.scale.y=Math.abs(torso.scale.x)*(1+.012*breath);
    torso.rotation.set(-.16*follow,-.16*follow,.012*Math.sin(t*1.1));
    head.rotation.set(.02*breath+.12*late,.09*Math.sin(t*.7),.03*Math.sin(t*1.1+.5));
    charm.rotation.set(.5*late+.1*Math.sin(t*2.9),0,.16*Math.sin(t*2.3));
    const blink=t%3.9;
    eyes.scale.y=blink<.14?Math.max(.08,Math.abs(blink-.07)/.07):1;
    arm.rotation.x=.03*Math.sin(t*2.3)-1.15*follow;
    const held=Math.max(0,1-swing/.35);
    if(prop) {
      prop.visible=swing<.35;
      prop.scale.setScalar(reach*(.3+.7*held));
    }
    if(fire) {
      fire.scale.set(1+.06*Math.sin(t*13),1+.1*Math.sin(t*10)+.06*Math.sin(t*23),1+.06*Math.cos(t*11));
      fire.rotation.y=.35*Math.sin(t*3.1);
      fire.updateWorldMatrix(true,false);
      fire.localToWorld(at.set(0,.2,0));
      uniforms.torchLight.value.set(at.x,at.y,at.z,held*(3.7+.22*Math.sin(t*10)+.12*Math.sin(t*23)));
    }
  }};
}
