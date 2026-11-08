import * as THREE from './vendor/three.module.js';

export function createMaterials() {
  const material = (name, color, extra = {}) => new THREE.MeshStandardMaterial({ name, color, roughness: 0.94, ...extra });
  return {
    brick: material('Fired brick', 0xffffff), mortar: material('Lime mortar', 0x906449),
    wood: material('Carved sal timber', 0x55331f), trim: material('Raised wood carving', 0x805634),
    dark: material('Window recesses', 0x211c17), tile: material('Terracotta roof tile', 0xffffff, { side: THREE.DoubleSide }),
    stone: material('Courtyard stone', 0xffffff), brass: material('Brass door hardware', 0xb29650, { metalness: 0.65, roughness: 0.4 }),
    pot: material('Clay planters', 0xae7046), soil: material('Garden soil', 0x413c26),
    leaf: material('Garden foliage', 0xffffff), flower: material('Garden flowers', 0xcc717c)
  };
}

export function createParts(model) {
  const geos = {
    box: new THREE.BoxGeometry(1, 1, 1), cylinder: new THREE.CylinderGeometry(1, 1, 1, 8),
    sphere: new THREE.SphereGeometry(1, 8, 6), torus: new THREE.TorusGeometry(1, 0.15, 5, 16)
  };
  const batches = new Map(), dummy = new THREE.Object3D();
  let frame = new THREE.Matrix4();
  function part(geo, material, pos, scale = [1, 1, 1], rotation = [0, 0, 0], color = 0xffffff) {
    const key = geo.uuid + material.uuid;
    if (!batches.has(key)) batches.set(key, { geo, material, parts: [] });
    dummy.position.set(...pos); dummy.scale.set(...scale);
    if (rotation.isQuaternion) dummy.quaternion.copy(rotation); else dummy.rotation.set(...rotation);
    dummy.updateMatrix();
    batches.get(key).parts.push({ matrix: new THREE.Matrix4().multiplyMatrices(frame, dummy.matrix), color });
  }
  const box = (mat, x, y, z, w, h, d, rotation, color) => part(geos.box, mat, [x, y, z], [w, h, d], rotation, color);
  function withFrame(x, y, z, angle, fn) {
    const saved = frame;
    frame = frame.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z)).multiply(new THREE.Matrix4().makeRotationY(angle));
    fn(); frame = saved;
  }
  function finish() {
    let instances = 0;
    for (const { geo, material, parts } of batches.values()) {
      const mesh = new THREE.InstancedMesh(geo, material, parts.length);
      mesh.name = geo.name || material.name;
      parts.forEach((p, i) => { mesh.setMatrixAt(i, p.matrix); mesh.setColorAt(i, new THREE.Color(p.color)); });
      mesh.castShadow = true; mesh.receiveShadow = true;
      mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingSphere();
      model.add(mesh); instances += parts.length;
    }
    model.userData.instances = instances;
    return model;
  }
  return { geos, part, box, withFrame, finish };
}

export function buildHouse(materials = createMaterials()) {
  const house = new THREE.Group();
  house.name = 'Newari home — Aangan';
  house.userData = { description: 'Original Newari-inspired exterior, not a measured reconstruction.', units: 'metres' };
  let seed = 43;
  const random = () => { seed = (1664525 * seed + 1013904223) >>> 0; return seed / 4294967296; };
  const palette = [0xad5738, 0xbd6641, 0xc5764c, 0xb8613e, 0xcd7b51, 0xa95637, 0xb96d48];
  const tiles = [0xb36b43, 0xbf754b, 0xb76d46, 0xc47b50, 0xaa633f, 0xb97048];
  const stones = [0x969180, 0xaaa08a, 0x8a8878, 0xb1a48b, 0x979783, 0xa6a08e];
  const greens = [0x63733d, 0x73854a, 0x879952, 0x526434, 0x8b9c57];
  const pick = list => list[Math.floor(random() * list.length)];
  const { geos, part, box, withFrame, finish } = createParts(house);
  const tilePositions = [], tileUvs = [], tileIndices = [];
  for (let z = 0; z < 2; z++) for (let u = 0; u <= 8; u++) {
    const t = u / 8;
    tilePositions.push(t - 0.5, Math.sin(t * Math.PI) * 0.16, z - 0.5);
    tileUvs.push(t, z);
  }
  for (let u = 0; u < 8; u++) { const a = u, b = u + 9; tileIndices.push(a, b, a + 1, b, b + 1, a + 1); }
  geos.tile = new THREE.BufferGeometry();
  geos.tile.setAttribute('position', new THREE.Float32BufferAttribute(tilePositions, 3));
  geos.tile.setAttribute('uv', new THREE.Float32BufferAttribute(tileUvs, 2));
  geos.tile.setIndex(tileIndices); geos.tile.computeVertexNormals();
  function beam(a, b, radius, mat = materials.wood) {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b), dir = end.clone().sub(start);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    part(geos.cylinder, mat, start.add(end).multiplyScalar(0.5).toArray(), [radius, dir.length(), radius], q);
  }
  function line2d(x1, y1, x2, y2, z, thickness, mat) {
    const length = Math.hypot(x2 - x1, y2 - y1);
    if (length < 0.00001) return;
    box(mat, (x1 + x2) / 2, (y1 + y2) / 2, z, length, thickness, thickness, [0, 0, Math.atan2(y2 - y1, x2 - x1)]);
  }
  function rosette(x, y, z, r = 0.11) {
    part(geos.torus, materials.trim, [x, y, z], [r, r, r]);
    for (let i = 0; i < 8; i++) {
      const angle = i * Math.PI / 4;
      part(geos.sphere, materials.trim, [x + Math.sin(angle) * r * 0.5, y + Math.cos(angle) * r * 0.5, z], [r * 0.22, r * 0.46, r * 0.14], [0, 0, -angle]);
    }
    part(geos.sphere, materials.trim, [x, y, z + r * 0.13], [r * 0.25, r * 0.25, r * 0.16]);
  }
  function border(w, h, z, thickness, mat) {
    box(mat, 0, h / 2, z, w + thickness, thickness, 0.09);
    box(mat, 0, -h / 2, z, w + thickness, thickness, 0.11);
    for (const x of [-w / 2, w / 2]) box(mat, x, 0, z, thickness, h, 0.11);
  }
  function windowAt(x, y, z, w, h, angle = 0, ornate = false) {
    withFrame(x, y, z, angle, () => {
      box(materials.dark, 0, 0, 0.012, w, h, 0.08);
      border(w, h, 0.04, 0.14, materials.wood);
      border(w - 0.16, h - 0.16, 0.105, 0.035, materials.trim);
      border(w - 0.26, h - 0.26, 0.12, 0.045, materials.wood);
      const iw = w - 0.4, ih = h - 0.35;
      for (let px = -iw / 2; px <= iw / 2 + 0.01; px += 0.115) box(materials.trim, px, 0, 0.11, 0.014, ih, 0.017);
      for (let py = -ih / 2; py <= ih / 2; py += 0.115) box(materials.trim, 0, py, 0.115, iw, 0.014, 0.02);
      for (const slope of [-1, 1]) for (let intercept = -(iw + ih) / 2; intercept <= (iw + ih) / 2; intercept += 0.23) {
        const pts = [];
        for (const px of [-iw / 2, iw / 2]) { const py = slope * px + intercept; if (Math.abs(py) <= ih / 2 + 0.0001) pts.push([px, py]); }
        for (const py of [-ih / 2, ih / 2]) { const px = (py - intercept) / slope; if (Math.abs(px) <= iw / 2 + 0.0001) pts.push([px, py]); }
        if (pts.length >= 2) line2d(...pts[0], ...pts[1], 0.132, 0.012, materials.wood);
      }
      box(materials.wood, 0, -h / 2 - 0.1, 0.06, w + 0.3, 0.1, 0.26);
      box(materials.trim, 0, -h / 2 - 0.15, 0.1, w + 0.22, 0.035, 0.25);
      box(materials.wood, 0, h / 2 + 0.12, 0.03, w + 0.35, 0.14, 0.28);
      box(materials.trim, 0, h / 2 + 0.22, 0.06, w + 0.48, 0.045, 0.32);
      for (const px of [-w / 2, w / 2]) {
        for (let j = 0; j < 6; j++) rosette(px, -h / 2 + 0.1 + j * h / 6, 0.14, 0.042);
        box(materials.trim, px, h / 2 + 0.03, 0.14, 0.13, 0.1, 0.07);
      }
      if (ornate) {
        for (let px = -w / 2 + 0.15; px < w / 2; px += 0.2) rosette(px, -h / 2 - 0.28, 0.12, 0.07);
        box(materials.wood, 0, -h / 2 - 0.28, 0.025, w + 0.12, 0.22, 0.15);
        // Small raised ogee arches sit in front of the lattice rather than cutting the opening.
        const points = [new THREE.Vector3(-iw / 2, ih / 2 - 0.25, 0.17), new THREE.Vector3(-iw * 0.3, ih / 2 - 0.04, 0.17), new THREE.Vector3(0, ih / 2 + 0.08, 0.17), new THREE.Vector3(iw * 0.3, ih / 2 - 0.04, 0.17), new THREE.Vector3(iw / 2, ih / 2 - 0.25, 0.17)];
        part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 20, 0.035, 5, false), materials.trim, [0, 0, 0]);
      }
    });
  }
  function brickWall(width, height, depth, bottom, centerX = 0, centerZ = 0) {
    box(materials.mortar, centerX, bottom + height / 2, centerZ, width, height, depth);
    const faces = [[centerX, centerZ + depth / 2, 0, width], [centerX + width / 2, centerZ, Math.PI / 2, depth], [centerX, centerZ - depth / 2, Math.PI, width], [centerX - width / 2, centerZ, -Math.PI / 2, depth]];
    for (const [x, z, angle, span] of faces) withFrame(x, bottom, z, angle, () => {
      for (let row = 0; row < Math.floor(height / 0.145); row++) {
        for (let left = -span / 2; left < span / 2 - 0.01;) {
          const length = Math.min(left === -span / 2 && row % 2 ? 0.19 : 0.38, span / 2 - left);
          box(materials.brick, left + length / 2, row * 0.145 + 0.07, 0.018 + random() * 0.009, length - 0.013, 0.13, 0.055, [0, 0, (random() - 0.5) * 0.012], pick(palette));
          left += length;
        }
      }
    });
  }
  function roof(w, d, y, rise, ridgeHalf, tileWidth = 0.23) {
    const hw = w / 2, hd = d / 2;
    const height = (u, v) => y + rise * (1.14 * v - 0.14 * v * v) + 0.15 * Math.pow(Math.abs(u), 8) * Math.pow(1 - v, 4);
    for (let side = 0; side < 4; side++) {
      const front = side % 2 === 0;
      const sign = side < 2 ? 1 : -1;
      const positions = [], indices = [];
      const position = (u, v) => front ? [u * (hw - (hw - ridgeHalf) * v), height(u, v), sign * hd * (1 - v)] : [sign * (hw - (hw - ridgeHalf) * v), height(u, v), u * hd * (1 - v)];
      for (let v = 0; v <= 16; v++) for (let u = 0; u <= 32; u++) positions.push(...position(u / 16 - 1, v / 16));
      for (let v = 0; v < 16; v++) for (let u = 0; u < 32; u++) { const a = v * 33 + u; indices.push(a, a + 1, a + 33, a + 1, a + 34, a + 33); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); geo.setIndex(indices); geo.computeVertexNormals();
      part(geo, materials.wood, [0, -0.035, 0]);
      const run = front ? hd : hw - ridgeHalf;
      const rows = Math.ceil(Math.hypot(run, rise) / 0.27);
      for (let row = 0; row < rows; row++) {
        const v = (row + 0.25) / rows;
        const span = front ? 2 * (hw - (hw - ridgeHalf) * v) : d * (1 - v);
        const columns = Math.max(1, Math.floor(span / tileWidth));
        const angle = Math.atan2(rise * (1.14 - 0.28 * v), run);
        const down = front ? new THREE.Vector3(0, -Math.sin(angle), sign * Math.cos(angle)) : new THREE.Vector3(sign * Math.cos(angle), -Math.sin(angle), 0);
        const normal = front ? new THREE.Vector3(0, Math.cos(angle), sign * Math.sin(angle)) : new THREE.Vector3(sign * Math.sin(angle), Math.cos(angle), 0);
        const across = new THREE.Vector3().crossVectors(normal, down).normalize();
        const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(across, normal, down));
        for (let col = 0; col < columns; col++) {
          const u = (col + 0.5) / columns * 2 - 1;
          const p = position(u, v); p[1] += 0.025;
          part(geos.tile, materials.tile, p, [span / columns * 0.99, tileWidth, Math.hypot(run, rise) / rows * 1.23], q, pick(tiles));
        }
      }
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      beam([sx * hw, y + 0.1, sz * hd], [sx * ridgeHalf, y + rise + 0.04, 0], 0.055, materials.pot);
      const points = [new THREE.Vector3(sx * (hw - 0.24), y + 0.08, sz * (hd - 0.1)), new THREE.Vector3(sx * hw, y + 0.13, sz * hd), new THREE.Vector3(sx * (hw + 0.12), y + 0.28, sz * (hd + 0.08)), new THREE.Vector3(sx * (hw + 0.14), y + 0.43, sz * (hd + 0.1))];
      part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 12, 0.044, 6, false), materials.wood, [0, 0, 0]);
    }
    beam([-ridgeHalf - 0.1, y + rise + 0.06, 0], [ridgeHalf + 0.1, y + rise + 0.06, 0], 0.085, materials.pot);
    box(materials.wood, 0, y - 0.1, hd, w + 0.08, 0.16, 0.14);
    box(materials.wood, 0, y - 0.1, -hd, w + 0.08, 0.16, 0.14);
    for (const x of [-hw, hw]) box(materials.wood, x, y - 0.1, 0, 0.14, 0.16, d);
    for (let x = -hw + 0.16; x <= hw; x += 0.24) for (const z of [-hd + 0.13, hd - 0.13]) {
      box(materials.trim, x, y - 0.21, z, 0.09, 0.08, 0.23);
    }
  }
  // Stone courtyard and low foundation.
  box(materials.mortar, 0, 0.1, 0, 10.2, 0.22, 8.8);
  for (let x = -4.82; x < 5; x += 0.63) for (let z = -4.08; z < 4.4; z += 0.63) {
    box(materials.stone, x, 0.215 + random() * 0.014, z, 0.607, 0.17, 0.607, [0, 0, 0], pick(stones));
  }
  box(materials.mortar, 0, 0.5, 0, 7.7, 0.42, 5.3);
  for (let row = 0; row < 2; row++) for (const [x, z, angle, span] of [[0, 2.68, 0, 7.7], [3.89, 0, Math.PI / 2, 5.3], [0, -2.68, Math.PI, 7.7], [-3.89, 0, -Math.PI / 2, 5.3]]) {
    withFrame(x, 0.32 + row * 0.21, z, angle, () => {
      for (let px = -span / 2 + 0.23; px < span / 2; px += 0.47) box(materials.stone, px, 0.08, 0, 0.455, 0.198, 0.12, [0, 0, 0], pick(stones));
    });
  }
  brickWall(7.6, 6.2, 5.2, 0.7);
  // Continuous timber floor bands and a repeated carved cornice.
  for (const y of [2.68, 4.79, 6.84]) {
    for (const [x, z, angle, span] of [[0, 2.64, 0, 7.75], [3.84, 0, Math.PI / 2, 5.3], [0, -2.64, Math.PI, 7.75], [-3.84, 0, -Math.PI / 2, 5.3]]) withFrame(x, y, z, angle, () => {
      box(materials.wood, 0, 0, 0.05, span, 0.14, 0.21);
      box(materials.trim, 0, 0.1, 0.06, span + 0.05, 0.045, 0.23);
      box(materials.wood, 0, -0.1, 0.04, span, 0.035, 0.19);
      for (let px = -span / 2 + 0.1; px < span / 2; px += 0.22) box(materials.trim, px, -0.065, 0.15, 0.07, 0.07, 0.045);
    });
  }
  for (const x of [-2.55, 2.55]) windowAt(x, 1.68, 2.68, 1.12, 1.13);
  for (const x of [-2.55, 2.55]) windowAt(x, 3.73, 2.68, 1.12, 1.32);
  for (const x of [-2.55, 2.55]) windowAt(x, 5.8, 2.68, 1.08, 1.24);
  windowAt(0, 5.8, 2.68, 1.9, 1.15);
  for (const side of [-1, 1]) for (const z of [-1.3, 1.3]) for (const y of [1.68, 3.73, 5.8]) windowAt(side * 3.86, y, z, 1.05, y === 1.68 ? 1.08 : 1.25, side * Math.PI / 2);
  for (const x of [-2.5, 0, 2.5]) for (const y of [1.68, 3.73, 5.8]) windowAt(x, y, -2.68, 1.1, 1.18, Math.PI);
  // The projecting three-bay sanjhya-inspired window is the focus of the front elevation.
  box(materials.wood, 0, 3.73, 2.85, 3.24, 1.73, 0.47);
  box(materials.wood, 0, 2.98, 2.99, 3.5, 0.36, 0.38);
  for (const x of [-1.02, 0, 1.02]) windowAt(x, 3.84, 3.12, 0.87, 1.23, 0, true);
  for (let x = -1.47; x < 1.6; x += 0.29) rosette(x, 2.98, 3.2, 0.11);
  box(materials.trim, 0, 2.75, 3.03, 3.56, 0.055, 0.48);
  for (const x of [-1.48, -0.5, 0.5, 1.48]) {
    beam([x, 2.4, 2.69], [x, 2.82, 3.15], 0.08);
    rosette(x, 2.72, 3.2, 0.075);
  }
  withFrame(0, 0, 2.78, 0, () => {
    // Double door, nested carved jambs and brass ring handles.
    box(materials.dark, 0, 1.58, 0, 1.72, 1.88, 0.15);
    for (const x of [-0.79, 0.79]) { box(materials.wood, x, 1.58, 0.11, 0.16, 1.96, 0.18); for (let y = 0.83; y < 2.5; y += 0.19) rosette(x, y, 0.22, 0.06); }
    box(materials.wood, 0, 2.55, 0.09, 2.05, 0.22, 0.28);
    box(materials.trim, 0, 2.69, 0.11, 2.2, 0.06, 0.32);
    for (let x = -0.84; x < 0.9; x += 0.24) rosette(x, 2.55, 0.25, 0.075);
    for (const x of [-0.37, 0.37]) {
      box(materials.wood, x, 1.58, 0.09, 0.69, 1.73, 0.1);
      for (const y of [1.08, 1.84]) withFrame(x, y, 0.16, 0, () => {
        border(0.49, 0.52, 0, 0.035, materials.trim); rosette(0, 0, 0.035, 0.15);
      });
      part(geos.torus, materials.brass, [x * 0.48, 1.49, 0.25], [0.065, 0.079, 0.065]);
      part(geos.sphere, materials.brass, [x * 0.48, 1.56, 0.24], [0.035, 0.035, 0.03]);
    }
  });
  for (let i = 0; i < 3; i++) box(materials.stone, 0, 0.31 + i * 0.12, 3.39 - i * 0.23, 2.2 - i * 0.13, 0.16, 0.95 - i * 0.15, [0, 0, 0], stones[3]);
  // Broad hipped roof, deep overhangs and exposed support struts.
  for (const sign of [-1, 1]) {
    for (let x = -3.35; x < 3.5; x += 0.84) {
      beam([x, 6.14, sign * 2.65], [x, 6.87, sign * 3.32], 0.065);
      box(materials.trim, x, 6.69, sign * 3.13, 0.13, 0.12, 0.16, [sign * 0.65, 0, 0]);
      withFrame(x, 6.44, sign * 2.98, sign === 1 ? 0 : Math.PI, () => rosette(0, 0, 0.08, 0.065));
    }
    for (const z of [-1.7, -0.85, 0, 0.85, 1.7]) beam([sign * 3.85, 6.15, z], [sign * 4.43, 6.9, z], 0.065);
  }
  roof(9.12, 6.8, 7.02, 1.63, 2.18);
  withFrame(0, 0, 2.92, 0, () => roof(3.7, 1.1, 4.68, 0.26, 1.35, 0.18));
  brickWall(2.64, 0.91, 1.64, 8.05);
  for (const x of [-0.87, 0, 0.87]) windowAt(x, 8.51, 0.87, 0.61, 0.55);
  for (const x of [-1, 1]) windowAt(x * 1.36, 8.51, 0, 0.89, 0.55, x * Math.PI / 2);
  windowAt(0, 8.51, -0.87, 1.45, 0.55, Math.PI);
  roof(3.45, 2.54, 9.03, 0.65, 0.55, 0.18);
  part(geos.sphere, materials.pot, [0, 9.85, 0], [0.12, 0.17, 0.12]);
  part(geos.cylinder, materials.pot, [0, 9.72, 0], [0.17, 0.055, 0.17]);
  // Courtyard planting adds scale without hiding the building.
  const potProfile = [[0.14, 0], [0.16, 0.03], [0.23, 0.12], [0.26, 0.34], [0.255, 0.4], [0.28, 0.42], [0.28, 0.46], [0.235, 0.46], [0.23, 0.39]].map(p => new THREE.Vector2(...p));
  const potGeo = new THREE.LatheGeometry(potProfile, 16);
  function planter(x, z, scale, flowering) {
    withFrame(x, 0.31, z, 0, () => {
      part(potGeo, materials.pot, [0, 0, 0], [scale, scale, scale]);
      part(geos.cylinder, materials.soil, [0, 0.4 * scale, 0], [0.23 * scale, 0.03, 0.23 * scale]);
      const top = 0.9 * scale;
      beam([0, 0.4 * scale, 0], [0.03, top + 0.28, 0], 0.018 * scale);
      for (let branch = 0; branch < 9; branch++) {
        const a = branch * 2.399, r = (0.28 + random() * 0.22) * scale;
        const end = [Math.cos(a) * r, top + (random() - 0.4) * 0.7 * scale, Math.sin(a) * r];
        beam([0.02, 0.55 * scale + branch * 0.05, 0], end, 0.008 * scale);
        for (let j = 0; j < 10; j++) {
          const p = [end[0] + (random() - 0.5) * 0.3 * scale, end[1] + (random() - 0.5) * 0.3 * scale, end[2] + (random() - 0.5) * 0.3 * scale];
          part(geos.sphere, materials.leaf, p, [0.042 * scale, 0.09 * scale, 0.015 * scale], [random(), random() * Math.PI, random() * 3], pick(greens));
          if (flowering && j % 4 === 0) part(geos.sphere, materials.flower, [p[0], p[1] + 0.05, p[2]], [0.045, 0.028, 0.045]);
        }
      }
    });
  }
  planter(-3.45, 3.33, 1.35, true); planter(3.78, 3.05, 1.6, false);
  planter(-1.42, 3.05, 0.66, true); planter(1.47, 3.02, 0.72, true);
  planter(3.98, -2.9, 0.85, false);
  return finish();
}
