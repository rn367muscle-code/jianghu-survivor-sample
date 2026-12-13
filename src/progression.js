const affix = (id, name, label, weight, low, high, blocksTempo = false) =>
  ({ id, name, label, weight, range: [low, high], blocksTempo });

export const CONFIG = {
  maxLevel: 8,
  // Every level compounds base damage by 8%, alongside the changes below.
  damagePerLevel: 0.08,
  threshold: level => Math.round(4 + 4 * level ** 1.2),
  xp: { zako: 1, fast: 1, tough: 2, elite: 8, boss: 40 },
  eliteFirst: 60,
  eliteInterval: 75,
  bossTime: 330,
  maxEnemies: 120,
  playerHp: 100,
  iFrames: 0.8,
  spawnInterval: 0.6,
  minSpawnInterval: 0.25,
  caps: { damage: 0.10, frequency: 0.04, range: 0.08, dartHits: 4, arrays: 2, slow: 0.60, eliteSlow: 0.30, bossSlow: 0.20 },
  enemies: {
    zako: { hp: 30, speed: 1, scale: 1, contact: 8 },
    fast: { hp: 22, speed: 1.35, scale: 0.88, contact: 7 },
    tough: { hp: 54, speed: 0.78, scale: 1.2, contact: 12 },
    elite: { hp: 125, speed: 0.89, scale: 1.55, contact: 16, tint: 0x9669cb },
    boss: { hp: 650, speed: 0.66, scale: 2.25, contact: 24, tint: 0xe0a240 },
  },
  weapons: {
    blade: {
      name: '斷水刀', passive: 'tiaoxi', passiveName: '調息',
      routes: { A: '拔刀一閃', B: '回風雙斬' },
      base: { damage: 12, interval: 0.8, arc: 55 * Math.PI / 180, radius: 3, echoes: 0 },
      levels: [{}, { damage: 2.4 }, { echoes: 2 }, { interval: -0.12 }, { arc: 0.12, radius: 0.18 },
        { damage: 3 }, { echoes: 3, radius: 0.15 }, { interval: -0.08 }],
    },
    dart: {
      name: '穿雲鏢', passive: 'toujin', passiveName: '透勁',
      routes: { A: '一線穿心', B: '燕返鏢' },
      base: { damage: 13, interval: 1.05, count: 1, hits: 2, speed: 15, radius: 9, width: 0.34, spread: 0.095 },
      levels: [{}, { count: 1 }, { hits: 1 }, { speed: 3 }, { spread: -0.025 }, { radius: 1.4, interval: -0.12 },
        { count: 2 }, { hits: 1 }],
    },
    talisman: {
      name: '鎮岳符', passive: 'liuhen', passiveName: '留痕',
      routes: { A: '伏岳陣', B: '遷山印' },
      base: { damage: 7, interval: 5.6, radius: 2.45, delay: 0.65, duration: 2.1, tick: 0.83, slow: 0.38 },
      levels: [{}, { radius: 0.35 }, { damage: 1.5 }, { duration: 0.3 }, { delay: -0.13 }, { damage: 2, radius: 0.2 },
        { interval: -0.35 }, { tick: -0.12, damage: 1 }],
    },
  },
  combat: {
    charge: 0.6, empowered: 1.35, echoInterval: 0.085, echoDamage: 0.27,
    bladeA: { windup: 0.22, arc: 0.54, radius: 1.6, damage: 1.9, interval: 1.22, minInterval: 1.05 },
    bladeB: { gap: 0.16, frontDamage: 0.79, backDamage: 0.52 },
    dartA: { radius: 1.35, width: 0.83, firstDamage: 1.65, columnGap: 0.075 },
    dartB: { outboundDamage: 0.68, returnDamage: 0.82 },
    dartDecay: 0.78,
    talismanA: { radius: 0.83, innerRadius: 0.45, innerSlow: 0.60 },
    talismanB: { interval: 0.72, duration: 0.75, damage: 3.6, flash: 0.25 },
    lingering: 0.4,
  },
  rarities: [
    { name: '凡品', weight: 75, slots: [['專屬', 8, 10]] },
    { name: '精品', weight: 25, slots: [['專屬', 5, 6], ['共用', 4, 6]] },
  ],
  pools: {
    blade: [
      affix('wide', '闊刃', '扇角', 40, 0.04, 0.08, true),
      affix('reach', '探鋒', '刀氣長度', 35, 0.03, 0.06, true),
      affix('center', '迎鋒', '中心傷害', 25, 0.05, 0.10),
    ],
    dart: [
      affix('tail', '透尾', '額外一擊傷害', 30, 0.15, 0.30, true),
      affix('swift', '疾羽', '鏢速', 40, 0.06, 0.12),
      affix('star', '點星', '去程首擊', 30, 0.05, 0.10),
    ],
    talisman: [
      affix('broad', '廣印', '陣區', 35, 0.02, 0.04, true),
      affix('quick', '速成', '啟動延遲', 40, 0.05, 0.10, true),
      affix('ink', '留墨', '持續', 25, 0.04, 0.08),
    ],
    shared: [
      affix('power', '凝勁', '傷害', 60, 0.02, 0.04),
      affix('tempo', '調律', '頻率', 40, 0.02, 0.04),
    ],
  },
  conversions: {
    blade: { A: { wide: ['reach', '刀氣長度', 0.02, 0.04], reach: ['reach', '刀氣長度', 0.02, 0.04] } },
    dart: {
      A: { tail: ['follow', '後續命中', 0.02, 0.04], star: ['star', '去程首擊', 0.02, 0.04] },
      B: { tail: ['return', '回程首擊', 0.03, 0.06] },
    },
    talisman: {
      A: { broad: ['broad', '外陣', 0.01, 0.02] },
      B: { broad: ['burstRadius', '爆發範圍', 0.02, 0.04], quick: ['burstTempo', '布陣間隔', 0.03, 0.06],
        ink: ['burstDamage', '爆發傷害', 0.03, 0.06] },
    },
  },
};

export function createProgress() {
  return { level: 1, xp: 0, totalXp: 0 };
}

export function addXp(state, amount) {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  const startLevel = state.level;
  state.totalXp += amount;
  state.xp += amount;
  while (state.level < CONFIG.maxLevel && state.xp >= CONFIG.threshold(state.level)) {
    state.xp -= CONFIG.threshold(state.level);
    state.level++;
  }
  if (state.level === CONFIG.maxLevel) state.xp = 0;
  return state.level - startLevel;
}

export function damageMultiplier(level) {
  return (1 + CONFIG.damagePerLevel) ** (level - 1);
}

function weightedPick(entries, rng) {
  let pick = rng() * entries.reduce((total, entry) => total + entry.weight, 0);
  return entries.find(entry => (pick -= entry.weight) < 0);
}

export function rollAffixes(rng = Math.random, forced = {}, id = 'blade') {
  const rarity = forced.rarity === undefined
    ? weightedPick(CONFIG.rarities, rng)
    : CONFIG.rarities.find(entry => entry.name === forced.rarity);
  if (!rarity) throw new RangeError('無效的品級');
  const affixes = [];
  for (const [kind, min, max] of rarity.slots) {
    const exclusive = kind === '專屬';
    const restricted = !exclusive && affixes[0].blocksTempo;
    const pool = exclusive ? CONFIG.pools[id] : CONFIG.pools.shared;
    const selection = exclusive ? forced.exclusive : forced.shared;
    const entry = restricted ? pool[0] : selection === undefined
      ? weightedPick(pool, rng)
      : pool.find(candidate => candidate.id === selection || candidate.name === selection);
    if (!entry) throw new RangeError(`無效的${kind}詞綴`);
    const points = min + Math.floor(rng() * (max - min + 1));
    const fraction = (points - min) / (max - min);
    const [low, high] = entry.range;
    affixes.push({ ...entry, kind, points, fraction, value: low + (high - low) * fraction });
  }
  return { rarity: rarity.name, affixes };
}

export function resolveAffixes(weapon, route = weapon.evolution, passive = false) {
  const conversions = CONFIG.conversions[weapon.id][route] ?? {};
  return weapon.affixes.map(entry => {
    let conversion = conversions[entry.id];
    if (entry.id === 'tail' && !route) {
      const hits = levelStats('dart', weapon.level).hits + Number(passive > 0);
      if (hits >= CONFIG.caps.dartHits) conversion = CONFIG.conversions.dart.A.tail;
    }
    if (!conversion) return { ...entry };
    const [effect, label, low, high] = conversion;
    return { ...entry, effect, label, value: low + (high - low) * entry.fraction };
  });
}

export function formatAffix(entry, frequencyCap = CONFIG.caps.frequency) {
  const effect = entry.effect ?? entry.id;
  const value = effect === 'burstTempo' ? Math.min(entry.value, frequencyCap / (1 + frequencyCap)) : entry.value;
  const percent = Number((value * 100).toFixed(2));
  if (effect === 'tail') return `${entry.name} +1 穿透（${percent}% 傷害）`;
  const sign = effect === 'quick' || effect === 'burstTempo' ? '−' : '+';
  return `${entry.name} ${entry.label} ${sign}${percent}%`;
}

function levelStats(id, level) {
  const spec = CONFIG.weapons[id];
  const stats = { ...spec.base };
  for (const changes of spec.levels.slice(0, level)) {
    for (const [key, delta] of Object.entries(changes)) stats[key] += delta;
  }
  stats.damage *= damageMultiplier(level);
  return stats;
}

export function weaponStats(weapon, passive = 0) {
  const { id, evolution: route } = weapon;
  const base = levelStats(id, weapon.level);
  const stats = { ...base };
  const c = CONFIG.combat;
  const cap = CONFIG.caps;
  const values = Object.fromEntries(resolveAffixes(weapon, route, passive).map(a => [a.effect ?? a.id, a.value]));
  const value = key => values[key] ?? 0;
  stats.power = value('power');
  stats.affixDamage = extra => 1 + Math.min(cap.damage, stats.power + extra);
  const frequency = (1 + value('tempo')) / (1 - value('burstTempo'));
  stats.interval /= Math.min(1 + cap.frequency, frequency);

  if (id === 'blade') {
    if (route === 'A') {
      stats.arc *= c.bladeA.arc;
      stats.radius *= c.bladeA.radius;
      stats.damage *= c.bladeA.damage;
      stats.interval = Math.max(base.interval * c.bladeA.minInterval, stats.interval * c.bladeA.interval);
    }
    stats.backArc = base.arc;
    stats.backRadius = base.radius;
    stats.arc *= 1 + Math.min(cap.range, value('wide'));
    stats.radius *= 1 + Math.min(cap.range, value('reach'));
    stats.center = value('center');
  } else if (id === 'dart') {
    if (route === 'A') {
      stats.radius *= c.dartA.radius;
      stats.width *= c.dartA.width;
      stats.spread = 0;
      stats.hits++;
    }
    stats.hits = Math.min(cap.dartHits, stats.hits + Number(passive > 0));
    stats.tail = value('tail');
    stats.speed *= 1 + value('swift') + dartPassiveSpeed(passive);
    stats.first = value('star');
    stats.follow = value('follow');
    stats.returnFirst = value('return');
  } else {
    stats.duration += talismanPassiveDuration(passive);
    if (route === 'A') stats.radius *= c.talismanA.radius;
    if (route === 'B') {
      stats.interval *= c.talismanB.interval;
      stats.duration *= c.talismanB.duration;
      stats.damage *= c.talismanB.damage;
      stats.slow *= 0.65;
    }
    stats.radius *= 1 + Math.min(cap.range, value('broad') + value('burstRadius'));
    stats.delay *= 1 - value('quick');
    stats.burstDamage = value('burstDamage');
  }
  return stats;
}

export const bladeCharge = level => CONFIG.combat.charge / (1 + Math.max(0, level - 1) * 0.2);
export const dartPassiveSpeed = level => Math.max(0, level - 1) * 0.08;
export const talismanPassiveDuration = level => CONFIG.combat.lingering * 4 * level / (level + 3);
