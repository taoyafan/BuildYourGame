import * as THREE from '../node_modules/three/build/three.module.min.js';
import { textureCanvas } from './viewport.js';

// West of the mainland snow mesh (its edge is x=-16), with a water gap around every island.
export const challengePositions=[[-6.4,-24.15],[-8.5,-29.05],[-8.1,-34.2]];
function cloudTexture(){
 const canvas=textureCanvas();canvas.width=canvas.height=128;
 const g=canvas.getContext('2d'), mist=g.createRadialGradient(64,64,10,64,64,62);
 mist.addColorStop(0,'#060b18');mist.addColorStop(.32,'#101625f7');mist.addColorStop(.63,'#172039ba');mist.addColorStop(1,'#121b2e00');
 g.fillStyle=mist;g.fillRect(0,0,128,128);
 const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;return tex;
}
export function makeChallengeLandscape(group,index,makeSite){
 const terrain=makeSite(group,index);
 const tex=cloudTexture(), clouds=new THREE.Group();
 group.add(clouds);
 const sheets=[];
 for(let i=0;i<6;i++){
   const m=new THREE.SpriteMaterial({map:tex,transparent:true,depthWrite:false,color:i%2?0xd9e3ff:0xbacafb,toneMapped:false,fog:false});
   const s=new THREE.Sprite(m);
   s.position.set(Math.cos(i*2.39)*1.06,.84+(i%3)*.48,Math.sin(i*2.39)*.91);
   s.scale.set(3.15+(i%2)*.42,2.65+(i%3)*.2,1);s.renderOrder=1;
   clouds.add(s);sheets.push(s);
 }
 return {
   update(open,lit,fade=1){
     terrain.visible=open;clouds.visible=!open||fade<.99;
     terrain.material.color.setScalar((lit?1:.81)*(.48+fade*.52));
     for(const s of sheets)s.material.opacity=(open?1-fade:1)*.88;
   },
 };
}
