import * as THREE from './vendor/three.module.js';
import { createMaterials, createParts } from './model.js';

export function createTempleMaterials() {
  const materials = createMaterials();
  materials.mortar.color.setHex(0x6e4031);
  materials.wood.color.setHex(0x49362f);
  materials.trim.color.setHex(0x78604a);
  materials.brass.color.setHex(0xbf9650);
  materials.brass.metalness = 0.42;
  materials.brass.name = 'Gilt metalwork';
  materials.stone.name = 'Stone stairs and copings';
  materials.statue = new THREE.MeshStandardMaterial({ name: 'Carved guardian stone', color: 0x716e66, roughness: 0.94 });
  return materials;
}

export function buildTemple(materials = createTempleMaterials()) {
  const temple = new THREE.Group();
  temple.name = 'Nyatapola Temple — Bhaktapur';
  temple.userData = { description: 'Exterior based on published plan and elevation, with stylized carving', units: 'metres' };
  const { geos, part, box, withFrame, finish } = createParts(temple);
  const { brick, mortar, wood, trim, dark, tile, stone, brass, statue } = materials;
  const clay = [0x854a3b, 0x8c4b3b, 0x914f3f, 0x955344, 0x995442, 0x9f5947, 0x915042];
  const roofClay = [0x533b33, 0x574037, 0x654539, 0x6b493b, 0x5e423a, 0x64463b, 0x705043];
  const stones = [0x8e7c6d, 0x928273, 0x7d7064, 0x9b8978, 0x8d8174];
  const quarter = Math.PI / 2;
  const up = new THREE.Vector3(0, 1, 0);
  let seed = 1702;
  function pick(palette) {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return palette[Math.floor(seed / 4294967296 * palette.length)];
  }
  function tube(material, points, radius, endRadius = radius) {
    const curve = new THREE.CatmullRomCurve3(points.map(point => new THREE.Vector3(...point)));
    const geometry = new THREE.TubeGeometry(curve, 12, radius, 7, false);
    const positions = geometry.attributes.position;
    for (let ring = 1; ring <= 12; ring++) {
      const progress = ring / 12;
      const center = curve.getPointAt(progress);
      const taper = THREE.MathUtils.lerp(1, endRadius / radius, progress);
      for (let i = ring * 8; i < (ring + 1) * 8; i++) {
        const point = new THREE.Vector3().fromBufferAttribute(positions, i).lerp(center, 1 - taper);
        positions.setXYZ(i, point.x, point.y, point.z);
      }
    }
    geometry.computeVertexNormals();
    part(geometry, material, [0, 0, 0]);
  }
  function rod(material, a, b, width, depth = width, color) {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
    const direction = end.clone().sub(start);
    const rotation = new THREE.Quaternion().setFromUnitVectors(up, direction.clone().normalize());
    part(geos.box, material, start.lerp(end, 0.5).toArray(), [width, direction.length(), depth], rotation, color);
  }
  function faces(radius, y, draw) {
    for (let i = 0; i < 4; i++) {
      const angle = i * quarter;
      withFrame(Math.sin(angle) * radius, y, Math.cos(angle) * radius, angle, () => draw(i));
    }
  }
  function masonry(span, y, height, depth = span) {
    box(mortar, 0, y + height / 2, 0, span, height, depth);
    const rows = Math.ceil(height / 0.126), course = height / rows;
    for (let i = 0; i < 4; i++) {
      const angle = i * quarter;
      const side = i % 2 ? depth : span;
      withFrame(Math.sin(angle) * span / 2, y, Math.cos(angle) * depth / 2, angle, () => {
        for (let row = 0; row < rows; row++) {
          for (let x = -side / 2; x < side / 2 - 0.016;) {
            const length = Math.min(x === -side / 2 && row % 2 ? 0.17 : 0.34, side / 2 - x);
            box(brick, x + length / 2, (row + 0.5) * course, 0.012, length - 0.009, course - 0.009, 0.043, undefined, pick(clay));
            x += length;
          }
        }
      });
    }
  }

  // shortcut: guardians reproduce the silhouettes and order, survey scans would be needed for the original carvings.
  const carving = new THREE.SphereGeometry(1, 16, 12);
  carving.name = 'Stone guardians';
  function guardian(kind, scale, side) {
    const sculpt = (x, y, z, w, h, d, rotation = 0, color = 0xffffff) =>
      part(carving, statue, [x * scale, y * scale, z * scale], [w * scale, h * scale, d * scale], [0, 0, rotation], color);
    const curve = (points, radius, tip = radius) => tube(statue, points.map(p => p.map(value => value * scale)), radius * scale, tip * scale);
    const shadow = 0x9a9489;
    if (kind === 0 || kind === 4) {
      const deity = kind === 4;
      sculpt(0, 0.34, -0.12, 0.28, 0.32, 0.25);
      sculpt(0, 0.62, -0.1, 0.31, 0.34, 0.23);
      sculpt(0, 1.04, -0.04, 0.22, 0.26, 0.21);
      sculpt(0, 1.01, 0.15, 0.14, 0.12, 0.09);
      sculpt(0, deity ? 1.31 : 1.22, -0.07, 0.16, deity ? 0.22 : 0.11, 0.16);
      for (const x of [-1, 1]) {
        sculpt(x * 0.23, 0.26, 0.14, 0.16, 0.2, 0.29, x * 0.23);
        sculpt(x * 0.2, 0.1, 0.32, 0.115, 0.11, 0.2);
        sculpt(x * 0.2, 1.05, -0.025, 0.055, 0.09, 0.075);
        sculpt(x * 0.079, 1.08, 0.143, 0.043, 0.027, 0.029, 0, shadow);
        if (deity) {
          curve([[x * 0.23, 0.78, -0.04], [x * 0.43, 0.91, 0], [x * 0.46, 1.17, 0.08]], 0.084, 0.069);
          sculpt(x * 0.46, 1.21, 0.08, 0.078, 0.09, 0.075);
        }
        const hand = x === side ? 0.66 : 0.36;
        curve([[x * 0.24, 0.81, -0.09], [x * 0.35, 0.52, 0.08], [x * 0.22, hand, 0.34]], 0.1, 0.076);
        sculpt(x * 0.22, hand, 0.34, 0.102, 0.1, 0.083);
      }
      return;
    }

    const elephant = kind === 1, griffin = kind === 3;
    sculpt(0, elephant ? 0.66 : 0.48, -0.17, elephant ? 0.39 : 0.34, elephant ? 0.42 : 0.36, 0.61);
    for (const x of [-1, 1]) for (const z of [-0.48, 0.31]) {
      sculpt(x * 0.24, 0.29, z, 0.142, 0.29, 0.15);
      sculpt(x * 0.24, 0.086, z + 0.052, 0.16, 0.082, 0.19);
    }
    if (elephant) {
      sculpt(0, 0.81, 0.37, 0.3, 0.3, 0.31);
      curve([[0, 0.83, 0.56], [0, 0.51, 0.72], [side * 0.04, 0.26, 0.77], [side * 0.18, 0.32, 0.89]], 0.143, 0.066);
      for (const x of [-1, 1]) {
        sculpt(x * 0.3, 0.83, 0.38, 0.135, 0.25, 0.13, -x * 0.14);
        sculpt(x * 0.16, 0.86, 0.608, 0.048, 0.038, 0.033, 0, shadow);
        curve([[x * 0.19, 0.61, 0.55], [x * 0.2, 0.53, 0.72], [x * 0.21, 0.57, 0.81]], 0.059, 0.018);
      }
    } else {
      sculpt(0, 0.74, 0.28, 0.29, 0.38, 0.28);
      sculpt(0, 1.02, 0.38, 0.23, 0.24, 0.25);
      sculpt(0, 0.94, 0.62, griffin ? 0.105 : 0.168, 0.105, griffin ? 0.24 : 0.15);
      sculpt(0, 0.89, 0.63, 0.11, 0.035, 0.105, 0, shadow);
      for (const x of [-1, 1]) {
        sculpt(x * 0.18, 1.17, 0.33, 0.073, 0.11, 0.075, x * -0.23);
        sculpt(x * 0.093, 1.044, 0.578, 0.05, 0.038, 0.026, 0, shadow);
        if (griffin) {
          for (let i = 0; i < 4; i++) sculpt(x * (0.29 + i * 0.037), 0.6 + i * 0.12, -0.24 - i * 0.09, 0.064, 0.18, 0.41, x * 0.5);
        } else {
          for (let i = 0; i < 4; i++) sculpt(x * (0.23 - i * 0.027), 0.93 - i * 0.079, 0.46, 0.09, 0.13, 0.1, x * 0.35);
        }
      }
      curve([[0, 0.43, -0.72], [side * 0.18, 0.72, -0.78], [side * 0.13, 0.8, -0.52]], 0.075, 0.045);
    }
  }

  // The measured south approach has a deep first landing in front of an almost flush second tier.
  const terraces = [
    { span: 23.55, depth: 26.66, offset: 1.56, top: 1.11, stair: 15.82, steps: 6, pedestal: 1.46, projection: 0.12 },
    { span: 23.30, depth: 23.30, offset: 0, top: 3.02, stair: 13.64, steps: 9, pedestal: 1.88, projection: 0.56 },
    { span: 19.20, depth: 19.02, offset: 0, top: 4.90, stair: 11.60, steps: 9, pedestal: 1.57, projection: 0.31 },
    { span: 15.42, depth: 15.28, offset: 0, top: 6.52, stair: 9.46, steps: 8, pedestal: 1.52, projection: 0.17 },
    { span: 12.25, depth: 12.26, offset: 0, top: 7.84, stair: 7.59, steps: 7, pedestal: 1.14, projection: -0.02 }
  ];
  const stairWidth = 1.87;
  function stairs(y, landing, front, end, steps, curbs) {
    const height = landing - y, run = (front - end) / steps;
    for (let step = 0; step < steps; step++) {
      const top = height * (step + 1) / steps;
      const z = front - (step + 0.5) * run;
      box(stone, 0, y + top / 2, z, stairWidth, top, run + 0.006, undefined, stones[2]);
      box(stone, 0, y + top - 0.045, z + 0.023, stairWidth + 0.04, 0.09, run + 0.034, undefined, pick(stones));
    }
    if (curbs) for (const side of [-1, 1]) {
      const x = side * (stairWidth / 2 + 0.055);
      rod(stone, [x, y + height * 0.2 + 0.17, front - run * 1.1], [x, landing + 0.16, end + run * 0.4], 0.16, 0.13, stones[1]);
    }
  }
  let y = 0;
  for (const [i, { span, depth, offset, top, stair, steps, pedestal, projection }] of terraces.entries()) {
    const edge = depth / 2 + offset, height = top - y;
    withFrame(0, 0, offset, 0, () => {
      masonry(span, y, height - 0.13, depth);
      box(brick, 0, top - 0.069, 0, span + 0.12, 0.138, depth + 0.12, undefined, 0x8f6050);
      for (let face = 0; face < 4; face++) {
        const angle = face * quarter, length = face % 2 ? depth : span;
        const count = Math.ceil(length / 0.57), slab = length / count;
        withFrame(Math.sin(angle) * span / 2, top, Math.cos(angle) * depth / 2, angle, () => {
          for (let j = 0; j < count; j++) {
            box(i < 3 ? stone : brick, (j + 0.5) * slab - length / 2, -0.038, -0.12,
              slab - 0.009, 0.078, 0.38, undefined, i < 3 ? pick(stones) : pick(clay));
          }
        });
      }
    });
    if (i === 1) for (const x of [-5.05, 5.05]) {
      box(stone, x, top - 0.54, edge + 0.027, 0.44, 0.66, 0.052, undefined, 0x918071);
      box(stone, x, top - 0.54, edge + 0.052, 0.36, 0.58, 0.024, undefined, 0x73675e);
    }
    stairs(y, top, stair, edge - 0.08, steps, i > 0);

    for (const side of [-1, 1]) {
      const width = i === 1 ? 1.55 : i === 4 ? 1.17 : 1.39;
      const x = side * (stairWidth / 2 + width / 2 + 0.065);
      const z = edge + projection - (i === 0 ? 0.13 : 0.24);
      withFrame(x, y, z, 0, () => {
        box(stone, 0, height / 2, 0, width - 0.11, height, pedestal - 0.1, undefined, stones[2]);
        const rows = Math.ceil((height - 0.15) / 0.19), course = (height - 0.15) / rows;
        for (let row = 0; row < rows; row++) {
          const h = 0.08 + (row + 0.5) * course;
          for (let j = 0; j < 4; j++) {
            box(stone, (j - 1.5) * width / 4, h, pedestal / 2 - 0.02,
              width / 4 - 0.01, course - 0.009, 0.105, undefined, pick(stones));
            for (const face of [-1, 1]) box(stone, face * (width / 2 - 0.05), h, (j - 1.5) * pedestal / 4,
              0.10, course - 0.009, pedestal / 4 - 0.01, undefined, pick(stones));
          }
        }
        for (const [h, w, depth, thickness] of [
          [0.095, width + 0.1, pedestal + 0.09, 0.19],
          [height - 0.09, width + 0.13, pedestal + 0.11, 0.16],
          [height + 0.055, width + 0.17, pedestal + 0.15, 0.13],
          [height + 0.19, width - 0.08, pedestal - 0.08, 0.15]
        ]) box(stone, 0, h, 0, w, thickness, depth, undefined, pick(stones));
        for (let j = 0; j < 10; j++) {
          part(geos.sphere, stone, [(j - 4.5) * (width - 0.08) / 10, height + 0.188, pedestal / 2 - 0.032],
            [0.052, 0.07, 0.023], undefined, stones[0]);
        }
        withFrame(0, height + 0.264, 0, 0, () => guardian(i, [1.48, 1.35, 1.25, 1.18, 1.15][i], side));
      });
    }
    y = top;
  }
  const galleryFloor = 8.76, gallerySpan = 9.62;
  masonry(gallerySpan - 0.18, y, galleryFloor - y - 0.20);
  box(stone, 0, galleryFloor - 0.14, 0, gallerySpan, 0.12, gallerySpan, undefined, stones[2]);
  box(wood, 0, galleryFloor - 0.04, 0, gallerySpan, 0.08, gallerySpan);
  stairs(y, galleryFloor, 6.0, gallerySpan / 2 - 0.03, 5, false);

  const tileGeo = new THREE.BufferGeometry();
  const tilePositions = [], tileUvs = [], tileIndices = [];
  for (let z = 0; z <= 1; z++) for (let u = 0; u <= 4; u++) {
    tilePositions.push(u / 4 - 0.5, Math.sin(u / 4 * Math.PI) * 0.18, z - 0.5);
    tileUvs.push(u / 4, z);
  }
  for (let u = 0; u < 4; u++) tileIndices.push(u, u + 5, u + 1, u + 1, u + 5, u + 6);
  tileGeo.setAttribute('position', new THREE.Float32BufferAttribute(tilePositions, 3));
  tileGeo.setAttribute('uv', new THREE.Float32BufferAttribute(tileUvs, 2));
  tileGeo.setIndex(tileIndices);
  tileGeo.computeVertexNormals();

  function roof(eave, rim, neck, rise, storey) {
    const point = (u, v) => {
      const half = THREE.MathUtils.lerp(rim, neck, v);
      const lift = (0.16 - storey * 0.015) * u ** 12 * (1 - v) ** 4;
      return new THREE.Vector3(u * half, eave + rise * (0.85 * v + 0.15 * v * v) + lift, half);
    };
    const sheet = new THREE.BufferGeometry();
    sheet.name = 'Roof ' + (storey + 1) + ' — curved underlay';
    const points = [], uv = [], index = [];
    for (let row = 0; row <= 12; row++) for (let col = 0; col <= 16; col++) {
      points.push(...point(col / 8 - 1, row / 12));
      uv.push(col / 16, row / 12);
    }
    for (let row = 0; row < 12; row++) for (let col = 0; col < 16; col++) {
      const a = row * 17 + col;
      index.push(a, a + 1, a + 17, a + 1, a + 18, a + 17);
    }
    sheet.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    sheet.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    sheet.setIndex(index);
    sheet.computeVertexNormals();
    const soffit = sheet.clone();
    soffit.name = 'Rafter boarding';
    const underside = [];
    for (let i = 0; i < index.length; i += 3) underside.push(index[i], index[i + 2], index[i + 1]);
    soffit.setIndex(underside);
    soffit.computeVertexNormals();
    for (let face = 0; face < 4; face++) withFrame(0, 0, 0, face * quarter, () => {
      part(sheet, tile, [0, 0, 0], undefined, undefined, 0x523a30);
      part(soffit, wood, [0, -0.075, 0]);
      const rows = Math.ceil(Math.hypot(rim - neck, rise) / 0.33);
      for (let row = 0; row < rows; row++) {
        const v = (row + 0.51) / rows;
        const span = 2 * THREE.MathUtils.lerp(rim, neck, v);
        const columns = Math.max(1, Math.round(span / 0.25));
        for (let col = 0; col < columns; col++) {
          const u = 2 * (col + 0.5) / columns - 1;
          const center = point(u, v);
          const across = point(u + 0.005, v).sub(point(u - 0.005, v)).normalize();
          const down = point(u, v - 0.005).sub(point(u, v + 0.005)).normalize();
          const normal = new THREE.Vector3().crossVectors(down, across).normalize();
          down.crossVectors(across, normal).normalize();
          const rotation = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(across, normal, down));
          const length = point(u, (row + 1) / rows).distanceTo(point(u, row / rows));
          part(tileGeo, tile, center.addScaledVector(normal, 0.025).toArray(), [span / columns * 0.99, 0.23, length * 1.11], rotation, pick(roofClay));
        }
      }

      for (let i = 0; i < 12; i++) {
        const a = point(i / 6 - 1, 0).add(new THREE.Vector3(0, -0.1, 0));
        const b = point((i + 1) / 6 - 1, 0).add(new THREE.Vector3(0, -0.1, 0));
        rod(wood, a.toArray(), b.toArray(), 0.17, 0.15);
        rod(trim, a.add(new THREE.Vector3(0, 0.076, 0.04)).toArray(), b.add(new THREE.Vector3(0, 0.076, 0.04)).toArray(), 0.063);
        const low = point(1, i / 12), high = point(1, (i + 1) / 12);
        low.y += 0.068;
        high.y += 0.068;
        rod(trim, low.toArray(), high.toArray(), 0.092);
      }
      const corner = point(1, 0);
      const curl = 0.23 - storey * 0.018;
      tube(trim, [[corner.x - 0.30, corner.y - 0.10, corner.z - 0.30],
        [corner.x, corner.y, corner.z], [corner.x + 0.09, corner.y + curl, corner.z + 0.09],
        [corner.x + 0.065, corner.y + curl + 0.055, corner.z + 0.065]], 0.07, 0.027);

      const rafters = Math.ceil(rim * 2 / 0.24);
      for (let j = 0; j < rafters; j++) {
        const x = ((j + 0.5) / rafters * 2 - 1) * (rim - 0.13);
        const vEnd = Math.min(0.93, (rim - Math.abs(x) - 0.03) / (rim - neck));
        const a = point(x / rim, 0);
        const mid = point(x / THREE.MathUtils.lerp(rim, neck, vEnd / 2), vEnd / 2);
        const half = THREE.MathUtils.lerp(rim, neck, vEnd);
        const b = point(x / half, vEnd);
        a.y -= 0.137; a.z -= 0.09;
        mid.y -= 0.14;
        b.y -= 0.15;
        rod(wood, a.toArray(), mid.toArray(), 0.076, 0.096);
        rod(wood, mid.toArray(), b.toArray(), 0.076, 0.096);
        box(trim, a.x, a.y - 0.035, a.z - 0.055, 0.095, 0.097, 0.17);
      }
      const bells = Math.round(rim * 2 / 0.52);
      for (let i = 0; i < bells; i++) {
        const p = point((i + 0.5) / bells * 2 - 1, 0);
        part(geos.cylinder, wood, [p.x, p.y - 0.19, p.z - 0.09], [0.017, 0.15, 0.017]);
        part(geos.sphere, brass, [p.x, p.y - 0.295, p.z - 0.09], [0.043, 0.063, 0.043], undefined, 0x655a47);
      }
    });
  }

  const galleryTop = 11.67, galleryPost = 4.55;
  const scallop = new THREE.Shape();
  scallop.moveTo(-0.5, 0);
  scallop.lineTo(-0.5, 1);
  scallop.lineTo(0.5, 1);
  scallop.lineTo(0.5, 0);
  scallop.bezierCurveTo(0.38, 0.69, 0.19, 0.62, 0, 0.86);
  scallop.bezierCurveTo(-0.19, 0.62, -0.38, 0.69, -0.5, 0);
  const canopyBracket = new THREE.ExtrudeGeometry(scallop, { depth: 0.23, bevelEnabled: false, curveSegments: 8 });
  canopyBracket.name = 'Scalloped gallery lintel';
  const capitalProfile = [[0.16, 0], [0.17, 0.08], [0.19, 0.09], [0.17, 0.13], [0.22, 0.17],
    [0.21, 0.22], [0.24, 0.25], [0.21, 0.28], [0.25, 0.32], [0.27, 0.40], [0.28, 0.44]];
  const capital = new THREE.LatheGeometry(capitalProfile.map(pair => new THREE.Vector2(...pair)), 12);
  function cornice(y, span, scale) {
    for (const [offset, height, depth, material] of [
      [0.025, 0.09, 0.19, trim], [0.11, 0.12, 0.27, wood], [0.22, 0.12, 0.34, trim], [0.31, 0.065, 0.45, wood]
    ]) box(material, 0, y + offset * scale, 0, span + depth * scale, height * scale, depth * scale);
    const teeth = Math.round(span / (0.18 * scale));
    for (let j = 0; j < teeth; j++) {
      const x = ((j + 0.5) / teeth - 0.5) * span;
      box(trim, x, y + 0.125 * scale, 0.17 * scale, 0.073 * scale, 0.09 * scale, 0.084 * scale);
    }
    box(brick, 0, y + 0.36 * scale, 0.10 * scale, span + 0.24 * scale, 0.08 * scale, 0.19 * scale, undefined, 0x884637);
  }
  const nicheShape = new THREE.Shape();
  nicheShape.moveTo(-0.5, 0);
  nicheShape.lineTo(0.5, 0);
  nicheShape.lineTo(0.5, 0.53);
  nicheShape.bezierCurveTo(0.47, 0.79, 0.16, 0.82, 0, 1);
  nicheShape.bezierCurveTo(-0.16, 0.82, -0.47, 0.79, -0.5, 0.53);
  nicheShape.closePath();
  const niche = new THREE.ExtrudeGeometry(nicheShape, { depth: 1, bevelEnabled: false, curveSegments: 8 });
  niche.name = 'Arched shrine panel';
  function rosette(x, y, z, radius) {
    part(geos.torus, trim, [x, y, z], [radius, radius, radius]);
    for (let j = 0; j < 6; j++) {
      const angle = j * Math.PI / 3;
      part(geos.sphere, trim, [x + Math.sin(angle) * radius * 0.43, y + Math.cos(angle) * radius * 0.43, z],
        [radius * 0.19, radius * 0.36, radius * 0.15], [0, 0, -angle]);
    }
  }
  function shrinePanel(x, y, z, w, h) {
    part(niche, trim, [x, y, z], [w, h, 0.070]);
    part(niche, wood, [x, y + 0.085 * h, z + 0.065], [w * 0.78, h * 0.77, 0.058]);
    box(dark, x, y + h * 0.255, z + 0.12, w * 0.52, h * 0.35, 0.03);
    for (const side of [-1, 1]) {
      box(trim, x + side * w * 0.30, y + 0.28 * h, z + 0.13, w * 0.068, h * 0.43, 0.05);
    }
    for (let j = -2; j <= 2; j++) box(wood, x + j * w * 0.095, y + 0.258 * h, z + 0.14, w * 0.037, h * 0.32, 0.035);
    for (let j = 1; j <= 3; j++) box(trim, x, y + (0.12 + j * 0.072) * h, z + 0.148, w * 0.52, h * 0.022, 0.028);
    box(trim, x, y + 0.07 * h, z + 0.122, w * 1.12, h * 0.088, 0.135);
    rosette(x, y + h * 0.68, z + 0.14, w * 0.18);
  }
  function carvedStrut(a, b, width) {
    rod(wood, a, b, width, width * 0.78);
    const [x, y, z] = a, [tx, ty, tz] = b;
    for (const side of [-1, 1]) {
      const margin = side * width * 0.38;
      rod(trim, [x + margin, y - width * 0.19, z + 0.06], [tx + margin, ty - width * 0.19, tz + 0.06], width * 0.11);
    }
    const pitch = -Math.atan2(tz - z, ty - y);
    for (const [along, w, h] of [[0.24, 0.31, 0.85], [0.42, 0.42, 1.24], [0.57, 0.29, 0.52], [0.67, 0.32, 0.38]]) {
      part(geos.sphere, trim, [THREE.MathUtils.lerp(x, tx, along), THREE.MathUtils.lerp(y, ty, along) - width * 0.25,
        THREE.MathUtils.lerp(z, tz, along) + width * 0.27], [width * w, width * h, width * 0.22], [pitch, 0, 0]);
    }
    for (const along of [0.10, 0.76, 0.85, 0.94]) {
      box(trim, THREE.MathUtils.lerp(x, tx, along), THREE.MathUtils.lerp(y, ty, along) - width * 0.14,
        THREE.MathUtils.lerp(z, tz, along) + width * 0.23, width * 1.08, width * 0.13, width * 0.62, [pitch, 0, 0]);
    }
  }

  // Cella and six-post gallery are below the first roof's decorated upper wall.
  const cella = 6.66, door = 1.42, doorHeight = 2.03;
  masonry(cella, galleryFloor, galleryTop - galleryFloor + 0.16);
  faces(galleryPost, galleryTop, () => {
    cornice(0.27, 2 * galleryPost, 1.08);
    box(wood, 0, 0.17, 0, 2 * galleryPost + 0.40, 0.28, 0.40);
    for (let j = 0; j < 6; j++) {
      const x = (j / 5 * 2 - 1) * galleryPost;
      box(stone, x, galleryFloor - galleryTop + 0.045, 0, 0.44, 0.09, 0.44, undefined, stones[2]);
      box(wood, x, (galleryFloor - galleryTop + 0.085 - 0.31) / 2, 0, 0.235, galleryTop - galleryFloor - 0.395, 0.26);
      for (const h of [0.13, 0.21, 0.29]) box(trim, x, galleryFloor - galleryTop + h, 0, 0.30, 0.045, 0.31);
      part(capital, wood, [x, -0.46, 0]);
      box(trim, x, 0.025, 0, 0.47, 0.10, 0.38);
      if (j < 5) part(canopyBracket, wood, [x + galleryPost / 5, -0.32, -0.11], [galleryPost * 2 / 5, 0.42, 1]);
    }
  });
  faces(cella / 2, galleryFloor, () => {
    box(dark, 0, doorHeight / 2, 0.047, door, doorHeight, 0.085);
    for (const side of [-1, 1]) {
      box(wood, side * 0.332, doorHeight / 2, 0.095, 0.65, doorHeight - 0.14, 0.08);
      box(trim, side * 0.74, doorHeight / 2, 0.12, 0.24, doorHeight + 0.24, 0.24);
      box(wood, side * 0.74, doorHeight / 2, 0.24, 0.10, doorHeight + 0.06, 0.07);
      part(geos.torus, brass, [side * 0.13, 1.01, 0.163], [0.062, 0.072, 0.052], undefined, 0x8e7c5a);
      for (let j = 0; j < 7; j++) rosette(side * 0.746, 0.29 + j * 0.23, 0.287, 0.046);
    }
    for (const h of [0.10, doorHeight]) box(wood, 0, h, 0.14, 1.76, 0.14, 0.37);
    part(niche, wood, [0, doorHeight + 0.045, 0.035], [1.78, 0.66, 0.16]);
    part(niche, trim, [0, doorHeight + 0.076, 0.18], [1.49, 0.535, 0.048]);
    for (let j = -3; j <= 3; j++) rosette(j * 0.172, doorHeight + 0.32 - Math.abs(j) * 0.052, 0.242, j === 0 ? 0.13 : 0.078);
  });

  // Eave and ridge levels are read from the elevation, and wall spans follow IOEGC Table 1.
  const tiers = [
    { base: 12.22, wall: 9.16, eave: 14.03, rim: 8.08, neck: 3.43, rise: 3.27, panels: 5 },
    { base: 17.22, wall: 6.80, eave: 19.54, rim: 6.29, neck: 2.45, rise: 2.14, panels: 5 },
    { base: 21.60, wall: 4.85, eave: 23.76, rim: 4.67, neck: 1.72, rise: 1.53, panels: 3 },
    { base: 25.19, wall: 3.39, eave: 26.98, rim: 3.51, neck: 0.955, rise: 1.22, panels: 3 },
    { base: 28.11, wall: 1.86, eave: 29.70, rim: 2.52, neck: 0.46, rise: 1.33, panels: 1 }
  ];
  for (const [i, { base, wall, eave, rim, neck, rise, panels }] of tiers.entries()) {
    const half = wall / 2, bandScale = 1 - i * 0.095;
    const v = (rim - half - 0.03) / (rim - neck);
    masonry(wall, base, eave + rise * (0.85 * v + 0.15 * v * v) - base - 0.03);
    faces(half, base, () => {
      if (i > 0) cornice(0.13, wall, bandScale);
      const lower = i === 0 ? 0 : 0.52 * bandScale;
      const pitch = (wall - 0.56 * bandScale) / (panels + 1);
      const width = 0.28 - i * 0.034;
      for (let j = 0; j <= panels; j++) {
        const x = (j - panels / 2) * pitch;
        carvedStrut([x, lower + 0.045, 0.125], [x * 1.12, eave - base - 0.15, rim - half - 0.20], width);
      }
      for (let j = 0; j < panels; j++) {
        const x = (j + 0.5 - panels / 2) * pitch;
        const h = Math.min(1.06 * bandScale, (eave - base - lower) * 0.72);
        shrinePanel(x, lower + 0.095, 0.042, pitch * (j % 2 ? 0.68 : 0.83), h);
      }
    });
    for (let iFace = 0; iFace < 4; iFace++) {
      withFrame(0, base, 0, iFace * quarter + quarter / 2, () => {
        const lower = i === 0 ? 0.02 : 0.52 * bandScale;
        carvedStrut([0, lower, Math.SQRT2 * half + 0.16],
          [0, eave - base + 0.025, Math.SQRT2 * (rim - 0.20)], 0.31 - i * 0.035);
      });
    }
    roof(eave, rim, neck, rise, i);
  }

  const finialProfile = [[0.48, 0], [0.5, 0.07], [0.42, 0.16], [0.46, 0.25], [0.42, 0.36],
    [0.33, 0.64], [0.28, 0.91], [0.19, 1.09], [0.24, 1.18], [0.32, 1.29], [0.31, 1.40],
    [0.18, 1.53], [0.16, 1.65], [0.21, 1.76], [0.15, 1.83], [0.14, 1.96], [0.11, 2.08], [0, 2.20]];
  const finial = new THREE.LatheGeometry(finialProfile.map(pair => new THREE.Vector2(...pair)), 24);
  finial.name = 'Gilt finial';
  box(wood, 0, 31.02, 0, 0.97, 0.10, 0.97);
  part(finial, brass, [0, 31.03, 0]);
  return finish();
}
