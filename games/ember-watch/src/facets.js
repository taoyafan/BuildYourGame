import * as THREE from '../node_modules/three/build/three.module.min.js';

// Batch the colored faces of one static object into a single draw call.
const tau=2*Math.PI;
export function batch(parent, material, glow) {
  const points=[], colors=[], tint=new THREE.Color();
  function face(color,a,b,c,d) {
    tint.setHex(color);
    if (glow?.has(color)) tint.multiplyScalar(glow.get(color));
    points.push(...a,...b,...c);
    if (d) points.push(...c,...d,...a);
    for (let i=0;i<(d ? 6 : 3);i++) colors.push(tint.r,tint.g,tint.b);
  }
  // Footprints run clockwise in the x/z plane. Each tier can taper or lean.
  function loft(color,base,tiers) {
    let prev;
    for (const [y,scale,dx=0,dz=0] of tiers) {
      const next=base.map(([x,z])=>[x*scale+dx,y,z*scale+dz]);
      if (prev) for (let i=0;i<base.length;i++) {
        const j=(i+1)%base.length;
        face(color,prev[i],next[i],next[j],prev[j]);
      }
      prev=next;
    }
    for (let i=2;i<prev.length;i++) face(color,prev[0],prev[i],prev[i-1]);
  }
  function box(color,x,y,z,w,h,d,angle=0,taper=1) {
    const c=Math.cos(angle), s=Math.sin(angle);
    const base=[[-w,-d],[w,-d],[w,d],[-w,d]].map(([a,b])=>[(a*c-b*s)/2,(b*c+a*s)/2]);
    loft(color,base,[[y,1,x,z],[y+h,taper,x,z]]);
  }
  function round(color,x,y,z,w,h,d,taper=1,n=7,lean=0) {
    const base=Array.from({length:n},(_,i)=>[w*Math.cos(i*tau/n),d*Math.sin(i*tau/n)]);
    loft(color,base,[[y,1,x,z],[y+h,taper,x+lean,z]]);
  }
  function finish() {
    const geom=new THREE.BufferGeometry();
    geom.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
    geom.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    geom.computeVertexNormals();
    const mesh=new THREE.Mesh(geom,material);
    mesh.castShadow=mesh.receiveShadow=true;
    parent.add(mesh);
    return mesh;
  }
  return { face,loft,box,round,finish };
}
