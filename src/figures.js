import * as THREE from 'three';
import { getHeroMaterials } from './textures.js';

const cube = new THREE.BoxGeometry();
const shadowShape = new THREE.CircleGeometry(1, 16);
const shadowInk = new THREE.MeshBasicMaterial({
  color: 0x050b10, transparent: true, opacity: 0.33, depthWrite: false,
});
const cloth = color => new THREE.MeshStandardMaterial({ color, roughness: 0.91 });
const boot = cloth(0x19232a);
const hair = cloth(0x19232b);
const banditRobe = cloth(0x713e3b);
const banditTrim = cloth(0xaa6751);
const banditSkin = cloth(0xb78d73);
export const flashMaterial = new THREE.MeshStandardMaterial({
  color: 0xffedde, emissive: 0xffd2a5, emissiveIntensity: 1.1,
});

function part(parent, geometry, material, x, y, z, width, height, depth) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.scale.set(width, height, depth);
  parent.add(mesh);
  return mesh;
}

function pivot(parent, x, y, z = 0) {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  parent.add(group);
  return group;
}

function silhouette(root, width) {
  const shadow = part(root, shadowShape, shadowInk, 0, 0.016, 0, width, width * 0.8, 1);
  shadow.rotation.x = -Math.PI / 2;
}

// Shared, startup-only hero geometry. Lathe profiles run bottom to top;
// their seam is at +Z, concealed by the crossed ivory lapels/front opening.
const heroRound = new THREE.CapsuleGeometry(0.5, 1, 2, 8); // 80 indexed triangles
const heroOrb = new THREE.SphereGeometry(1, 8, 5); // 64
const heroTube = new THREE.CylinderGeometry(1, 1, 1, 8); // 32, including caps
const heroSleeve = new THREE.CylinderGeometry(0.75, 1, 1, 8); // 32
const heroStrip = new THREE.PlaneGeometry(1, 1); // 2, local XY
const heroPoint = new THREE.ConeGeometry(0.06, 0.18, 4); // 8
const heroHead = new THREE.SphereGeometry(1, 16, 10); // 288
// Shape the jaw once, preserving the sphere's face UVs.
const headVertices = heroHead.attributes.position;
for (let i = 0; i < headVertices.count; i++) {
  const y = headVertices.getY(i);
  if (y < -0.15) headVertices.setX(i, headVertices.getX(i) * (1 + (y + 0.15) * 0.23));
}
headVertices.needsUpdate = true;
heroHead.computeVertexNormals();
const heroCap = new THREE.SphereGeometry(1, 12, 5, 0, Math.PI * 2, 0, 1.43); // 108
function lathe(points, segments = 12, start = 0, length = Math.PI * 2) {
  return new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), segments, start, length);
}
const heroTorso = lathe([[0.22, 0], [0.24, 0.17], [0.33, 0.4], [0.3, 0.51], [0.14, 0.57]]);
const heroCollar = lathe([[0.22, 0], [0.16, 0.07], [0.14, 0.13]]);
const heroBelt = lathe([[0.255, -0.06], [0.255, 0.06]]);
const heroBand = lathe([[0.183, -0.025], [0.183, 0.025]]);
// Two halves leave a 0.64 radian opening centred on +Z. Inner shells are
// slightly smaller and extend below the outer shell; no coplanar surfaces.
const skirtProfile = [[0.44, -0.61], [0.43, -0.55], [0.31, -0.25], [0.24, 0]];
const heroSkirt = lathe(skirtProfile, 6, 0.32, Math.PI - 0.32);
const heroHem = lathe([[0.444, -0.61], [0.438, -0.55]], 6, 0.32, Math.PI - 0.32);
const heroSkirtLeft = lathe(skirtProfile, 6, Math.PI, Math.PI - 0.32);
const heroHemLeft = lathe([[0.444, -0.61], [0.438, -0.55]], 6, Math.PI, Math.PI - 0.32);

function namedPivot(parent, name, x, y, z = 0) {
  const group = pivot(parent, x, y, z);
  group.name = name;
  return group;
}

export function createPlayer() {
  const m = getHeroMaterials();
  const root = new THREE.Group();
  root.name = 'hero';
  silhouette(root, 0.57);
  const body = namedPivot(root, 'hips', 0, 1.08);
  const chest = namedPivot(body, 'chest', 0, 0.18);
  part(chest, heroTorso, m.robe, 0, 0, 0, 1, 1, 0.7);
  part(chest, heroCollar, m.wrap, 0, 0.46, 0, 1, 1, 0.78);
  // Broad ink lapels form a dark V against the pale outer robe.
  for (const side of [-1, 1]) {
    part(chest, heroRound, m.wrap, side * 0.085, 0.31, 0.195, 0.073, 0.215, 0.043).rotation.z = -side * 0.48;
  }
  part(body, heroBelt, m.wrap, 0, 0.18, 0, 1.07, 1, 0.78);
  part(body, heroOrb, m.accent, -0.18, 0.19, 0.205, 0.09, 0.065, 0.055);
  part(chest, heroTube, m.skin, 0, 0.63, 0, 0.085, 0.15, 0.075);
  const head = namedPivot(chest, 'head', 0, 0.76, 0.015);
  const face = part(head, heroHead, m.face, 0, 0, 0, 0.18, 0.2, 0.168);
  face.name = 'face-positive-Z';
  part(head, heroCap, m.hair, 0, 0.018, -0.012, 0.188, 0.203, 0.179);
  part(head, heroBand, m.accent, 0, 0.13, -0.005, 1.03, 1, 0.96);
  part(head, heroOrb, m.hair, 0, 0.255, -0.065, 0.087, 0.105, 0.087);
  part(head, heroTube, m.brass, 0, 0.23, -0.065, 0.09, 0.04, 0.09);

  const hairTail = namedPivot(head, 'hairTail', 0, 0.2, -0.1);
  part(hairTail, heroRound, m.hair, 0, -0.12, 0, 0.12, 0.16, 0.105);
  const hairTip = namedPivot(hairTail, 'hairTip', 0, -0.24);
  part(hairTip, heroRound, m.hair, 0, -0.11, 0, 0.085, 0.14, 0.085);
  const ribbons = [];
  const sashTails = [];
  for (const side of [-1, 1]) {
    const ribbon = namedPivot(head, `ribbon${side}`, side * 0.065, 0.1, -0.17);
    part(ribbon, heroStrip, m.accent, 0, -0.14, 0, 0.075, 0.28, 1);
    const tip = namedPivot(ribbon, `ribbonTip${side}`, 0, -0.28);
    part(tip, heroStrip, m.accent, 0, -0.12, 0, 0.06, 0.24, 1);
    ribbons.push({ root: ribbon, tip, side });
    const tail = namedPivot(body, `sash${side}`, -0.18 + side * 0.035, 0.15, 0.22);
    part(tail, heroStrip, side < 0 ? m.accent : m.wrap, 0, -0.17, 0, 0.09, 0.34, 1);
    const end = namedPivot(tail, `sashTip${side}`, 0, -0.34);
    part(end, heroStrip, m.accent, 0, -0.09, 0, 0.08, 0.18, 1);
    sashTails.push({ root: tail, tip: end, side });
  }

  const arms = [];
  const legs = [];
  const skirts = [];
  for (const side of [-1, 1]) {
    const shoulder = namedPivot(chest, side < 0 ? 'rightShoulder' : 'leftShoulder', side * 0.355, 0.43);
    shoulder.rotation.order = 'YXZ';
    part(shoulder, heroOrb, m.jade, 0, -0.025, 0, 0.165, 0.12, 0.15);
    const upper = namedPivot(shoulder, `upperArm${side}`, 0, -0.04);
    part(upper, heroSleeve, m.jade, 0, -0.145, 0, 0.16, 0.29, 0.145);
    const forearm = namedPivot(upper, `forearm${side}`, 0, -0.29);
    part(forearm, heroSleeve, m.jade, 0, -0.105, 0, 0.175, 0.21, 0.15);
    part(forearm, heroTube, m.wrap, 0, -0.21, 0, 0.158, 0.07, 0.138);
    const hand = namedPivot(forearm, `hand${side}`, 0, -0.29, 0.015);
    part(hand, heroOrb, m.skin, 0, 0, 0, 0.069, 0.085, 0.066);
    arms.push({ shoulder, upper, forearm, hand, side });

    const thigh = namedPivot(body, `thigh${side}`, side * 0.15, -0.01);
    part(thigh, heroRound, m.wrap, 0, -0.22, 0, 0.17, 0.25, 0.17);
    const shin = namedPivot(thigh, `shin${side}`, 0, -0.46);
    part(shin, heroRound, m.boot, 0, -0.18, 0, 0.145, 0.23, 0.15);
    const foot = namedPivot(shin, `foot${side}`, 0, -0.48, 0.055);
    part(foot, heroRound, m.boot, 0, 0, 0, 0.17, 0.15, 0.18).rotation.x = Math.PI / 2;
    legs.push({ thigh, shin, foot, side });

    const skirt = namedPivot(body, `skirt${side}`, 0, 0.13);
    // Mirrored angular sectors retain matching elliptical front/back radii.
    const panel = namedPivot(skirt, `skirtShell${side}`, 0, 0);
    const shell = side < 0 ? heroSkirtLeft : heroSkirt;
    part(panel, shell, m.robe, 0, 0, 0, 1, 1, 0.76);
    part(panel, shell, m.wrap, 0, -0.035, 0, 0.95, 1, 0.71);
    part(panel, side < 0 ? heroHemLeft : heroHem, m.brass, 0, 0, 0, 1, 1, 0.76);
    skirts.push({ pivot: skirt, side });
  }
  const sheath = namedPivot(body, 'sheath', 0.33, 0.13, 0.015);
  // Local -Y runs down/back at about 40 degrees from vertical.
  sheath.rotation.set(0.70, -0.18, -0.10);
  part(sheath, heroRound, m.belt, 0, -0.34, 0, 0.085, 0.36, 0.105);
  for (const y of [-0.69, 0.015]) {
    part(sheath, heroTube, m.brass, 0, y, 0, 0.06, 0.07, 0.065);
  }
  const handle = part(sheath, heroTube, m.wrap, 0, 0.17, 0, 0.048, 0.25, 0.048);
  const blade = namedPivot(arms[0].hand, 'blade', 0, 0, 0.03);
  part(blade, cube, m.wrap, 0, 0, 0, 0.075, 0.075, 0.24);
  part(blade, cube, m.brass, 0, 0, 0.15, 0.26, 0.045, 0.07);
  part(blade, cube, m.steel, 0, 0, 0.66, 0.12, 0.032, 0.97);
  // Tapered point, no extra bevel meshes.
  part(blade, heroPoint, m.steel, 0, 0, 1.21, 1, 1, 0.27).rotation.x = Math.PI / 2;
  blade.visible = false;
  return { root, body, chest, head, arms, legs, skirts, hairTail, hairTip, ribbons, sashTails,
    rightArm: arms[0].shoulder, leftArm: arms[1].shoulder, handle, blade };
}

const easePose = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// All state is supplied by the caller. No temporary objects or arrays per frame.
export function posePlayer(p, state) {
  const time = state.time;
  const gait = state.gait;
  const phase = state.walkPhase;
  const step = Math.sin(phase) * gait;
  const breath = Math.sin(time * 2.1);
  const progress = state.slashProgress;
  const weight = state.slashing ? 1 : easePose(0, 1, state.recovery ?? 0);
  const active = weight > 0;
  const draw = active ? easePose(0, 0.22, progress) * weight : 0;
  // The diagonal cut crosses its middle at 0.54, matching the damage event.
  const cut = easePose(0.22, 0.86, progress);
  const strike = active ? Math.sin(Math.PI * cut) * weight : 0;
  const twist = active ? draw * (-0.68 + 1.36 * cut) : 0;
  const whip = strike;
  p.body.position.set(0, 1.08 + Math.abs(step) * 0.035 - strike * 0.055, strike * 0.12);
  p.body.rotation.set(-strike * 0.14, -step * 0.075 + state.aim * weight + twist * 0.55, -step * 0.025);
  p.chest.position.y = 0.18 + breath * 0.007;
  p.chest.rotation.set(breath * 0.012, step * 0.14 + twist * 0.45, -strike * 0.1);
  p.head.rotation.set(-breath * 0.018 + strike * 0.07, -twist * 0.3, step * 0.025);
  for (let i = 0; i < 2; i++) {
    const arm = p.arms[i];
    const leg = p.legs[i];
    const side = arm.side;
    const stride = step * side;
    arm.shoulder.rotation.set(-stride * 0.38, 0, side * (0.19 + breath * 0.012));
    arm.upper.rotation.set(0, 0, 0);
    arm.forearm.rotation.set(-0.15 - Math.max(0, -stride) * 0.25, 0, 0);
    arm.hand.rotation.set(0, 0, 0);
    leg.thigh.rotation.set(stride * 0.55 - (side < 0 ? strike * 0.32 : -strike * 0.17), 0, side * 0.035);
    leg.shin.rotation.set(Math.max(0, -Math.sin(phase * side)) * gait * 0.65 + strike * 0.16, 0, 0);
    leg.foot.rotation.set(-leg.shin.rotation.x * 0.3, 0, 0);
    p.skirts[i].pivot.rotation.set(-0.08 + Math.sin(phase - 0.5) * side * gait * 0.14 - strike * 0.18,
      twist * -0.25, side * (0.035 + Math.abs(step) * 0.06) + Math.sin(time * 1.8 + i) * 0.018);
    const ribbon = p.ribbons[i];
    ribbon.root.rotation.set(0.3 + gait * 0.45 + Math.sin(phase - 0.8 + i) * gait * 0.17 + whip * 0.85,
      -twist * 0.8, side * 0.18 + Math.sin(time * 2.3 + i) * 0.09);
    ribbon.tip.rotation.set(0.18 + Math.sin(time * 3.4 - i) * (0.09 + gait * 0.18) + whip * 0.5, -twist * 0.5, side * 0.1);
    const sash = p.sashTails[i];
    sash.root.rotation.set(-0.12 - gait * 0.28 + Math.sin(phase - 0.7 + i) * gait * 0.19 - whip * 0.6,
      -twist * 0.6, side * 0.19 + Math.sin(time * 2 + i) * 0.06);
    sash.tip.rotation.set(Math.sin(time * 3 - i) * (0.06 + gait * 0.17) - whip * 0.35, 0, -twist * 0.25);
  }
  p.hairTail.rotation.set(0.42 + gait * 0.3 + Math.sin(phase - 0.8) * gait * 0.12 + whip * 0.6, -twist * 0.65, Math.sin(time * 1.7) * 0.06);
  p.hairTip.rotation.set(0.2 + Math.sin(phase - 1.4) * gait * 0.16 + whip * 0.4, -twist * 0.4, Math.sin(time * 2.1) * 0.08);
  p.blade.visible = state.slashing;
  p.handle.visible = !state.slashing;
  p.blade.rotation.set(0.3 + draw * 0.75, 0, -0.15);
  if (active) {
    const right = p.arms[0];
    right.shoulder.rotation.set(
      THREE.MathUtils.lerp(right.shoulder.rotation.x, -0.35 - 0.95 * easePose(0, 0.22, progress) + cut * 0.38, weight),
      draw * (-0.28 + cut * 0.56),
      THREE.MathUtils.lerp(right.shoulder.rotation.z, 0.95 - cut * 1.28, draw));
    right.forearm.rotation.x = THREE.MathUtils.lerp(right.forearm.rotation.x, -0.65 + cut * 0.55, weight);
    right.hand.rotation.z = (-0.22 + cut * 0.4) * weight;
    const left = p.arms[1].shoulder;
    left.rotation.x = THREE.MathUtils.lerp(left.rotation.x, -0.35, draw);
    left.rotation.z += draw * 0.4;
  }
}

export function createEnemy() {
  const root = new THREE.Group();
  silhouette(root, 0.4);
  const body = pivot(root, 0, 0.69);
  const parts = [
    part(body, cube, banditRobe, 0, 0.25, 0, 0.63, 0.68, 0.46),
    part(body, cube, banditTrim, 0, 0.64, 0.015, 0.43, 0.15, 0.47),
    part(body, cube, banditSkin, 0, 0.8, 0, 0.39, 0.38, 0.39),
    part(body, cube, hair, 0, 0.98, -0.04, 0.44, 0.15, 0.43),
    part(body, cube, banditTrim, 0, 0.03, 0, 0.64, 0.12, 0.475),
  ];
  const limbs = [-1, 1].map(side => {
    const arm = pivot(body, side * 0.395, 0.43);
    const leg = pivot(root, side * 0.167, 0.69);
    parts.push(
      part(arm, cube, banditRobe, 0, -0.21, 0, 0.193, 0.55, 0.22),
      part(leg, cube, boot, 0, -0.34, 0.036, 0.25, 0.68, 0.286),
    );
    return { arm, leg, side };
  });
  root.visible = false;
  return {
    root, body, parts, materials: parts.map(mesh => mesh.material), limbs,
    hp: 0, phase: 0, vx: 0, vz: 0, flash: 0,
  };
}

export function setEnemyFlash(enemy, enabled) {
  for (let i = 0; i < enemy.parts.length; i++) {
    enemy.parts[i].material = enabled ? flashMaterial : enemy.materials[i];
  }
}

// Bake the common bandit's silhouette once. Vertex colors retain the robe,
// trim and face in one draw call, and the flash attribute overrides all colors.
export function createEnemyBatch(scene, capacity) {
  const template = createEnemy();
  template.root.updateMatrixWorld(true);
  const positions = [];
  const colors = [];
  const point = new THREE.Vector3();
  for (const part of template.parts) {
    const { index, attributes } = part.geometry;
    const color = part.material.color;
    for (let i = 0; i < index.count; i++) {
      const vertex = index.getX(i);
      point.fromBufferAttribute(attributes.position, vertex).applyMatrix4(part.matrixWorld);
      positions.push(point.x, point.y, point.z);
      // Bake inexpensive face shading into the regular crowd.
      const light = 1.18 + attributes.normal.getY(vertex) * 0.32
        - attributes.normal.getX(vertex) * 0.12 + attributes.normal.getZ(vertex) * 0.1;
      colors.push(color.r * light, color.g * light, color.b * light);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const flash = new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('hitFlash', flash);
  const material = new THREE.MeshBasicMaterial({ vertexColors: true });
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute float hitFlash;\n' + shader.vertexShader.replace(
      '#include <color_vertex>', '#include <color_vertex>\nvColor.rgb = mix(vColor.rgb, vec3(1.0), hitFlash);');
  };
  const mesh = new THREE.InstancedMesh(geometry, material, capacity);
  mesh.count = 0;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  scene.add(mesh);

  const transform = new THREE.Matrix4();
  return function drawEnemies(enemies, cameraX, cameraZ, halfWidth, halfDepth) {
    let count = 0;
    for (const enemy of enemies) {
      if (enemy.hp <= 0 || enemy.special) continue;
      const { position, rotation, scale } = enemy.root;
      if (Math.abs(position.x - cameraX) > halfWidth || Math.abs(position.z - cameraZ) > halfDepth) continue;
      const cos = Math.cos(rotation.y) * scale.x;
      const sin = Math.sin(rotation.y) * scale.x;
      const bob = Math.abs(Math.sin(enemy.phase)) * 0.07;
      transform.set(cos, 0, sin, position.x, 0, scale.x, 0, bob, -sin, 0, cos, position.z, 0, 0, 0, 1);
      mesh.setMatrixAt(count, transform);
      flash.setX(count++, Number(enemy.flash > 0));
    }
    mesh.count = count;
    if (count) {
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.addUpdateRange(0, count * 16);
      mesh.instanceMatrix.needsUpdate = true;
      flash.clearUpdateRanges();
      flash.addUpdateRange(0, count);
      flash.needsUpdate = true;
    }
  };
}
