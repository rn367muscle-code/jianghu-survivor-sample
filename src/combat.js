import * as THREE from 'three';
import { CONFIG } from './progression.js';

export function createCombat(scene, enemies, grid, player, damageEnemy, createFieldRune = () => null) {
  const c = CONFIG.combat;
  const cap = CONFIG.caps;
  const dartShape = new THREE.BoxGeometry(0.075, 0.075, 0.72);
  const dartMaterials = [0xe1f7ff, 0xffd986, 0x91f8dd].map(color => new THREE.MeshBasicMaterial({ color }));
  const darts = Array.from({ length: 64 }, () => {
    const mesh = new THREE.Mesh(dartShape, dartMaterials[0]);
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, seen: new Set() };
  });

  const ringShape = new THREE.RingGeometry(0.91, 1, 24).rotateX(-Math.PI / 2);
  const coreShape = new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2);
  const ringMaterial = (color, opacity) => new THREE.MeshBasicMaterial({ color, opacity, transparent: true, depthWrite: false });
  const rings = {
    waiting: ringMaterial(0xeec275, 0.34),
    active: ringMaterial(0xffba66, 0.92),
    core: ringMaterial(0xffa04e, 0.24),
    burst: ringMaterial(0xffbf65, 0.45),
  };
  const arrays = Array.from({ length: cap.arrays }, () => {
    const mesh = new THREE.Mesh(ringShape, rings.waiting);
    const core = new THREE.Mesh(coreShape, rings.core);
    core.position.y = -0.006;
    mesh.add(core);
    mesh.visible = core.visible = false;
    scene.add(mesh);
    return { mesh, core, rune: createFieldRune(mesh) };
  });

  const nearby = [];
  const candidates = [];
  // Insertion order tracks only the handful of hits this dart can still land.
  const alongHits = new Float64Array(cap.dartHits);
  function fireDarts(stats, route) {
    let nearest;
    let closest = Infinity;
    for (const enemy of enemies) {
      if (enemy.hp <= 0) continue;
      const { x, z } = enemy.root.position;
      const d = (x - player.x) ** 2 + (z - player.z) ** 2;
      if (d < closest) {
        closest = d;
        nearest = enemy;
      }
    }
    if (!nearest) return false;
    const target = nearest.root.position;
    const angle = Math.atan2(target.x - player.x, target.z - player.z);
    for (let i = 0; i < stats.count; i++) {
      const dart = darts.find(entry => !entry.mesh.visible);
      if (!dart) break;
      const aim = angle + (i - (stats.count - 1) / 2) * stats.spread;
      const dx = Math.sin(aim);
      const dz = Math.cos(aim);
      Object.assign(dart, { dx, dz, x: player.x, z: player.z, distance: 0,
        launchDelay: route === 'A' ? i * c.dartA.columnGap : 0,
        returning: false, hits: 0, lastDamage: Infinity, stats, route });
      dart.seen.clear();
      dart.mesh.position.set(dart.x, dart.launchDelay > 0 ? -1 : 0.85, dart.z);
      dart.mesh.rotation.y = aim;
      dart.mesh.material = dartMaterials[route === 'A' ? 1 : 0];
      dart.mesh.visible = true;
    }
    return true;
  }

  function stepDarts(dt) {
    for (const dart of darts) {
      if (!dart.mesh.visible) continue;
      dart.launchDelay -= dt;
      if (dart.launchDelay > 0) continue;
      const { stats, route, returning } = dart;
      const direction = returning ? -1 : 1;
      const dx = dart.dx * direction;
      const dz = dart.dz * direction;
      const legRemaining = returning ? dart.distance : stats.radius - dart.distance;
      const travel = Math.min(dt * stats.speed, legRemaining);
      const limit = Math.min(cap.dartHits, stats.hits + Number(stats.tail > 0));
      candidates.length = 0;
      if (dart.hits < limit) {
        const margin = stats.width * Math.sqrt(CONFIG.enemies.boss.scale) * Math.SQRT2;
        const endX = dart.x + dx * travel;
        const endZ = dart.z + dz * travel;
        grid.query(Math.min(dart.x, endX) - margin, Math.min(dart.z, endZ) - margin,
          Math.max(dart.x, endX) + margin, Math.max(dart.z, endZ) + margin, nearby);
        const remainingHits = limit - dart.hits;
        for (const enemy of nearby) {
          if (dart.seen.has(enemy.id)) continue;
          const x = enemy.root.position.x - dart.x;
          const z = enemy.root.position.z - dart.z;
          const along = x * dx + z * dz;
          const width = stats.width * Math.sqrt(enemy.root.scale.x);
          if (along < -width || along > travel + width || Math.abs(x * dz - z * dx) > width) continue;
          let i = Math.min(candidates.length, remainingHits - 1);
          if (candidates.length === remainingHits && along >= alongHits[i]) continue;
          while (i > 0 && along < alongHits[i - 1]) {
            candidates[i] = candidates[i - 1];
            alongHits[i] = alongHits[i - 1];
            i--;
          }
          candidates[i] = enemy;
          alongHits[i] = along;
        }
        for (const enemy of candidates) {
          const n = dart.hits;
          const firstDamage = stats.damage * (route === 'B'
            ? (returning ? c.dartB.returnDamage : c.dartB.outboundDamage)
            : 1);
          const extra = n === 0 ? (returning ? stats.returnFirst : stats.first) : stats.follow;
          const base = n === 0 && route === 'A' ? firstDamage * c.dartA.firstDamage
            : firstDamage * (n >= stats.hits ? stats.tail : c.dartDecay ** n);
          const damage = Math.min(dart.lastDamage, base * stats.affixDamage(extra));
          damageEnemy(enemy, damage, 'dart', dx, dz);
          dart.lastDamage = damage;
          dart.seen.add(enemy.id);
          if (++dart.hits >= limit) break;
        }
      }
      dart.distance += direction * travel;
      dart.x += dx * travel;
      dart.z += dz * travel;
      dart.mesh.position.set(dart.x, 0.85, dart.z);
      if (travel < legRemaining) continue;
      if (route === 'B' && !returning) {
        dart.returning = true;
        dart.lastDamage = Infinity;
        dart.hits = 0;
        dart.seen.clear();
        dart.mesh.rotation.y += Math.PI;
        dart.mesh.material = dartMaterials[2];
      } else {
        dart.mesh.visible = false;
      }
    }
  }

  function placeArray(stats, route) {
    const array = arrays.find(entry => !entry.mesh.visible) ??
      arrays.reduce((oldest, entry) => entry.age > oldest.age ? entry : oldest);
    Object.assign(array, { x: player.x, z: player.z, delay: stats.delay, radius: stats.radius,
      route, stats, age: 0, nextTick: stats.delay, active: false });
    array.mesh.position.set(array.x, 0.032, array.z);
    array.mesh.scale.set(stats.radius, 1, stats.radius);
    array.mesh.geometry = ringShape;
    array.mesh.material = rings.waiting;
    array.mesh.visible = true;
    array.core.visible = false;
    if (array.rune) array.rune.visible = false;
    array.core.scale.setScalar(c.talismanA.innerRadius);
  }

  function stepArrays(dt, lingering) {
    for (const array of arrays) {
      if (!array.mesh.visible) continue;
      const { stats, route, delay, radius, x, z } = array;
      const burst = route === 'B';
      const close = delay + stats.duration;
      const before = array.age;
      array.age += dt;
      const detonate = burst && before < close && array.age >= close;
      const active = array.age >= delay && array.age < close;
      array.active = active;
      if (array.age >= close + (burst ? c.talismanB.flash : 0)) {
        array.mesh.visible = false;
      }
      if (array.rune) {
        array.rune.visible = lingering && array.age < close;
        if (array.rune.visible) {
          array.rune.rotation.y = array.age * 0.36;
          array.rune.position.y = 0.12 + Math.sin(array.age * 3) * 0.08;
        }
      }
      array.core.visible = active && route === 'A';
      array.mesh.geometry = array.age >= close && burst ? coreShape : ringShape;
      array.mesh.material = array.age >= close && burst ? rings.burst : active ? rings.active : rings.waiting;
      const tick = active && !burst && array.age >= array.nextTick;
      if (tick) array.nextTick += stats.tick;
      if (!active && !detonate) continue;
      grid.query(x - radius, z - radius, x + radius, z + radius, nearby);
      for (const enemy of nearby) {
        const d = Math.hypot(enemy.root.position.x - x, enemy.root.position.z - z);
        if (d > radius) continue;
        if (active) {
          const slow = route === 'A' && d <= radius * c.talismanA.innerRadius ? c.talismanA.innerSlow : stats.slow;
          enemy.rawSlow = Math.max(enemy.rawSlow, slow);
        }
        if (tick || detonate) {
          damageEnemy(enemy, stats.damage * stats.affixDamage(detonate ? stats.burstDamage : 0), 'talisman', 0, 0);
        }
      }
    }
  }

  return {
    fireDarts, stepDarts, placeArray, stepArrays,
    getArrays: () => arrays.filter(a => a.mesh.visible).map(({ active, age, delay, radius, x, z, route }) =>
      ({ active, age, delay, radius, x, z, route })),
  };
}
