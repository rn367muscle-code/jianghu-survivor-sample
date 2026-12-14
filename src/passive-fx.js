import * as THREE from 'three';

const TURN = 2 * Math.PI;
const empty = () => {};

export function createPassiveFx(scene, enabled) {
  if (!enabled) return {
    step: empty, trigger: empty, createFieldRune: () => null,
    getFx: () => ({ regen: 0, shield: 0, tiaoxi: 0, liuhen: 0, lifesteal: 0, shatter: 0, ironskin: 0, dodge: 0, bell: 0, bellRing: 0, bellFragments: 0, bellRipple: 0 }),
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
  const profile = [
    [1.12, 0.08], [1.13, 0.13], [1.07, 0.19], [0.98, 0.25],
    [0.89, 0.48], [0.92, 0.52], [0.89, 0.58], [0.79, 1.16],
    [0.81, 1.21], [0.78, 1.27], [0.75, 1.53], [0.66, 1.71],
    [0.45, 1.85], [0, 1.91],
  ].map(([radius, y]) => new THREE.Vector2(radius, y));
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ink = canvas.getContext('2d');
  ink.strokeStyle = '#fff';
  ink.lineWidth = 1.5;
  ink.beginPath();
  for (const y of [9, 41]) {
    ink.moveTo(5, y + 9);
    ink.bezierCurveTo(16, y + 9, 10, y, 24, y);
    ink.bezierCurveTo(32, y, 33, y + 7, 28, y + 9);
    ink.bezierCurveTo(37, y + 13, 38, y + 2, 47, y + 4);
    ink.quadraticCurveTo(55, y + 4, 58, y + 10);
    ink.moveTo(8, y + 16);
    ink.lineTo(55, y + 16);
  }
  ink.stroke();
  const emboss = new THREE.CanvasTexture(canvas);
  emboss.wrapS = emboss.wrapT = THREE.RepeatWrapping;
  const bronze = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: {
      emboss: { value: emboss }, time: { value: 0 }, energy: { value: 0 }, appear: { value: 0 },
    },
    vertexShader: `
      varying vec3 vNormalView;
      varying vec3 vToEye;
      varying vec2 vBellUv;
      void main() {
        vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalMatrix * normal;
        vToEye = -viewPosition.xyz;
        vBellUv = uv;
        gl_Position = projectionMatrix * viewPosition;
      }
    `,
    fragmentShader: `
      uniform sampler2D emboss;
      uniform float time;
      uniform float energy;
      uniform float appear;
      varying vec3 vNormalView;
      varying vec3 vToEye;
      varying vec2 vBellUv;
      void main() {
        float fresnel = pow(1.0 - abs(dot(normalize(vNormalView), normalize(vToEye))), 2.3);
        float etched = texture2D(emboss, vBellUv * vec2(8.0, 2.0)).a;
        float shimmer = 0.5 + 0.5 * sin(time * 2.3 - vBellUv.y * 7.0);
        vec3 gold = mix(vec3(1.0, 0.56, 0.06), vec3(1.0, 0.86, 0.32), fresnel) * (1.0 + 0.6 * fresnel * fresnel);
        float alpha = 0.60 + 0.30 * fresnel + 0.06 * etched + 0.05 * shimmer + 0.20 * energy;
        gl_FragColor = vec4(gold, alpha * appear);
        #include <colorspace_fragment>
      }
    `,
  });
  const shell = new THREE.Mesh(new THREE.LatheGeometry(profile, 16), bronze);
  const handleMaterial = material(0xffe08a, 0.78);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.025, 5, 12), handleMaterial);
  handle.position.y = 1.99;
  handle.rotation.y = 0.45;
  shield.add(shell, handle);

  const ripple = ring(0xffe08a, 0.9);
  ripple.visible = false;
  scene.add(ripple);
  const shards = group();
  const shardMaterial = material(0xffca64, 0.86);
  const shardShape = new THREE.TetrahedronGeometry(1);
  const fragments = Array.from({ length: 12 }, (_, i) => {
    const angle = i * TURN / 12;
    const mesh = new THREE.Mesh(shardShape, shardMaterial);
    mesh.scale.set(0.075 + i % 3 * 0.025, 0.13 + i % 4 * 0.022, 0.035);
    shards.add(mesh);
    return { mesh, x: Math.cos(angle), z: Math.sin(angle), height: 0.19 + i % 5 * 0.32,
      speed: 1.15 + i % 4 * 0.26, lift: 1.2 + i % 3 * 0.58 };
  });
  const crackPoints = [];
  for (let i = 0; i < 4; i++) {
    const angle = i * TURN / 4 + 0.19;
    const path = [[0.56, 1.8, 0], [0.75, 1.54, 0.15], [0.79, 1.26, -0.04],
      [0.84, 0.95, 0.14], [0.87, 0.65, -0.15], [1.01, 0.26, 0.02]];
    for (let j = 1; j < path.length; j++) {
      for (let k = j - 1; k <= j; k++) {
        const [radius, y, offset] = path[k];
        crackPoints.push(Math.cos(angle + offset) * radius, y, Math.sin(angle + offset) * radius);
      }
    }
  }
  const crackShape = new THREE.BufferGeometry();
  crackShape.setAttribute('position', new THREE.Float32BufferAttribute(crackPoints, 3));
  const crack = new THREE.LineSegments(crackShape, new THREE.LineBasicMaterial({
    color: 0xffeac1, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  crack.visible = false;
  shards.add(crack);
  const RING_TIME = 0.35;
  const BREAK_TIME = 0.6;
  const APPEAR_TIME = 0.4;
  let ringLife = 0;
  let breakLife = 0;
  let appearLife = 0;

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
  const fieldMaterial = material(0xdec0ff, 0.26);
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
      if (id === 'bellHit') {
        ringLife = RING_TIME;
        ripple.position.set(at.x, 0.055, at.z);
        ripple.scale.setScalar(1.06);
        ripple.material.opacity = 0.8;
        ripple.visible = true;
        return;
      }
      if (id === 'shatter') {
        shield.visible = false;
        ringLife = 0;
        ripple.visible = false;
        breakLife = BREAK_TIME;
        shards.position.set(at.x, 0.04, at.z);
        shards.visible = crack.visible = true;
        crack.material.opacity = 1;
        shardMaterial.opacity = 0.86;
        for (const { mesh, x, z, height } of fragments) {
          mesh.position.set(x * 0.81, height, z * 0.81);
          mesh.rotation.set(0, 0, 0);
          mesh.visible = true;
        }
        return;
      }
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
      if (shieldOn && !shield.visible) appearLife = APPEAR_TIME;
      shield.visible = shieldOn;
      ringLife = Math.max(0, ringLife - dt);
      ripple.visible = ringLife > 0;
      if (ripple.visible) {
        const decay = ringLife / RING_TIME;
        ripple.material.opacity = 0.8 * decay;
        ripple.scale.setScalar(1.06 + (1 - decay) * 1.06);
      }
      if (shieldOn) {
        appearLife = Math.max(0, appearLife - dt);
        const descending = appearLife / APPEAR_TIME;
        const decay = ringLife / RING_TIME;
        const wave = Math.sin((1 - decay) * TURN * 2) * decay;
        shield.position.set(at.x, 0.04 + 0.84 * descending ** 2, at.z);
        shield.scale.setScalar(1 - 0.17 * descending);
        shield.rotation.set(wave * 0.026, 0, wave * 0.065);
        bronze.uniforms.time.value = time;
        bronze.uniforms.energy.value = decay;
        bronze.uniforms.appear.value = 1 - descending ** 2;
        handleMaterial.opacity = (0.78 + decay * 0.2) * bronze.uniforms.appear.value;
      }
      if (shards.visible) {
        breakLife = Math.max(0, breakLife - dt);
        shards.visible = breakLife > 0;
        const age = BREAK_TIME - breakLife;
        crack.visible = age < 0.12;
        crack.material.opacity = Math.max(0, 1 - age / 0.12);
        shardMaterial.opacity = 0.86 * breakLife / BREAK_TIME;
        for (const { mesh, x, z, height, speed, lift } of fragments) {
          const y = height + lift * age - 4.3 * age ** 2;
          mesh.visible = breakLife > 0 && y > 0;
          mesh.position.set(x * (0.81 + speed * age), y, z * (0.81 + speed * age));
          mesh.rotation.set(z * age * 8, speed * age * 4, x * age * 9);
        }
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
      let bellFragments = 0;
      for (const fragment of fragments) bellFragments += Number(shards.visible && fragment.mesh.visible);
      return { bell: Number(shield.visible), bellRing: Number(ringLife > 0), bellFragments,
        bellRipple: Number(ripple.visible), regen: Number(regen.visible), shield: Number(shield.visible), tiaoxi: Number(charge.visible), liuhen,
        lifesteal: Number(bloom.visible), shatter: Number(shards.visible), ironskin: Number(iron.visible),
        dodge: Number(prism.visible) + Number(ghosts[0].visible) + Number(ghosts[1].visible) };
    },
  };
}
