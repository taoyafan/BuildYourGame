import * as T from 'three';
import { clamp, ease } from './course.js';
import { placeArt } from './art-kit.js';

const TINTS=[
  new T.Color(0x777363),new T.Color(0x4a6540),new T.Color(0x7a8986),new T.Color(0x937c5d),
];
const STONE=[
  new T.Color(0x656f6e),new T.Color(0x59676a),new T.Color(0x70817c),new T.Color(0x535f5e),
];
const seeded=(value)=>()=>((value=(Math.imul(value,1664525)+1013904223)>>>0)/4294967296);
const exp=Math.exp;
const noise=(x,z)=>Math.sin(x*.83+z*.57)*.53+Math.sin(x*1.79-z*.81)*.23+
  Math.cos(x*3.45+z*1.35)*.129+Math.sin(x*5.28-z*2.31)*.065;
const fade=(from,to,value)=>ease(clamp((value-from)/(to-from),0,1));

function foothillHeight(x,s){
  const path=Math.max(-.43,s*.371-.42);
  const side=fade(2.35,5.55,Math.abs(x));
  const rise=fade(-5,12,s);
  const left=.43+1.36*exp((x+8.12)**2*-.17)+1.46*rise+.41*Math.sin(.241*s);
  const right=.13+.59*Math.sin(s*.23-.89)-.46*fade(4,9,x);
  const setback=fade(13.5,21.4,s)*(s>16 ? 1.85+.86*(s-16) : 1.85);
  const grass=side*((x<0?left:right)+noise(x,s)*.78)+noise(x,s)*.115;
  return path-setback+grass;
}
function stoneGrain(){
  const c=document.createElement('canvas');c.width=c.height=96;
  const ctx=c.getContext('2d'),out=ctx.createImageData(96,96);
  for(let j=0;j<96;j++)for(let i=0;i<96;i++){
    const a=i/96*6.28,b=j/96*6.28;
    const grain=noise(Math.sin(a)*3.9+Math.cos(b)*2.3,Math.cos(a)*3.7+Math.sin(b)*3.92);
    const detail=noise(Math.sin(a)*12.14+Math.sin(b)*7.21,Math.cos(a)*5.7+Math.cos(b)*11.3);
    const v=245+grain*27+detail*11-Math.abs(Math.sin(i*12.91+j*21.166)*12);
    const k=(j*96+i)*4;
    out.data[k]=out.data[k+1]=out.data[k+2]=clamp(v,0,255);
    out.data[k+3]=255;
  }
  ctx.putImageData(out,0,0);
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
  map.wrapS=T.RepeatWrapping;map.wrapT=T.RepeatWrapping;map.anisotropy=2;
  return map;
}

function hillMesh(material,steps) {
  const nx=63,ns=73, verts=[], uv=[], colors=[], faces=[];
  for(let j=0;j<=ns;j++)for(let i=0;i<=nx;i++){
    const x=-20+i/nx*42,s=-17+j/ns*38;
    const perturb=fade(2,6,Math.abs(x));
    const X=x+noise(x,s)*.089*perturb,S=s+noise(s,x)*.117*perturb;
    let height=foothillHeight(X,S);
    // The trail supports the first few treads; dark washouts separate real landing surfaces.
    if(S>.44&&S<19.25&&Math.abs(X)<1.75){
      let distance=4;
      for(const p of steps.slice(0,8)){distance=Math.min(distance,Math.abs(S-p.s)-p.depth*.48);}
      const ditch=fade(.06,.82,distance)*(1-fade(.71,1.72,Math.abs(X)));
      height-=ditch*(.36+.24*fade(6,15,S));
    }
    verts.push(X,height,-S);uv.push(X*.43+height*.18,S*.42-height*.34);
    const grade=Math.abs(foothillHeight(X+.28,S)-foothillHeight(X-.28,S));
    const rough=noise(X,S)*.69;
    const col=TINTS[0].clone().lerp(TINTS[1],(.40+rough*.4)*fade(2.4,5.9,Math.abs(X)))
      .lerp(TINTS[2],clamp(grade*.52+.1,0,.85)).lerp(TINTS[3],Math.max(0,-rough*.17))
      .multiplyScalar(.86+rough*.27+Math.min(height*.021,.24));
    col.lerp(new T.Color(0xa8ae9d),.58);
    colors.push(col.r,col.g,col.b);
    if(i&&j){
      const a=j*(nx+1)+i;
      faces.push(a,a-1,a-nx-2,a,a-nx-2,a-nx-1);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(verts,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setIndex(faces);
  g.computeVertexNormals();
  // Check orientation: the earth is lit/shadowed on its upward side.
  const n=g.getAttribute('normal');
  if(n.getY(220)<0){
    for(let i=0;i<faces.length;i+=3){const v=faces[i+1];faces[i+1]=faces[i+2];faces[i+2]=v;}
    g.setIndex(faces);g.computeVertexNormals();
  }
  const land=new T.Mesh(g,material);land.name='FoothillSlope';land.receiveShadow=true;
  return land;
}

function tileGeo() {
  const shape=new T.Shape();
  [ [-.47,-.45],[.43,-.47],[.50,-.32],[.48,.37],[.39,.46],[-.44,.46],[-.51,.29],[-.50,-.32] ].forEach(([x,y],i)=>i?shape.lineTo(x,y):shape.moveTo(x,y));
  shape.closePath();
  const g=new T.ExtrudeGeometry(shape,{depth:.117,bevelEnabled:true,bevelThickness:.027,bevelSize:.026,bevelSegments:2,steps:1,curveSegments:1});
  g.rotateX(-Math.PI*.5);g.translate(0,-.134,0);return g;
}
function courtyard(scene,mat){
  const dummy=new T.Object3D(),rng=seeded(5812),tiles=new T.InstancedMesh(tileGeo(),mat,33);
  let k=0;
  for(let row=0;row<6;row++)for(let col=0;col<6;col++){
    if((row===4&&col===0)||(row===5&&(col===0||col===5)))continue;
    const x=(col-2.5)*.90+(row%2===0?.105:-.115),s=-5.42+row*1.14;
    dummy.position.set(x,-.208+.044*row+(rng()-.5)*.015,-s);
    dummy.rotation.y=(rng()-.5)*.054;
    dummy.scale.set(.87+rng()*.08,1.12,1.09);
    dummy.updateMatrix();tiles.setMatrixAt(k,dummy.matrix);tiles.setColorAt(k,STONE[(k+row)%4]);
    k++;
  }
  tiles.receiveShadow=true;scene.add(tiles);
}

function terraces(scene,steps,kit){
  const support=new T.MeshStandardMaterial({color:0x667372,roughness:.95});
  const stone=tileGeo();stone.translate(0,.114,0);
  for(let i=1;i<=7;i++){
    const p=steps[i];
    // Slate is embedded in the lower rock spine, not balanced on stacks of clean boxes.
    const m=new T.Mesh(stone,support);
    m.position.set(p.x+(i%2===0?.056:-.083),p.y-.392,-p.s+.059);
    m.scale.set(p.width*.929,i>4?1.31:1.57,p.depth*.98);
    m.rotation.y=i%2===0?.040:-.054;
    m.receiveShadow=true;scene.add(m);
    if(i>=3){
      const model=kit.get(i%2===0?'RidgeCleft':'RidgeRock'),side=i%2===0?-1:1;
      placeArt(scene,model,p.x+side*(i>5?.71:1.02),p.y-.68,-p.s+.23,
        p.width*(i>5?.73:.50),i>5?1.71:1.25,p.depth*.77,i*.77,false);
    }
  }
}
function greenery(scene){
  const rng=seeded(92404);
  const verts=[],indices=[],colors=[];
  const col0=new T.Color(0x395536),col1=new T.Color(0x758961);
  for(let h=0;h<118;h++){
    const side=h%2===0?1:-1, x=side*(2.47+rng()*4.45),s=-7+rng()*17.5;
    const y=foothillHeight(x,s); const scale=.31+rng()*.55;
    const rot=rng()*6.28;
    for(let leaf=0;leaf<5;leaf++){
      const a=rot+leaf*2.399,dx=Math.cos(a),dz=Math.sin(a),len=scale*(.62+rng()*.61);
      const lx=-dz*.064*scale,lz=dx*.064*scale;
      const o=verts.length/3; const c=col0.clone().lerp(col1,rng()*.85);
      verts.push(x,y,-s,
        x+dx*len*.51+lx,y+len*.72,-s+dz*len*.51+lz,
        x+dx*len,y+len*.57,-s+dz*len,
        x+dx*len*.51-lx,y+len*.63,-s+dz*len*.51-lz,
        x+dx*len*.51,y+len*.76,-s+dz*len*.51);
      for(let i=0;i<5;i++)colors.push(c.r*(.8+i*.05),c.g*(.8+i*.05),c.b*(.8+i*.05));
      indices.push(o,o+1,o+4,o+1,o+2,o+4,o+2,o+3,o+4,o+3,o,o+4);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(verts,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeVertexNormals();
  const trefoils=new T.Mesh(g,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}));
  scene.add(trefoils);
}

export function makeFoothill(scene,steps,kit){
  const g=new T.Group();g.name='GroundAndPines';scene.add(g);
  const grain=kit.terrain||stoneGrain(),earth=new T.MeshLambertMaterial({color:0xf1f6eb,map:grain,vertexColors:true});
  const pebbles=new T.MeshStandardMaterial({color:0xd8ded9,roughness:.90,map:kit.jade||grain});
  g.add(hillMesh(earth,steps));
  courtyard(g,pebbles);
  terraces(g,steps,kit);
  greenery(g);
  const stone=kit.get('RidgeRock'),cliff=kit.get('RidgeCleft'),pine=kit.get('WindPine');
  const formations=[
    [-6.9,1.23,-2.41,3.46,4.37,3.1,.54],
    [-9.94,5.11,-11.25,4.87,9.8,4.62,1.68],
    [-8.9,6.98,-17.1,3.56,8.2,3.7,3.22],
    [5.7,.01,.42,2.45,2.1,2.96,4.37],
    [7.4,1.89,-11.88,3.68,4.2,2.4,4.54],
  ];
  for(let i=0;i<formations.length;i++){
    const p=formations[i];placeArt(g,i%2===0?stone:cliff,...p,false);
  }
  const trees=[
    [-3.24,-2.91,2.74,1.64],[-3.53,.59,3.63,.96],[-6.10,5.12,2.53,2.86],
    [4.13,-3.01,2.02,4.84],[5.13, 2.2,2.18,1.91],[5.87,10.82,2.08,.51],
    [-7.35,12.7,2.93,1.64],[-11.08,6.8,3.3,.12],
  ];
  for(const [x,s,sz,a] of trees)placeArt(g,pine,x,foothillHeight(x,s)-.12,-s,sz,sz,sz,a,false);
  return g;
}
