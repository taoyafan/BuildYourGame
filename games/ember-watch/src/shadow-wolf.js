import * as THREE from '../node_modules/three/build/three.module.min.js';
import { batch } from './facets.js';

// The common wolf: charcoal body, layers of blue-violet fur, a pale chest mark and tail tip.
// Fitted to the skeleton in wolf.js. Coordinates below are the rest pose, +Z forward.
const coal=[0x5f638c,0x50547c,0x43466a], ear=0x2f3258;
const fur=[0x9494d9,0x7b7cc5,0x6468ad,0x53578f], pale=[0xa8d4ef,0x81aed7], nose=0x14152a, gum=0x7c2747, tongue=0xc4506c, fang=0xf2f8ff;
const mirror=([x,y,z],s)=>[s*x,y,z];

// How far along the bone chain a point follows: 0 pelvis, 1 spine, 2 chest, 3 neck, 4 head, 5-8 tail.
function follow(stops,z) {
  let i=1; while(i<stops.length-1&&z>stops[i][0]) i++;
  const [a,x]=stops[i-1],[b,y]=stops[i];
  return x+(y-x)*Math.min(1,Math.max(0,(z-a)/(b-a)));
}
const BODY=[[-.5,0],[-.28,.55],[0,1.3],[.24,1.85],[.46,2.2],[.64,2.7],[.8,3.45],[.94,3.85]];
const TAIL=[[-1.4,8],[-1.18,7.55],[-.98,6.45],[-.78,5.35],[-.66,5]];

function skinned(material,skeleton,build) {
  const bones=[], weights=[];
  let hold=null;
  const {face,finish}=batch(new THREE.Group(),material,new Map(pale.map(tone=>[tone,1.22])));
  const pull=([,,z])=>{
    const f=hold??follow(BODY,z), i=Math.min(Math.floor(f),skeleton.bones.length-1), k=f-i;
    bones.push(i,Math.min(i+1,skeleton.bones.length-1),0,0);weights.push(1-k,k,0,0);
  };
  const add=(color,a,b,c,d)=>{
    face(color,a,b,c,d);
    for(const p of d?[a,b,c,c,d,a]:[a,b,c]) pull(p);
  };
  // `bone` pins a whole piece to one place on the chain, so plates of fur stay rigid.
  build((bone,draw)=>{hold=bone;draw(add);hold=null;});
  const {geometry}=finish();
  geometry.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(bones,4));
  geometry.setAttribute('skinWeight',new THREE.Float32BufferAttribute(weights,4));
  return geometry;
}

// A curved, closed lock with an elliptical root and tapered end.
function lock(face,root,tip,wide,out,[light,dark,under=dark]) {
  const r=new THREE.Vector3(...root), run=new THREE.Vector3(...tip).sub(r);
  const tangent=run.clone().normalize();
  const up=new THREE.Vector3(...out).addScaledVector(tangent,-tangent.dot(new THREE.Vector3(...out))).normalize();
  const side=up.clone().cross(tangent).normalize();
  const specs=[[0,.52,.26,-.01],[.34,.89,.36,.10],[.70,.58,.22,.055]];
  const ring=([t,w,h,c])=>Array.from({length:5},(_,i)=>{
    const a=i*Math.PI*2/5;
    return r.clone().addScaledVector(run,t)
      .addScaledVector(side,wide*w*Math.cos(a))
      .addScaledVector(up,wide*(c+h*Math.sin(a))).toArray();
  });
  const rows=specs.map(ring), tones=[light,light,dark,under,dark];
  rows.forEach((start,i)=>{
    const end=rows[i+1];
    for(let j=0;j<5;j++){
      const k=(j+1)%5;
      if(end) face(tones[j],start[j],start[k],end[k],end[j]);
      else face(tones[j],start[j],start[k],tip);
    }
  });
  const base=rows[0];
  for(let i=1;i<base.length-1;i++) face(under,base[0],base[i+1],base[i]);
}

function buildBody(part) {
  // z, y, half width, half height
  const rows=[[-.72,.9,.05,.06],[-.62,.89,.18,.17],[-.44,.91,.19,.175],[-.2,.925,.165,.14],[.05,.91,.196,.185],[.28,.89,.265,.275],[.5,.91,.27,.29],[.68,.99,.215,.25],[.84,1.08,.17,.2],[.98,1.14,.13,.15]];
  const ring=([z,y,w,h])=>Array.from({length:8},(_,i)=>{
    const a=(i+.5)*Math.PI/4, x=Math.cos(a), v=Math.sin(a);
    return [w*x*(v>0?.9:1),y+h*v*(v<0?.95:1),z];
  });
  part(null,face=>{
    for(let i=1;i<rows.length;i++) {
      const a=ring(rows[i-1]), b=ring(rows[i]);
      for(let j=0;j<8;j++) {
        const k=(j+1)%8, up=Math.sin((j+1)*Math.PI/4);
        face(up>.8?fur[2]:up>.5?coal[0]:up>-.3?coal[1]:coal[2],a[j],a[k],b[k],b[j]);
      }
    }
  });
  const around=(a,r,y,z,squash=1)=>[r*Math.sin(a),y+r*squash*Math.cos(a),z];
  // Overlapping rows of fur, each wider than the neck in front of it. Angle 0 is the spine.
  const row=(bone,angles,from,to,wide,tones)=>part(bone,face=>{
    for(const deg of angles) {
      const a=deg*Math.PI/180, low=Math.abs(deg)>75;
      lock(face,around(a,...from),around((a===0?0:a*1.18),to[0]*(low?.92:1),to[1]-(Math.abs(deg)<55?.07:.085),to[2]+(low?.04:-.065)),wide,[Math.sin(a),Math.cos(a),.25],
        low?[tones[1],tones[2],fur[3]]:[tones[0],tones[1],tones[2]]);
    }
  });

  row(1.9,[-122,122,-72,72,-30,30,0],[.243,.94,.53],[.385,.91,-.03],.142,[fur[1],fur[2],fur[3]]);
  row(2.7,[-128,128,-90,90,-45,45,0],[.205,1.05,.745],[.466,1.055,.31],.158,[fur[0],fur[1],fur[2]]);

  // The pale mark points down between the forelegs.
  part(2.2,face=>{
    const deep=[0,.79,.865], low=[0,.6,.7], neck=[0,1.0,.86];
    for(const s of [-1,1]) {
      const wing=[s*.17,.985,.745], shoulder=[s*.21,.9,.68];
      face(pale[s<0?0:1],neck,wing,deep);face(pale[s<0?0:1],wing,low,deep);
      face(coal[1],wing,shoulder,low);
    }
  });
  // Tail: a slim root, then leaves of fur closing on a pale point.
  const spine=[[-.66,.9,.06],[-.86,.86,.1],[-1.08,.79,.165],[-1.3,.72,.12]];
  for(let i=1;i<spine.length;i++) part(follow(TAIL,(spine[i-1][0]+spine[i][0])/2),face=>{
    const [z0,y0,r0]=spine[i-1],[z1,y1,r1]=spine[i];
    for(let j=0;j<6;j++) {
      const a=j*Math.PI/3,b=a+Math.PI/3,p=(q,r,y,z)=>[r*Math.sin(q),y+r*Math.cos(q),z];
      face(fur[2+(j%2)],p(a,r0,y0,z0+.03),p(b,r0,y0,z0+.03),p(b,r1,y1,z1-.03),p(a,r1,y1,z1-.03));
    }
  });
  const spray=(z,y,r,length,drop,wide,angles,tones)=>part(follow(TAIL,z-length*.3),face=>{
    for(const deg of angles) {
      const a=deg*Math.PI/180;
      lock(face,[r*Math.sin(a),y+r*Math.cos(a),z],[r*1.35*Math.sin(a),y-drop+r*1.35*Math.cos(a),z-length],wide,[Math.sin(a),Math.cos(a),0],tones(deg));
    }
  });
  const shade=deg=>Math.abs(deg)>100?[fur[3],fur[3]]:deg<0?[fur[0],fur[1]]:[fur[1],fur[2]];
  spray(-1.24,.75,.075,.34,.16,.115,[0,90,180,-90],deg=>deg===180?[pale[1],pale[1]]:pale);
  spray(-.99,.82,.115,.39,.16,.136,[120,-120,68,-68],shade);

}

function buildHead(face) {
  for(const s of [-1,1]) {
    const p=(x,y,z)=>mirror([x,y,z],s), lit=s<0?0:1;
    const bridge=[0,.115,.3], snout=[0,.025,.47], side=p(.092,-.022,.446), lip=p(.090,-.105,.425), chin=[0,-.103,.42];
    const inner=p(.066,.085,.285), outer=p(.235,.18,.13), cheek=p(.184,-.025,.27), wing=p(.30,.04,.025), jaw=p(.193,-.165,.13);
    const brow=p(.229,.295,.112), crest=p(.107,.353,.086), top=[0,.4,.02], fore=[0,.258,.218], back=p(.18,.3,-.17), low=p(.2,-.13,-.16), rear=[0,.34,-.2];
    face(coal[0],bridge,snout,side,inner);
    face(coal[1],inner,side,cheek);face(coal[1],side,lip,cheek);face(coal[2],lip,jaw,cheek);
    face(coal[2],chin,snout,side,lip);
    const cheekPlane=p(.222,-.012,.19);
    face(coal[1],inner,cheekPlane,outer);face(0x555980,inner,cheek,cheekPlane);
    face(coal[0],outer,cheekPlane,wing);face(coal[1],cheekPlane,cheek,jaw,wing);
    face(coal[2],inner,outer,brow);face(0x747bb4,inner,brow,crest);
    // The violet blaze widens from between the eyes to the crown.
    face(fur[lit],bridge,inner,fore);face(fur[lit],inner,crest,fore);face(fur[lit],fore,crest,top);
    face(0x60679d,brow,back,crest);face(coal[2],wing,back,brow);face(coal[2],jaw,low,wing);face(coal[2],low,back,wing);
    face(fur[1+lit],top,crest,back,rear);
    // Roof of the mouth and the long upper teeth.
    face(gum,chin,lip,p(.1,-.1,.14),[0,-.1,.14]);
    face(fang,p(.032,-.09,.41),p(.072,-.09,.39),p(.052,-.18,.405));
    face(fang,p(.072,-.09,.39),p(.055,-.09,.36),p(.052,-.18,.405));
    // Cheek fur breaks the round outline.
    lock(face,p(.21,.02,.07),p(.41,-.1,-.13),.1,[s*.6,0,1],[fur[1+lit],fur[3]]);
    lock(face,p(.2,.17,.02),p(.4,.17,-.17),.09,[s*.5,.4,1],[fur[lit],fur[2]]);
  }
  const a=[-.056,.018,.448], b=[.056,.018,.448], tip=[0,-.014,.498], under=[0,-.065,.462];
  face(nose,a,b,tip);face(nose,a,tip,under);face(nose,b,under,tip);
}

function buildJaw(face) {
  // Hinged at the back; the lower teeth stand clear when it drops.
  const tip=[0,-.022,.265];
  for(const s of [-1,1]) {
    const p=(x,y,z)=>mirror([x,y,z],s);
    face(tongue,[0,.004,.02],p(.05,.004,.03),p(.034,.004,.21),[0,.004,.225]);
    face(coal[2],p(.115,.0,0),p(.062,.0,.245),tip,[0,-.075,.02]);
    face(gum,p(.05,.002,.03),p(.115,0,0),p(.062,0,.245),p(.034,.002,.21));
    face(coal[1],p(.062,0,.245),[0,0,.265],tip);
    face(fang,p(.026,0,.245),p(.056,0,.23),p(.042,.07,.24));
  }
}

function buildEar(face,s) {
  const a=[-.087,0,.045],b=[.087,0,.045],c=[.05,0,-.07],d=[-.05,0,-.07],tip=[s*.038,.285,-.055];
  const inset=k=>[k[0]*.6,.05,k[2]+.008];
  face(coal[0],a,b,tip);face(coal[1],b,c,tip);face(coal[2],c,d,tip);face(coal[1],d,a,tip);
  face(ear,inset(a),inset(b),[s*.027,.215,-.018]);
}

const hoop=(y,w,front,rear)=>[[-w*.55,y,front],[w*.55,y,front],[w,y,(front+rear)/2],[w*.55,y,rear],[-w*.55,y,rear],[-w,y,(front+rear)/2]];
function column(face,rings,shaded=false) {
  const tone=shaded?[coal[1],0x474b72,0x393d61,coal[2],0x393d61,0x474b72]:[coal[0],coal[1],coal[2],coal[2],coal[2],coal[1]];
  for(let i=1;i<rings.length;i++) for(let j=0;j<6;j++) {
    const k=(j+1)%6;
    face(tone[j],rings[i-1][j],rings[i-1][k],rings[i][k],rings[i][j]);
  }
  const end=rings.at(-1);
  face(coal[2],end[0],end[1],end[2],end[3]);face(coal[2],end[3],end[4],end[5],end[0]);
}
// Upper legs hang from the hip, lower legs from the knee. The knees bend back in front and forward behind.
function buildLeg(front) {
  const geometry=draw=>{
    const {face,finish}=batch(new THREE.Group(),null);
    draw(face);return finish().geometry;
  };
  return [
    geometry(face=>column(face,front
      ?[hoop(.14,.09,.12,-.14),hoop(-.05,.148,.163,-.155),hoop(-.24,.118,.126,-.12),hoop(-.45,.082,.08,-.09)]
      :[hoop(.12,.09,.12,-.16),hoop(-.06,.15,.20,-.20),hoop(-.25,.128,.154,-.15),hoop(-.47,.08,.075,-.085)],!front)),
    geometry(face=>{
      const foot=front?-.44:-.46;
      column(face,[hoop(.03,.078,.08,-.085),hoop(-.16,.074,.068,-.078),hoop(foot+.09,.081,.07,-.07)],!front);
      // A broad paw with two toe creases.
      const lo=hoop(foot-.028,.128,.19,-.09), mid=hoop(foot+.045,.122,.178,-.085), hi=hoop(foot+.11,.086,.085,-.075);
      column(face,[hi,mid,lo],!front);
      for(const x of [-.035,.035]) face(ear,[x-.008,foot+.05,.182],[x+.008,foot+.05,.182],[x+.008,foot-.02,.194],[x-.008,foot-.02,.194]);
    }),
  ];
}

function buildEye(face,s) {
  const p=(x,y,z)=>mirror([x,y,z],s);
  const a=p(.076,.075,.297), b=p(.15,.158,.236), c=p(.236,.185,.15), d=p(.168,.062,.252), m=p(.155,.115,.262);
  for(const [i,j] of [[a,b],[b,c],[c,d],[d,a]]) s<0?face(0xffffff,i,j,m):face(0xffffff,j,i,m);
}

// Shade neighboring faces as one surface only across shallow seams.
// Keep distinct silhouettes and hard creases, and never blend unrelated color accents.
function soften(geometry, crease, strength) {
  const positions=geometry.attributes.position, normals=geometry.attributes.normal, colors=geometry.attributes.color;
  const original=normals.array.slice(), base=colors.array.slice(), shared=new Map(), groups=[];
  for(let i=0;i<positions.count;i++){
    const key=[positions.getX(i),positions.getY(i),positions.getZ(i)].map(x=>Math.round(x*10000)).join('/');
    if(!shared.has(key)) shared.set(key,[]);
    const group=shared.get(key); group.push(i); groups.push(group);
  }
  for(let i=0;i<positions.count;i++){
    const k=i*3; let x=original[k], y=original[k+1], z=original[k+2], r=0,g=0,b=0,w=0;
    for(const j of groups[i]){
      const t=j*3, dot=original[k]*original[t]+original[k+1]*original[t+1]+original[k+2]*original[t+2];
      if(dot<crease) continue;
      if(j!==i){x+=original[t]*strength;y+=original[t+1]*strength;z+=original[t+2]*strength;}
      const difference=Math.abs(base[k]-base[t])+Math.abs(base[k+1]-base[t+1])+Math.abs(base[k+2]-base[t+2]);
      if(difference>.19) continue;
      const amount=j===i?1:strength*.6; r+=base[t]*amount;g+=base[t+1]*amount;b+=base[t+2]*amount;w+=amount;
    }
    const length=Math.hypot(x,y,z)||1;
    normals.setXYZ(i,x/length,y/length,z/length); if(w) colors.setXYZ(i,r/w,g/w,b/w);
  }
  return geometry;
}

let shapes;
function cut(skeleton) {
  const plain=draw=>{const {face,finish}=batch(new THREE.Group(),null);draw(face);return finish().geometry;};
  return {
    body:soften(skinned(null,skeleton,buildBody),.52,.86), head:soften(plain(buildHead),.50,.88), jaw:soften(plain(buildJaw),.62,.65),
    ears:[-1,1].map(s=>plain(face=>buildEar(face,s))), eyes:plain(face=>{for(const s of [-1,1]) buildEye(face,s);}),
    front:buildLeg(true).map(g=>soften(g,.59,.77)), hind:buildLeg(false).map(g=>soften(g,.59,.77)),
  };
}

// Dress the bare rig. Every wolf shares the same shapes; paint belongs to one wolf, so it can flash alone.
export function dressShadowWolf({rig,skeleton,head,jaw,ears,limbs},paint,eyePaint) {
  if(!shapes) {
    shapes=cut(skeleton);
    for(const shape of Object.values(shapes).flat()) shape.dispose=()=>{};
  }
  const wear=(parent,shape,material=paint)=>{
    const mesh=new THREE.Mesh(shape,material);
    mesh.castShadow=material===paint;
    parent.add(mesh);
    return mesh;
  };
  const body=new THREE.SkinnedMesh(shapes.body,paint);
  body.castShadow=true;
  body.add(skeleton.bones[0]);body.bind(skeleton);rig.add(body);
  wear(head,shapes.head);wear(head,shapes.eyes,eyePaint);
  head.scale.set(.91,.94,1.05);
  jaw.position.set(0,-.103,.14);wear(jaw,shapes.jaw);
  ears.forEach((pivot,i)=>{
    pivot.position.set((i?1:-1)*.15,.285,-.01);
    wear(pivot,shapes.ears[i]);
  });
  for(const {hip,knee,isFront} of limbs) {
    const [upper,lower]=isFront?shapes.front:shapes.hind;
    wear(hip,upper);wear(knee,lower);
  }
}
