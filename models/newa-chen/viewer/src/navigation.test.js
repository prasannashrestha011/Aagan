import assert from 'node:assert/strict';
import { openSync, closeSync, readSync, statSync } from 'node:fs';
import test from 'node:test';
import { moveOnFoot } from './navigation.js';

const asset = new URL('../../exports/newari_heritage_house.glb', import.meta.url);
const file = openSync(asset, 'r');
const header = Buffer.alloc(20);
readSync(file, header, 0, header.length, 0);
assert.equal(header.subarray(0, 4).toString(), 'glTF');
assert.equal(header.readUInt32LE(4), 2);
assert.equal(header.readUInt32LE(8), statSync(asset).size);
const json = Buffer.alloc(header.readUInt32LE(12));
readSync(file, json, 0, json.length, 20);
closeSync(file);
const gltf = JSON.parse(json);
const nav = JSON.parse(gltf.nodes.find(node => node.extras?.walkthrough).extras.walkthrough);

function go(from, x, y) {
  const dx = x - from[0], dy = y - from[1];
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 0.045));
  let position = from;
  for (let i = 0; i < steps; i++) position = moveOnFoot(position, dx / steps, dy / steps, nav);
  return position;
}

test('the export embeds textured, coloured geometry and Draco decoding metadata', () => {
  assert.ok(gltf.extensionsRequired.includes('KHR_draco_mesh_compression'));
  assert.ok(gltf.extensionsUsed.includes('EXT_mesh_gpu_instancing'));
  assert.ok(gltf.images.length > 10);
  assert.ok(gltf.images.every(image => Number.isInteger(image.bufferView) && !image.uri));
  assert.ok(gltf.meshes.some(mesh => mesh.primitives.some(primitive => 'COLOR_0' in primitive.attributes)));
  assert.ok(gltf.materials.some(material => material.normalTexture && material.pbrMetallicRoughness.metallicRoughnessTexture));
  assert.ok(gltf.nodes.some(node => node.name.startsWith('NEWA CHÉN')));
  assert.ok(gltf.nodes.some(node => node.extras?.decoration));
});

test('a visitor can enter, climb both stair flights, and return to the street', () => {
  const ground = go(nav.spawn, nav.spawn[0], -3.8);
  assert.ok(ground[1] > -4 && ground[2] > 0.44, 'the open entrance passes to the raised floor');
  const bottom = go(go(ground, 1.61, -3.8), 1.61, 0.45);
  const first = go(bottom, 1.61, 4.58);
  assert.ok(Math.abs(first[2] - 2.548) < 0.001 && first[1] > 4.50);
  const second = go(go(first, 2.89, 4.58), 2.89, 0.22);
  assert.ok(Math.abs(second[2] - 4.656) < 0.001 && second[1] < 0.30);
  const returnLanding = go(second, 2.89, 4.58);
  const downstairs = go(go(returnLanding, 1.61, 4.58), 1.61, 0.23);
  const exit = go(go(downstairs, nav.spawn[0], -3.8), nav.spawn[0], -8);
  assert.equal(exit[2], 0);
  assert.ok(exit[1] < -7.9);
});

test('masonry and stairwell guards stop a walking camera', () => {
  const wall = go(go(nav.spawn, 2.8, nav.spawn[1]), 2.8, -4);
  assert.ok(wall[1] < -6.45);
  const partition = go([0.78, -0.65, nav.interior[2]], 0.78, 1.4);
  assert.ok(partition[1] < -0.25);
  const upper = go([0.15, 2.1, 2.548], 2, 2.1);
  assert.ok(upper[0] < 0.75 && upper[2] === 2.548);
});

test('the courtyard is open to the lane and has a passable entry', () => {
  const gallery = go([-5.5, 0.44, 0], -1.05, 0.44);
  assert.ok(gallery[0] > -1.1 && gallery[2] === 0.44);
  const inside = go(gallery, 0.38, 0.44);
  assert.ok(inside[0] > 0.30 && inside[2] > gallery[2]);
});
