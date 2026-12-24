import * as THREE from 'three';

const cube = new THREE.BoxGeometry();
const orb = new THREE.IcosahedronGeometry(0.5, 1);
const gem = new THREE.DodecahedronGeometry(0.5);
const drum = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
const palette = new Map();

export function group(parent, x = 0, y = 0, z = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

export function paint(color) {
  if (!palette.has(color)) palette.set(color, new THREE.MeshLambertMaterial({ color }));
  return palette.get(color);
}

export function mesh(parent, shape, color, x, y, z, w = 1, h = 1, d = 1) {
  const m = new THREE.Mesh(shape, color.isMaterial ? color : paint(color));
  m.position.set(x, y, z);
  m.scale.set(w, h, d);
  parent.add(m);
  return m;
}

export const box = (parent, ...args) => mesh(parent, cube, ...args);
export const ball = (parent, ...args) => mesh(parent, orb, ...args);
export const facet = (parent, ...args) => mesh(parent, gem, ...args);
export const cylinder = (parent, ...args) => mesh(parent, drum, ...args);

// 按形状合批固定部件。所有颜色与几何共用，街区换出时只释放实例缓冲。
export function batch(root) {
  const buckets = new Map();
  root.updateMatrixWorld(true);
  const inverse = root.matrixWorld.clone().invert();
  const local = new THREE.Matrix4();
  root.traverse((m) => {
    if (!m.isMesh || m.material.map || m.material.transparent || m.isInstancedMesh) return;
    if (!buckets.has(m.geometry)) buckets.set(m.geometry, []);
    buckets.get(m.geometry).push(m);
  });
  for (const [shape, parts] of buckets) {
    if (parts.length < 2) continue;
    const instances = new THREE.InstancedMesh(shape, paint(0xffffff), parts.length);
    parts.forEach((part, i) => {
      instances.setMatrixAt(i, local.multiplyMatrices(inverse, part.matrixWorld));
      instances.setColorAt(i, part.material.color);
      part.removeFromParent();
    });
    root.add(instances);
  }
}

export function canvasMap(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// XY 轮廓沿纵深挤出，倒角通过法线接住侧光。
export function cutout(points, thickness, bevel) {
  const shape = new THREE.Shape(points.map((p) => new THREE.Vector2(...p)));
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 1,
  });
  geometry.translate(0, 0, -thickness / 2);
  return geometry;
}
