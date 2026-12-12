import * as THREE from '../node_modules/three/build/three.module.min.js';

// A single WebGL surface presents the scene and the transparent interface layers.
export function createCompositor(renderer, layers) {
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 2);
  camera.position.z = 1;
  const scene = new THREE.Scene();
  const plane = new THREE.PlaneGeometry(2, 2);
  const meshes = layers.map((layer, index) => {
    const map = new THREE.CanvasTexture(layer.canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.generateMipmaps = false;
    map.minFilter = THREE.LinearFilter;
    const mesh = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({
      map, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
    }));
    mesh.renderOrder = index;
    scene.add(mesh);
    return mesh;
  });
  return () => {
    for (const [i, layer] of layers.entries()) {
      const mesh = meshes[i];
      mesh.visible = layer.shown;
      if (layer.changed && layer.shown) {
        mesh.material.map.needsUpdate = true;
        layer.changed = false;
      }
    }
    const clear = renderer.autoClear;
    renderer.autoClear = false;
    try { renderer.render(scene, camera); }
    finally { renderer.autoClear = clear; }
  };
}
