import * as THREE from '../node_modules/three/build/three.module.min.js';
import { mix, smooth, tube } from './soft-mesh.js';

/*
 * The specialists of the pack. They share the common wolf's skeleton, gait and head, so they still read as wolves;
 * each one adds a build, a palette and one large feature that tells the player what it does.
 * mold(part,x,y,z,side) reshapes the bind pose, dye recolors it, and extras adds the feature to the same skin.
 */
// The dark front of the neck, which a raised head turns toward the player.
export const throat = 0x161934, collarbone = 0x1d2341;
const hsl = {h:0,s:0,l:0}, paint = new THREE.Color();
// The base wolf has three families of color: dark body, violet mane and cold tips.
function dyer({body,mane,tip,bib}) {
  return color => {
    if(bib&&(color===throat||color===collarbone))return bib[color===throat ? 0 : 1];
    paint.setHex(color).getHSL(hsl,THREE.SRGBColorSpace);
    if(hsl.l>.86)return color;
    const [h,s,l] = hsl.h<.6&&hsl.l>.4 ? tip : hsl.l>.3 ? mane : body;
    return paint.setHSL(h,s,Math.min(.92,hsl.l*l),THREE.SRGBColorSpace).getHex();
  };
}
const around = (x,axis,k)=>axis+(x-axis)*k;
// A pointed prism: narrow foot, wide shoulder, sharp end.
function shard({point,face},bone,from,to,r,tones,{n = 5,flat = 1,light = 1} = {}) {
  const at = (k,w)=>[...from.map((v,i)=>v+(to[i]-v)*k),r*w];
  const rings = tube([at(0,.5),at(.34,1),at(.66,.74),at(1,.01)],n)
    .map((ring,i)=>ring.map(([x,y,z])=>{
      const c = at([0,.34,.66,1][i],0);
      return point(bone,x,y,around(z,c[2],flat),bone,0,light);
    }));
  for(let i = 1;i<rings.length;i++)for(let j = 0;j<n;j++) {
    const k = (j+1)%n;
    face(mix(tones,i-1,j),rings[i-1][j],rings[i-1][k],rings[i][k],rings[i][j]);
  }
}

const silver = [0xa7abbd,0x81869c,0xc9ccd9,0x666b83], silverDark = 0x434860;
function plates({point,face},{bChest,bHead}) {
  for(const s of [-1,1]) {
    const h = (x,y,z,light = 1)=>point(bHead,s*x,y,z,bHead,0,light);
    // The mask rides over the brow and stops above the eyes, with three points swept up between the ears.
    const crest = h(0,1.53,.66), mid = h(0,1.33,.91), brow = h(0,1.165,1.075), nose = h(0,1.035,1.245), wing = h(.068,1.03,1.17);
    const inner = h(.092,1.118,1.085), notch = h(.08,1.395,.82), outer = h(.262,1.205,.91), horn = h(.265,1.42,.62), rim = h(.17,1.315,.84);
    face(silver[2],crest,notch,mid);
    face(silver[0],mid,notch,rim,inner,brow);
    face(silver[3],rim,outer,inner);
    face(silver[1],notch,horn,rim);
    face(silver[0],rim,horn,outer);
    face(silver[2],brow,inner,wing,nose);
    face(silverDark,crest,h(0,1.33,.72),notch);
    face(silverDark,horn,h(.2,1.27,.7),outer);
    // Three curved shells from the shoulder to the elbow, the upper ones lapping over the lower.
    // Each is a bright upper face and a darker lower face meeting on one ridge, with swept points front and rear.
    const p = ([x,y,z],light = 1)=>point(bChest,s*x,y,z,bChest,0,light);
    for(const [ax,ay,bx,by,front,back,drop] of [
      [.31,.93,.4,.79,.72,.2,.2],[.33,1.1,.45,.93,.8,.05,.22],[.25,1.27,.42,1.12,.84,-.08,.24],
    ]) {
      const mid = (front+back)/2, len = front-back;
      const a = p([ax-.05,ay-.05,front-.06],1.05), b = p([ax,ay+.02,mid+.04],1.12), c = p([ax-.02,ay-.05,back+.1],1.05);
      const f = p([bx-.06,by-.05,front],1), g = p([bx+.05,by,mid],1.1), h = p([bx,by-.04,back+.02],1);
      const u = p([bx-.08,by-drop*.95,front-.05],.95), v = p([bx+.07,by-drop*.8,mid-.02],1), w = p([bx-.02,by-drop*.62,back-.07],.95);
      face(silver[0],a,b,g,f);face(silver[2],b,c,h,g);
      face(silver[1],f,g,v,u);face(silver[3],g,h,w,v);
      const t = [u,v,w].map((_,k)=>p([bx-.1,by-drop*[.78,.66,.5][k],[front-.07,mid,back][k]],.7));
      face(silverDark,u,v,t[1],t[0]);face(silverDark,v,w,t[2],t[1]);
      face(silverDark,c,h,w,t[2]);face(silver[1],a,f,u,t[0]);
    }
  }
}
// The soft spot: a small gilded diamond on each flank. The battle lights a larger one while the side is open.
function flankMark({point,face},{bSpine}) {
  for(const s of [-1,1]) {
    const p = (y,z,lift)=>point(bSpine,s*(.243+lift),y,z,bSpine,0,1.1);
    const top = p(.885,-.05,.002), low = p(.68,-.05,.002), a = p(.785,.01,.002), b = p(.785,-.11,.002), peak = p(.785,-.05,.03);
    face(0xffc23a,top,a,peak);face(0xe8921e,a,low,peak);face(0xd57d18,low,b,peak);face(0xffd76a,b,top,peak);
  }
}

const ivory = [0xf1dfbf,0xd9bf96,0xfaedd4,0xbf9f78];
const amber = [0xf2792a,0xc94f1c,0xff9c46,0xe0641f];
function tusks({point,face},{bHead}) {
  for(const s of [-1,1]) {
    const rings = tube([[.1,.95,1.0,.05],[.19,.885,1.1,.064],[.3,.865,1.19,.062],[.385,.93,1.245,.05],[.4,1.045,1.235,.031],[.375,1.13,1.19,.004]],6)
      .map(ring=>ring.map(([x,y,z])=>point(bHead,s*x,y,z)));
    for(let i = 1;i<rings.length;i++)for(let j = 0;j<6;j++) {
      const k = (j+1)%6;
      face(mix(ivory,i-1,j),rings[i-1][j],rings[i-1][k],rings[i][k],rings[i][j]);
    }
  }
}
function battering(clay,{bChest}) {
  for(const s of [-1,1])for(const [from,to,r] of [
    [[.27,1.17,.47],[.5,1.72,.12],.098],[[.31,1.1,.34],[.66,1.52,-.12],.102],[[.35,1.0,.5],[.74,1.3,.13],.092],
    [[.36,.92,.36],[.72,1.06,-.16],.09],[[.25,1.2,.62],[.4,1.52,.44],.066],
  ])shard(clay,bChest,[s*from[0],from[1],from[2]],[s*to[0],to[1],to[2]],r,amber,{light:1.12});
}

const icy = [0xa9e4ff,0x6fbdf0,0xdcf6ff,0x8bd2fa];
// Broad ice petals fan out around the neck like a bell, which is what carries the call.
function ruff({point,face},{bChest,bNeck,bHead}) {
  const petal = (s,angle,length,wide,z)=>{
    const dx = Math.sin(angle), dy = Math.cos(angle), root = [0,1.0-.02*Math.abs(dx),z];
    const at = (along,across,lift,light = 1)=>point(bChest,s*(root[0]+dx*along+dy*across),root[1]+dy*along-dx*across,root[2]+lift-.1*along,bNeck,.1,light);
    const foot = at(.12,0,.02,.8), l = at(length*.55,-wide,-.03), r = at(length*.55,wide,-.03), ridge = at(length*.5,0,.06,1.1), tip = at(length,0,-.05,1.15), rear = at(length*.5,0,-.09,.6);
    face(icy[0],foot,l,ridge);face(icy[1],foot,ridge,r);
    face(icy[2],l,tip,ridge);face(icy[3],ridge,tip,r);
    face(0x4f8fcb,foot,rear,l);face(0x5a9ad4,foot,r,rear);
    face(0x6fb2e6,l,rear,tip);face(0x4f8fcb,rear,r,tip);
  };
  for(const s of [-1,1])for(const [angle,length,wide,z] of [[.98,.58,.125,.48],[1.52,.64,.145,.6],[2.1,.6,.145,.68],[2.7,.58,.12,.73]])petal(s,angle,length,wide,z);
  petal(1,Math.PI,.68,.1,.78);
  // The blaze goes on under the skull, hidden until the head comes up.
  for(const s of [-1,1]) {
    const h = (x,y,z,light = 1)=>point(bHead,s*x,y,z,bHead,0,light);
    const front = h(0,.83,.99,1.1), cheek = h(.1,.868,.9), side = h(.17,.885,.79), back = h(0,.83,.76,1.1);
    face(icy[2],front,cheek,back);face(icy[0],cheek,side,back);
  }
}

export const breeds = {
  // Steel in front, nothing on the flanks.
  armor:{
    eye:[0xffc24a,0xc06a12], wisp:0x9fb6ff,
    dye:dyer({body:[.65,.2,1.02],mane:[.675,.36,.86],tip:[.61,.72,1]}),
    mold(part,x,y,z,side) {
      if(part==='torso')return [x*(1+.1*smooth(-.2,.3,z)),y,z];
      // Side locks are tucked in so that the shells close over them.
      if(part==='mantle')return [x*(1.08-.42*smooth(1.16,1.0,y)*smooth(.2,.3,Math.abs(x))),y,z];
      if(part==='foreleg')return [around(x,side*.207,1.22)+side*.04,y,around(z,.45,1.12)];
      return [x,y,z];
    },
    extras(clay,parts) {plates(clay,parts);flankMark(clay,parts);},
  },
  // All shoulder and jaw, built to go through a fence.
  breaker:{
    eye:[0x7ff0ff,0x2f93a8], wisp:0xff9a5a, stoop:.13,
    dye:dyer({body:[.745,.31,1.08],mane:[.725,.38,.8],tip:[.63,.6,.95]}),
    mold(part,x,y,z,side) {
      const bulk = smooth(-.35,.35,z);
      if(part==='torso')return [x*(1.06+.36*bulk),y+.05*bulk*smooth(.7,1.1,y),z];
      if(part==='mantle')return [x*(1+.36*bulk),y+.06*smooth(.8,1.2,y),z];
      if(part==='head')return [x*1.2,around(y,1.1,1.05),around(z,.75,.93)];
      if(part==='foreleg')return [around(x,side*.207,1.5)+side*.12,y,around(z,.45,1.3)];
      if(part==='hindleg')return [around(x,side*.19,1.16)+side*.02,y,z];
      return [x,y,z];
    },
    extras(clay,parts) {tusks(clay,parts);battering(clay,parts);},
  },
  // Lean and long-legged, all throat.
  howler:{
    eye:[0x9deaff,0x3f9fc0], wisp:0x9fe4ff,
    dye:dyer({body:[.655,.27,1.05],mane:[.67,.36,.82],tip:[.575,.85,1.18],bib:[0x74b4e2,0x8fcdf2]}),
    mold(part,x,y,z,side) {
      if(part==='torso')return [x*.84,y<.75 ? around(y,.75,1-.22*smooth(.3,-.1,z)) : y,z];
      if(part==='mantle')return [x*.8,y,z];
      if(part==='head')return [x*.88,y,around(z,.8,1.05)];
      if(part==='foreleg')return [around(x,side*.207,.8)-side*.03,y,around(z,.45,.84)];
      if(part==='hindleg')return [around(x,side*.19,.82),y,around(z,-.36,.88)];
      return [x,y,z];
    },
    extras:ruff,
  },
};