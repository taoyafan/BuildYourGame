import * as THREE from '../node_modules/three/build/three.module.min.js';
import { batch } from './facets.js';

const TAU=Math.PI*2;
const cloak=0x8f2434, cape=0xd4472b, lining=0x4b1620, scarf=0xffa62e, scarfDark=0xc4661f, glove=0x4b2c25, boot=0x3a2420, voidFace=0x0b0a12;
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

// Lambert cloth with a little firelight in the shadows, a cool rim against the night, and a breeze on weighted vertices.
function clothMaterial(time) {
  const material=new THREE.MeshLambertMaterial({vertexColors:true,toneMapped:false});
  material.onBeforeCompile=shader=>{
    shader.uniforms.clothTime=time;
    shader.vertexShader='attribute float sway;\nuniform float clothTime;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      transformed.x+=sway*.075*sin(clothTime*2.3+position.y*5.);
      transformed.z+=sway*.06*(1.+sin(clothTime*1.7+position.y*4.));`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      float edge=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
      outgoingLight+=diffuseColor.rgb*vec3(.3,.15,.07)+vec3(.05,.085,.17)*edge*edge*edge;
      #include <opaque_fragment>`);
  };
  return material;
}

// Angle runs around the body; the face looks toward -Z.
const front=a=>Math.max(0,-Math.sin(a)), back=a=>Math.max(0,Math.sin(a));

function buildBody({sheet,blob,limb,hard}) {
  for(const s of [-1,1]) {
    blob([s*.15,.09,-.06],[.115,.1,.185],boot);
    blob([s*.15,.2,0],[.1,.12,.1],boot,10,5);
  }
  // Cloak: heavy folds gather at the hem and vanish under the cape; it parts at the front.
  const folds=a=>.6*Math.cos(6*a+.5)+.4*Math.cos(9*a+2.1);
  sheet(30,7,(u,v)=>{
    const a=u*TAU, y=along([[0,.28],[.1,.18],[.22,.22],[1,1.02]],v);
    let r=along([[0,.36],[.1,.44],[.22,.47],[.6,.37],[1,.22]],v)*(1+.12*(1-v)*(1-v)*folds(a));
    r-=.055*smooth(.86,.99,front(a))*(1-v);
    return [r*Math.cos(a),y+.022*Math.sin(3*a+1)*(1-v),r*.88*Math.sin(a)];
  },(u,v)=>{
    const a=u*TAU, open=front(a)>.955-.03*(1-v);
    return [open?lining:cloak,(.72+.42*v)*(1+.3*(1-v)*folds(a))];
  });
  // Short cape, longer at the back, hanging lower on the left. A burnt-orange stitched edge.
  sheet(28,5,(u,v)=>{
    const a=u*TAU, hem=.69-.13*back(a)**2-.05*Math.cos(a+2.6)+.018*Math.cos(7*a);
    const y=v<.16?hem+.03-v*.2:hem+(1.1-hem)*(v-.16)/.84;
    const r=along([[0,.4],[.16,.475],[.5,.42],[.82,.31],[1,.2]],v)*(1+.06*(1-v)*Math.cos(7*a+.4));
    return [r*Math.cos(a),y,r*.9*Math.sin(a)];
  },(u,v)=>[v<.3?0xf08a30:cape,v<.1?.5:(.8+.3*v)*(1+.14*(1-v)*Math.cos(7*u*TAU+.4))]);
  // Left arm hangs easy, hand resting on the cloak.
  limb([[-.27,.95,-.03,.09],[-.42,.79,-.1,.125],[-.43,.62,-.24,.145],[-.425,.6,-.26,.09]],10,6,(u,v)=>[v>.82?lining:cape,.72+.3*(1-v)]);
  blob([-.41,.55,-.31],[.085,.1,.095],glove);
  blob([-.335,.57,-.345],[.035,.055,.04],glove,8,5);
  // Spare torches strapped across the back.
  for(const [x,y,lean] of [[.05,.03,.0],[.17,.0,.05],[.28,-.05,.1]]) {
    const at=(k,r)=>[x+k*(.17+lean),.42+y+k*.5,.47-k*.05,r];
    hard(tube([at(0,.004),at(.01,.034),at(.72,.036)],6),(i,j)=>mix([0x8d5230,0x75401f],i,j));
    hard(tube([at(.66,.04),at(.72,.07),at(.98,.078),at(1.1,.05),at(1.12,.004)],7),(i,j)=>i===2?0xe8bd76:mix([0xcf9a58,0xb87f43],i,j));
  }
  limb([[-.36,.6,.3,.03,.045],[0,.62,.52,.03,.045],[.3,.6,.5,.03,.045],[.43,.62,.2,.03,.045]],6,8,()=>[0x5a3322,1],{across:[0,0,1]});
}

function buildScarf({sheet,limb}) {
  // Two slouching wraps. The top one dips under the chin and bunches unevenly.
  for(const [y,R,fat,dip,phase] of [[1.045,.265,.105,.05,0],[1.15,.262,.112,.045,2.2]]) {
    sheet(26,7,(u,v)=>{
      const a=u*TAU, b=v*TAU, f=front(a);
      const crease=.1*Math.sin(b*2+a*2+phase)+.075*Math.sin(a*6+phase+Math.sin(b));
      const q=fat*(1+crease+.24*f), r=R+q*Math.cos(b);
      return [r*Math.cos(a),y-dip*f*f+.02*Math.sin(a*2+phase)+q*.95*Math.sin(b),-.035+r*.97*Math.sin(a)];
    },(u,v)=>{
      const a=u*TAU,b=v*TAU;
      return [scarf,.8+.2*Math.sin(b)+.09*Math.sin(b*2+a*2+phase)];
    });
  }
  // The long tail is the silhouette in profile and from behind.
  limb([[-.13,1.12,.27,.07,.05],[-.24,1.04,.42,.095,.045],[-.32,.84,.52,.11,.032],[-.38,.62,.57,.115,.028],[-.45,.42,.65,.125,.026],[-.46,.4,.655,.1,.01]],8,10,
    (u,v)=>[v>.62&&v<.72||v>.8&&v<.9?scarfDark:scarf,.88+.16*Math.sin(u*TAU)],{wind:(u,v)=>v*v,across:[1,.1,-.25]});
}

const EYE_Y=.285;
const onFace=(x,y)=>-.11-.26*Math.sqrt(Math.max(0,1-(x/.325)**2-((y-.3)/.3)**2));
function buildHead({sheet,blob}) {
  // Hood: a round brim frames the face closely, the sides open for the profile, the tip slumps behind.
  const rows=[ // z, y, rx, ry, tilt, x
    [-.1,.31,.004,.004,0,0],[-.13,.31,.31,.3,0,0],[-.33,.295,.31,.285,0,0],[-.365,.3,.345,.325,0,0],[-.33,.31,.385,.365,0,0],
    [-.2,.33,.412,.392,0,0],[-.03,.355,.415,.4,.05,0],[.13,.385,.37,.37,.16,.005],[.26,.43,.28,.285,.3,.015],
    [.37,.465,.19,.19,.55,.035],[.46,.45,.12,.12,1,.06],[.515,.37,.08,.08,1.4,.085],[.53,.27,.055,.055,1.6,.105],[.525,.2,.03,.03,1.65,.115],
  ];
  sheet(22,rows.length-1,(u,v)=>{
    const j=Math.round(v*(rows.length-1)), [z,y,rx,ry,tilt,x]=rows[j], a=u*TAU+Math.PI/2;
    const up=Math.max(0,Math.sin(a)), down=Math.max(0,-Math.sin(a)), rim=j<2?0:j<6?1-Math.max(0,j-4)*.5:0, slack=smooth(6,10,j);
    const w=1+.05*slack*Math.cos(5*a+.8)+.012*Math.cos(4*a);
    const h=ry*w*Math.sin(a)+.012*up**5*rim;
    return [x+rx*w*Math.cos(a),y+h*Math.cos(tilt),z+h*Math.sin(tilt)-.03*up*up*rim+.085*Math.cos(a)**2*rim+.17*down*down*rim];
  },(u,v)=>{
    const j=Math.round(v*(rows.length-1)), a=u*TAU+Math.PI/2;
    if(j<3) return [lining,j===2?.9:.35];
    if(j===3) return [0xf08a30,1];
    return [cape,(.86+.2*Math.sin(a))*(1+.12*smooth(6,10,j)*Math.cos(5*a+.8))];
  });
  sheet(14,4,(u,v)=>{
    const r=v*.97, x=.325*r*Math.cos(u*TAU), y=.3+.3*r*Math.sin(u*TAU);
    return [x,y,onFace(x,y)];
  },()=>[voidFace,1]);
}
// Big upright eyes sit low and close, with a catchlight; they wrap around the face so one still shows in profile.
function buildEyes({sheet}) {
  const dot=(x0,y0,rx,ry,lift,paint)=>sheet(16,3,(u,v)=>{
    const x=x0+v*rx*Math.cos(u*TAU), y=y0+v*ry*Math.sin(u*TAU);
    return [x,y-EYE_Y,onFace(x,y)-lift];
  },paint);
  for(const s of [-1,1]) {
    dot(s*.118,EYE_Y,.066,.092,.006,(u,v)=>[v<.9?0xffd95e:0xffbe3d,1]);
    dot(s*.118+.02,EYE_Y+.037,.021,.027,.012,()=>[0xfffdf0,1]);
  }
}
function buildBlush({sheet}) {
  for(const s of [-1,1]) sheet(12,3,(u,v)=>{
    const x=s*.212+v*.044*Math.cos(u*TAU), y=.2+v*.025*Math.sin(u*TAU);
    return [x,y,onFace(x,y)-.005];
  },(u,v)=>[0xd9573a,1-.55*v]);
}

export function createTorchbearer(prop) {
  const time={value:0}, material=clothMaterial(time);
  const glow=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,toneMapped:false});
  const root=new THREE.Group(), torso=new THREE.Group(), head=new THREE.Group(), arm=new THREE.Group();
  const eyes=new THREE.Group(), charm=new THREE.Group();
  root.add(torso);torso.add(head,arm);head.add(eyes,charm);
  const body=sculpt(torso,material);
  buildBody(body);buildScarf(body);body.finish();
  head.position.set(0,1.06,-.03);
  const hood=sculpt(head,material);
  buildHead(hood);hood.finish();
  head.scale.setScalar(1.1);
  eyes.position.y=EYE_Y;
  const lids=sculpt(eyes,glow);
  buildEyes(lids);
  const cheeks=sculpt(head,glow);
  buildBlush(cheeks);
  for(const lit of [lids.finish(),cheeks.finish()]) lit.castShadow=lit.receiveShadow=false;
  // A live ember hangs from the tip of the hood.
  charm.position.set(.117,.2,.525);
  const ember=batch(charm,glow);
  skin(ember.face,tube([[0,.01,0,.012],[0,-.03,0,.05],[0,-.045,0,.052],[0,-.05,0,.03]],6),()=>0x3b2a2c);
  skin(ember.face,tube([[0,-.045,0,.03],[0,-.085,0,.062],[0,-.125,0,.05],[0,-.18,0,.004]],6),(i,j)=>[[0xffc24a,0xffa92e],[0xfff0a8,0xffd560],[0xff9a2c,0xff7a1c]][i][j%2]);
  ember.finish().castShadow=false;
  const spark=flameHalo();
  spark.position.y=-.1;spark.scale.setScalar(.42);
  charm.add(spark);

  arm.position.set(.27,.97,-.05);
  const sleeve=sculpt(arm,material);
  sleeve.limb([[-.02,-.03,.02,.09],[.13,.0,-.06,.12],[.215,.1,-.15,.135],[.245,.17,-.2,.15],[.24,.165,-.195,.08]],10,7,(u,v)=>[v>.86?lining:v>.72?0xf08a30:cape,.78+.25*v]);
  sleeve.blob([.26,.265,-.25],[.088,.098,.088],glove);
  sleeve.blob([.195,.275,-.29],[.038,.055,.042],glove,8,5);
  sleeve.finish();
  const reach=1;
  if(prop) {
    prop.position.set(.27,.33,-.275);
    // Tip the +Z handle upright, leaning a little out and ahead.
    prop.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),new THREE.Vector3(.3,.93,-.26).normalize());
    prop.scale.setScalar(reach);
    arm.add(prop);
  }
  const fire=prop?.getObjectByName('flame');
  let swing=0;
  return {root,triggerThrow(){swing=1;},useLeftHand(){torso.scale.x*=-1;},update(dt,t){
    time.value=t;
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
    if(prop) {
      prop.visible=swing<.35;
      prop.scale.setScalar(reach*(1-swing/.35*.7));
    }
    if(fire) {
      fire.scale.set(1+.06*Math.sin(t*13),1+.1*Math.sin(t*10)+.06*Math.sin(t*23),1+.06*Math.cos(t*11));
      fire.rotation.y=.35*Math.sin(t*3.1);
    }
  }};
}
