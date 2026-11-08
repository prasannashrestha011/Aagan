import assert from 'node:assert/strict';
import { copyFile, mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const output = new URL('../../../dist/', import.meta.url);
const viewer = new URL('./', import.meta.url);
const addons = new URL('node_modules/three/examples/jsm/', viewer);
const model = new URL('../exports/newari_heritage_house.glb', viewer);

assert.ok((await stat(model)).size <= 25 * 1024 ** 2, 'The GLB exceeds the static hosting file limit.');

const files = [
  ...['src/viewer.js', 'src/navigation.js', 'src/style.css', 'public/roof.svg']
    .map(file => [new URL(file, viewer), 'newari-house/' + file]),
  ...['loaders/GLTFLoader.js', 'loaders/DRACOLoader.js', 'utils/BufferGeometryUtils.js',
    'libs/draco/gltf/draco_decoder.js', 'libs/draco/gltf/draco_decoder.wasm',
    'libs/draco/gltf/draco_wasm_wrapper.js']
    .map(file => [new URL(file, addons), 'vendor/addons/' + file]),
  [model, 'newari-house/newari_heritage_house.glb'],
];
for (const [source, target] of files) {
  const file = new URL(target, output);
  await mkdir(dirname(fileURLToPath(file)), { recursive: true });
  await copyFile(source, file);
}
const html = await readFile(new URL('index.html', viewer), 'utf8');
const page = html
  .replace('./node_modules/three/build/three.module.js', '../vendor/three.module.js')
  .replace('"three/addons/":"./node_modules/three/examples/jsm/"',
    '"three/addons/":"../vendor/addons/","three/addons/controls/OrbitControls.js":"../vendor/OrbitControls.js"')
  .replace('<img src="./public/roof.svg" alt="" width="34" height="34">',
    '<a href="../" aria-label="Back to Aangan"><img src="./public/roof.svg" alt="" width="34" height="34"></a>');
await writeFile(new URL('newari-house/index.html', output), page);
