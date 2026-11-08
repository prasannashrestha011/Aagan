import * as THREE from './vendor/three.module.js';

export function addSurfaceTextures(materials) {
  let seed = 107;
  const random = () => { seed = (1664525 * seed + 1013904223) >>> 0; return seed / 4294967296; };
  function surface(kind) {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 256;
    const ctx = canvas.getContext('2d');
    const image = ctx.createImageData(256, 256);
    for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
      const grain = kind === 'wood' ? Math.sin(x * 0.34 + Math.sin(y * 0.025) * 2.6) * 13 + Math.sin(x * 1.31) * 7 : Math.sin(x * 0.16 + y * 0.25) * 3;
      const v = 218 + grain + (random() - 0.5) * (kind === 'wood' ? 27 : 39);
      const index = (y * 256 + x) * 4;
      image.data[index] = image.data[index + 1] = image.data[index + 2] = v; image.data[index + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4;
    return texture;
  }
  for (const [key, kind, bump] of [['brick','brick',0.027],['stone','stone',0.03],['tile','tile',0.014],['wood','wood',0.022],['trim','wood',0.012]]) {
    const texture = surface(kind); materials[key].map = texture;
    materials[key].bumpMap = texture; materials[key].bumpScale = bump;
  }
}
