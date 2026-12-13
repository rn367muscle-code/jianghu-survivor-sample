import * as THREE from 'three';

const SIZE = 128;
const TAU = Math.PI * 2;
const clamp = value => Math.max(0, Math.min(255, value));
const wave = (value, frequency) => Math.sin(TAU * value * frequency);
const ridge = (value, frequency) => Math.pow(0.5 + 0.5 * Math.cos(TAU * value * frequency), 12);

function seededRandom(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function canvas() {
  const result = document.createElement('canvas');
  result.width = result.height = SIZE;
  return result;
}

function texture(source, color = false) {
  const result = new THREE.CanvasTexture(source);
  if (color) result.colorSpace = THREE.SRGBColorSpace;
  result.wrapS = result.wrapT = THREE.RepeatWrapping;
  result.minFilter = THREE.LinearMipmapLinearFilter;
  result.magFilter = THREE.LinearFilter;
  result.generateMipmaps = true;
  result.anisotropy = 2;
  return result;
}

// Sobel on a height canvas, with periodic borders. Canvas Y points down;
// flipY makes texture V point up, so OpenGL's +Y normal uses +dHeight/dY.
function normalFromHeight(source) {
  const heights = source.getContext('2d').getImageData(0, 0, SIZE, SIZE).data;
  const normal = canvas();
  const context = normal.getContext('2d');
  const pixels = context.createImageData(SIZE, SIZE);
  const height = (x, y) => heights[(((y + SIZE) % SIZE) * SIZE + (x + SIZE) % SIZE) * 4] / 255;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const dx = height(x + 1, y - 1) + 2 * height(x + 1, y) + height(x + 1, y + 1)
        - height(x - 1, y - 1) - 2 * height(x - 1, y) - height(x - 1, y + 1);
      const dy = height(x - 1, y + 1) + 2 * height(x, y + 1) + height(x + 1, y + 1)
        - height(x - 1, y - 1) - 2 * height(x, y - 1) - height(x + 1, y - 1);
      const nx = -dx * 2;
      const ny = dy * 2;
      const length = Math.hypot(nx, ny, 1);
      const i = (y * SIZE + x) * 4;
      pixels.data[i] = (nx / length * 0.5 + 0.5) * 255;
      pixels.data[i + 1] = (ny / length * 0.5 + 0.5) * 255;
      pixels.data[i + 2] = (1 / length * 0.5 + 0.5) * 255;
      pixels.data[i + 3] = 255;
    }
  }
  context.putImageData(pixels, 0, 0);
  return texture(normal);
}

function maps(kind, tint, seed) {
  const albedo = canvas();
  const heightCanvas = canvas();
  const colorContext = albedo.getContext('2d');
  const heightContext = heightCanvas.getContext('2d');
  const colors = colorContext.createImageData(SIZE, SIZE);
  const heights = heightContext.createImageData(SIZE, SIZE);
  const random = seededRandom(seed);
  const base = [(tint >> 16) & 255, (tint >> 8) & 255, tint & 255];
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const u = x / SIZE;
      const v = y / SIZE;
      const noise = random() - 0.5;
      let shade = 1;
      let height = 0.5;
      let blush = 0;
      if (kind === 'skin') {
        const edge = Math.pow(Math.cos(TAU * u), 4);
        const jaw = Math.exp(-Math.pow((v - 0.87) / 0.15, 2));
        blush = Math.exp(-Math.pow((v - 0.54) / 0.13, 2))
          * (Math.exp(-Math.pow((u - 0.35) / 0.1, 2)) + Math.exp(-Math.pow((u - 0.65) / 0.1, 2)));
        shade = 1.045 - 0.045 * edge - 0.05 * jaw + noise * 0.025;
        height += noise * 0.018 - ridge(u + wave(v, 5) * 0.015, 43) * ridge(v, 39) * 0.014;
      } else if (kind === 'hair') {
        const strands = wave(u + wave(v, 2) * 0.009, 32);
        const band = Math.pow(0.5 + 0.5 * wave(v, 2), 8);
        shade = 0.95 + strands * 0.07 + band * 0.18 + noise * 0.035;
        height += strands * 0.075 + band * 0.025;
      } else if (kind === 'robe' || kind === 'jade') {
        const weave = wave(u, 32) * wave(v, 32);
        const folds = wave(u + wave(v, 1) * 0.015, 5);
        const pattern = kind === 'jade' ? wave(u + v, 8) * wave(u - v, 8) : 0;
        shade = 1 + folds * 0.065 + weave * 0.025 + pattern * 0.025 + noise * 0.018;
        height += folds * 0.075 + weave * 0.025 + pattern * 0.012;
      } else if (kind === 'wrap') {
        const seam = ridge(u + v, 9);
        const edge = ridge(u + v + 0.018, 9);
        const weave = wave(u, 32) * wave(v, 32);
        shade = 1 - seam * 0.12 + edge * 0.045 + weave * 0.02 + noise * 0.02;
        height += edge * 0.045 - seam * 0.065 + weave * 0.018;
      } else if (kind === 'belt' || kind === 'boot') {
        const grain = wave(u + wave(v, 7) * 0.02, 29) * wave(v, 23);
        const crease = ridge(v + wave(u, 2) * 0.025, 6);
        shade = 1 + grain * 0.035 + noise * 0.045;
        height += grain * 0.025 + noise * 0.02;
        if (kind === 'belt') {
          const line = Math.exp(-Math.pow((v - 0.13) / 0.022, 2))
            + Math.exp(-Math.pow((v - 0.87) / 0.022, 2));
          const stitch = line * ridge(u, 16);
          shade += stitch * 0.24 - line * 0.06;
          height += stitch * 0.08 - line * 0.025;
        } else {
          shade -= crease * 0.07 + Math.exp(-Math.pow((v - 0.94) / 0.065, 2)) * 0.18;
          height -= crease * 0.055;
        }
      } else {
        // V runs along the broad top face of the existing box blade (local Z).
        const brush = wave(u + wave(v, 2) * 0.002, 45);
        shade = 1 + brush * 0.045 + wave(u, 2) * 0.04 + noise * 0.025;
        height += brush * 0.028 + noise * 0.012;
      }
      const i = (y * SIZE + x) * 4;
      colors.data[i] = clamp(base[0] * shade + blush * 6);
      colors.data[i + 1] = clamp(base[1] * shade - blush * 5);
      colors.data[i + 2] = clamp(base[2] * shade - blush * 3);
      colors.data[i + 3] = 255;
      const gray = clamp(height * 255);
      heights.data[i] = heights.data[i + 1] = heights.data[i + 2] = gray;
      heights.data[i + 3] = 255;
    }
  }
  colorContext.putImageData(colors, 0, 0);
  heightContext.putImageData(heights, 0, 0);
  return { map: texture(albedo, true), normalMap: normalFromHeight(heightCanvas) };
}

let heroMaterials;
export function getHeroMaterials() {
  if (heroMaterials) return heroMaterials;
  const definitions = [
    ['skin', 0xdba582, 0.87, 0, 0.35],
    ['hair', 0x19232b, 0.88, 0, 0.8],
    // Pale blue-grey main mass; ink sleeves, lining and sash retain the weave.
    ['robe', 0xd5e0df, 0.91, 0, 0.5],
    ['jade', 0x20334d, 0.89, 0, 0.5],
    ['wrap', 0x293c54, 0.93, 0, 0.45],
    ['belt', 0xb48358, 0.36, 0, 0.45],
    ['brass', 0xca9650, 0.4, 0.5, 0.65],
    ['boot', 0x19232a, 0.86, 0, 0.8],
    ['steel', 0xb5e6df, 0.3, 0.35, 0.6],
    ['accent', 0xc83c3f, 0.9, 0, 0.45],
  ];
  heroMaterials = Object.fromEntries(definitions.map(([kind, tint, roughness, metalness, strength], index) => {
    const material = new THREE.MeshStandardMaterial({
      name: `hero-${kind}`, color: 0xffffff, ...maps(kind === 'accent' ? 'robe' : kind, tint, 1701 + index),
      normalScale: new THREE.Vector2(strength, strength), roughness, metalness,
      ...(kind === 'steel' ? { emissive: 0x1e5756, emissiveIntensity: 0.43 } : {}),
    });
    return [kind, material];
  }));
  // SphereGeometry has +Z at U=0.25 (phi=PI/2), NOT U=0.5.
  // Paint directly onto the skin albedo: no transparent face decal/draw call.
  const face = canvas();
  const ink = face.getContext('2d');
  ink.drawImage(heroMaterials.skin.map.image, 0, 0);
  for (const x of [22, 42]) {
    const blush = ink.createRadialGradient(x, 72, 0, x, 72, 9);
    blush.addColorStop(0, '#b9514190');
    blush.addColorStop(1, '#c5675800');
    ink.fillStyle = blush;
    ink.fillRect(x - 9, 63, 18, 18);
  }
  ink.strokeStyle = '#211c22';
  ink.lineWidth = 4;
  ink.lineCap = 'round';
  ink.beginPath();
  ink.moveTo(18, 56); ink.lineTo(28, 58);
  ink.moveTo(36, 58); ink.lineTo(46, 56);
  ink.stroke();
  ink.lineWidth = 3;
  ink.beginPath();
  ink.moveTo(19, 64); ink.lineTo(27, 65);
  ink.moveTo(37, 65); ink.lineTo(45, 64);
  ink.stroke();
  ink.fillStyle = '#17151c';
  ink.fillRect(22, 63, 4, 5); ink.fillRect(38, 63, 4, 5);
  ink.strokeStyle = '#ac735e'; ink.lineWidth = 1.2;
  ink.beginPath(); ink.moveTo(32, 69); ink.lineTo(31, 73); ink.lineTo(33, 73); ink.stroke();
  ink.strokeStyle = '#713f3c'; ink.lineWidth = 2.5;
  ink.beginPath(); ink.moveTo(28, 79); ink.quadraticCurveTo(32, 81, 36, 79); ink.stroke();
  heroMaterials.face = heroMaterials.skin.clone();
  heroMaterials.face.name = 'hero-face';
  heroMaterials.face.map = texture(face, true);
  // Open robe shells and thin ribbons need visible inside faces; same maps/materials.
  heroMaterials.robe.side = heroMaterials.wrap.side = heroMaterials.accent.side = THREE.DoubleSide;
  return heroMaterials;
}
