import * as THREE from './vendor/three.module.js';
import { GLTFExporter } from './vendor/GLTFExporter.js';
import { mergeGeometries } from './vendor/BufferGeometryUtils.js';

// Bake instances so the download keeps its brick and tile colors in ordinary GLB viewers.
export async function exportHouse(house) {
  const output = new THREE.Group(); output.name = house.name; output.userData = house.userData;
  const instanceMatrix = new THREE.Matrix4(), color = new THREE.Color();
  house.updateMatrixWorld(true);
  house.traverse(object => {
    if (!object.isInstancedMesh) return;
    const geometries = [];
    for (let i = 0; i < object.count; i++) {
      object.getMatrixAt(i, instanceMatrix); object.getColorAt(i, color);
      const geometry = object.geometry.clone().applyMatrix4(instanceMatrix.premultiply(object.matrixWorld));
      const colors = new Float32Array(geometry.attributes.position.count * 3);
      for (let j = 0; j < colors.length; j += 3) { colors[j] = color.r; colors[j + 1] = color.g; colors[j + 2] = color.b; }
      geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3)); geometries.push(geometry);
    }
    const geometry = mergeGeometries(geometries);
    geometries.forEach(geo => geo.dispose());
    const material = object.material.clone(); material.vertexColors = true;
    const mesh = new THREE.Mesh(geometry, material); mesh.name = object.name; output.add(mesh);
  });
  try { return await new GLTFExporter().parseAsync(output, { binary: true, onlyVisible: true }); }
  finally { output.traverse(object => { if (object.isMesh) { object.geometry.dispose(); object.material.dispose(); } }); }
}
