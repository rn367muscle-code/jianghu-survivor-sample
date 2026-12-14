import * as THREE from 'three';

const TURN = Math.PI * 2;
const SIZE = 256;
const STAMP = 0.18;
const FADE = 0.3;
const FLASH_TINT = new THREE.Color(0xffe6f5);

function texture(draw, size = SIZE) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ink = canvas.getContext('2d');
  ink.translate(size / 2, size / 2);
  ink.strokeStyle = ink.fillStyle = '#fff';
  ink.lineCap = ink.lineJoin = 'round';
  draw(ink);
  return new THREE.CanvasTexture(canvas);
}

function circle(ink, radius, width, alpha = 1) {
  ink.globalAlpha = alpha;
  ink.lineWidth = width;
  ink.beginPath();
  ink.arc(0, 0, radius, 0, TURN);
  ink.stroke();
}

function strokes(ink, points, width) {
  ink.lineWidth = width;
  ink.beginPath();
  ink.moveTo(...points[0]);
  for (let i = 1; i < points.length; i++) ink.lineTo(...points[i]);
  ink.stroke();
}

export function createTalismanFx(scene, capacity, simple, coreRadius, createFieldRune) {
  const outerMap = texture(ink => {
    circle(ink, 123, 2.5, 0.86);
    circle(ink, 97, 1.7, 0.7);
    circle(ink, 85, 2.2, 0.42);
    for (let i = 0; i < 8; i++) {
      ink.save();
      ink.rotate(i * TURN / 8);
      ink.globalAlpha = 0.95;
      ink.lineWidth = 3;
      ink.beginPath();
      for (let line = 0; line < 3; line++) {
        const y = -103 - line * 7;
        ink.moveTo(-12, y);
        if (i & (1 << line)) {
          ink.lineTo(-3, y);
          ink.moveTo(3, y);
        }
        ink.lineTo(12, y);
      }
      ink.stroke();
      ink.rotate(TURN / 16);
      strokes(ink, [[0, -115], [4, -110], [0, -105], [-4, -110], [0, -115]], 1.4);
      ink.restore();
    }
  });
  const innerMap = texture(ink => {
    circle(ink, 76, 3, 0.74);
    circle(ink, 69, 1, 0.52);
    ink.globalAlpha = 0.9;
    const fonts = '"Noto Serif CJK TC", "PingFang TC", "Microsoft JhengHei", serif';
    ink.font = '73px ' + fonts;
    ink.textAlign = 'center';
    ink.textBaseline = 'middle';
    // Compare actual pixels because a missing-glyph box can have the same advance.
    const sample = document.createElement('canvas');
    sample.width = sample.height = 96;
    const probe = sample.getContext('2d', { willReadFrequently: true });
    probe.font = ink.font;
    probe.fillText('鎮', 8, 76);
    const glyph = probe.getImageData(0, 0, 96, 96).data;
    probe.clearRect(0, 0, 96, 96);
    probe.fillText('\u{10FFFF}', 8, 76);
    const missing = probe.getImageData(0, 0, 96, 96).data;
    if (glyph.some((value, i) => value !== missing[i])) ink.fillText('鎮', 0, 3);
    else {
      strokes(ink, [[-29, 21], [-23, -18], [-16, -28], [0, -26], [-9, -12], [-23, -12], [26, -12]], 4);
      strokes(ink, [[-33, 0], [27, 0], [18, 16], [4, 13], [5, -33]], 4);
      strokes(ink, [[-14, 8], [-11, 21], [-24, 31], [27, 25], [34, 14]], 4);
    }
    for (const x of [-51, 51]) strokes(ink, [[x, -11], [x + 4, -3], [x, 10]], 2);
  });
  const coreMap = texture(ink => {
    circle(ink, 119, 3.4, 0.88);
    ink.globalAlpha = 0.8;
    for (let i = 0; i < 4; i++) {
      strokes(ink, [[-26, -79], [-10, -97], [-3, -90], [10, -108], [29, -79]], 4);
      ink.rotate(TURN / 4);
    }
  });
  const composite = simple && [false, true].map(core => texture(ink => {
    ink.drawImage(outerMap.image, -128, -128);
    ink.globalAlpha = 0.72;
    ink.drawImage(innerMap.image, -128, -128);
    if (core) {
      const extent = 128 * coreRadius;
      ink.drawImage(coreMap.image, -extent, -extent, 2 * extent, 2 * extent);
    }
  }));
  const glowMap = !simple && texture(ink => {
    const gradient = ink.createRadialGradient(0, 0, 0, 0, 0, 128);
    gradient.addColorStop(0, 'rgba(255,255,255,0.55)');
    gradient.addColorStop(0.64, 'rgba(255,255,255,0.21)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ink.fillStyle = gradient;
    ink.fillRect(-128, -128, 256, 256);
  });
  const paperMap = !simple && texture(ink => {
    ink.globalAlpha = 0.35;
    ink.fillRect(-7, -14, 14, 28);
    ink.globalAlpha = 1;
    strokes(ink, [[-4, -8], [4, -8], [0, -4], [0, 8], [-4, 5], [4, 3]], 2);
  }, 32);

  const ground = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const paper = simple ? null : new THREE.PlaneGeometry(0.24, 0.24);
  const material = (map, options) => new THREE.MeshBasicMaterial({
    map, transparent: true, depthWrite: false, ...options,
  });
  const paperMaterial = !simple && material(paperMap, { color: 0xd6ccff, opacity: 0.52, side: THREE.DoubleSide });
  const markMaterial = !simple && material(glowMap, { color: 0x7b8cff, opacity: 0.45 });
  const marks = Array.from({ length: simple ? 0 : 12 }, () => {
    const mesh = new THREE.Mesh(ground, markMaterial);
    mesh.visible = false;
    mesh.renderOrder = 4;
    scene.add(mesh);
    return mesh;
  });
  let markCount = 0;

  const seals = Array.from({ length: capacity }, () => {
    const root = new THREE.Group();
    root.visible = false;
    scene.add(root);
    function layer(map, y, order) {
      const mesh = new THREE.Mesh(ground, material(map));
      mesh.position.y = y;
      mesh.renderOrder = order;
      root.add(mesh);
      return mesh;
    }
    const glow = simple ? null : layer(glowMap, 0, 1);
    const outer = layer(simple ? composite[0] : outerMap, 0.003, 2);
    const inner = simple ? null : layer(innerMap, 0.006, 3);
    const core = simple ? null : layer(coreMap, 0.009, 3);
    core?.scale.setScalar(coreRadius);
    const motes = Array.from({ length: simple ? 0 : 4 }, () => {
      const mesh = new THREE.Mesh(paper, paperMaterial);
      root.add(mesh);
      return mesh;
    });
    return { root, outer, inner, core, glow, motes, rune: createFieldRune(root), state: 'waiting', stamp: false };
  });

  return {
    seals,
    place(seal, x, z, radius, route) {
      seal.root.position.set(x, 0.032, z);
      seal.root.visible = true;
      seal.radius = radius;
      seal.route = route;
      const color = route === 'A' ? 0xffcd7f : route === 'B' ? 0xdf90ec : 0x9ba8ff;
      seal.color = color;
      if (simple) seal.outer.material.map = composite[Number(route === 'A')];
      else {
        seal.inner.material.color.setHex(color);
        seal.core.material.color.setHex(0xffdf91);
        seal.glow.material.color.setHex(route === 'B' ? 0xd93486 : color);
      }
      this.step(seal, 0, false, 0, 0, false);
    },
    step(seal, age, active, expired, flash, lingering) {
      seal.root.visible = expired < FADE;
      if (!seal.root.visible) return;
      seal.state = expired > 0 ? 'fading' : active ? 'active' : 'waiting';
      const stamp = Math.max(0, 1 - age / STAMP);
      const fade = 1 - expired / FADE;
      seal.stamp = stamp > 0;
      const scale = seal.radius * (1 + 0.25 * stamp ** 2);
      seal.root.scale.set(scale, 1, scale);
      seal.outer.rotation.y = age * 0.16;
      seal.outer.material.color.setHex(seal.color).lerp(FLASH_TINT, flash * 0.88);
      seal.outer.material.opacity = fade * Math.min(1, (active || expired ? 0.88 : 0.32) + stamp * 0.48 + flash);
      if (!simple) {
        seal.inner.rotation.y = -age * 0.24;
        seal.inner.material.opacity = fade * Math.min(1, (active || expired ? 0.84 : 0.12) + stamp * 0.32 + flash);
        seal.core.visible = seal.route === 'A' && (active || expired > 0);
        seal.core.material.opacity = fade * 0.72;
        seal.glow.material.opacity = fade * ((active || expired ? 0.32 : 0.08) + stamp * 0.32 + flash * 0.9);
        for (let i = 0; i < seal.motes.length; i++) {
          const mote = seal.motes[i];
          const phase = (age * 0.34 + i / seal.motes.length) % 1;
          const angle = i * TURN / seal.motes.length + age * 0.4;
          mote.visible = active;
          mote.position.set(Math.cos(angle) * 0.72, 0.1 + phase * 0.7, Math.sin(angle) * 0.72);
          const size = Math.sin(phase * Math.PI) / scale;
          mote.scale.set(size, size * scale, size);
          mote.rotation.set(-0.3, angle, Math.sin(angle) * 0.35);
        }
      }
      if (seal.rune) {
        seal.rune.visible = lingering && active;
        seal.rune.rotation.y = -age * 0.27;
        seal.rune.position.y = 0.19 + Math.sin(age * 3) * 0.05;
      }
    },
    clearMarks() {
      for (let i = 0; i < markCount; i++) marks[i].visible = false;
      markCount = 0;
    },
    mark(enemy) {
      if (markCount >= marks.length || enemy.hp <= 0) return;
      for (let i = 0; i < markCount; i++) if (marks[i].userData.enemy === enemy) return;
      const mesh = marks[markCount++];
      mesh.userData.enemy = enemy;
      mesh.scale.setScalar(0.46 * Math.sqrt(enemy.root.scale.x));
      mesh.visible = true;
    },
    followMarks() {
      for (let i = 0; i < markCount; i++) {
        const mesh = marks[i];
        const enemy = mesh.userData.enemy;
        mesh.visible = enemy.hp > 0;
        const { x, z } = enemy.root.position;
        mesh.position.set(x, 0.05, z);
      }
    },
    getFx() {
      let visible = 0, sealMotes = 0, sealStamp = 0;
      for (const seal of seals) {
        if (!seal.root.visible) continue;
        visible++;
        sealStamp += Number(seal.stamp);
        for (const mote of seal.motes) sealMotes += Number(mote.visible);
      }
      return { seals: visible, sealMotes, sealStamp };
    },
    getSeals: () => seals.filter(seal => seal.root.visible).map(seal => ({
      x: seal.root.position.x, z: seal.root.position.z, route: seal.route, state: seal.state,
      rotationOuter: seal.outer.rotation.y, rotationInner: seal.inner?.rotation.y ?? seal.outer.rotation.y,
      opacity: seal.outer.material.opacity,
    })),
  };
}
