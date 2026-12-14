import * as THREE from 'three';

const TURN = 2 * Math.PI;
const empty = () => {};

export function createPassiveFx(scene, enabled) {
  if (!enabled) return {
    step: empty, trigger: empty, createFieldRune: () => null,
    getFx: () => ({ regen: 0, shield: 0, tiaoxi: 0, liuhen: 0, lifesteal: 0, shatter: 0, ironskin: 0, dodge: 0 }),
  };

  const material = (color, opacity, options) => new THREE.MeshBasicMaterial({
    color, opacity, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide, ...options,
  });
  const groundRing = new THREE.RingGeometry(0.91, 1, 24).rotateX(-Math.PI / 2);
  const gems = new THREE.OctahedronGeometry(1);
  const rune = new THREE.RingGeometry(0.74, 1, 4).rotateX(-Math.PI / 2);
  const ring = (color, opacity) => new THREE.Mesh(groundRing, material(color, opacity));
  function group() {
    const result = new THREE.Group();
    result.visible = false;
    scene.add(result);
    return result;
  }

  const regen = group();
  const healingRing = ring(0x5affb2, 0.76);
  healingRing.scale.setScalar(1.29);
  regen.add(healingRing);
  const sparkMaterial = material(0x9cffb7, 0.8);
  const sparkles = Array.from({ length: 5 }, () => new THREE.Mesh(gems, sparkMaterial));
  regen.add(...sparkles);

  const shield = group();
  const dome = new THREE.SphereGeometry(1, 12, 6, 0, TURN, 0, Math.PI / 2);
  const shell = new THREE.Mesh(dome, material(0xffc456, 0.09));
  const net = new THREE.Mesh(dome, material(0xffcd75, 0.33, { wireframe: true }));
  shield.scale.set(1.32, 1.95, 1.32);
  shield.add(shell, net, ring(0xffce74, 0.58));

  const charge = group();
  const chargeRings = Array.from({ length: 2 }, () => {
    const band = ring(0x83caff, 0.48);
    for (let i = 0; i < 4; i++) {
      const glyph = new THREE.Mesh(rune, band.material);
      glyph.position.set(Math.cos(i * TURN / 4), 0, Math.sin(i * TURN / 4));
      glyph.scale.setScalar(0.13);
      band.add(glyph);
    }
    return band;
  });
  charge.add(...chargeRings);

  const bloom = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 9, 1, true), material(0xffa9c6, 0.6));
  const shatter = new THREE.Mesh(dome, material(0xffe6a2, 0.8, { wireframe: true }));
  const iron = ring(0xdc8a46, 0.84);
  const prism = new THREE.Mesh(gems, material(0xb2b1ff, 0.74, { wireframe: true }));
  const silhouetteGeo = new THREE.ShapeGeometry(new THREE.Shape()
    .moveTo(-0.26, 0).lineTo(-0.17, 0.85).lineTo(-0.32, 1.15).lineTo(-0.16, 1.44)
    .lineTo(-0.09, 1.49).lineTo(-0.12, 1.68).lineTo(0, 1.79).lineTo(0.12, 1.68)
    .lineTo(0.09, 1.49).lineTo(0.16, 1.44).lineTo(0.32, 1.15).lineTo(0.17, 0.85)
    .lineTo(0.26, 0).lineTo(0.04, 0.12).lineTo(-0.04, 0.12).closePath());
  const ghosts = [new THREE.Mesh(silhouetteGeo, material(0x8e86fc, 0.36)),
    new THREE.Mesh(silhouetteGeo, material(0x8e86fc, 0.23))];

  const bursts = {
    lifesteal: { mesh: bloom, duration: 0.55, opacity: 0.6, height: 0.75 },
    shatter: { mesh: shatter, duration: 0.26, opacity: 0.8, height: 0.03 },
    ironskin: { mesh: iron, duration: 0.32, opacity: 0.84, height: 0.15 },
    dodge: { mesh: prism, duration: 0.36, opacity: 0.74, height: 0.82 },
  };
  const flashes = Object.values(bursts);
  for (const burst of flashes) {
    burst.life = 0;
    burst.mesh.visible = false;
    scene.add(burst.mesh);
  }
  for (const ghost of ghosts) {
    ghost.visible = false;
    scene.add(ghost);
  }

  const fieldRunes = [];
  const fieldMaterial = material(0xdec0ff, 0.47);
  function createFieldRune(field) {
    const floating = new THREE.Group();
    floating.visible = false;
    for (let i = 0; i < 4; i++) {
      const angle = i * TURN / 4;
      const mark = new THREE.Mesh(rune, fieldMaterial);
      mark.position.set(Math.sin(angle) * 0.75, 0, Math.cos(angle) * 0.75);
      mark.scale.set(0.12, 1, 0.12);
      floating.add(mark);
    }
    field.add(floating);
    fieldRunes.push(floating);
    return floating;
  }

  return {
    createFieldRune,
    trigger(id, at, velocity) {
      const burst = bursts[id];
      burst.mesh.position.set(at.x, burst.height, at.z);
      burst.life = burst.duration;
      burst.mesh.visible = true;
      if (id === 'dodge') {
        for (let i = 0; i < ghosts.length; i++) {
          ghosts[i].position.set(at.x - velocity.x * (i + 1) * 0.09, 0.03, at.z - velocity.z * (i + 1) * 0.09);
          ghosts[i].visible = true;
        }
      }
    },
    step(dt, time, at, regenOn, shieldOn, chargeOn) {
      regen.visible = regenOn;
      if (regenOn) {
        regen.position.set(at.x, 0.045, at.z);
        healingRing.material.opacity = 0.65 + Math.sin(time * 6) * 0.19;
        for (let i = 0; i < sparkles.length; i++) {
          const phase = (time * 0.89 + i / sparkles.length) % 1;
          const angle = time * 1.3 + i * TURN / sparkles.length;
          sparkles[i].position.set(Math.cos(angle) * 1.03, phase * 1.6, Math.sin(angle) * 1.03);
          sparkles[i].scale.setScalar(Math.sin(phase * Math.PI) * 0.07);
        }
      }
      shield.visible = shieldOn;
      if (shieldOn) {
        shield.position.set(at.x, 0.04, at.z);
        shield.rotation.y = time * 0.6;
      }
      charge.visible = chargeOn;
      if (chargeOn) {
        charge.position.set(at.x, 0.1, at.z);
        for (let i = 0; i < chargeRings.length; i++) {
          const phase = (time * 1.45 + i * 0.5) % 1;
          chargeRings[i].position.y = phase * 1.35;
          chargeRings[i].rotation.y = time * 3 + i;
          chargeRings[i].scale.setScalar(1.02 - phase * 0.44);
          chargeRings[i].material.opacity = Math.sin(Math.PI * phase) * 0.65;
        }
      }
      for (const burst of flashes) {
        if (!burst.mesh.visible) continue;
        burst.life = Math.max(0, burst.life - dt);
        const ratio = burst.life / burst.duration;
        burst.mesh.visible = ratio > 0;
        burst.mesh.material.opacity = ratio * burst.opacity;
        burst.mesh.scale.setScalar(0.75 + (1 - ratio) * 1.35);
        if (burst.mesh === bloom) {
          bloom.position.y = 0.4 + (1 - ratio) * 1.3;
          bloom.scale.y *= 1.3;
        }
        if (burst.mesh === prism) prism.rotation.y = time * 14;
      }
      for (let i = 0; i < ghosts.length; i++) {
        const ratio = bursts.dodge.life / bursts.dodge.duration;
        ghosts[i].visible = ratio > 0;
        ghosts[i].material.opacity = ratio * (0.44 - i * 0.13);
      }
    },
    getFx() {
      let liuhen = 0;
      for (const rune of fieldRunes) liuhen += Number(rune.visible && rune.parent.visible);
      return { regen: Number(regen.visible), shield: Number(shield.visible), tiaoxi: Number(charge.visible), liuhen,
        lifesteal: Number(bloom.visible), shatter: Number(shatter.visible), ironskin: Number(iron.visible),
        dodge: Number(prism.visible) + Number(ghosts[0].visible) + Number(ghosts[1].visible) };
    },
  };
}
