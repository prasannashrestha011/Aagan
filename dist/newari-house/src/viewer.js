import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { moveOnFoot } from './navigation.js';

const byId = id => document.getElementById(id);
const canvas = byId('scene');
const loading = byId('loading');
const progress = byId('progress');
const progressText = byId('progress-text');
const quality = byId('quality');
const buttons = [...document.querySelectorAll('[data-mode]')];
const reset = byId('reset');
const decorations = byId('decorations');
const instructions = {
  orbit: 'Drag to orbit · Scroll or pinch to zoom',
  walk: 'Click the scene to look · WASD to walk · Shift to hurry · Esc to release',
  fly: 'Click the scene to look · WASD to fly · Space / C to rise / descend',
};
const movementKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'ShiftRight',
  'Space', 'KeyC', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
for (const button of [...buttons, reset, quality, decorations]) button.disabled = true;

try {
  await start();
} catch (error) {
  progress.hidden = true;
  progressText.textContent = 'The house could not be displayed. Check WebGL 2 and the server terminal.';
  console.error(error);
}

async function start() {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 1.33;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#e5dace');
  scene.fog = new THREE.Fog(scene.background, 26, 60);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.04, 100);
  camera.rotation.order = 'YXZ';
  const orbit = new OrbitControls(camera, canvas);
  orbit.enableDamping = true;
  orbit.minDistance = 2;
  orbit.maxDistance = 48;
  orbit.maxPolarAngle = Math.PI * 0.51;
  const coordinates = ([x, y, z]) => new THREE.Vector3(x, z, -y);
  scene.add(new THREE.HemisphereLight(0xfff3e5, 0x9b8271, 1.6));
  const sun = new THREE.DirectionalLight(0xffead4, 2.5);
  sun.position.set(-4, 15, 9);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -12, right: 13, top: 13, bottom: -14, near: 1, far: 38 });
  sun.shadow.normalBias = 0.024;
  sun.shadow.bias = -0.00025;
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0xe1ebff, 0.6);
  fill.position.set(6, 8, -3);
  scene.add(fill);
  const lanterns = [[-1.92, -3.28], [-1.92, 3.61], [0.82, -1.65]].map(([x, y]) => {
    const light = new THREE.PointLight(0xffc692, 12, 5, 2);
    light.position.copy(coordinates([x, y, 1.88]));
    scene.add(light);
    return light;
  });

  const decoder = new DRACOLoader();
  decoder.setDecoderPath(import.meta.resolve('three/addons/libs/draco/gltf/'));
  decoder.setWorkerLimit(2);
  const gltf = await new GLTFLoader().setDRACOLoader(decoder).loadAsync(new URL('../newari_heritage_house.glb', import.meta.url).href, event => {
    if (event.total) {
      progress.value = Math.round(event.loaded / event.total * 100);
      progressText.textContent = progress.value < 100 ? `Loading the house… ${progress.value}%` : 'Preparing surfaces…';
    }
  });
  decoder.dispose();
  const metadata = gltf.scene.getObjectByName('Walkthrough_navigation') ??
    gltf.scene.getObjectByName('Walkthrough navigation');
  const nav = JSON.parse(metadata?.userData.walkthrough ?? 'null');
  if (!nav?.floors.length || !nav.solids.length) throw new Error('Missing walkthrough geometry in GLB.');
  const flags = [];
  gltf.scene.traverse(object => {
    if (object.userData.decoration) flags.push(object);
    if (object.isMesh) {
      object.castShadow = !object.name.startsWith('Swotha_lane');
      object.receiveShadow = true;
    }
  });
  scene.add(gltf.scene);

  let mode = 'orbit';
  let renderNeeded = true;
  let position, yaw = 0, pitch = 0, drag = null;
  const keys = new Set();
  const forward = new THREE.Vector3();
  const right = new THREE.Vector3();
  const velocity = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);

  function resetView() {
    renderNeeded = true;
    if (mode === 'orbit') {
      camera.position.copy(coordinates(nav.orbit));
      orbit.target.copy(coordinates(nav.target));
      orbit.update();
    } else {
      position = [...nav.spawn];
      if (mode === 'fly') {
        position = [8.3, -11.6, 3.6];
        yaw = 0.57;
        pitch = 0.12;
      } else {
        yaw = 0;
        pitch = 0;
      }
      updateCamera();
    }
  }

  function updateCamera() {
    camera.position.set(position[0], position[2] + nav.eye, -position[1]);
    camera.rotation.set(pitch, yaw, 0, 'YXZ');
    const storey = THREE.MathUtils.clamp(Math.floor((position[2] - 0.44) / 2.108), 0, 2);
    for (const light of lanterns) light.position.y = 1.88 + storey * 2.108;
  }

  function setMode(next) {
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    keys.clear();
    drag = null;
    mode = next;
    orbit.enabled = mode === 'orbit';
    for (const light of lanterns) light.visible = mode !== 'orbit';
    byId('mode-name').textContent = { orbit: 'Orbit', walk: 'Walkthrough', fly: 'Free fly' }[mode];
    byId('instructions').textContent = instructions[mode];
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
    resetView();
  }

  function resize() {
    renderNeeded = true;
    const { clientWidth: width, clientHeight: height } = canvas;
    renderer.setSize(width, height, false);
    camera.aspect = width / Math.max(1, height);
    camera.fov = Math.max(42, Math.min(86, 45 / camera.aspect));
    camera.updateProjectionMatrix();
  }

  function applyQuality() {
    const high = quality.value === 'high';
    const low = quality.value === 'low';
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, high ? 2 : low ? 0.8 : 1.25));
    renderer.shadowMap.enabled = !low;
    sun.shadow.mapSize.setScalar(high ? 2048 : 1024);
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
    renderer.shadowMap.needsUpdate = true;
    resize();
  }

  function look(dx, dy) {
    renderNeeded = true;
    yaw -= dx * 0.00245;
    pitch = THREE.MathUtils.clamp(pitch - dy * 0.00245, -1.52, 1.52);
  }

  canvas.addEventListener('click', () => {
    if (mode === 'orbit' || document.pointerLockElement === canvas) return;
    canvas.focus();
    try {
      const pending = canvas.requestPointerLock?.();
      pending?.catch(() => { byId('instructions').textContent = 'Drag to look · WASD to move · Shift to hurry'; });
    } catch {
      byId('instructions').textContent = 'Drag to look · WASD to move · Shift to hurry';
    }
  });
  canvas.addEventListener('pointerdown', event => {
    if (mode !== 'orbit' && document.pointerLockElement !== canvas) drag = [event.clientX, event.clientY];
  });
  window.addEventListener('pointerup', () => { drag = null; });
  window.addEventListener('mousemove', event => {
    if (mode === 'orbit') return;
    if (document.pointerLockElement === canvas) look(event.movementX, event.movementY);
    else if (drag) {
      look(event.clientX - drag[0], event.clientY - drag[1]);
      drag = [event.clientX, event.clientY];
    }
  });
  window.addEventListener('keydown', event => {
    if (mode === 'orbit' || !movementKeys.has(event.code) || /BUTTON|SELECT|INPUT/.test(event.target.tagName)) return;
    event.preventDefault();
    keys.add(event.code);
  });
  window.addEventListener('keyup', event => keys.delete(event.code));
  window.addEventListener('blur', () => keys.clear());
  document.addEventListener('pointerlockchange', () => {
    if (document.pointerLockElement !== canvas) keys.clear();
  });
  for (const button of buttons) button.addEventListener('click', () => {
    setMode(button.dataset.mode);
    if (mode !== 'orbit') canvas.focus();
  });
  reset.addEventListener('click', () => {
    resetView();
    if (mode !== 'orbit') canvas.focus();
  });
  quality.addEventListener('change', applyQuality);
  decorations.addEventListener('change', () => {
    for (const object of flags) object.visible = decorations.checked;
    renderNeeded = true;
    renderer.shadowMap.needsUpdate = true;
  });
  new ResizeObserver(resize).observe(canvas);
  applyQuality();
  setMode('orbit');

  let last = performance.now();
  renderer.setAnimationLoop(now => {
    const dt = Math.min(0.045, (now - last) / 1000);
    last = now;
    if (mode === 'orbit') {
      renderNeeded = orbit.update() || renderNeeded;
    } else {
      const turn = Number(keys.has('ArrowLeft')) - Number(keys.has('ArrowRight'));
      const tilt = Number(keys.has('ArrowUp')) - Number(keys.has('ArrowDown'));
      if (turn || tilt) look(-turn * dt * 690, -tilt * dt * 570);
      updateCamera();
      camera.getWorldDirection(forward);
      if (mode === 'walk') forward.setY(0).normalize();
      right.crossVectors(forward, up).normalize();
      velocity.set(0, 0, 0);
      velocity.addScaledVector(forward, Number(keys.has('KeyW')) - Number(keys.has('KeyS')));
      velocity.addScaledVector(right, Number(keys.has('KeyD')) - Number(keys.has('KeyA')));
      if (mode === 'fly') velocity.y += Number(keys.has('Space')) - Number(keys.has('KeyC'));
      if (velocity.lengthSq()) {
        renderNeeded = true;
        const fast = keys.has('ShiftLeft') || keys.has('ShiftRight');
        velocity.normalize().multiplyScalar(dt * (mode === 'walk' ? (fast ? 3.25 : 1.85) : (fast ? 10 : 4)));
        if (mode === 'walk') position = moveOnFoot(position, velocity.x, -velocity.z, nav);
        else position = [position[0] + velocity.x, position[1] - velocity.z, position[2] + velocity.y];
        updateCamera();
      }
    }
    if (renderNeeded) {
      renderer.render(scene, camera);
      renderNeeded = false;
    }
  });
  loading.hidden = true;
  for (const button of [...buttons, reset, quality, decorations]) button.disabled = false;
}
