import * as THREE from '../node_modules/three/build/three.module.min.js';
import { TAU, along, keep, mix, smooth, tube } from './soft-mesh.js';

// Pieces of clothing and kit shared by the arbalester, the collector and the drummer. The face looks toward -Z.
export const LEATHER=0x5b3324, MITTEN=0x4a2b22, FLEECE=0xf0d3a2, BRASS=[0xffbe45,0xd98a22,0xffd98a,0xc27a1e];
export const propMat=keep(new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide,toneMapped:false}));
export const litMat=keep(new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,toneMapped:false}));

// A barrel coat on short legs with a sewn hem. `wide` is the half width at the hem.
export function robe({sheet,blob,limb},{color,under,hem,wide=.55,shoulder=.42}) {
  for(const s of [-1,1]) {
    blob([s*.19,.09,-.07],[.16,.115,.22],MITTEN,10,5);
    blob([s*.19,.2,-.01],[.155,.085,.155],0x5c382d,10,4);
  }
  sheet(24,2,(u,v)=>{
    const a=u*TAU, r=wide*along([[0,.72],[.3,.84],[1,.78]],v);
    return [r*Math.cos(a),.19+.2*v,r*.9*Math.sin(a)];
  },(u,v)=>[under,.75+.3*v+.1*Math.cos(8*u*TAU)]);
  const at=(a,v,grow=0)=>{
    const r=along([[0,wide],[.25,wide*.98],[.6,wide*.88],[.84,shoulder],[1,.28]],v)*(1+.035*(1-v)*Math.cos(7*a+.4))+grow;
    return [r*Math.cos(a),.27+.02*Math.cos(3*a+1)+.73*v,r*.89*Math.sin(a)];
  };
  sheet(32,8,(u,v)=>{
    const a=u*TAU;
    if(v>0) return at(a,(v-.125)/.875);
    const [x,y,z]=at(a,0);return [x*.88,y+.05,z*.88];
  },(u,v)=>v===0?[under,.6]:v<.15?[hem,1]:[color,(1.04-.1*v)*(1+.13*(1-v)*Math.cos(7*u*TAU+.4))]);
  // The front edges turn over in a narrow fleece facing.
  const seam=-Math.PI/2;
  limb([0,.25,.5,.75].map(v=>[...at(seam,v,.008),.045,.024]),9,8,(u,v)=>[FLEECE,.95-.25*smooth(.7,1,v)],{across:[1,0,0]});
  return at;
}

// A puffed sleeve, a fleece cuff and an oversized mitten along shoulder, elbow, wrist and hand.
export function sleeve({limb,blob},color,[shoulder,elbow,wrist,hand],size=1) {
  const r=k=>k*size, way=(a,b,k)=>a.map((v,i)=>v+(b[i]-v)*k);
  limb([[...shoulder,r(.12)],[...elbow,r(.15)],[...wrist,r(.13)]],12,6,(u,v)=>[color,.84+.2*v]);
  limb([[...way(wrist,elbow,.22),r(.1)],[...way(wrist,elbow,.08),r(.165)],[...way(wrist,hand,.3),r(.165)],[...way(wrist,hand,.5),r(.09)]],12,5,u=>[FLEECE,.95+.07*Math.sin(u*TAU*4)]);
  blob(hand,[r(.115),r(.125),r(.12)],MITTEN,10,6);
}

// A round ring lying in the plane of u and v.
export function hoop({sheet},c,u,v,R,r,hex,{U=20,V=6}={}) {
  const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
  sheet(U,V,(p,q)=>{
    const a=p*TAU, b=q*TAU, k=R+r*Math.cos(b);
    return [0,1,2].map(i=>c[i]+k*(u[i]*Math.cos(a)+v[i]*Math.sin(a))+r*Math.sin(b)*n[i]);
  },(p,q)=>[hex,.86+.2*Math.sin(q*TAU)]);
}

// A feather or leaf: pointed at both ends, folded along the quill. `wide` points across it.
export function quill({sheet},from,to,wide,colors,{bend=[0,0,0],fold=.25,U=4,V=6}={}) {
  const up=new THREE.Vector3().subVectors(new THREE.Vector3(...to),new THREE.Vector3(...from)).cross(new THREE.Vector3(...wide)).normalize();
  const span=Math.hypot(...wide);
  sheet(U,V,(u,v)=>{
    const x=u*2-1, w=along([[0,.2],[.3,1],[.62,.86],[1,.02]],v), arc=Math.sin(v*Math.PI*.5)**2, lift=-Math.abs(x)*fold*w*span;
    return [0,1,2].map(i=>from[i]+(to[i]-from[i])*v+bend[i]*arc+wide[i]*x*w+up.getComponent(i)*lift);
  },(u,v)=>{
    const k=smooth(.42,.9,v), c=new THREE.Color(colors[0]).lerp(new THREE.Color(colors[1]),k);
    return [c.getHex(),1-.16*Math.abs(u*2-1)+(u===.5?.1:0)];
  },{closed:false});
}

// A block with its own shaded faces, centred on `c`; `turn` spins it about the vertical, `roll` about its depth.
export function block({hard},c,[w,h,d],tones,{turn=0,roll=0,taper=1}={}) {
  const cy=Math.cos(turn), sy=Math.sin(turn), cr=Math.cos(roll), sr=Math.sin(roll);
  const at=(x,y,z)=>{const X=x*cr-y*sr, Y=x*sr+y*cr;return [c[0]+X*cy+z*sy,c[1]+Y,c[2]-X*sy+z*cy];};
  const ring=(y,k)=>[[-1,1],[1,1],[1,-1],[-1,-1]].map(([x,z])=>at(x*w/2*k,y,z*d/2*k));
  hard([ring(-h/2,.001),ring(-h/2,1),ring(h/2,taper),ring(h/2,.001)],(i,j)=>i===1?tones[j%2]:tones[i===0?1:2]??tones[0]);
}
export const peg=({hard},points,tones,n=6)=>hard(tube(points,n),(i,j)=>mix(tones,i,j));