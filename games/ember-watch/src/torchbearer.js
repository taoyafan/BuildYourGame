import * as THREE from '../node_modules/three/build/three.module.min.js';
import { batch } from './facets.js';

const TAU=Math.PI*2;
const reds=[0xc9252b,0xb81f29,0xd6302f], hoodReds=[0xd42a2e,0xc02229,0xe03a34];
const cream=[0xf6d795,0xe9c27c], amber=[0xffb52e,0xf99a22];
const snow=[0xf4f8ff,0xd9e6fb], glove=0x4a2a22, gloveDark=0x35201f, voidFace=0x0d0c14, eye=0xffe566;
const mix=(tones,i,j)=>tones[(i*2+j)%tones.length];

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
const level=(y,rx,rz,z=0,n=10)=>loop(n,a=>[rx*Math.cos(a),y,z+rz*Math.sin(a)]);
const hoop=(z,y,rx,ry,tilt=0,x=0,n=12)=>loop(n,a=>[
  x+rx*Math.cos(a), y+ry*Math.sin(a)*Math.cos(tilt), z+ry*Math.sin(a)*Math.sin(tilt),
]);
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
function flameHalo() {
  const size=32, data=new Uint8Array(size*size*4);
  for(let i=0;i<size*size;i++) {
    const r=Math.hypot(i%size-15.5,Math.floor(i/size)-15.5)/15.5;
    data.set([255,122,30,Math.round(150*Math.max(0,1-r)**2)],i*4);
  }
  const map=new THREE.DataTexture(data,size,size);
  map.colorSpace=THREE.SRGBColorSpace;
  map.magFilter=map.minFilter=THREE.LinearFilter;
  map.needsUpdate=true;
  return new THREE.Sprite(keep(new THREE.SpriteMaterial({map,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false})));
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

function buildBody(body) {
  const {box,face}=body;
  for(const s of [-1,1]) {
    box(gloveDark,s*.14,.02,-.03,.19,.13,.32);
    box(glove,s*.14,.13,0,.17,.14,.2);
  }
  // Bell coat with a fur hem, then a short cape. Its cream edge reads from behind.
  skin(face,[level(.19,.4,.35),level(.5,.375,.325),level(.85,.33,.28),level(1.08,.24,.21)],(i,j)=>mix(reds,i,j));
  skin(face,[level(.17,.385,.335),level(.19,.43,.38),level(.27,.425,.372),level(.3,.385,.335)],(i,j)=>mix(cream,i,j));
  skin(face,[level(.7,.435,.36,.02),level(.88,.405,.335,.01),level(1.02,.33,.28),level(1.14,.22,.2)],(i,j)=>mix(reds,i+1,j));
  skin(face,[level(.665,.41,.335,.02),level(.675,.455,.38,.02),level(.735,.45,.375,.02),level(.755,.41,.34,.02)],(i,j)=>mix(cream,i,j));
  face(cream[0],[-.05,.27,-.374],[.05,.27,-.374],[.05,.7,-.335],[-.05,.7,-.335]);
  // Left arm rests across the coat.
  skin(face,tube([[-.3,.98,-.04,.1],[-.41,.8,-.16,.118],[-.33,.71,-.33,.112]]),(i,j)=>mix(reds,i,j));
  skin(face,tube([[-.35,.725,-.29,.12],[-.32,.7,-.35,.138],[-.29,.685,-.4,.125]]),(i,j)=>mix(cream,i,j));
  skin(face,tube([[-.3,.69,-.38,.075],[-.25,.68,-.46,.096],[-.19,.68,-.5,.07],[-.16,.68,-.51,.01]]),()=>glove);
}

function buildHead(head,eyes) {
  const {face}=head;
  // Hood runs front to back: rolled brim, wide crown, then a drooping tail with its pompom.
  skin(face,[
    hoop(-.21,.345,.33,.265),hoop(-.11,.375,.362,.325,.03),hoop(.05,.385,.36,.345,.1),
    hoop(.2,.355,.3,.295,.35),hoop(.31,.28,.21,.2,.8,.015),hoop(.385,.16,.13,.115,1.2,.04),hoop(.415,.03,.075,.065,1.5,.07),
  ],(i,j)=>mix(hoodReds,i,j));
  skin(face,tube([[.08,.06,.425,.02],[.08,.04,.425,.085],[.08,-.035,.425,.117],[.08,-.11,.425,.085],[.08,-.13,.425,.01]],8),(i,j)=>mix(cream,i,j));
  skin(face,[
    hoop(-.24,.33,.262,.182),hoop(-.325,.33,.28,.2),hoop(-.34,.335,.318,.245),
    hoop(-.27,.34,.352,.287),hoop(-.18,.35,.342,.28),
  ],(i,j)=>mix(cream,i,j));
  // The face is a dark dome set just behind the brim.
  skin(face,[hoop(-.23,.33,.285,.2),hoop(-.295,.33,.23,.16),hoop(-.325,.33,.125,.09),hoop(-.33,.33,0,0)],()=>voidFace);
  for(const s of [-1,1]) {
    const oval=loop(10,a=>{
      const x=s*.1+.043*Math.cos(a);
      return [x,.345+.077*Math.sin(a),-.345+Math.abs(x)*.12];
    });
    for(let j=1;j<9;j++) eyes.face(eye,oval[0],oval[j],oval[j+1]);
  }
  // Loose snow settled on the crown; its edges tuck back under the red cloth.
  const drift=[[-.13,.37,.355,.318,.3],[-.05,.38,.362,.335,.68],[.05,.385,.36,.345,.8],[.14,.37,.327,.318,.6],[.2,.355,.3,.29,.3]];
  const rows=drift.map(([z,y,rx,ry,span],i)=>Array.from({length:7},(_,k)=>{
    const q=k/3-1, edge=Math.abs(q)===1, a=Math.PI/2+q*span*(1+.2*((i+k)%2));
    const lift=edge||i===0||i===drift.length-1?-.012:.045-.012*Math.abs(q);
    return [(rx+lift)*Math.cos(a),y+(ry+lift)*Math.sin(a),z+.03*Math.sin(a)];
  }));
  for(let i=1;i<rows.length;i++) for(let k=0;k<6;k++)
    face(snow[(i+k)%2],rows[i-1][k],rows[i-1][k+1],rows[i][k+1],rows[i][k]);
}

function buildScarf(scarf) {
  // Amber across the mouth, cream around the sides and nape.
  const wrap=[level(1.02,.27,.25,-.02,12),level(1.06,.375,.36,-.045,12),level(1.15,.42,.41,-.07,12),level(1.25,.41,.405,-.075,12),level(1.3,.33,.33,-.07,12)];
  skin(scarf.face,wrap,(i,j)=>mix(j>=6&&j<=11&&Math.abs(j-8.5)<2?amber:cream,i,j));
}

export function createTorchbearer(prop) {
  const material=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide,toneMapped:false});
  const eyeMaterial=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,toneMapped:false});
  const root=new THREE.Group(), torso=new THREE.Group(), head=new THREE.Group(), arm=new THREE.Group();
  root.add(torso);torso.add(head,arm);
  const body=batch(torso,material);
  buildBody(body);buildScarf(body);body.finish();
  head.position.set(0,1.05,-.02);
  const skull=batch(head,material), eyes=batch(head,eyeMaterial);
  buildHead(skull,eyes);skull.finish();eyes.finish().castShadow=false;

  arm.position.set(.29,.98,-.05);
  const sleeve=batch(arm,material);
  skin(sleeve.face,tube([[-.02,-.02,.02,.1],[.1,.03,-.08,.125],[.17,.13,-.2,.115]]),(i,j)=>mix(reds,i,j));
  skin(sleeve.face,tube([[.155,.105,-.17,.115],[.175,.15,-.21,.14],[.19,.195,-.25,.125]]),(i,j)=>mix(cream,i,j));
  skin(sleeve.face,tube([[.185,.18,-.24,.075],[.2,.235,-.28,.102],[.21,.31,-.31,.098],[.21,.35,-.32,.03]]),(i,j)=>j%3?glove:gloveDark);
  sleeve.finish();
  const reach=.95;
  if(prop) {
    prop.position.set(.215,.3,-.32);
    // Tip the +Z handle upright, leaning a little out and ahead.
    prop.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),new THREE.Vector3(.1,.93,-.32).normalize());
    prop.scale.setScalar(reach);
    arm.add(prop);
  }
  const fire=prop?.getObjectByName('flame');
  let swing=0;
  return {root,triggerThrow(){swing=1;},useLeftHand(){torso.scale.x*=-1;},update(dt,t){
    swing=Math.max(0,swing-dt*3.2);
    const follow=Math.sin(swing*Math.PI);
    torso.position.y=Math.sin(t*2.6)*.012;
    torso.rotation.set(-.1*follow,-.13*follow,0);
    head.rotation.set(.025*Math.sin(t*2.6+.6),.07*Math.sin(t*.9),0);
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
