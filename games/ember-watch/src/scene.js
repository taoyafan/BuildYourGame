import { addNightSky } from './battle-landscape.js';
import { batch } from './facets.js';
export { buildBattleRoute } from './battle-landscape.js';
import { textureCanvas } from './viewport.js';
import * as THREE from '../node_modules/three/build/three.module.min.js';

/**
 * 为未来肉鸽/招人/塔防预留的场景世界坐标槽位（单位：米，+Z 朝向哨台，-Z 朝向远方雾林）
 */
export const OUTPOST_SLOTS = {
  playerEye: new THREE.Vector3(0, 2.9, 6.2),
  // 同伴沿两侧错开，哨台高度调低以开阔视野并让重弩平射可自然贯通整列。
  allies: [
    new THREE.Vector3(-2.12, 1.35, 0.1),
    new THREE.Vector3(2.12, 1.35, 0.1),
    new THREE.Vector3(-2.56, 2.05, -0.7),
    new THREE.Vector3(2.56, 2.05, -0.7),
  ],
  // 未来塔防/防线建造格（木栅栏、拒马、篝火台、箭塔）
  defenses: [
    new THREE.Vector3(-3.2, 0, -2.5),
    new THREE.Vector3(0, 0, -3.0),
    new THREE.Vector3(3.2, 0, -2.5),
    new THREE.Vector3(-4.4, 0, -9.5),
    new THREE.Vector3(4.4, 0, -9.5),
  ],
};

function createSnowTexture() {
  const c = textureCanvas();
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#cad9ef';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3400; i++) {
    const v = 180 + Math.floor(Math.random() * 72);
    ctx.fillStyle = `rgba(${v},${v + 8},${Math.min(255, v + 18)},0.34)`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(24, 24);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 构建第 1 章场景：雪原松林 2.2m 微高台哨站
 */
export function buildSnowOutpostScene(scene) {
  scene.background = new THREE.Color(0x0d1729);
  scene.fog = new THREE.FogExp2(0x101e36, 0.025);

  // 冷暖主光源：冷月光 + 半球环境光 + 暖金篝火
  addNightSky(scene);
  const hemiLight = new THREE.HemisphereLight(0x99c4f3, 0x43405b, 1.02);
  scene.add(hemiLight);

  const moonLight = new THREE.DirectionalLight(0xb4e0ff, 1.72);
  moonLight.position.set(-16, 24, -13);
  moonLight.castShadow = true;
  moonLight.shadow.mapSize.set(1024, 1024);
  moonLight.shadow.camera.near = 2;
  moonLight.shadow.camera.far = 90;
  const d = 26;
  moonLight.shadow.camera.left = -d;
  moonLight.shadow.camera.right = d;
  moonLight.shadow.camera.top = d;
  moonLight.shadow.camera.bottom = -d;
  moonLight.shadow.bias = -0.0006;
  moonLight.shadow.normalBias = .036;
  scene.add(moonLight);

  // 左右双暖色火盆/篝火（提供强烈的暖色近景安全感与冷暖对比）
  const leftFireLight = new THREE.PointLight(0xff8a36, 5.4, 18, 1.4);
  leftFireLight.position.set(-1.15, 1.55, 3.0);
  scene.add(leftFireLight);

  const rightFireLight = new THREE.PointLight(0xff7b2e, 3.6, 15, 1.5);
  rightFireLight.position.set(1.15, 1.55, 3.0);
  scene.add(rightFireLight);

  // ==========================================
  // 1. 起伏雪道（中间宽 12m 平坦迎敌雪道，两侧缓坡）
  // ==========================================
  const groundGeo = new THREE.PlaneGeometry(110, 120, 56, 60);
  groundGeo.rotateX(-Math.PI / 2);
  const gPos = groundGeo.attributes.position;
  for (let i = 0; i < gPos.count; i++) {
    const x = gPos.getX(i);
    const z = gPos.getZ(i);
    const sideFactor = Math.min(1, Math.max(0, (Math.abs(x) - 6) / 12));
    const h =
      (Math.sin(x * 0.19) * Math.cos(z * 0.15) * 1.45 + Math.sin(z * 0.42) * 0.18) * sideFactor;
    gPos.setY(i, h);
  }
  const flatGroundGeo = groundGeo.toNonIndexed();
  flatGroundGeo.computeVertexNormals();
  const groundMat = new THREE.MeshStandardMaterial({
    map: createSnowTexture(),
    color: 0xb0cce3,
    roughness: 0.92,
    metalness: 0.02,
    flatShading: true,
  });
  const ground = new THREE.Mesh(flatGroundGeo, groundMat);
  ground.position.z = -24;
  ground.receiveShadow = true;
  scene.add(ground);

  // ==========================================
  // 2. 哨台胸墙 & 火盆（前景代入感）
  // ==========================================
  const iron=0x32293a, brass=0xbb7038, wood=0x6b3934;
  const stand=batch(scene,new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide}));
  stand.box(wood,0,1.48,4.7,3.2,.23,.27);
  stand.box(0xafc9e3,0,1.71,4.7,3.22,.066,.28);
  const flames=[];
  const glow=textureCanvas();
  glow.width=glow.height=96;
  const g=glow.getContext('2d');
  const falloff=g.createRadialGradient(48,48,0,48,48,48);
  falloff.addColorStop(0,'#ffe29b'); falloff.addColorStop(.38,'#ff91215c'); falloff.addColorStop(1,'#ff5f0000');
  g.fillStyle=falloff; g.fillRect(0,0,96,96);
  const map=new THREE.CanvasTexture(glow);
  map.colorSpace=THREE.SRGBColorSpace;
  const outer=new THREE.MeshBasicMaterial({color:0xff6415,toneMapped:false});
  const inner=new THREE.MeshBasicMaterial({color:0xffda72,toneMapped:false});
  const shape=new THREE.OctahedronGeometry(1);
  for(const s of [-1,1]) {
    const x=s*1.018,z=3;
    stand.round(wood,x,0,z,.14,1.04,.14,.86,8);
    stand.round(iron,x,.65,z,.146,.21,.146,.95,8);
    stand.face(0xffbd50,[x,.68,z+.15],[x+.055,.755,z+.15],[x,.84,z+.15],[x-.055,.755,z+.15]);
    for (const y of [.59,.86]) stand.round(brass,x,y,z,.15,.05,.15,1,8);
    stand.round(iron,x,.97,z,.135,.25,.135,2.05,8);
    stand.round(brass,x,1.22,z,.278,.056,.278,1,8);
    for(let i=0;i<8;i++) {
      const a=i*Math.PI/4;
      stand.box(iron,x+.238*Math.cos(a),1.18,z+.238*Math.sin(a),.052,.18,.052,a,.42);
    }
    const halo=new THREE.Sprite(new THREE.SpriteMaterial({map,blending:THREE.AdditiveBlending,depthWrite:false}));
    halo.position.set(x,1.54,z+.16);
    halo.scale.setScalar(1.27);
    scene.add(halo);
    for(let j=0;j<5;j++) {
      const flame=new THREE.Mesh(shape,j<3?outer:inner);
      const h=[.295,.186,.155,.205,.107][j], dx=[0,-.122,.12,-.03,.072][j];
      flame.position.set(x+dx,1.26+h*.75,z+(j<3?0:.104));
      flame.scale.set(h*.49,h,h*.47);
      scene.add(flame);
      flames.push({flame,h,phase:2*s+j*1.7});
    }
  }
  stand.finish().receiveShadow=false;

  // 3. 雪只出现在哨台外。用相机深度衰减透明度，并限制雪点的屏幕尺寸。
  // ==========================================
  const snowCount = 330;
  const snowGeo = new THREE.BufferGeometry();
  const snowPos = new Float32Array(snowCount * 3);
  for (let i = 0; i < snowCount; i++) {
    snowPos[i * 3] = (Math.random() - 0.5) * 36;
    snowPos[i * 3 + 1] = Math.random() * 14;
    snowPos[i * 3 + 2] = -Math.random() * 49;
  }
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const snowPoints = new THREE.Points(
    snowGeo,
    new THREE.ShaderMaterial({
      transparent:true, depthWrite:false,
      uniforms:{pixelRatio:{value:1}},
      vertexShader:`
        uniform float pixelRatio;
        varying float alpha;
        void main() {
          vec4 p=modelViewMatrix*vec4(position,1.);
          float depth=max(1.,-p.z);
          alpha=.65*smoothstep(6.,14.,depth)*(1.-smoothstep(29.,52.,depth));
          gl_Position=projectionMatrix*p;
          gl_PointSize=clamp(47./depth,1.4,3.1)*pixelRatio;
        }`,
      fragmentShader:`
        varying float alpha;
        void main() {
          float r=distance(gl_PointCoord,vec2(.5));
          gl_FragColor=vec4(.89,.96,1.,alpha*(1.-smoothstep(.12,.5,r)));
        }`,
    })
  );
  snowPoints.onBeforeRender=renderer=>{ snowPoints.material.uniforms.pixelRatio.value=renderer.getPixelRatio(); };
  scene.add(snowPoints);

  function updateEnvironment(dt, elapsed) {
    // 篝火摇曳
    leftFireLight.intensity = 4.9 + Math.sin(elapsed * 12) * 0.55 + Math.sin(elapsed * 23) * 0.35;
    rightFireLight.intensity = 3.4 + Math.cos(elapsed * 10.5) * 0.4 + Math.sin(elapsed * 19) * 0.3;

    for (const {flame,h,phase} of flames) {
      const p=elapsed*8+phase;
      flame.scale.y=h*(1+.16*Math.sin(p)+.1*Math.cos(p*2.4));
      flame.rotation.z=.24*Math.sin(p)+.12*Math.cos(2.7*p);
    }

    // 飘雪下落
    const arr = snowGeo.attributes.position.array;
    for (let i = 0; i < snowCount; i++) {
      arr[i * 3 + 1] -= dt * 1.45;
      arr[i * 3] += Math.sin(elapsed * 0.9 + i) * dt * 0.35;
      if (arr[i * 3 + 1] < 0) arr[i * 3 + 1] = 14;
    }
    snowGeo.attributes.position.needsUpdate = true;
  }

  return { updateEnvironment };
}
