import * as THREE from '../node_modules/three/build/three.module.min.js';
import { keep } from './soft-mesh.js';

// The pack wolf of the cover art, +Z forward: slit eyes under a heavy brow, bared teeth and
// raised hackles. Coordinates are in the standing bind pose, and everything shares one skin.
const ink = 0x161933, shade = 0x232947, coat = 0x303858;
const violet = 0x5565b0, iris = 0x7989df, dusk = 0x384681;
const gum = 0x6d2038, fang = 0xf4f7ff, claw = 0x0a0c16, frost = 0x4fd8f5;
let sharedSkin,sharedEyes,sharedGlow;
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

function head({point,face},skull,jaw,ears) {
  for(const s of [-1,1]) {
    const p = (x,y,z,tone = 1)=>point(skull,s*x,y,z,skull,0,tone);
    const peak = p(0,1.352,.6), mid = p(0,1.27,.86), brow = p(0,1.112,1.062), crown = p(.148,1.27,.79);
    const temple = p(.322,1.182,.735), side = p(.262,1.02,.756,.79), cheek = p(.186,.94,.885,.74);
    const back = p(.232,1.16,.573), nape = p(0,1.24,.548), throat = p(0,.872,.806);
    const bridge = p(0,1.022,1.112);
    // The brow juts forward and shades a narrow eye that slants up to the temple.
    const inner = p(.043,1.056,1.122), ridge = p(.137,1.113,1.062), outer = p(.27,1.196,.872);
    const a = p(.068,1.006,1.092,.89), b = p(.098,1.047,1.064), c = p(.238,1.143,.878,.76), d = p(.168,1.046,.972,.85);
    face(violet,peak,crown,mid);
    face(s>0 ? 0x4d5ca6 : 0x455398,mid,crown,brow);
    face(0x455398,peak,nape,back,crown);
    face(coat,crown,temple,outer,ridge);
    face(0x3b4570,crown,ridge,inner,brow);
    face(0x3b4570,brow,inner,bridge);
    face(ink,inner,ridge,b);
    face(ink,ridge,outer,c,b);
    face(ink,inner,b,a,bridge);
    face(coat,outer,temple,c);
    face(0x11162e,a,b,d);
    face(0x10152c,d,b,c);
    face(shade,temple,side,d,c);
    face(coat,crown,back,temple);
    face(shade,back,side,temple);
    // Upper muzzle. The lip curls over the teeth and leaves the gum showing.
    const nose = p(0,.99,1.262), wing = p(.056,.972,1.254), curl = p(.098,.962,1.118);
    const lip = p(.066,.93,1.216), corner = p(.132,.925,.985), front = p(0,.932,1.24);
    face(0x39446c,bridge,a,curl,wing,nose);
    face(0x2b6d92,a,d,curl);
    face(0x292f50,d,side,cheek,corner,curl);
    face(coat,curl,lip,wing);
    face(shade,wing,lip,front);
    face(gum,curl,corner,p(.108,.914,.985),p(.082,.918,1.118));
    face(gum,curl,p(.082,.918,1.118),p(.056,.912,1.2),lip);
    face(0x2a0d1c,front,lip,corner,p(0,.93,.9));
    face(shade,cheek,throat,corner);
    face(ink,back,nape,throat,cheek,side);
    const tip = p(0,.958,1.284), bottom = p(0,.925,1.25);
    face(0x444961,nose,wing,tip);
    face(0x0d1020,tip,wing,bottom);
    face(0x0d1020,wing,lip,bottom);
    // One long canine, then a row of shorter teeth back along the gum.
    const tooth = (x,z,w,h,lean = 0)=>{
      const t = p(x-.006,.92-h,z+lean), u = p(x,.93,z+w), v = p(x+.006,.93,z-w), q = p(x-.03,.93,z);
      face(fang,u,v,t);face(0xb9c6e6,v,q,t);face(fang,q,u,t);
    };
    tooth(.062,1.196,.022,.084,.01);
    tooth(.026,1.226,.013,.036);
    tooth(.084,1.132,.018,.05);
    tooth(.096,1.082,.017,.043);
    tooth(.107,1.034,.016,.034);
    // Hinged jaw: tongue, lower canines and a tufted chin.
    const m = (x,y,z,tone = 1)=>point(jaw,s*x,y,z,jaw,0,tone);
    const jl = m(.053,.905,1.184), jb = m(.118,.918,.965), chin = m(0,.842,1.176), jt = m(0,.9,1.2);
    const jaw0 = m(.1,.86,.93), under = m(0,.828,.93), beard = m(0,.79,1.075);
    face(coat,jt,jl,chin);
    face(coat,jl,jb,jaw0,chin);
    face(shade,chin,jaw0,beard);
    face(ink,beard,jaw0,under);
    face(gum,jt,jl,jb,m(0,.9,.93));
    face(0xc4506c,m(0,.924,1.15),m(.036,.914,1.13),m(.044,.912,.98),m(0,.924,.97));
    for(const [x,z,w,h] of [[.045,1.166,.018,.068],[.072,1.1,.014,.034],[.088,1.045,.013,.03]]) {
      const t = m(x,.905+h,z), u = m(x+.008,.898,z+w), v = m(x+.008,.898,z-w), q = m(x-.02,.898,z);
      face(fang,u,v,t);face(0xb9c6e6,v,q,t);face(fang,q,u,t);
    }
    // Ragged cheek ruff.
    const ruff = (root,low,tipAt,color)=>{
      const [r,l,t] = [root,low,tipAt].map(v=>p(...v)), k = p(root[0]*.3+low[0]*.3+tipAt[0]*.4,root[1]*.3+low[1]*.3+tipAt[1]*.4,root[2]*.3+low[2]*.3+tipAt[2]*.4+.05);
      face(color,r,k,t);face(shade,k,l,t);face(coat,r,l,k);
    };
    ruff([.3,1.2,.7],[.285,1.075,.74],[.445,1.14,.5],0x3d4a80);
    ruff([.275,1.09,.74],[.235,.965,.79],[.415,.985,.56],0x36416f);
    ruff([.225,.985,.8],[.15,.88,.84],[.31,.835,.66],coat);
    // Short ears, spread and swept back.
    const e = (x,y,z)=>point(ears[s>0 ? 1 : 0],s*x,y,z);
    const apex = e(.337,1.492,.4), rim = e(.352,1.262,.55);
    const root = e(.165,1.187,.79), inside = e(.1,1.262,.67), rear = e(.21,1.19,.49);
    const fold = e(.226,1.275,.625);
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
    const a = v(.07,1.007,1.094), b = v(.1,1.046,1.066);
    const c = v(.24,1.145,.882), d = v(.169,1.047,.976);
    const high = v(.148,1.078,1.012), low = v(.205,1.09,.932);
    pos.push(...a,...b,...d,...d,...b,...high,...d,...high,...low,...low,...high,...c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.computeVertexNormals();
  return keep(g);
}

// A soft bloom over each eye, fading to black for additive blending.
function glowGeometry() {
  const pos = [], colors = [], n = 10;
  for(const s of [-1,1]) {
    const at = (k,a)=>{
      const u = k*.17*Math.cos(a), v = k*.085*Math.sin(a);
      return [s*(.155+u*.72-v*.3),1.075+u*.5+v*.9-1.14,1.03-u*.8+v*.1-.92];
    };
    for(let i = 0;i<n;i++) {
      const u = i*2*Math.PI/n, v = (i+1)*2*Math.PI/n;
      pos.push(...at(0,0),...at(.5,u),...at(.5,v), ...at(.5,u),...at(1,u),...at(1,v), ...at(.5,u),...at(1,v),...at(.5,v));
      const hot = [.05,.27,.33], soft = [.012,.075,.095], none = [0,0,0];
      colors.push(...hot,...soft,...soft, ...soft,...none,...none, ...soft,...none,...soft);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  return {geometry:keep(g),material:keep(new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,toneMapped:false,fog:false}))};
}

// Raised fur along the neck and spine. Each spike is a four-sided blade with a frost-lit point.
function hackles({face,point},spine,chest,neck) {
  function ring(bone,next,mix,y,z,from,to,back,wide,angles) {
    for(const [deg,long = 1] of angles) {
      const a = deg*Math.PI/180, sx = Math.sin(a), cy = Math.cos(a);
      const at = (r,d,off,rise = 0)=>point(bone,sx*r+cy*off,y+cy*r-sx*off,z+d+rise,next,mix);
      const reach = from+(to-from)*long, sweep = -back*long, k = .52;
      const base = [at(from,0,-wide),at(from+.02,.07,0),at(from,0,wide),at(from-.03,-.09,0)];
      const neckR = from+(reach-from)*k, neckZ = sweep*k*.8;
      const collar = [at(neckR,neckZ,-wide*.6),at(neckR+.015,neckZ+.045,0),at(neckR,neckZ,wide*.6),at(neckR-.02,neckZ-.05,0)];
      const tip = at(reach,sweep,0);
      for(let i = 0;i<4;i++) {
        const j = (i+1)%4;
        face([0x5262b4,violet,dusk,0x303972][i],base[i],base[j],collar[j],collar[i]);
        face([frost,0x8beeff,0x2fa9d6,0x2a86b8][i],collar[i],collar[j],tip);
      }
    }
  }
  ring(neck,chest,.25,1.08,.6,.17,.44,.24,.1,[[0,1.06],[-27,.86],[31,.9],[-55,1],[59,.95],[-84,.84],[80,.88],[-112,.74],[108,.72]]);
  ring(chest,neck,.2,1.0,.42,.19,.45,.3,.105,[[-13,.94],[16,1.04],[-42,1],[45,.9],[-72,.84],[75,.92]]);
  ring(chest,spine,.25,.94,.2,.17,.4,.3,.095,[[3,1],[-29,.86],[33,.92],[-60,.78],[62,.72]]);
  ring(chest,spine,.5,.88,.0,.12,.31,.27,.075,[[-3,1],[-34,.76],[30,.8]]);
  ring(spine,chest,.1,.87,-.2,.08,.21,.22,.055,[[2,1]]);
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
    lock([.187,1.205,.617],[.248,1.177,.772],[.31,1.01,.63],[.454,1.094,.272],
      [.372,1.131,.541],[.196,.971,.397],0x4f5fae,0x3b4887);
    lock([.136,1.185,.634],[.271,1.114,.79],[.268,.856,.556],[.348,.92,.133],
      [.375,1.074,.385],[.221,.938,.386],0x4b5aa8,0x37447f);
    lock([.115,1.088,.741],[.231,1.031,.807],[.251,.807,.644],[.471,.775,.214],
      [.403,.924,.523],[.215,.804,.399],0x45549d,0x333f77);
    lock([.088,1.031,.761],[.201,.964,.827],[.224,.676,.651],[.397,.562,.257],
      [.388,.79,.473],[.187,.685,.385],0x3f4d92,0x303b70);
    lock([.085,.998,.73],[.173,.944,.818],[.121,.635,.719],[.194,.541,.557],
      [.246,.788,.742],[.164,.65,.52],0x4c5ca4,dusk);
    // Dark throat with a small, muted frost mark.
    const chin = point(skull,0,.933,.954,skull,0,.48), collar = p(.249,.957,.701,.5);
    const v = p(0,.655,.838), wing = p(.105,.745,.815);
    const end = p(0,.56,.79), corner = p(.043,.6,.785), tip = p(0,.344,.639);
    face(0x1d2341,chin,collar,wing,v);
    face(0x5a93c4,v,wing,corner,end);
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
    const reach = .115-.014*Math.abs(i);
    pad(i*.076,reach,[[0,.045,.08],[.06,.047,.078],[.12,.032,.042]]);
    const at = (u,y,v)=>point(paw,x+i*.08+u,y,z+reach+v);
    const l = at(-.021,.03,.066), r = at(.021,.03,.066), top = at(0,.074,.06), hook = at(i*.006,.006,.158);
    face(0x2b3047,top,l,hook);face(claw,top,hook,r);face(claw,l,r,hook);
  }
}

function buildGeometry(bones,parts) {
  const {bHead,bChest,bNeck,bPelvis,bSpine,jaw,ears,limbs,brush} = parts;
  const clay = sculpt(bones);
  head(clay,bHead,jaw,ears);
  mantle(clay,bChest,bNeck,bHead);
  hackles(clay,bSpine,bChest,bNeck);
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
  const jaw = joint(bHead,0,-.215,-.02);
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
  if(!sharedSkin)sharedSkin = buildGeometry(joints,{bHead,bChest,bNeck,bPelvis,bSpine,jaw,ears,limbs,brush});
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
  sharedGlow ??= glowGeometry();
  headGroup.add(new THREE.Mesh(sharedGlow.geometry,sharedGlow.material));
  // A slightly smaller skull keeps the wolf from looking like a pup.
  bHead.scale.setScalar(.94);
  const animate = motion({rig,bPelvis,bSpine,bChest,bNeck,bHead,jaw,limbs,brush,ears});
  animate(0,'idle',{});
  return {headGroup,paint,animate};
}

// Offsets are relative to the standing pose. Counter-rotate the paws so
// extending the leg doesn't turn the toes up toward the camera.
function motion({rig,bPelvis,bSpine,bChest,bNeck,bHead,jaw,limbs,brush,ears}) {
  // Work in rig space so that a lane's position, heading and scale never
  // enter the foot contact calculation.
  const chest = new THREE.Matrix4(), lower = new THREE.Matrix4();
  const rotation = new THREE.Quaternion(), axis = new THREE.Vector3(1,0,0);
  const sole = new THREE.Vector3();
  let phase = 0, gait = 0;
  return (dt,mode,extra)=>{
    const run = mode==='run', attack = mode==='leap'||mode==='pounce';
    const preview = mode==='leap'||(mode==='pounce' && extra.progress==null);
    phase+=dt*(run ? (extra.speed??11.5) : preview ? .72 : 2.4);
    const t = preview ? phase%1 : THREE.MathUtils.clamp(extra.progress??0,0,1);
    const launch = attack ? THREE.MathUtils.clamp((t-.30)/.22,0,1) : 0;
    const crouch = attack ? Math.sin(Math.min(1,t/.30)*Math.PI/2)*(1-launch) : 0;
    const flight = attack ? Math.max(0,(t-.52)/.48) : 0;
    // Ease between running and the other poses instead of snapping.
    gait = THREE.MathUtils.clamp(gait+(run ? dt : -dt)/.09,0,1);
    const beat = gait*Math.sin(phase), roll = gait*Math.cos(phase);
    const breath = attack ? 0 : (1-gait)*Math.sin(phase);
    // The body rises and falls once per stride; twice reads as frantic.
    const bob = .05*beat+.008*breath;
    rig.position.y = .42*(launch-flight)+1.15*Math.sin(flight*Math.PI);
    rig.rotation.x = -.32*launch+.48*flight;
    bPelvis.position.y = .84-.16*crouch+bob;
    bPelvis.rotation.x = .071*roll+.135*crouch;
    bSpine.rotation.x = -.08*roll+.039*crouch;
    bChest.rotation.x = .05*roll-.12*crouch;
    bNeck.rotation.x = .24*gait+.12*beat+.46*launch+.11*crouch+.018*breath;
    bHead.rotation.x = -.17*gait-.085*beat-.323*launch-.16*crouch;
    bHead.rotation.y = breath*.068;
    // Teeth show at a run; the jaw drops wide for the leap.
    jaw.rotation.x = .1+.025*breath+gait*(.16+.07*beat)+.2*crouch+.6*launch;
    bPelvis.updateMatrix();
    bSpine.updateMatrix();
    bChest.updateMatrix();
    chest.multiplyMatrices(bPelvis.matrix,bSpine.matrix).multiply(bChest.matrix);
    for(const limb of limbs) {
      const {hip,knee,paw,front,side} = limb;
      const stride = phase+side*.42+(front ? .13 : -.29);
      const swing = .8*gait*Math.sin(stride)+launch;
      const tuck = gait*Math.max(0,-Math.cos(stride));
      hip.position.z = (front ? .027 : .179)+side*(front ? .059 : .088)*(1-launch);
      hip.rotation.z = side*(crouch*(front ? .3 : .2)+.21*launch);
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
      if((!run && launch===0 && gait===0) || sole.y<contact) {
        sole.y = contact;
        paw.position.copy(sole.applyMatrix4(lower.invert()));
      }
    }
    // The tail hangs close to the hocks when alert and lifts as a whole in flight.
    const lift = .92*gait+.08*beat+launch;
    brush[0].rotation.x = -.717+lift*.932+.045*breath+.24*crouch;
    brush[0].rotation.y = (.105*roll+.09*breath)-crouch*.4;
    for(let i = 1;i<brush.length;i++) {
      brush[i].rotation.x = -.13+.036*crouch+gait*.075*Math.sin(phase-i*.55);
      brush[i].rotation.y = -crouch*.26;
    }
    ears[0].rotation.x = ears[1].rotation.x = -.16*gait-.3*Math.max(crouch,launch);
    ears[0].rotation.z = .042*breath;
    ears[1].rotation.z = -.035*breath;
  };
}
