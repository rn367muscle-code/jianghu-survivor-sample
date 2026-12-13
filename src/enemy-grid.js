// Rebuilt from live slots. Hash collisions share a chain and are checked by cell.
export function createEnemyGrid(enemies, capacity) {
  const cellSize = 1.5;
  const heads = new Int32Array(4096);
  const links = new Int32Array(capacity);
  const cellX = new Int32Array(capacity);
  const cellZ = new Int32Array(capacity);
  const hash = (x, z) => (Math.imul(x, 73856093) ^ Math.imul(z, 19349663)) & (heads.length - 1);
  let dirty = true;

  function rebuild() {
    heads.fill(-1);
    for (let i = 0; i < enemies.length; i++) {
      const enemy = enemies[i];
      if (enemy.hp <= 0) continue;
      const at = enemy.root.position;
      const x = cellX[i] = Math.floor(at.x / cellSize);
      const z = cellZ[i] = Math.floor(at.z / cellSize);
      const bucket = hash(x, z);
      links[i] = heads[bucket];
      heads[bucket] = i;
    }
    dirty = false;
  }

  return {
    invalidate() { dirty = true; },
    query(minX, minZ, maxX, maxZ, output, limit = Infinity) {
      if (dirty) rebuild();
      output.length = 0;
      const endX = Math.floor(maxX / cellSize);
      const endZ = Math.floor(maxZ / cellSize);
      for (let z = Math.floor(minZ / cellSize); z <= endZ; z++) {
        for (let x = Math.floor(minX / cellSize); x <= endX; x++) {
          for (let i = heads[hash(x, z)]; i !== -1; i = links[i]) {
            const enemy = enemies[i];
            if (cellX[i] !== x || cellZ[i] !== z || enemy.hp <= 0) continue;
            const at = enemy.root.position;
            if (at.x < minX || at.x > maxX || at.z < minZ || at.z > maxZ) continue;
            output.push(enemy);
            if (output.length === limit) return;
          }
        }
      }
    },
  };
}
