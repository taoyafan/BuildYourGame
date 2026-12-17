import * as THREE from '../node_modules/three/build/three.module.min.js';

// Capture the live pose at impact, excluding glow, invisible enemy hints and particles.
// Keep local points so the actual dying mesh can keep moving without losing its framing.
export function captureFinisher(root,axis,first) {
 root.updateWorldMatrix(true,true);
 const local=new THREE.Matrix4().copy(root.matrixWorld).invert();
 const transform=new THREE.Matrix4(), point=new THREE.Vector3(), points=[];
 root.traverseVisible(node=>{
   const positions=node.geometry?.attributes?.position;
   if(!node.isMesh||!positions||node.isInstancedMesh)return;
   transform.multiplyMatrices(local,node.matrixWorld);
   const step=Math.max(1,Math.floor(positions.count/1050));
   for(let i=0;i<positions.count;i+=step)
     points.push(point.fromBufferAttribute(positions,i).applyMatrix4(transform).clone());
 });
 if(!points.length)return null;
 const x=axis?.x>0?-.18:.18;
 return {root,points,first,back:new THREE.Vector3(x,first?.095:.13,1).normalize(),
   box:new THREE.Box3().setFromPoints(points),cached:points.map(()=>new THREE.Vector3())};
}
const right=new THREE.Vector3(),up=new THREE.Vector3(),worldUp=new THREE.Vector3(0,1,0);
const offset=new THREE.Vector3(),center=new THREE.Vector3(),delta=new THREE.Vector3();
const projected=new THREE.Vector3(),position=new THREE.Vector3(), q=new THREE.Quaternion();

export function frameFinisher(camera,lens,fraction,observe) {
 const {root,points,box,back,cached}=lens;
 root.updateWorldMatrix(true,false);
 box.getCenter(center).applyMatrix4(root.matrixWorld);
 right.crossVectors(worldUp,back).normalize();up.crossVectors(back,right).normalize();
 const fov=camera.aspect<1?51:43;
 const vertical=Math.tan(THREE.MathUtils.degToRad(fov*.5)), horizontal=vertical*camera.aspect;
 for(let i=0;i<points.length;i++)cached[i].copy(points[i]).applyMatrix4(root.matrixWorld);
 const close=.655;
 // Solve near-plane distance from all projected body vertices; a large boss and
 // a short wolf receive the same available screen-space, not the same distance.
 let distance=0;
 for(let pass=0;pass<4;pass++){
   distance=0;
   for(const point of cached){
     delta.copy(point).sub(center);
     const depth=delta.dot(back);
     distance=Math.max(distance,depth+.31,depth+Math.abs(delta.dot(right))/(horizontal*close),
       depth+Math.abs(delta.dot(up))/(vertical*close));
   }
   if(pass===3)break;
   let lowX=Infinity,highX=-Infinity,lowY=Infinity,highY=-Infinity;
   for(const point of cached){
     delta.copy(point).sub(center);const z=distance-delta.dot(back);
     const x=delta.dot(right)/z,y=delta.dot(up)/z;
     lowX=Math.min(lowX,x);highX=Math.max(highX,x);lowY=Math.min(lowY,y);highY=Math.max(highY,y);
   }
   // Center the projected silhouette, not the world's AABB center: in perspective
   // the closer head can fill more pixels than the rear even on a centered wolf.
   center.addScaledVector(right,(lowX+highX)*distance*.47)
     .addScaledVector(up,(lowY+highY)*distance*.47);
 }
 const weight=THREE.MathUtils.smoothstep(fraction,0,.16)*(1-THREE.MathUtils.smoothstep(fraction,.74,1));
 if(weight<=0)return;
 q.copy(camera.quaternion);position.copy(camera.position);
 offset.copy(back).multiplyScalar(distance).add(center);
 camera.position.copy(offset);camera.lookAt(center);
 camera.quaternion.slerp(q,1-weight);camera.position.lerp(position,1-weight);
 camera.fov=THREE.MathUtils.lerp(camera.fov,fov,weight);
 camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
 if(observe&&weight>.995){
   let minX=1e9,minY=1e9,maxX=-1e9,maxY=-1e9;
   for(const p of cached){
     projected.copy(p).project(camera);
     minX=Math.min(minX,projected.x);maxX=Math.max(maxX,projected.x);
     minY=Math.min(minY,projected.y);maxY=Math.max(maxY,projected.y);
   }
   observe({width:(maxX-minX)/2,height:(maxY-minY)/2,maxEdge:Math.max(-minX,maxX,-minY,maxY),aspect:camera.aspect});
 }
}
