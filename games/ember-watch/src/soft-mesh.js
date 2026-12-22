import * as THREE from '../node_modules/three/build/three.module.min.js';

// Modelling tools shared by the companions: smooth cloth, hard facets and glow.
export const TAU=Math.PI*2;
export const mix=(tones,i,j)=>tones[(i*2+j)%tones.length];
export const smooth=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
// Piecewise curve through [t,value] stops.
export const along=(stops,t)=>{
  let i=1; while(i<stops.length-1&&t>stops[i][0]) i++;
  const [a,x]=stops[i-1],[b,y]=stops[i];
  return x+(y-x)*smooth(a,b,t);
};

// Rings are point loops of equal length. paint(i,j) picks the color of one facet, or null to leave a gap.
export function skin(face,rings,paint) {
  for(let i=1;i<rings.length;i++) {
    const a=rings[i-1], b=rings[i];
    for(let j=0;j<a.length;j++) {
      const k=(j+1)%a.length, color=paint(i-1,j);
      if(color!=null) face(color,a[j],a[k],b[k],b[j]);
    }
  }
}
export const loop=(n,at)=>Array.from({length:n},(_,j)=>at((j+.5)*TAU/n));
// Points are [x,y,z,radius]; every ring sits square to the path.
export function tube(points,n=6) {
  const at=points.map(p=>new THREE.Vector3(p[0],p[1],p[2]));
  return points.map((p,i)=>{
    const t=at[Math.min(i+1,at.length-1)].clone().sub(at[Math.max(i-1,0)]).normalize();
    const u=Math.abs(t.x)>.8?new THREE.Vector3(0,0,1):new THREE.Vector3(1,0,0);
    u.addScaledVector(t,-u.dot(t)).normalize();
    const v=t.clone().cross(u);
    return loop(n,a=>at[i].clone().addScaledVector(u,p[3]*Math.cos(a)).addScaledVector(v,p[3]*Math.sin(a)).toArray());
  });
}

// Scene cleanup disposes whatever it removes. Shapes and paints reused by later figures opt out,
// so they stay on the GPU with their shaders compiled.
export const keep=resource=>{resource.dispose=()=>{};return resource;};

const halos=new Map();
export function halo(color) {
  if(!halos.has(color)) {
    const size=32, data=new Uint8Array(size*size*4);
    for(let i=0;i<size*size;i++) {
      const r=Math.hypot(i%size-15.5,Math.floor(i/size)-15.5)/15.5;
      data.set([color>>16,color>>8&255,color&255,Math.round(150*Math.max(0,1-r)**2)],i*4);
    }
    const map=new THREE.DataTexture(data,size,size);
    map.colorSpace=THREE.SRGBColorSpace;
    map.magFilter=map.minFilter=THREE.LinearFilter;
    map.needsUpdate=true;
    halos.set(color,keep(new THREE.SpriteMaterial({map,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false})));
  }
  return new THREE.Sprite(halos.get(color));
}

// Soft cloth: indexed sheets with shared normals, merged into one mesh. `sway` is how far wind moves a vertex.
export function sculpt(parent,material) {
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
