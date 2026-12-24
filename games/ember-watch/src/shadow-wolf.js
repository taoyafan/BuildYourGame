import * as THREE from '../node_modules/three/build/three.module.min.js';
import { keep } from './soft-mesh.js';
import { breeds, collarbone, throat } from './wolf-breeds.js';

// The common pack wolf and the skeleton of its specialists (wolf-breeds.js), +Z forward. It should read as a wolf first and a threat second: the menace is in
// the low head and hard stare, never in gore. Coordinates are the standing bind pose; everything shares one skin.
const ink = 0x161933, shade = 0x232947, coat = 0x303858;
const violet = 0x5565b0, iris = 0x7989df, dusk = 0x384681;
const maw = 0x1f1d42, fang = 0xe6ecff, claw = 0x141830, frost = 0x66c4ea, chill = 0x4b9fd0;
const sharedSkins = new Map();
let sharedEyes;
const tailRoot = -.47;

function sculpt(bones,breed) {
  let part = '', side = 1, dye = breed?.dye;
  const pos = [], colors = [], joints = [], weights = [];
  const seams = new Map();
  const tint = new THREE.Color();
  // A patch can cross a joint. Assign weights to the shared edge itself so
  // that the silhouette stays closed when the two bones move apart.
  function point(bone,x,y,z,next = bone,t = 0,light = 1) {
    if(dye)[x,y,z] = breed.mold(part,x,y,z,side);
    return [x,y,z,bones.indexOf(bone),bones.indexOf(next),t,light];
  }
  function face(color,...polygon) {
    tint.setHex(dye ? dye(color) : color);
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
  return {point,face,loft,finish,
    begin(name,facing = 1) {part = name;side = facing;},
    // The feature of a breed is built at its final shape and color.
    plain() {dye = null;}};
}

function head({point,face},skull,jaw,fangs,ears) {
  for(const s of [-1,1]) {
    const p = (x,y,z,tone = 1)=>point(skull,s*x,y,z,skull,0,tone);
    const peak = p(0,1.39,.63), crown = p(.158,1.296,.807), brow = p(0,1.108,1.056);
    const temple = p(.327,1.19,.745), side = p(.269,1.02,.756,.79), cheek = p(.186,.94,.89,.74);
    const back = p(.232,1.16,.573), nape = p(0,1.24,.548), throat = p(0,.872,.806);
    const bridge = p(0,1.01,1.118), lip = p(.092,.922,1.083);
    const a = p(.065,.997,1.098,.89), b = p(.107,1.082,1.034);
    const c = p(.236,1.147,.876,.76), d = p(.18,1.034,.938,.85);
    const mid = p(0,1.31,.86);
    face(0x6f7fd2,peak,crown,mid);
    face(s>0 ? 0x6c7bca : 0x6273bd,mid,crown,brow);
    face(violet,peak,nape,back,crown);
    // The brow drops into a dark socket, so the eye looks out from under it.
    face(0x333c60,crown,temple,c,b,brow);
    face(coat,brow,b,a,bridge);
    face(shade,temple,side,d,c);
    face(0x292f50,d,side,cheek,lip,a);
    face(0x181d3a,a,b,d);
    face(0x171c38,d,b,c);
    face(coat,crown,back,temple);
    face(shade,back,side,temple);
    face(ink,back,nape,throat,cheek,side);
    // One broad sweep of cheek fur.
    const tuft = p(.392,1.142,.5), lower = p(.268,.985,.68);
    face(coat,temple,back,tuft);
    face(0x343e66,temple,tuft,side);
    face(0x2b335a,side,tuft,lower);
    face(shade,side,lower,cheek);
    face(shade,tuft,back,lower);
    face(ink,back,cheek,lower);
    // Clean wedge muzzle.
    const nose = p(0,.976,1.24), wing = p(.056,.968,1.236), mouth = p(.07,.911,1.19);
    const front = p(0,.902,1.226), corner = p(.124,.93,.96);
    face(0x3a4568,bridge,a,wing,nose);
    face(coat,a,lip,mouth,wing);
    face(shade,lip,cheek,corner);
    face(shade,cheek,throat,corner);
    face(maw,front,mouth,lip,corner,p(0,.93,.92));
    const tip = p(0,.95,1.27), bottom = p(0,.905,1.232);
    face(0x444961,nose,wing,tip);
    face(0x13162a,tip,wing,bottom);
    face(0x1c2140,wing,mouth,bottom);
    // A single pair of canines on their own bone, drawn in while the mouth is shut.
    const q = (x,y,z)=>point(fangs,s*x,y,z), fx = .046, fz = 1.164;
    const low = q(fx-.003,.846,fz+.004), u = q(fx,.915,fz+.018), v = q(fx+.014,.915,fz-.013), w = q(fx-.014,.915,fz-.013);
    face(fang,u,v,low);face(0xa9b6dc,v,w,low);face(fang,w,u,low);
    const m = (x,y,z,tone = 1)=>point(jaw,s*x,y,z,jaw,0,tone);
    const jt = m(0,.9,1.212), jl = m(.067,.909,1.178), jm = m(.089,.92,1.078), jb = m(.12,.927,.957);
    const chin = m(0,.84,1.158), edge = m(.055,.858,1.142), jaw0 = m(.108,.864,.92), under = m(0,.838,.9);
    face(coat,jt,jl,edge,chin);
    face(shade,jl,jm,jb,jaw0,edge);
    face(ink,chin,edge,jaw0,under);
    face(0x2a2756,jt,jl,jm,jb,m(0,.918,.93));
    const e = (x,y,z)=>point(ears[s>0 ? 1 : 0],s*x,y,z);
    const apex = e(.283,1.558,.38), rim = e(.333,1.327,.536);
    const root = e(.155,1.19,.795), inside = e(.095,1.275,.675), rear = e(.205,1.198,.49);
    const fold = e(.206,1.298,.617);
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
    // Short and slanted, set inside the socket rather than filling it.
    const v = (x,y,z)=>[s*(.141+(x-.143)*.72+.004),1.062+(y-1.069)*.72-1.14,1.003+(z-1)*.72+.007-.92];
    const a = v(.074,1.004,1.092), b = v(.104,1.068,1.046);
    const c = v(.224,1.147,.897), d = v(.166,1.041,.976);
    const high = v(.14,1.092,1.01), low = v(.185,1.061,.945);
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
    const toward = (A,B,t)=>A.map((v,i)=>v+(B[i]-v)*t);
    // `glint` tints only the last stretch of a lock with cold light.
    function lock(A,B,C,D,E,F,top,base,glint) {
      const [a,b,c,d,e,f] = [A,B,C,D,E,F].map((v,i)=>p(...v,[.65,.52,.58,1.08,1.18,.48][i]));
      // A convex outside edge and a tucked-in return keep the lock broad
      // through the middle without adding another point to the silhouette.
      const arc = p(E[0]*.57+D[0]*.43+.006,E[1]*.57+D[1]*.43+.018,E[2]*.47+D[2]*.53,1.13);
      const fold = p(C[0]*.48+D[0]*.52,C[1]*.48+D[1]*.52-.024,C[2]*.48+D[2]*.52,.63);
      face(top,a,b,e);
      face(base,b,c,fold,e);
      if(glint) {
        const g0 = p(...toward(E,D,.72),1.05), g1 = p(...toward(C,D,.76),.9), g2 = p(...toward(A,D,.8),1.05);
        face(base,fold,g1,g0,arc,e);
        face(top,a,e,arc,g0,g2);
        face(glint,g2,g0,d);
        face(chill,g1,d,g0);
      } else {
        face(base,fold,d,arc,e);
        face(top,a,e,arc,d);
      }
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
      const c0 = [0,height,depth+.139], r0 = [width*.64,height-.045,depth+.235], t0 = [width,height-drop,depth-.027], e0 = [width*.88,height-drop*.57,depth+.378];
      const g0 = p(...toward(c0,t0,.76)), g1 = p(...toward(r0,t0,.62)), g2 = p(...toward(e0,t0,.72),.9);
      face(top,crest,ridge,g1,g0);
      face(violet,g2,g1,ridge,edge);
      face(frost,g0,g1,tip);
      face(chill,g1,g2,tip);
      face(0x313869,crest,tip,under);
      face(dusk,under,tip,edge,root);
    }
    // Broad tufts of nape fur rise between the ears; only their ends catch the light.
    function tuft(x,wide,height,z,back) {
      const at = (u,y,d,light)=>p(x+u,y,z+d,light), foot = 1.2;
      const ridge = at(0,foot+(height-foot)*.55,.05,1.1), end = at(x*.35,height,-back), k = .64;
      const l = at(-wide*.62,foot+(height-foot)*.5,-back*.3), r = at(wide*.62,foot+(height-foot)*.5,-back*.3);
      const lt = at(-wide*.2+x*.35*k,foot+(height-foot)*.8,-back*.68), rt = at(wide*.2+x*.35*k,foot+(height-foot)*.8,-back*.68);
      face(iris,at(-wide,foot,0,.7),at(0,foot,.09,.8),ridge,l);
      face(violet,at(0,foot,.09,.8),at(wide,foot,0,.7),r,ridge);
      face(iris,l,ridge,lt);face(violet,ridge,r,rt);face(iris,lt,ridge,rt);
      face(frost,lt,rt,end);
      face(dusk,at(-wide,foot,0,.6),l,lt,end,rt,r,at(wide,foot,0,.6));
    }
    if(s>0) tuft(0,.13,1.5,.6,.17);
    tuft(.135,.12,1.44,.54,.17);
    cape(1.068,.008,.349,.118,0x6174c5);
    cape(1.157,.057,.367,.138,0x5d6cbb);
    cape(1.244,.181,.239,.087,iris);
    lock([.136,1.296,.625],[.219,1.219,.682],[.281,1.123,.502],[.366,1.196,.156],
      [.299,1.245,.453],[.145,1.123,.425],iris,0x4b5aa5,frost);
    lock([.187,1.205,.617],[.248,1.177,.772],[.31,1.01,.63],[.454,1.094,.272],
      [.372,1.131,.541],[.196,.971,.397],0x6f80d6,0x4c5ba5,frost);
    lock([.136,1.185,.634],[.271,1.114,.79],[.268,.856,.556],[.348,.92,.133],
      [.375,1.074,.385],[.221,.938,.386],0x6475c6,0x4656a0,chill);
    lock([.115,1.088,.741],[.231,1.031,.807],[.251,.807,.644],[.471,.775,.214],
      [.403,.924,.523],[.215,.804,.399],0x5869b6,0x3f4f97);
    lock([.088,1.031,.761],[.201,.964,.827],[.224,.676,.651],[.397,.562,.257],
      [.388,.79,.473],[.187,.685,.385],violet,0x4756a0);
    lock([.085,.998,.73],[.173,.944,.818],[.121,.635,.719],[.194,.541,.557],
      [.246,.788,.742],[.164,.65,.52],0x4c5ca4,dusk);
    // Dark throat framing a single ice-blue chevron.
    const chin = point(skull,0,.933,.954,skull,0,.48), collar = p(.249,.957,.701,.5);
    const v = p(0,.64,.835), wing = p(.117,.748,.81);
    const end = p(0,.525,.778), corner = p(.049,.575,.772), tip = p(0,.344,.639);
    face(collarbone,chin,collar,wing,v);
    face(0x78b4e2,v,wing,corner,end);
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
  loft(rings,(i,j)=>i>3&&(j===4||j===5) ? throat : [violet,0x455398,coat,shade,ink,ink,shade,coat,0x455398,violet][j]);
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
    const l = at(-.022,.026,.062), r = at(.022,.026,.062), top = at(0,.062,.058), hook = at(i*.003,.012,.112);
    face(0x2b3047,top,l,hook);face(claw,top,hook,r);face(claw,l,r,hook);
  }
}

function buildGeometry(bones,parts,breed) {
  const {bHead,bChest,bNeck,bPelvis,bSpine,jaw,fangs,ears,limbs,brush} = parts;
  const clay = sculpt(bones,breed);
  clay.begin('head');
  head(clay,bHead,jaw,fangs,ears);
  clay.begin('mantle');
  mantle(clay,bChest,bNeck,bHead);
  clay.begin('torso');
  torso(clay,bPelvis,bSpine,bChest,bNeck,bHead);
  clay.begin('tail');
  tail(clay,brush);
  for(const limb of limbs) {
    clay.begin(limb.front ? 'foreleg' : 'hindleg',limb.side);
    leg(clay,limb);
  }
  if(breed) {
    clay.plain();
    breed.extras(clay,parts);
  }
  return clay.finish();
}

export function buildShadowWolf(rig,bones,eyeMat,name) {
  const breed = breeds[name];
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
  const jaw = joint(bHead,0,-.215,-.02), fangs = joint(bHead,0,-.225,.244);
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
  // Bind at natural size; the larger breeds scale the whole rig afterwards.
  const size = rig.scale.x;
  rig.scale.setScalar(1);
  rig.updateMatrixWorld(true);
  const paint = new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide,toneMapped:false});
  // Keep the local indigo visible on the unlit side of the moonlit battlefield.
  paint.onBeforeCompile = shader=>{
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>',
      'outgoingLight += diffuseColor.rgb * 0.34;\n#include <opaque_fragment>');
  };
  // Every wolf of a breed shares one skin; the joints always come in the same order.
  if(!sharedSkins.has(name))sharedSkins.set(name,buildGeometry(joints,{bHead,bChest,bNeck,bPelvis,bSpine,jaw,fangs,ears,limbs,brush},breed));
  const mesh = new THREE.SkinnedMesh(sharedSkins.get(name),paint);
  mesh.name = 'ShadowWolf';
  mesh.bind(new THREE.Skeleton(joints));
  mesh.castShadow = true;
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0,.8,0),2.25);
  rig.add(mesh);
  rig.scale.setScalar(size);

  const headGroup = new THREE.Group();
  bHead.add(headGroup);
  eyeMat.color.setHex(breed?.eye[0]??0x88dfff);
  eyeMat.emissive.setHex(breed?.eye[1]??0x40919f);
  eyeMat.toneMapped = false;
  eyeMat.side = THREE.DoubleSide;
  const eyes = new THREE.Mesh(sharedEyes ??= eyeGeometry(),eyeMat);
  if(breed) {
    const [x,y,z] = breed.mold('head',1,1.14,.92);
    eyes.scale.x = x;
    eyes.position.set(0,y-1.14,z-.92+.012);
  }
  headGroup.add(eyes);
  // A slightly smaller skull keeps the wolf from looking like a pup.
  bHead.scale.setScalar(.94);
  const animate = motion({rig,bPelvis,bSpine,bChest,bNeck,bHead,jaw,fangs,limbs,brush,ears},breed?.stoop??0);
  animate(0,'idle',{});
  return {headGroup,paint,animate};
}

// Offsets are relative to the standing pose. Counter-rotate the paws so
// extending the leg doesn't turn the toes up toward the camera.
function motion({rig,bPelvis,bSpine,bChest,bNeck,bHead,jaw,fangs,limbs,brush,ears},stoop) {
  // Work in rig space so that a lane's position, heading and scale never
  // enter the foot contact calculation.
  const chest = new THREE.Matrix4(), lower = new THREE.Matrix4();
  const rotation = new THREE.Quaternion(), axis = new THREE.Vector3(1,0,0);
  const sole = new THREE.Vector3();
  let phase = 0, gait = 0, cry = 0;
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
    // The howl lifts the throat first and holds it there with a slight tremor.
    cry = THREE.MathUtils.clamp(cry+(mode==='howl' ? dt : -dt)/.28,0,1);
    const call = cry*cry*(3-2*cry), quaver = call*.02*Math.sin(phase*9);
    const beat = gait*Math.sin(phase), roll = gait*Math.cos(phase);
    const breath = attack ? 0 : (1-gait)*Math.sin(phase);
    // The body rises and falls once per stride; twice reads as frantic.
    const bob = .05*beat+.008*breath;
    rig.position.y = .42*(launch-flight)+1.15*Math.sin(flight*Math.PI);
    rig.rotation.x = -.32*launch+.48*flight;
    bPelvis.position.y = .84-.16*crouch+bob;
    bPelvis.rotation.x = .071*roll+.135*crouch;
    bSpine.rotation.x = -.08*roll+.039*crouch;
    bChest.rotation.x = .05*roll-.12*crouch-.1*call;
    bNeck.rotation.x = .1+stoop+.24*gait+.12*beat+.46*launch+.11*crouch+.018*breath-.86*call;
    bHead.rotation.x = -.04-stoop*.8-.17*gait-.085*beat-.4*launch-.3*crouch-.5*call+quaver;
    bHead.rotation.y = breath*.068;
    // The mouth stays shut until the leap.
    const gape = Math.max(launch,call);
    jaw.rotation.x = .42*gape+.2*call+quaver;
    fangs.scale.y = Math.max(.01,gape);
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
    ears[0].rotation.x = ears[1].rotation.x = -.18*gait-.12*crouch+.26*launch;
    ears[0].rotation.z = .042*breath;
    ears[1].rotation.z = -.035*breath;
  };
}
