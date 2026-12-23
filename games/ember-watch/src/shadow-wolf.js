import * as THREE from '../node_modules/three/build/three.module.min.js';
import { keep } from './soft-mesh.js';

// Sheet 03, +Z forward. Coordinates are in the standing bind pose. All the
// plates, paws and tufts share one skin, including the flexible brush.
const ink = 0x161933, shade = 0x232947, coat = 0x303858;
const violet = 0x5565b0, iris = 0x7989df, dusk = 0x384681;
let sharedSkin,sharedEyes;
const tailRoot = -.47;

function sculpt(bones) {
  const pos = [], colors = [], joints = [], weights = [];
  const seams = new Map();
  const tint = new THREE.Color();
  // A patch can cross a joint. Assign weights to the shared edge itself so
  // that the silhouette stays closed when the two bones move apart.
  function point(bone,x,y,z,next = bone,t = 0,light = 1) {
    return [x,y,z,bones.indexOf(bone),bones.indexOf(next),t,light];
  }
  function face(color,...polygon) {
    tint.setHex(color);
    for(let i = 2;i<polygon.length;i++) {
      for(const vertex of [polygon[0],polygon[i-1],polygon[i]]) {
        const [x,y,z,a,b,t,light] = vertex;
        if(!seams.has(vertex))seams.set(vertex,[]);
        seams.get(vertex).push(pos.length/3);
        pos.push(x,y,z);
        colors.push(tint.r*light,tint.g*light,tint.b*light);
        joints.push(a,b,0,0);
        weights.push(1-t,t,0,0);
      }
    }
  }
  function loft(rings,paint) {
    for(let i = 1;i<rings.length;i++) {
      const a = rings[i-1],b = rings[i];
      for(let j = 0;j<a.length;j++) {
        const k = (j+1)%a.length;
        face(paint(i-1,j),a[j],a[k],b[k],b[j]);
      }
    }
  }
  function finish() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    g.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(joints,4));
    g.setAttribute('skinWeight',new THREE.Float32BufferAttribute(weights,4));
    g.computeVertexNormals();
    // Soften only the shared vertices of each lock or muscle. Preserve hard
    // ridges and separate overlapping parts, including the mirrored halves.
    const normals = g.attributes.normal;
    const sum = new THREE.Vector3();
    for(const indices of seams.values()) {
      const group = indices.map(i=>new THREE.Vector3().fromBufferAttribute(normals,i));
      group.forEach((normal,j)=>{
        sum.copy(normal);
        for(const n of group) {
          const dot = normal.dot(n);
          if(Math.abs(dot)>.24)sum.addScaledVector(n,Math.sign(dot));
        }
        sum.normalize().lerp(normal,.27).normalize();
        normals.setXYZ(indices[j],sum.x,sum.y,sum.z);
      });
    }
    return keep(g);
  }
  return {point,face,loft,finish};
}

function head({point,face},skull,ears) {
  for(const s of [-1,1]) {
    const p = (x,y,z,tone = 1)=>point(skull,s*x,y,z,skull,0,tone);
    const peak = p(0,1.417,.63), crown = p(.16,1.315,.807), brow = p(0,1.12,1.046);
    const temple = p(.331,1.195,.745), side = p(.269,1.02,.756,.79), cheek = p(.186,.933,.89,.74);
    const back = p(.232,1.16,.573), nape = p(0,1.24,.548), throat = p(0,.879,.806);
    const bridge = p(0,1.006,1.108), lip = p(.094,.916,1.083);
    const a = p(.065,.993,1.092,.89), b = p(.105,1.094,1.018);
    const c = p(.237,1.156,.87,.76), d = p(.185,1.037,.933,.85);
    // Continuous brow and cheek planes meet at the rim of the inset eye.
    const mid = p(0,1.332,.86);
    face(iris,peak,crown,mid);
    face(s>0 ? 0x7886d5 : 0x6e7fce,mid,crown,brow);
    face(violet,peak,nape,back,crown);
    face(0x374061,crown,temple,c,b,brow);
    face(coat,brow,b,a,bridge);
    face(shade,temple,side,d,c);
    face(0x292f50,d,side,cheek,lip,a);
    face(0x11162e,a,b,d);
    face(0x10152c,d,b,c);
    face(shade,cheek,throat,lip);
    face(coat,crown,back,temple);
    face(shade,back,side,temple);
    face(ink,back,nape,throat,cheek,side);
    const tuft = p(.346,1.179,.545), lower = p(.28,1.057,.634);
    face(coat,temple,back,tuft);
    face(0x30395a,temple,tuft,side);
    face(shade,side,tuft,back,lower);
    face(0x292e50,side,lower,cheek);
    face(shade,back,lower,cheek);
    // Wedge muzzle, recessed mouth line and a small triangular nose.
    const nose = p(0,.972,1.217), wing = p(.056,.964,1.215), jaw = p(.058,.873,1.16);
    const chin = p(0,.853,1.139), mouth = p(.072,.907,1.174);
    face(0x374261,bridge,a,wing,nose);
    face(coat,a,lip,mouth,wing);
    face(ink,mouth,lip,p(.096,.921,1.083),p(.074,.915,1.174));
    face(shade,mouth,lip,jaw);
    face(shade,jaw,lip,throat,chin);
    face(coat,nose,wing,mouth,jaw,chin,p(0,.897,1.208));
    const tip = p(0,.945,1.247), bottom = p(0,.897,1.208);
    face(0x444961,nose,wing,tip);
    face(0x13162a,tip,wing,bottom);
    face(ink,wing,mouth,bottom);
    // Folded pinna, with the rear ridge swept back from the brow.
    const e = (x,y,z)=>point(ears[s>0 ? 1 : 0],s*x,y,z);
    const apex = e(.261,1.604,.377), rim = e(.329,1.337,.536);
    const root = e(.153,1.193,.795), inside = e(.092,1.285,.675), rear = e(.205,1.198,.49);
    const fold = e(.201,1.306,.617);
    face(0x161a33,apex,rim,fold);
    face(0x212748,fold,rim,root);
    face(0x2c345a,inside,apex,fold,root);
    face(shade,inside,rear,apex);
    face(0x202641,apex,rear,rim);
    face(ink,root,rim,rear,inside);
  }
}

function eyeGeometry() {
  const pos = [];
  for(const s of [-1,1]) {
    const v = (x,y,z)=>[s*x,y-1.14,z-.92];
    const a = v(.074,1.004,1.092), b = v(.108,1.084,1.036);
    const c = v(.224,1.147,.897), d = v(.166,1.041,.976);
    const high = v(.126,1.099,1.019), low = v(.185,1.061,.945);
    pos.push(...a,...b,...d,...d,...b,...high,...d,...high,...low,...low,...high,...c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.computeVertexNormals();
  return keep(g);
}

// A broad root, a raised spine and a short hooked end. The underside is
// shaded separately so that overlapping locks still read at battle scale.
function mantle({face,point},chest,neck,skull) {
  for(const s of [-1,1]) {
    const p = (x,y,z,light = 1)=>point(chest,s*x,y,z,neck,Math.max(0,Math.min(.85,(z-.38)*2)),light);
    function lock(A,B,C,D,E,F,top,base) {
      const [a,b,c,d,e,f] = [A,B,C,D,E,F].map((v,i)=>p(...v,[.65,.52,.58,1.08,1.18,.48][i]));
      // A convex outside edge and a tucked-in return keep the lock broad
      // through the middle without adding another point to the silhouette.
      const arc = p(E[0]*.57+D[0]*.43+.006,E[1]*.57+D[1]*.43+.018,E[2]*.47+D[2]*.53,1.13);
      const fold = p(C[0]*.48+D[0]*.52,C[1]*.48+D[1]*.52-.024,C[2]*.48+D[2]*.52,.63);
      face(top,a,b,e);
      face(base,b,c,fold,e);
      face(base,fold,d,arc,e);
      face(top,a,e,arc,d);
      face(dusk,b,a,f,c);
      face(0x303972,c,f,d,fold);
      face(dusk,f,a,d);
    }
    // Hood across the nape and two descending tiers over the shoulders.
    function cape(height,depth,width,drop,top) {
      const root = p(0,height+.071,depth+.448,.58), crest = p(0,height,depth+.139,1.1);
      const ridge = p(width*.64,height-.045,depth+.235);
      const tip = p(width,height-drop,depth-.027), edge = p(width*.88,height-drop*.57,depth+.378,.61);
      const under = p(0,height-.062,depth+.172,.6);
      face(top,root,ridge,crest);
      face(violet,root,edge,ridge);
      face(top,crest,ridge,tip);
      face(violet,tip,ridge,edge);
      face(0x313869,crest,tip,under);
      face(dusk,under,tip,edge,root);
    }
    cape(1.068,.008,.349,.118,0x6174c5);
    cape(1.157,.057,.367,.138,0x5d6cbb);
    cape(1.244,.181,.239,.087,iris);
    lock([.136,1.296,.625],[.219,1.219,.682],[.281,1.123,.502],[.366,1.196,.156],
      [.299,1.245,.453],[.145,1.123,.425],iris,0x4b5aa5);
    lock([.187,1.205,.617],[.248,1.177,.772],[.31,1.01,.63],[.454,1.094,.272],
      [.372,1.131,.541],[.196,.971,.397],0x7586df,0x505fab);
    lock([.136,1.185,.634],[.271,1.114,.79],[.268,.856,.556],[.348,.92,.133],
      [.375,1.074,.385],[.221,.938,.386],0x7184db,0x4e60b1);
    lock([.115,1.088,.741],[.231,1.031,.807],[.251,.807,.644],[.471,.775,.214],
      [.403,.924,.523],[.215,.804,.399],0x6476c8,0x4758a6);
    lock([.088,1.031,.761],[.201,.964,.827],[.224,.676,.651],[.397,.562,.257],
      [.388,.79,.473],[.187,.685,.385],violet,0x4756a0);
    lock([.085,.998,.73],[.173,.944,.818],[.121,.635,.719],[.194,.541,.557],
      [.246,.788,.742],[.164,.65,.52],0x4c5ca4,dusk);
    // Dark throat framing a single ice-blue chevron.
    const chin = point(skull,0,.933,.954,skull,0,.48), collar = p(.249,.957,.701,.5);
    const v = p(0,.606,.829), wing = p(.149,.753,.8);
    const end = p(0,.47,.755), corner = p(.061,.534,.747), tip = p(0,.344,.639);
    face(0x1d2341,chin,collar,wing,v);
    face(0x9fdaff,v,wing,corner,end);
    face(0x252c50,wing,collar,corner);
    face(shade,end,corner,tip);
    face(ink,corner,collar,p(.193,.578,.415),tip);
    face(ink,tip,p(.193,.578,.415),p(0,.546,.344));
  }
}

function torso({point,loft,face},pelvis,spine,chest,neck,skull) {
  // z, back, flank, belly, half width, saddle depth, joint weights
  const rows = [
    [-.579,.832,.79,.718,.106,.046,pelvis],
    [-.436,.942,.766,.554,.241,.095,pelvis],
    [-.214,.926,.77,.586,.211,.132,pelvis,spine,.63],
    [.069,.967,.717,.526,.239,.207,spine,chest,.38],
    [.361,1.074,.735,.444,.283,.222,chest],
    [.545,1.166,.773,.465,.282,.19,chest,neck,.42],
    [.698,1.243,.899,.641,.235,.145,neck,skull,.29],
    [.844,1.223,1.021,.882,.17,.128,skull],
  ];
  const rings = rows.map(([z,top,y,bottom,w,depth,a,b,mix])=>{
    const p = (x,h)=>point(a,x*w,h,z,b,mix,h<top-depth ? .69 : 1);
    return [p(0,top),p(.73,top-.04),p(1,top-depth),p(.94,y-.043),p(.65,bottom+.036),
      p(0,bottom),p(-.65,bottom+.036),p(-.94,y-.043),p(-1,top-depth),p(-.73,top-.04)];
  });
  face(shade,...rings[0]);
  face(ink,...rings[rings.length-1]);
  loft(rings,(_,j)=>[violet,0x455398,coat,shade,ink,ink,shade,coat,0x455398,violet][j]);
}

function tail({point,loft},bones) {
  // One continuous surface. The jagged borders between the two dark tiers
  // and the ice tip are shared rings, never overlapping cones.
  const rings = [
    [-.054,.091,.033,0],[.084,.123,.091,0],[.206,.154,.158,.061],
    [.315,.171,.155,0],[.452,.191,.179,.089],[.65,.135,.138,0],[.841,0,0,0],
  ].map(([z,w,h,notch])=>Array.from({length:12},(_,j)=>{
    const u = j*Math.PI/6;
    const d = z+notch*(j%3===0 ? -.44 : 1);
    const f = Math.min(3,Math.max(0,d/.22)),i = Math.floor(f);
    return point(bones[i],w*Math.sin(u),.88+h*Math.cos(u),tailRoot-d,bones[i+1],f-i,i===0 ? .62 : 1);
  }));
  loft(rings,(i,j)=>{
    const k = Math.min(j,11-j);
    if(i>=4)return [0xa3dfff,0x8ed1ff,0x81c2ff,0x72aeef,0x6599e1,0x5c8dd0][k];
    if(i===2)return [dusk,dusk,0x3e4b89,0x374379,0x28305a,shade][k];
    return [violet,0x4a59a2,0x445398,dusk,0x2c3569,shade][k];
  });
}

const ankle = .105;
function leg({point,loft,face},{hip,knee,paw,side,front}) {
  const x = side*(front ? .207 : .19), z = front ? .484 : -.388;
  const rows = front ? [
    [.845,.421,.043,.053,0],[.732,.429,.106,.151,0],[.557,.442,.134,.168,0],
    [.4,.399,.105,.116,.45],[.291,.438,.088,.094,1],[.197,.465,.082,.089,1],[.097,z,.08,.084,1],
  ]:[
    [.888,-.309,.06,.066,0],[.779,-.285,.135,.176,0],[.653,-.256,.159,.196,0],
    [.465,-.249,.128,.153,.31],[.327,-.404,.092,.097,.94],[.198,-.395,.085,.09,1],[.097,z,.086,.09,1],
  ];
  const ring = (n,at)=>Array.from({length:n},(_,j)=>at(Math.sin(j*2*Math.PI/n),Math.cos(j*2*Math.PI/n)));
  const rings = rows.map(([y,center,w,h,t],i)=>ring(8,(u,v)=>{
    if(i===rows.length-1)return point(paw,x+u*w,y,center+v*h);
    if(i===rows.length-2)return point(knee,x+u*w,y,center+v*h,paw,.34,.88);
    const tone = (front&&y>.65 ? .58 : y<.36 ? .85 : 1.1)*(.81+.24*v);
    return point(hip,x+u*w,y,center+v*h,knee,t,tone);
  }));
  face(coat,...rings[0]);
  loft(rings,(i,j)=>[coat,0x2e3557,0x262c4c,shade,shade,0x262c4c,0x2e3557,coat][j]);
  // A common padded palm and three separately rounded, grounded toes.
  function pad(offset,forward,rows) {
    const pads = rows.map(([y,w,h])=>ring(8,(u,v)=>
      point(paw,x+offset+u*w,y,z+forward+v*h,paw,0,.66+3.6*y)));
    loft(pads,(_,j)=>[coat,0x282e50,shade,shade,shade,shade,0x282e50,coat][j]);
    face(ink,...pads[0]);
    face(coat,...pads[pads.length-1]);
  }
  pad(0,.024,[[0,.113,.116],[.087,.115,.12],[.156,.078,.083]]);
  for(const i of [-1,0,1]) {
    pad(i*.076,.115-.014*Math.abs(i),[[0,.047,.087],[.069,.05,.084],[.138,.037,.047]]);
  }
}

function buildGeometry(bones,parts) {
  const {bHead,bChest,bNeck,bPelvis,bSpine,ears,limbs,brush} = parts;
  const clay = sculpt(bones);
  head(clay,bHead,ears);
  mantle(clay,bChest,bNeck,bHead);
  torso(clay,bPelvis,bSpine,bChest,bNeck,bHead);
  tail(clay,brush);
  for(const limb of limbs)leg(clay,limb);
  return clay.finish();
}

export function buildShadowWolf(rig,bones,eyeMat) {
  const [bPelvis,bSpine,bChest,bNeck,bHead,...brush] = bones;
  const joints = bones.slice();
  function joint(parent,x,y,z) {
    const b = new THREE.Bone();
    b.position.set(x,y,z);
    parent.add(b);
    joints.push(b);
    return b;
  }
  const ears = [joint(bHead,-.19,.154,-.237),joint(bHead,.19,.154,-.237)];
  const limbs = [];
  for(const front of [true,false])for(const side of [-1,1]) {
    const hip = front ? joint(bChest,side*.207,-.113,.027) : joint(bPelvis,side*.19,-.04,.179);
    const knee = front ? joint(hip,0,-.397,-.028) : joint(hip,0,-.335,.014);
    const paw = front ? joint(knee,0,ankle-.4,.085) : joint(knee,0,ankle-.465,-.121);
    limbs.push({front,side,hip,knee,paw});
  }
  brush[0].position.z = tailRoot-bPelvis.position.z;
  for(const b of brush.slice(1))b.position.set(0,0,-.22);
  rig.add(bPelvis);
  rig.updateMatrixWorld(true);
  const paint = new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide,toneMapped:false});
  // Keep the local indigo visible on the unlit side of the moonlit battlefield.
  paint.onBeforeCompile = shader=>{
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>',
      'outgoingLight += diffuseColor.rgb * 0.34;\n#include <opaque_fragment>');
  };
  if(!sharedSkin)sharedSkin = buildGeometry(joints,{bHead,bChest,bNeck,bPelvis,bSpine,ears,limbs,brush});
  const mesh = new THREE.SkinnedMesh(sharedSkin,paint);
  mesh.name = 'ShadowWolf';
  mesh.bind(new THREE.Skeleton(joints));
  mesh.castShadow = true;
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0,.8,0),2.25);
  rig.add(mesh);

  const headGroup = new THREE.Group();
  bHead.add(headGroup);
  eyeMat.color.setHex(0x88dfff);
  eyeMat.emissive.setHex(0x607d87);
  eyeMat.toneMapped = false;
  eyeMat.side = THREE.DoubleSide;
  headGroup.add(new THREE.Mesh(sharedEyes ??= eyeGeometry(),eyeMat));
  const animate = motion({rig,bPelvis,bSpine,bChest,bNeck,bHead,limbs,brush,ears});
  animate(0,'idle',{});
  return {headGroup,paint,animate};
}

// Offsets are relative to the standing pose. Counter-rotate the paws so
// extending the leg doesn't turn the toes up toward the camera.
function motion({rig,bPelvis,bSpine,bChest,bNeck,bHead,limbs,brush,ears}) {
  // Work in rig space so that a lane's position, heading and scale never
  // enter the foot contact calculation.
  const chest = new THREE.Matrix4(), lower = new THREE.Matrix4();
  const rotation = new THREE.Quaternion(), axis = new THREE.Vector3(1,0,0);
  const sole = new THREE.Vector3();
  let phase = 0;
  return (dt,mode,extra)=>{
    const run = mode==='run', attack = mode==='leap'||mode==='pounce';
    const preview = mode==='leap'||(mode==='pounce' && extra.progress==null);
    phase+=dt*(run ? (extra.speed??11.5) : preview ? .72 : 2.4);
    const t = preview ? phase%1 : THREE.MathUtils.clamp(extra.progress??0,0,1);
    const launch = attack ? THREE.MathUtils.clamp((t-.30)/.22,0,1) : 0;
    const crouch = attack ? Math.sin(Math.min(1,t/.30)*Math.PI/2)*(1-launch) : 0;
    const flight = attack ? Math.max(0,(t-.52)/.48) : 0;
    const stretch = run ? Math.sin(phase) : launch;
    const breath = run||attack ? 0 : Math.sin(phase);
    const bob = run ? .045*Math.sin(phase*2-1.7) : .008*breath;
    rig.position.y = .42*(launch-flight)+1.15*Math.sin(flight*Math.PI);
    rig.rotation.x = -.32*launch+.48*flight;
    bPelvis.position.y = .84-.16*crouch+bob;
    bPelvis.rotation.x = run ? .071*Math.cos(phase) : .135*crouch;
    bSpine.rotation.x = run ? -.08*Math.cos(phase) : .039*crouch;
    bChest.rotation.x = run ? .05*Math.cos(phase) : -.12*crouch;
    bNeck.rotation.x = .46*Math.abs(stretch)+.11*crouch+.018*breath;
    bHead.rotation.x = -.323*Math.abs(stretch)-.16*crouch;
    bHead.rotation.y = breath*.068;
    bPelvis.updateMatrix();
    bSpine.updateMatrix();
    bChest.updateMatrix();
    chest.multiplyMatrices(bPelvis.matrix,bSpine.matrix).multiply(bChest.matrix);
    for(const limb of limbs) {
      const {hip,knee,paw,front,side} = limb;
      const stride = phase+side*.34+(front ? .13 : -.29);
      const swing = run ? Math.sin(stride) : launch;
      const tuck = run ? Math.max(0,-Math.cos(stride)) : 0;
      hip.position.z = (front ? .027 : .179)+side*(front ? .059 : .088)*(1-launch);
      hip.rotation.z = side*(crouch*(front ? .65 : .405)+.21*launch);
      hip.rotation.x = front ? -1.13*swing+.25*tuck-.22*crouch : 1.19*swing-.12*tuck+.29*crouch;
      knee.rotation.x = front ? -.084*swing+.58*tuck-.25*crouch : .132*swing-.54*tuck-.65*crouch;
      hip.updateMatrix();
      knee.updateMatrix();
      lower.multiplyMatrices(front ? chest : bPelvis.matrix,hip.matrix).multiply(knee.matrix);
      rotation.setFromRotationMatrix(lower);
      const toe = front ? .45*Math.abs(swing) : 2.47*Math.max(0,swing);
      paw.quaternion.setFromAxisAngle(axis,toe).premultiply(rotation.invert());
      paw.position.set(0,ankle-(front ? .4 : .465),front ? .085 : -.121);
      sole.copy(paw.position).applyMatrix4(lower);
      // Support switches from the sole to the curved toe during push-off.
      const c = Math.cos(toe), s = Math.sin(toe);
      const contact = Math.max(ankle*c+.202*s,(ankle-.069)*c+.199*s,(ankle-.138)*c+.162*s);
      if((!run && launch===0) || sole.y<contact) {
        sole.y = contact;
        paw.position.copy(sole.applyMatrix4(lower.invert()));
      }
    }
    // The tail hangs close to the hocks when alert and lifts as a whole in flight.
    const lift = run ? .92+.08*Math.sin(phase) : launch;
    brush[0].rotation.x = -.717+lift*.932+.045*breath+.24*crouch;
    brush[0].rotation.y = (run ? .105*Math.cos(phase) : .09*breath)-crouch*1.16;
    for(let i = 1;i<brush.length;i++) {
      brush[i].rotation.x = -.13+.036*crouch+(run ? .075*Math.sin(phase-i*.55) : 0);
      brush[i].rotation.y = -crouch*.26;
    }
    ears[0].rotation.z = .042*breath;
    ears[1].rotation.z = -.035*breath;
  };
}
