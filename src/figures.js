import * as THREE from 'three';

const cube = new THREE.BoxGeometry();
const cylinder = new THREE.CylinderGeometry(1, 1, 1, 8);
const robeShape = new THREE.CylinderGeometry(0.72, 1, 1, 5);
const sphere = new THREE.IcosahedronGeometry(1, 0);
const shadowShape = new THREE.CircleGeometry(1, 16);
const shadowInk = new THREE.MeshBasicMaterial({
  color: 0x050b10, transparent: true, opacity: 0.33, depthWrite: false,
});
const cloth = color => new THREE.MeshStandardMaterial({ color, roughness: 0.91 });
const boot = cloth(0x19232a);
const hair = cloth(0x19232b);
const skin = cloth(0xc78d67);
const wrap = cloth(0xe0cfa8);
const jade = cloth(0x3d8178);
const robe = cloth(0x244d50);
const belt = cloth(0x402f2c);
const brass = cloth(0xca9650);
const steel = new THREE.MeshStandardMaterial({
  color: 0xb5e6df, roughness: 0.29, emissive: 0x1e5756, emissiveIntensity: 0.43,
});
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

export function createPlayer() {
  const root = new THREE.Group();
  silhouette(root, 0.52);
  const body = pivot(root, 0, 0.82);
  part(body, robeShape, robe, 0, 0.26, 0, 0.48, 0.78, 0.32);
  part(body, cube, belt, 0, 0.16, 0, 0.78, 0.12, 0.53);
  part(body, cube, wrap, 0.035, 0.47, 0.254, 0.105, 0.39, 0.055).rotation.z = -0.56;
  part(body, cube, brass, 0, 0.16, 0.286, 0.16, 0.11, 0.045);
  part(body, sphere, skin, 0, 0.88, 0.035, 0.28, 0.34, 0.275);
  part(body, sphere, hair, 0, 1.02, -0.052, 0.292, 0.235, 0.266);
  part(body, cylinder, jade, 0, 1.21, -0.11, 0.13, 0.084, 0.13);
  part(body, sphere, hair, 0, 1.29, -0.12, 0.128, 0.133, 0.128);
  for (const side of [-1, 1]) {
    part(body, cube, hair, side * 0.093, 0.9, 0.257, 0.047, 0.028, 0.026);
  }

  const rightArm = pivot(body, -0.42, 0.49);
  const leftArm = pivot(body, 0.42, 0.49);
  for (const arm of [rightArm, leftArm]) {
    part(arm, cube, jade, 0, -0.2, 0, 0.245, 0.48, 0.25);
    part(arm, cube, wrap, 0, -0.422, 0, 0.205, 0.13, 0.21);
    part(arm, cube, skin, 0, -0.53, 0, 0.176, 0.16, 0.18);
  }

  const legs = [-0.2, 0.2].map(x => {
    const leg = pivot(root, x, 0.82);
    part(leg, cube, robe, 0, -0.32, 0, 0.247, 0.65, 0.272);
    part(leg, cube, boot, 0, -0.67, 0.065, 0.25, 0.3, 0.36);
    return leg;
  });

  const sheath = pivot(body, 0.39, 0.135, 0.03);
  sheath.rotation.set(-0.24, -0.22, 0);
  part(sheath, cube, belt, 0, 0, -0.53, 0.145, 0.21, 1.06);
  part(sheath, cube, brass, 0, 0, -0.035, 0.16, 0.22, 0.1);
  const handle = part(sheath, cube, wrap, 0, 0, 0.115, 0.105, 0.106, 0.24);

  const blade = pivot(rightArm, 0, -0.54);
  part(blade, cube, wrap, 0, 0, 0, 0.109, 0.112, 0.29);
  part(blade, cube, brass, 0, 0, 0.19, 0.29, 0.09, 0.105);
  part(blade, cube, steel, 0, 0, 0.65, 0.21, 0.063, 0.88);
  part(blade, cube, steel, -0.04, 0, 1.071, 0.15, 0.061, 0.24).rotation.y = -0.35;
  blade.visible = false;
  return { root, body, rightArm, leftArm, legs, handle, blade };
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
