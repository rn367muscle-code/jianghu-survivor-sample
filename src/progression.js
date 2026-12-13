export const CONFIG = {
  maxLevel: 8,
  damagePerLevel: 0.08,
  threshold: level => Math.round(4 + 4 * level ** 1.2),
  xp: { zako: 1, fast: 1, tough: 2, elite: 8, boss: 40 },
  rarities: [
    { name: '凡品', weight: 75, slots: [{ kind: '專屬', min: 8, max: 10 }] },
    { name: '精品', weight: 25, slots: [{ kind: '專屬', min: 5, max: 6 }, { kind: '共用', min: 4, max: 6 }] },
  ],
  pools: {
    專屬: [
      { id: 'wide', name: '闊刃', label: '扇角', weight: 40, range: [0.04, 0.08], effect: 'arcMul' },
      { id: 'reach', name: '探鋒', label: '刀氣長度', weight: 35, range: [0.03, 0.06], effect: 'lengthMul' },
      { id: 'center', name: '迎鋒', label: '中心傷害', weight: 25, range: [0.05, 0.10], effect: 'centerMul' },
    ],
    共用: [
      { id: 'power', name: '凝勁', label: '傷害', weight: 60, range: [0.02, 0.04], effect: 'damageMul' },
      { id: 'tempo', name: '調律', label: '出手頻率', weight: 40, range: [0.02, 0.04], effect: 'intervalDiv' },
    ],
  },
};

export function createProgress() {
  return { level: 1, xp: 0 };
}

export function addXp(state, amount) {
  if (!Number.isFinite(amount) || amount <= 0) return 0;

  const startLevel = state.level;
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

export function rollAffixes(rng = Math.random, forced = {}) {
  const rarity = forced.rarity === undefined
    ? weightedPick(CONFIG.rarities, rng)
    : CONFIG.rarities.find(entry => entry.name === forced.rarity);
  if (!rarity) throw new RangeError('無效的品級');

  const affixes = rarity.slots.map(({ kind, min, max }) => {
    const pool = CONFIG.pools[kind];
    const selection = kind === '專屬' ? forced.exclusive : forced.shared;
    const entry = selection === undefined
      ? weightedPick(pool, rng)
      : pool.find(candidate => candidate.id === selection || candidate.name === selection);
    if (!entry) throw new RangeError(`無效的${kind}詞綴`);

    const points = min + Math.floor(rng() * (max - min + 1));
    const [low, high] = entry.range;
    const value = low + (high - low) * ((points - min) / (max - min));
    return { id: entry.id, name: entry.name, kind, points, value };
  });
  return { rarity: rarity.name, affixes };
}

function lookupAffix({ id, kind }) {
  return CONFIG.pools[kind].find(entry => entry.id === id);
}

export function resolveEffects(affixes) {
  const effects = { arcMul: 1, lengthMul: 1, centerMul: 1, damageMul: 1, intervalDiv: 1 };
  for (const affix of affixes) {
    effects[lookupAffix(affix).effect] = 1 + affix.value;
  }
  return effects;
}

export function formatAffix(affix) {
  const percent = Number((affix.value * 100).toFixed(2));
  return `${affix.name} ${lookupAffix(affix).label} +${percent}%`;
}
