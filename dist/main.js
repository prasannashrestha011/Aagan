import * as THREE from './vendor/three.module.js';
import { OrbitControls } from './vendor/OrbitControls.js';
import { buildHouse, createMaterials } from './model.js';
import { buildTemple, createTempleMaterials } from './nyatapola.js';
import { addSurfaceTextures } from './materials.js';

const $ = id => document.getElementById(id);
const selectedModel = new URLSearchParams(location.search).get('model');
const temple = selectedModel === 'nyatapola';
const newa = selectedModel === 'newa-chen';
const newaModelUrl = new URL('./newari-house/newari_heritage_house.glb', import.meta.url).href;
const about = $('about');
if (temple) {
  document.body.classList.add('temple-view');
  document.querySelector('meta[name="description"]').content = 'Explore and download a 3D model of Nyatapola Temple in Bhaktapur, Nepal.';
  document.querySelector('.tagline').textContent = 'The five-roof temple';
  document.querySelector('.intro h1').replaceChildren('Nyatapola', document.createElement('br'), ' Temple');
  document.querySelector('.lead').textContent = 'Five sweeping roofs above the brick terraces of Taumadhi Square.';
  document.querySelector('.story h2').textContent = 'The guardian stair.';
  document.querySelector('.story p').textContent = 'Stone wrestlers, elephants, lions, griffins and guardian goddesses line the climb from Taumadhi Square.';
  document.querySelector('.interpretation span').textContent = 'An exterior study with approximate dimensions and stylized carvings.';
  const otherModel = $('other-model');
  otherModel.href = './?model=newari-home'; otherModel.textContent = 'Explore the Newari home ↗';
  document.querySelector('.viewer').setAttribute('aria-label', 'Interactive Nyatapola Temple model');
  $('scene').setAttribute('aria-label', 'Three-dimensional Nyatapola Temple with five roofs, five brick terraces, and a stair lined with stone guardians');
  about.querySelector('h2').textContent = 'Nyatapola Temple';
  const [intro, details, note] = about.querySelectorAll(':scope > p');
  intro.textContent = 'This 3D study of Nyatapola Temple follows published elevation and plan drawings and photographs of the building.';
  details.textContent = 'Orbit the five clay-tiled roofs, timber colonnade and stone stair. The download includes the temple exterior and all ten guardians as meshes.';
  note.textContent = 'Dimensions are estimated from the drawings and survey. The guardian sculptures and timber carvings are stylized.';
  const reference = about.querySelector('a');
  reference.href = 'https://commons.wikimedia.org/wiki/File:Nyatapola_temple_%E2%80%93_Bhaktapur_%E2%80%93_01.jpg';
  reference.textContent = 'Temple photograph ↗';
  const survey = reference.cloneNode();
  survey.href = 'https://isprs-annals.copernicus.org/articles/IV-2-W2/243/2017/';
  survey.textContent = 'Architectural survey ↗';
  const drawings = reference.cloneNode();
  drawings.href = 'https://www.nepal-architecture.de/drawings7.htm';
  drawings.textContent = 'Elevation and plan ↗';
  reference.after(' · ', drawings, ' · ', survey);
} else if (newa) {
  document.querySelector('meta[name="description"]').content = 'Explore the photographed Newa Chén heritage house in Patan and download its 3D model.';
  document.querySelector('.tagline').textContent = 'Shrestha House';
  document.querySelector('.intro h1').textContent = 'Newa Chén';
  document.querySelector('.lead').textContent = 'A brick and timber heritage house on Swotha Road.';
  document.querySelector('.location').textContent = 'Patan, Nepal';
  document.querySelector('.story h2').textContent = 'From street to courtyard.';
  document.querySelector('.story p').textContent = 'A tiled roof and carved timber windows overlook the lane and the inner court.';
  document.querySelector('.interpretation span').textContent = 'Photograph-led exterior with a conceptual interior.';
  $('newa-model').href = './newari-house/';
  $('newa-model').textContent = 'Walk through Newa Chén ↗';
  document.querySelector('.viewer').setAttribute('aria-label', 'Interactive Newa Chén heritage house');
  $('scene').setAttribute('aria-label', 'Three-dimensional Newa Chén with brick façades, timber lattice windows and a rooftop dormer');
  about.querySelector('h2').textContent = 'Newa Chén';
  const [intro, details, note] = about.querySelectorAll(':scope > p');
  intro.textContent = 'This reconstruction of Shrestha House follows photographs of the street elevations and courtyard in Patan.';
  details.textContent = 'Orbit the brick façades, tiled eaves and courtyard. Download the same GLB loaded in this viewer.';
  note.textContent = 'Dimensions are estimated. The room layout and stair positions are conceptual.';
  const reference = about.querySelector('a');
  reference.href = 'https://www.newachen.com/gallery';
  reference.textContent = 'Newa Chén photographs ↗';
}
$('about-open').addEventListener('click', () => about.showModal());
about.querySelector('.dialog-close').addEventListener('click', () => about.close());
about.addEventListener('click', event => { if (event.target === about) { const r = about.getBoundingClientRect(); if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) about.close(); } });
let toastTimeout;
function toast(message) { $('toast').textContent = message; $('toast').classList.add('show'); clearTimeout(toastTimeout); toastTimeout = setTimeout(() => $('toast').classList.remove('show'), 3500); }

try { await init(); } catch (error) {
  console.error('The 3D viewer could not start:', error);
  $('loading').textContent = 'This viewer needs a browser with WebGL 2 enabled.';
  $('status').textContent = '3D graphics unavailable';
}

async function loadNewa() {
  const [{ GLTFLoader }, { DRACOLoader }] = await Promise.all([
    import('./vendor/addons/loaders/GLTFLoader.js'),
    import('./vendor/addons/loaders/DRACOLoader.js'),
  ]);
  const decoder = new DRACOLoader().setDecoderPath(new URL('./vendor/addons/libs/draco/gltf/', import.meta.url).href);
  decoder.setWorkerLimit(2);
  const message = $('loading').lastElementChild;
  try {
    const gltf = await new GLTFLoader().setDRACOLoader(decoder).loadAsync(newaModelUrl, event => {
      message.textContent = event.lengthComputable && event.loaded < event.total
        ? `Loading Newa Chén… ${Math.floor(event.loaded / event.total * 100)}%`
        : 'Preparing Newa Chén…';
    });
    gltf.scene.traverse(object => {
      if (!object.isMesh) return;
      object.castShadow = !object.name.startsWith('Swotha_lane');
      object.receiveShadow = true;
    });
    return gltf.scene;
  } finally {
    decoder.dispose();
  }
}

async function init() {
  const canvas = $('scene'), stage = canvas.parentElement;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, newa ? 1.25 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.22;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;
  const scale = temple ? 3.2 : 1;
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#f4f2ed');
  scene.fog = new THREE.Fog('#f4f2ed', 38 * scale, 85 * scale);
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 150 * scale);
  const target = new THREE.Vector3(0, temple ? 14.3 : newa ? 4.3 : 3.8, 0);
  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(target); controls.enableDamping = true; controls.dampingFactor = 0.075;
  controls.enablePan = temple || newa; controls.minDistance = 11 * scale; controls.maxDistance = 40 * scale;
  controls.minPolarAngle = 0.03; controls.maxPolarAngle = Math.PI / 2 + (temple ? 0.29 : -0.025); controls.autoRotateSpeed = 0.6;
  const hemi = new THREE.HemisphereLight(0xfff7e8, 0x827c67, 2.0); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffe7c7, 3.0); sun.position.set(-7, 14, 10).multiplyScalar(scale);
  sun.castShadow = true; sun.shadow.mapSize.setScalar(newa ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -12 * scale, right: 12 * scale, top: 15 * scale, bottom: -12 * scale, near: 1, far: 45 * scale });
  sun.shadow.bias = -0.00025; sun.shadow.normalBias = 0.035 * scale; sun.shadow.radius = 3;
  sun.target.position.set(0, 3 * scale, 0); scene.add(sun, sun.target);
  const fill = new THREE.DirectionalLight(0xf4f1e8, 0.65); fill.position.set(8, 7, -7).multiplyScalar(scale); scene.add(fill);
  let model;
  if (newa) {
    $('loading').lastElementChild.textContent = 'Loading Newa Chén…';
    try {
      model = await loadNewa();
    } catch (error) {
      console.error('Could not load Newa Chén:', error);
      $('loading').textContent = 'Newa Chén could not be loaded. Reload the page to try again.';
      $('status').textContent = 'Model unavailable';
      renderer.dispose();
      return;
    }
  } else {
    const materials = temple ? createTempleMaterials() : createMaterials();
    addSurfaceTextures(materials);
    model = temple ? buildTemple(materials) : buildHouse(materials);
  }
  scene.add(model);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(200 * scale, 200 * scale), new THREE.MeshStandardMaterial({ color: '#f4f2ed', roughness: 1 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -0.035; floor.receiveShadow = true; scene.add(floor);
  const grid = new THREE.GridHelper(100 * scale, 100, '#c9c5b9', '#d6d1c6');
  grid.position.y = -0.026; grid.material.transparent = true; grid.material.opacity = 0.25; grid.material.depthWrite = false; scene.add(grid);
  const contactCanvas = document.createElement('canvas'); contactCanvas.width = contactCanvas.height = 128;
  const ctx = contactCanvas.getContext('2d'), gradient = ctx.createRadialGradient(64, 64, 10, 64, 64, 64);
  gradient.addColorStop(0, 'rgba(55,44,30,0.3)'); gradient.addColorStop(0.65, 'rgba(55,44,30,0.14)'); gradient.addColorStop(1, 'rgba(55,44,30,0)');
  ctx.fillStyle = gradient; ctx.fillRect(0, 0, 128, 128);
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(15 * scale, 12 * scale), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(contactCanvas), transparent: true, depthWrite: false }));
  contact.rotation.x = -Math.PI / 2; contact.position.y = -0.02; scene.add(contact);
  let dirty = true, tween = null, activeView = 'orbit', evening = false, defaultDistance = 25.5;
  const initialDirection = new THREE.Vector3(temple ? 9 : newa ? 13 : 10, temple ? -2.3 : newa ? 6.5 : 4.5, 20).normalize();
  function setActive(view) {
    activeView = view;
    document.querySelectorAll('[data-view]').forEach(button => { const active = button.dataset.view === view; button.classList.toggle('active', active); button.setAttribute('aria-pressed', String(active)); });
    $('view-label').textContent = view === 'front' ? 'Front elevation' : view === 'top' ? 'Top view' : 'Perspective view';
  }
  function stopRotation() { controls.autoRotate = false; $('rotate').setAttribute('aria-pressed', 'false'); $('rotate').setAttribute('aria-label', 'Start auto-rotation'); }
  function animateTo(position, view) {
    stopRotation(); setActive(view);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { camera.position.copy(position); controls.target.copy(target); controls.update(); dirty = true; return; }
    tween = { start: performance.now(), from: camera.position.clone(), fromTarget: controls.target.clone(), to: position.clone() }; dirty = true;
  }
  function cameraView(view, animate = true) {
    const distance = defaultDistance;
    const position = view === 'front' ? new THREE.Vector3(0, target.y, distance) : view === 'top' ? new THREE.Vector3(0, distance + target.y, 0.01) : initialDirection.clone().multiplyScalar(distance).add(target);
    if (animate) animateTo(position, view); else { camera.position.copy(position); controls.target.copy(target); setActive(view); controls.update(); }
  }
  function zoom(factor) {
    tween = null;
    const offset = camera.position.clone().sub(controls.target);
    camera.position.copy(controls.target).add(offset.setLength(THREE.MathUtils.clamp(offset.length() * factor, controls.minDistance, controls.maxDistance)));
    controls.update(); dirty = true;
  }
  controls.addEventListener('start', () => { tween = null; setActive('orbit'); });
  controls.addEventListener('change', () => { dirty = true; $('compass-needle').style.transform = 'rotate(' + (-controls.getAzimuthalAngle() * 180 / Math.PI) + 'deg)'; });
  document.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => cameraView(button.dataset.view)));
  $('zoom-in').addEventListener('click', () => zoom(0.86)); $('zoom-out').addEventListener('click', () => zoom(1.16));
  $('reset').addEventListener('click', () => cameraView('orbit'));
  $('rotate').addEventListener('click', () => {
    tween = null; if (controls.autoRotate) stopRotation(); else { controls.autoRotate = true; setActive('orbit'); $('rotate').setAttribute('aria-pressed', 'true'); $('rotate').setAttribute('aria-label', 'Stop auto-rotation'); }
    dirty = true;
  });
  $('light').addEventListener('click', () => {
    evening = !evening;
    sun.color.set(evening ? '#ffb16d' : '#ffe7c7'); sun.intensity = evening ? 1.6 : 3;
    sun.position.set(evening ? -12 : -7, evening ? 6 : 14, evening ? 4 : 10).multiplyScalar(scale);
    hemi.color.set(evening ? '#bdc8e3' : '#fff7e8'); hemi.intensity = evening ? 1.15 : 2;
    fill.intensity = evening ? 0.35 : 0.65;
    $('light').setAttribute('aria-pressed', String(evening));
    const label = evening ? 'Switch to daylight' : 'Switch to evening light';
    $('light').setAttribute('aria-label', label); $('light').title = label;
    $('light').querySelector('use').setAttribute('href', evening ? '#i-moon' : '#i-sun');
    renderer.shadowMap.needsUpdate = true; dirty = true;
  });
  canvas.addEventListener('keydown', event => {
    if (['+', '=', '-', '_'].includes(event.key)) { event.preventDefault(); zoom(event.key === '+' || event.key === '=' ? 0.86 : 1.16); }
    else if (event.key === '0') { event.preventDefault(); cameraView('orbit'); }
    else if (event.key.startsWith('Arrow')) {
      event.preventDefault(); tween = null; stopRotation(); setActive('orbit');
      const sphere = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
      if (event.key === 'ArrowLeft') sphere.theta -= 0.12;
      if (event.key === 'ArrowRight') sphere.theta += 0.12;
      if (event.key === 'ArrowUp') sphere.phi -= 0.1;
      if (event.key === 'ArrowDown') sphere.phi += 0.1;
      sphere.phi = THREE.MathUtils.clamp(sphere.phi, controls.minPolarAngle, controls.maxPolarAngle);
      camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(sphere)); controls.update(); dirty = true;
    }
  });
  let exportBuffer;
  $('download').addEventListener('click', async () => {
    if (newa) {
      const link = document.createElement('a');
      link.href = newaModelUrl;
      link.download = 'newari_heritage_house.glb';
      link.click();
      return;
    }
    const button = $('download'), label = button.querySelector('span');
    button.disabled = true; label.textContent = 'Preparing model…'; toast('Preparing your GLB model…');
    try {
      await new Promise(requestAnimationFrame);
      if (!exportBuffer) { const { exportHouse } = await import('./export.js'); exportBuffer = await exportHouse(model); }
      const url = URL.createObjectURL(new Blob([exportBuffer], { type: 'model/gltf-binary' }));
      const link = document.createElement('a'); link.href = url; link.download = temple ? 'nyatapola-temple.glb' : 'aangan-newari-home.glb'; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000); toast(temple ? 'Your Nyatapola Temple model is ready.' : 'Your Newari home is ready. Enjoy exploring.');
    } catch (error) { console.error('Model export failed:', error); toast('The model could not be exported. Please try again.'); }
    finally { button.disabled = false; label.textContent = 'Download model'; }
  });
  function resize() {
    const width = stage.clientWidth, height = stage.clientHeight;
    renderer.setSize(width, height, false); camera.aspect = width / height;
    const previousDistance = defaultDistance;
    defaultDistance = temple ? (width < 580 ? 96 : 89)
      : newa ? (width < 580 ? 36 : width < 850 ? 32 : 29)
      : (width < 580 ? 31 : width < 850 ? 28 : 25.5);
    camera.fov = width < 580 ? 37 : 32; camera.updateProjectionMatrix();
    if (canvas.dataset.ready !== 'true') cameraView('orbit', false);
    else if (previousDistance !== defaultDistance) zoom(defaultDistance / previousDistance);
    dirty = true;
  }
  new ResizeObserver(resize).observe(stage); resize();
  let previous = performance.now();
  function tick(now) {
    const delta = Math.min((now - previous) / 1000, 0.1); previous = now;
    if (tween) {
      const progress = Math.min(1, (now - tween.start) / 650), eased = 1 - Math.pow(1 - progress, 3);
      camera.position.lerpVectors(tween.from, tween.to, eased); controls.target.lerpVectors(tween.fromTarget, target, eased); dirty = true;
      if (progress === 1) tween = null;
    }
    const changed = controls.update(delta);
    if (dirty || changed || controls.autoRotate) { renderer.render(scene, camera); dirty = false; }
    requestAnimationFrame(tick);
  }
  renderer.render(scene, camera); canvas.dataset.ready = 'true';
  $('loading').classList.add('hidden'); $('status').textContent = 'Interactive 3D model';
  stage.querySelectorAll('button').forEach(button => { button.disabled = false; }); $('download').disabled = false;
  requestAnimationFrame(tick);
  canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); $('status').textContent = 'Graphics interrupted — reload to continue'; toast('Graphics were interrupted. Reload the page to continue.'); });
}
