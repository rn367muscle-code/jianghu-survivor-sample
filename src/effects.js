import * as THREE from 'three';

const ARC_STEPS = 48;
const TRAIL_TIME = 0.32;

function createArcGeometry(halfArc, radius) {
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let i = 0; i <= ARC_STEPS; i++) {
    const fraction = i / ARC_STEPS;
    const angle = (fraction * 2 - 1) * halfArc;
    const taper = Math.sin(Math.PI * fraction);
    for (const edge of [0, 1]) {
      const distance = radius - (1 - edge) * 1.35 * taper ** 0.8;
      positions.push(Math.sin(angle) * distance, (fraction - 0.5) * 0.56, Math.cos(angle) * distance);
      uvs.push(fraction, edge);
    }
    if (i < ARC_STEPS) {
      const j = i * 2;
      indices.push(j, j + 1, j + 2, j + 1, j + 3, j + 2);
    }
  }
  const arcGeometry = new THREE.BufferGeometry();
  arcGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  arcGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  arcGeometry.setIndex(indices);
  return arcGeometry;
}

export function createEffects(scene, numberLayer, halfArc, radius) {
  const arcMaterial = new THREE.ShaderMaterial({
    uniforms: { sweep: { value: 0 }, fade: { value: 1 } },
    vertexShader: `
      varying vec2 bladeUv;
      void main() {
        bladeUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float sweep;
      uniform float fade;
      varying vec2 bladeUv;
      void main() {
        float head = 1.0 - smoothstep(sweep - 0.13, sweep, bladeUv.x);
        float tail = smoothstep(sweep - 0.79, sweep - 0.37, bladeUv.x);
        float edge = pow(bladeUv.y, 6.0);
        float tip = smoothstep(0.0, 0.13, bladeUv.x) * (1.0 - smoothstep(0.88, 1.0, bladeUv.x));
        vec3 color = mix(vec3(0.19, 0.82, 0.78), vec3(0.92, 1.0, 0.86), edge);
        gl_FragColor = vec4(color, fade * head * tail * tip * pow(bladeUv.y, 1.55));
      }`,
    side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const arc = new THREE.Mesh(createArcGeometry(halfArc, radius), arcMaterial);
  arc.visible = false;
  scene.add(arc);
  let arcAge = TRAIL_TIME;

  const count = 384;
  const particlePositions = new Float32Array(count * 3);
  const particleLife = new Float32Array(count);
  const particleTint = new Float32Array(count);
  const particles = Array.from({ length: count }, () => ({ life: 0, duration: 0, vx: 0, vy: 0, vz: 0 }));
  const particleGeometry = new THREE.BufferGeometry();
  const positionAttribute = new THREE.BufferAttribute(particlePositions, 3).setUsage(THREE.DynamicDrawUsage);
  const lifeAttribute = new THREE.BufferAttribute(particleLife, 1).setUsage(THREE.DynamicDrawUsage);
  const tintAttribute = new THREE.BufferAttribute(particleTint, 1).setUsage(THREE.DynamicDrawUsage);
  particleGeometry.setAttribute('position', positionAttribute);
  particleGeometry.setAttribute('life', lifeAttribute);
  particleGeometry.setAttribute('tint', tintAttribute);
  const particleMaterial = new THREE.ShaderMaterial({
    uniforms: { pixelRatio: { value: 1 } },
    vertexShader: `
      attribute float life;
      attribute float tint;
      uniform float pixelRatio;
      varying float opacity;
      varying float heat;
      void main() {
        opacity = life;
        heat = tint;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = pixelRatio * (2.0 + 5.0 * life);
      }`,
    fragmentShader: `
      varying float opacity;
      varying float heat;
      void main() {
        float core = 1.0 - smoothstep(0.15, 0.49, length(gl_PointCoord - 0.5));
        vec3 color = mix(vec3(0.96, 0.84, 0.50), vec3(1.0, 0.37, 0.20), heat);
        gl_FragColor = vec4(color, core * opacity);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(particleGeometry, particleMaterial);
  points.visible = false;
  points.frustumCulled = false;
  scene.add(points);
  let particleCursor = 0;

  const numbers = Array.from({ length: 48 }, () => {
    const element = document.createElement('span');
    element.className = 'damage';
    element.hidden = true;
    numberLayer.append(element);
    return { element, x: 0, z: 0, life: 0 };
  });
  let numberCursor = 0;
  const projection = new THREE.Vector3();
  const numberDuration = 0.64;

  return {
    setSlashShape(halfArc, radius) {
      const geometry = createArcGeometry(halfArc, radius);
      arc.geometry.dispose();
      arc.geometry = geometry;
    },
    startSlash(x, z, angle) {
      arc.position.set(x, 0.96, z);
      arc.rotation.y = angle;
      arcAge = 0;
      arcMaterial.uniforms.sweep.value = 0;
      arcMaterial.uniforms.fade.value = 1;
      arc.visible = true;
    },
    hit(x, z, damage, killed, dx, dz) {
      const number = numbers[numberCursor];
      numberCursor = (numberCursor + 1) % numbers.length;
      number.element.textContent = damage;
      number.element.classList.toggle('kill', killed);
      number.x = x;
      number.z = z;
      number.life = numberDuration;

      const emitted = killed ? 23 : 9;
      for (let i = 0; i < emitted; i++) {
        const index = particleCursor;
        particleCursor = (particleCursor + 1) % count;
        const particle = particles[index];
        const angle = Math.random() * Math.PI * 2;
        const speed = 0.9 + Math.random() * (killed ? 4 : 2.2);
        particle.life = particle.duration = 0.23 + Math.random() * 0.29;
        particle.vx = Math.cos(angle) * speed + dx * 1.3;
        particle.vy = 1.4 + Math.random() * 2.5;
        particle.vz = Math.sin(angle) * speed + dz * 1.3;
        particlePositions[index * 3] = x;
        particlePositions[index * 3 + 1] = 1 + Math.random() * 0.36;
        particlePositions[index * 3 + 2] = z;
        particleTint[index] = killed ? Math.random() : 0;
      }
      tintAttribute.needsUpdate = true;
    },
    resize(pixelRatio) {
      particleMaterial.uniforms.pixelRatio.value = pixelRatio;
    },
    step(dt, sweep) {
      if (arc.visible) {
        arcAge += dt;
        arc.visible = arcAge < TRAIL_TIME;
        arcMaterial.uniforms.sweep.value = Math.min(1.11, sweep * 1.12);
        arcMaterial.uniforms.fade.value = Math.max(0, 1 - Math.max(0, arcAge - 0.09) / (TRAIL_TIME - 0.09));
      }
      let hasParticles = false;
      for (let i = 0; i < count; i++) {
        const particle = particles[i];
        if (particle.life <= 0) continue;
        hasParticles = true;
        particle.life -= dt;
        particleLife[i] = Math.max(0, particle.life / particle.duration);
        particle.vy -= 7 * dt;
        particlePositions[i * 3] += particle.vx * dt;
        particlePositions[i * 3 + 1] += particle.vy * dt;
        particlePositions[i * 3 + 2] += particle.vz * dt;
      }
      points.visible = hasParticles;
      if (hasParticles) {
        positionAttribute.needsUpdate = true;
        lifeAttribute.needsUpdate = true;
      }
      for (const number of numbers) {
        if (number.life > 0) number.life = Math.max(0, number.life - dt);
      }
    },
    drawNumbers(camera, width, height) {
      for (const number of numbers) {
        if (number.life <= 0) {
          if (!number.element.hidden) number.element.hidden = true;
          continue;
        }
        const progress = 1 - number.life / numberDuration;
        projection.set(number.x, 1.82 + progress * 0.92, number.z).project(camera);
        const x = (projection.x + 1) * width / 2;
        const y = (1 - projection.y) * height / 2;
        number.element.hidden = false;
        number.element.style.transform = `translate3d(${x}px,${y}px,0) translate(-50%,-50%)`;
        number.element.style.opacity = Math.min(1, number.life * 3.5);
      }
    },
  };
}
