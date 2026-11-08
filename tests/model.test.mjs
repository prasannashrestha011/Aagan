import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../dist/vendor/three.module.js';
import { buildHouse } from '../dist/model.js';
import { buildTemple } from '../dist/nyatapola.js';

test('the complete house has finite, reusable geometry at a consistent scale', () => {
  const house = buildHouse();
  const bounds = new THREE.Box3().setFromObject(house), size = bounds.getSize(new THREE.Vector3());
  assert.ok(size.x > 9 && size.x < 12, 'courtyard width');
  assert.ok(size.y > 9 && size.y < 11, 'roof and rooftop pavilion height');
  assert.ok(size.z > 8 && size.z < 10, 'courtyard depth');
  assert.ok(house.userData.instances > 4000, 'individual architectural details');
  assert.ok(house.children.length < 100, 'details are batched for browser rendering');
  const names = new Set();
  const matrix = new THREE.Matrix4();
  for (const mesh of house.children) {
    names.add(mesh.material.name);
    assert.ok(mesh.isInstancedMesh && mesh.count > 0);
    assert.equal(mesh.instanceColor.count, mesh.count);
    for (const coordinate of mesh.geometry.attributes.position.array) assert.ok(Number.isFinite(coordinate));
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      assert.ok(matrix.elements.every(Number.isFinite));
      assert.ok(matrix.determinant() > 0, 'no collapsed or inverted details');
    }
  }
  for (const name of ['Fired brick', 'Carved sal timber', 'Terracotta roof tile', 'Courtyard stone', 'Brass door hardware']) assert.ok(names.has(name));
});

test('the procedural house is deterministic', () => {
  const first = buildHouse(), second = buildHouse();
  assert.equal(first.userData.instances, second.userData.instances);
  assert.equal(first.children.length, second.children.length);
  for (let i = 0; i < first.children.length; i++) {
    assert.deepEqual(first.children[i].instanceMatrix.array, second.children[i].instanceMatrix.array);
    assert.deepEqual(first.children[i].instanceColor.array, second.children[i].instanceColor.array);
  }
});

test('Nyatapola has five tapering roofs and paired guardians at all five landings', () => {
  const temple = buildTemple();
  const matrix = new THREE.Matrix4();
  const bounds = new THREE.Box3().setFromObject(temple);
  assert.ok(bounds.max.y > 33 && bounds.max.y < 34);
  assert.equal(bounds.min.y, 0);
  assert.ok(bounds.max.z + bounds.min.z > 3.8, 'the lower terrace and entrance stair project toward the square');

  const roofs = temple.children.filter(mesh => mesh.name.startsWith('Roof '));
  assert.equal(roofs.length, 5);
  const eaveWidths = [16.2, 12.6, 9.3, 7.0, 5.0];
  const eaveLevels = [14.0, 19.5, 23.8, 27.0, 29.7];
  for (const [i, roof] of roofs.entries()) {
    assert.equal(roof.count, 4);
    const roofBounds = new THREE.Box3().setFromObject(roof);
    assert.ok(Math.abs(roofBounds.max.x * 2 - eaveWidths[i]) < 0.15, 'eave span from the published elevation');
    assert.ok(Math.abs(roofBounds.min.y - eaveLevels[i]) < 0.15, 'eave height from the published elevation');
  }
  const guardians = temple.getObjectByName('Stone guardians');
  const guardianLandings = [1.11, 3.02, 4.90, 6.52, 7.84];
  for (const landing of guardianLandings) {
    const sides = new Set();
    for (let i = 0; i < guardians.count; i++) {
      guardians.getMatrixAt(i, matrix);
      const [x, y] = matrix.elements.slice(12, 14);
      if (y > landing + 0.33 && y < landing + 0.47) sides.add(Math.sign(x));
    }
    assert.deepEqual(sides, new Set([-1, 1]));
  }
  temple.updateMatrixWorld(true);
  const entrance = new THREE.Raycaster(new THREE.Vector3(0, 10, 6), new THREE.Vector3(0, 0, -1));
  const [firstHit] = entrance.intersectObject(temple);
  assert.ok(firstHit.point.z > 3.3 && firstHit.point.z < 3.55, 'open gallery in front of the recessed cella');
  for (const mesh of temple.children) {
    assert.ok(mesh.isInstancedMesh && mesh.count > 0);
    assert.ok(mesh.geometry.attributes.normal.array.every(Number.isFinite));
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      assert.ok(matrix.elements.every(Number.isFinite) && matrix.determinant() > 0);
    }
  }
});
