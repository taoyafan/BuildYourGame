import * as THREE from '../node_modules/three/build/three.module.min.js';
import { batch } from './facets.js';
import { createArbalester } from './arbalester.js';
import { createCollector } from './collector.js';
import { createDrummer } from './drummer.js';
import { createFrostHunter } from './frost-hunter.js';
import { createRaven } from './raven.js';
import { createTorchbearer } from './torchbearer.js';
import { halo, keep } from './soft-mesh.js';

/** 按职业创建同伴。prop 可替换火把与霜晶手里的武器。 */
export function createWatcher(role,prop) {
  if(role==='torch_thrower') return createTorchbearer(prop);
  if(role==='frost_hunter') return createFrostHunter(prop);
  if(role==='collector') return createCollector();
  if(role==='drummer') return createDrummer();
  if(role==='crow_scout') return createRaven();
  return createArbalester();
}

const postMat=keep(new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide,toneMapped:false}));
const timber=0x9a4a2a, beam=0xc9682f, plank=0x5f2f2b, brace=0x7a3b33, stone=0x66708f, snow=0xe4eeff, snowEdge=0xb9cdf2, brass=0xffb03c, amber=0xffc53d;
const postGlow=new Map([[brass,2],[amber,5],[snow,1.5],[snowEdge,1.3],[0xd23a30,2],[beam,1.12],[timber,1.2],[plank,1.3],[brace,1.3]]);

// A timber post on splayed legs. Walls stop short of the ground, so wolves stay visible underneath.
function buildPost({face,loft,box},s,h) {
  const W=.47, foot=.57;
  // A soft drift: wide base, rounded shoulder, slightly off-centre crown.
  const drift=(x,y,z,w,d,t,lean=0)=>{
    const base=[[-.5,-.34],[-.3,-.5],[.3,-.5],[.5,-.3],[.5,.32],[.28,.5],[-.32,.5],[-.5,.3]].map(([a,b])=>[a*w,b*d]);
    loft(snowEdge,base,[[y-.015,.96,x,z],[y+t*.4,1.04,x,z]]);
    loft(snow,base,[[y+t*.4,1.04,x,z],[y+t*.8,.8,x+lean*.4,z],[y+t,.42,x+lean,z]]);
  };
  const slab=(color,[ax,az,ay],[bx,bz,by],w,d)=>{
    const ring=(x,y,z)=>[[-w,-d],[w,-d],[w,d],[-w,d]].map(([a,b])=>[x+a/2,y,z+b/2]);
    const a=ring(ax,ay,az),b=ring(bx,by,bz);
    for(let i=0;i<4;i++) face(color,a[i],a[(i+1)%4],b[(i+1)%4],b[i]);
  };
  for(const x of [-1,1]) for(const z of [-1,1]) {
    slab(z>0?beam:timber,[x*foot,z*foot,-h+.1],[x*(W-.03),z*(W-.03),-.2],.17,.17);
    box(stone,x*foot,-h-.05,z*foot,.31,.23,.31,0,.8);
    drift(x*foot,-h+.17,z*foot,.27,.27,.07);
    // Corner blocks tie the beams together and carry the railing.
    box(beam,x*W,-.25,z*W,.21,.21,.21);
    box(timber,x*W,-.04,z*W,.15,.27,.15);
    if(!(x===s&&z>0)) drift(x*W,.23,z*W,.21,.21,.1,.02*x);
  }
  for(const z of [-1,1]) {
    box(beam,0,-.22,z*W,.78,.15,.15);
    box(timber,0,.08,z*W,.8,.1,.09);
    drift(0,.18,z*W,.74,.15,.06);
    box(beam,0,-.8,z*(W+.05),.92,.11,.11);
    drift(z*.2,-.69,z*(W+.05),.36,.13,.045);
    // Dark boards with a cross brace.
    box(plank,0,-.7,z*(W-.05),.82,.5,.05);
  }
  for(const x of [-1,1]) {
    box(beam,x*W,-.22,0,.15,.15,.78);
    box(timber,x*W,.08,0,.09,.1,.8);
    drift(x*W,.18,0,.15,.74,.06);
    box(plank,x*(W-.05),-.7,0,.05,.5,.82);
    for(const k of [-1,1]) slab(brace,[x*(W+.01),k*.34,-.68],[x*(W+.01),-k*.34,-.24],.05,.09);
  }
  box(plank,0,-.12,0,.86,.1,.86);
  box(0x9c5a38,0,-.03,0,.84,.03,.84);
  // The star banner hangs on the player's side.
  const z=W+.09;
  box(brass,0,-.26,z,.56,.045,.045);
  for(const x of [-1,1]) box(brass,x*.29,-.275,z,.05,.075,.075);
  const cloth=(k,dz,tail)=>[[-.21*k,-.27],[.21*k,-.27],[.21*k,-.71-tail],[0,-.6-tail],[-.21*k,-.71-tail]].map(([x,y])=>[x,y,z+dz]);
  for(const [color,k,dz,tail] of [[brass,1,.012,.02],[0xd23a30,.8,.022,-.02]]) {
    const [a,b,c,d,e]=cloth(k,dz,tail);
    face(color,a,b,c,d);face(color,a,d,e);
  }
  const star=(r,a)=>[r*Math.sin(a),-.45+r*Math.cos(a)*1.15,z+.032];
  for(let i=0;i<8;i++) face(brass,[0,-.45,z+.05],star(i%2?.03:.1,i*Math.PI/4),star(i%2?.1:.03,(i+1)*Math.PI/4));
  // A lantern stands on the outer corner, clear of the companion.
  const lx=s*W;
  box(beam,lx,.2,W,.23,.06,.23);
  box(amber,lx,.26,W,.15,.23,.15,0,1.15);
  for(const x of [-1,1]) for(const k of [-1,1]) box(timber,lx+x*.085,.26,W+k*.085,.035,.24,.035);
  box(beam,lx,.49,W,.26,.06,.26);
  drift(lx,.55,W,.25,.25,.11,.02*s);
}

// Each occupied slot brings its own lookout. The root stays at deck height,
// so hand effects and ally actions follow the same position as the model.
export function stationWatcher(watcher,slot) {
  const {root}=watcher;
  const s=Math.sign(slot.x), h=slot.y;
  root.position.copy(slot);
  for(const part of root.children) part.scale.multiplyScalar(.78);
  // On the right-hand deck the outer arm falls off a portrait screen.
  if(s>0) watcher.useLeftHand?.();
  const tower=batch(root,postMat,postGlow);
  buildPost(tower,s,h);
  const platform=tower.finish();
  platform.receiveShadow=false;
  const lamp=halo(0xffa23a);
  lamp.position.set(s*.47,.44,.47);lamp.scale.setScalar(.85);
  root.add(lamp);
  return root;
}
