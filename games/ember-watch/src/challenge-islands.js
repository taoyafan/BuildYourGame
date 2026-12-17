import * as THREE from '../node_modules/three/build/three.module.min.js';
import { batch } from './facets.js';
import { textureCanvas } from './viewport.js';

// West of the mainland snow mesh (its edge is x=-16), with a water gap around every island.
export const challengePositions=[[-19.7,-21.8],[-24.5,-25.9],[-29.1,-30.7]];
const palettes=[
 [0x586288,0x9badd5,0x79e6ee],
 [0x424779,0x7c98c8,0x61ddea],
 [0x493a72,0x8f78b7,0xcc9df7],
];
const light=new Map([[0x79e6ee,1.65],[0x61ddea,1.65],[0xcc9df7,1.65]]);
function cloudTexture(){
 const canvas=textureCanvas();canvas.width=canvas.height=128;
 const g=canvas.getContext('2d'), mist=g.createRadialGradient(64,64,10,64,64,62);
 mist.addColorStop(0,'#060b18');mist.addColorStop(.32,'#101625f7');mist.addColorStop(.63,'#172039ba');mist.addColorStop(1,'#121b2e00');
 g.fillStyle=mist;g.fillRect(0,0,128,128);
 const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;return tex;
}
export function makeChallengeWaters(world){
 const mid=new THREE.Mesh(new THREE.PlaneGeometry(66,72),new THREE.MeshLambertMaterial({color:0x142b50}));
 mid.rotation.x=-Math.PI/2;mid.position.set(-31,-1.08,-27);
 world.add(mid);
 const {round,finish}=batch(world,new THREE.MeshLambertMaterial({vertexColors:true,toneMapped:false}),new Map());
 for(let i=0;i<116;i++){
   const x=-17.7-(i*.731%1)*29,z=-9-(i*.423%1)*36;
   round(i%7?0x28456b:0x6888a9,x,-1.036,z,.14+(i*.323%1)*.83,.024,.045+(i%3)*.017,1,5,.2);
 }
 finish();
}
export function makeChallengeLandscape(group,index){
 const [stone,shore,gem]=palettes[index];
 const scene=new THREE.Group();group.add(scene);
 const material=new THREE.MeshLambertMaterial({vertexColors:true,toneMapped:false});
 const {round,box,finish}=batch(scene,material,light);
 // Tapered cliffs, small snow cap and a broad unobstructed arena around the marker.
 round(0x28344f,0,-1.58,0,1.18,1.26,1.27,1.78,9);
 round(stone,0,-1.07,0,1.70,1.09,1.61,.93,9,.22);
 round(shore,0,.012,0,1.53,.14,1.47,1,9,.22);
 round(0x40537a,0,.165,.20,.86,.13,.83,1,8);
 round(gem,0,.299,.20,.74,.034,.72,1,8);
 for(let i=0;i<9;i++){
   const a=(i+.29)*Math.PI*2/9, x=Math.cos(a)*1.45,z=Math.sin(a)*1.39;
   round(i%3?stone:shore,x,-.88,z,.15+(i%3)*.06,.79+(i%4)*.13,.23,.76,5,a);
 }
 if(index===0){
   for(const side of [-1,1]){
     box(stone,side*.64,.14,-.72,.36,1,.43,0,.82);
     box(gem,side*.64,.74,-.44,.11,.34,.035);
   }
   box(shore,0,1.13,-.72,1.67,.28,.48);
   box(0xd1e0ee,0,1.37,-.72,1.75,.09,.54);
 }else if(index===1){
   for(let i=0;i<5;i++){
     const a=(i*.25-.1)*Math.PI, h=.6+(i%3)*.33;
     round(i%2?shore:gem,Math.cos(a)*1.08,.16,-Math.sin(a)*1.02,.18,h,.22,.02,5,a);
   }
   for(let i=0;i<4;i++)box(stone,.7+i*.14,.15,.81-i*.11,.28,.15,.11);
 }else {
   for(let i=0;i<6;i++){
     const a=(i+.19)*Math.PI*2/6,h=i===4?1.46:.53+(i%3)*.19;
     round(i===4?gem:stone,Math.cos(a)*1.03,.16,Math.sin(a)*1.05,.23,h,.23,.22,5,a);
   }
   round(0x6f68a0,0,.33,-.23,.39,.21,.39,1,8);
 }
 // Ice floes and shard gardens are positioned around, never across, the center pad.
 for(let i=0;i<8;i++){
   const a=(i+.21)*Math.PI*2/8,x=Math.cos(a)*(1.78+(i%3)*.24),z=Math.sin(a)*(1.74+(i%4)*.15);
   round(i%3?0x395c81:0x87b2cc,x,-1.02,z,.20+(i%3)*.045,.12+(i%2)*.05,.26,.71,5,a);
 }
 for(const side of [-1,1]){
   round(0x253554,side*1.04,.13,-.36,.33,.18,.29,1,6);
   round(gem,side*1.08,.29,-.39,.13,.67+(side===1?.11:0),.16,.02,5,.27);
   round(shore,side*1.14,.25,.04,.14,.28,.16,.18,5);
   round(0xd7e9fa,side*1.24,.11,.63,.12,.075,.32,1,5,.55);
 }
 const terrain=finish();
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
     scene.visible=open;clouds.visible=!open||fade<.99;
     terrain.material.color.setScalar((lit?1:.77)*(.48+fade*.52));
     for(const s of sheets)s.material.opacity=(open?1-fade:1)*.88;
   },
 };
}
