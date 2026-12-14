import { bladeCharge, dartPassiveSpeed, talismanPassiveDuration } from './progression.js';

export const PASSIVE_CAP = 5;
export const PASSIVE_SLOTS = 3;

const percent = value => Math.round(value * 100);
export const PASSIVES = {
  tiaoxi: { name: '調息', icon: '息', weapon: 'blade',
    describe: lv => `停步 ${bladeCharge(lv).toFixed(2)} 秒，下一刀傷害 ×1.35` },
  toujin: { name: '透勁', icon: '透', weapon: 'dart',
    describe: lv => `每鏢命中 +1（最多 4 名）${lv > 1 ? `，鏢速 +${percent(dartPassiveSpeed(lv))}%` : ''}` },
  liuhen: { name: '留痕', icon: '符', weapon: 'talisman',
    describe: lv => `符陣持續 +${talismanPassiveDuration(lv).toFixed(2)} 秒` },
  regen: { name: '回春功', icon: '春', rate: [0, 0.6, 0.8, 1, 1.2, 1.4],
    describe: lv => `3 秒未受傷後，每秒回復 ${PASSIVES.regen.rate[lv].toFixed(1)} 氣血` },
  lifesteal: { name: '飲血式', icon: '飲', chance: [0, 0.08, 0.10, 0.12, 0.14, 0.16],
    describe: lv => `擊倒時有 ${percent(PASSIVES.lifesteal.chance[lv])}% 機率回復 1 氣血，每秒最多 2 點` },
  shield: { name: '金鐘罩', icon: '鐘', interval: [Infinity, 14, 13, 12, 11, 10], strength: [0, 10, 12, 14, 16, 18],
    describe: lv => `無盾時每 ${PASSIVES.shield.interval[lv]} 秒生成一層護盾，吸收 ${PASSIVES.shield.strength[lv]} 傷害` },
  ironskin: { name: '鐵布衫', icon: '鐵', reduction: [0, 0.05, 0.08, 0.11, 0.14, 0.17],
    describe: lv => `受到的傷害減少 ${percent(PASSIVES.ironskin.reduction[lv])}%` },
  swift: { name: '凌波微步', icon: '步', speed: [0, 0.04, 0.06, 0.08, 0.10, 0.12],
    dodge: [0, 0.03, 0.04, 0.05, 0.06, 0.07],
    describe: lv => `移速 +${percent(PASSIVES.swift.speed[lv])}%，移動中有 ${percent(PASSIVES.swift.dodge[lv])}% 機率閃避碰撞傷害` },
  crit: { name: '會心訣', icon: '心', chance: [0, 0.03, 0.05, 0.07, 0.09, 0.11],
    multiplier: [0, 0.05, 0.10, 0.15, 0.20, 0.25],
    describe: lv => `暴擊率 +${percent(PASSIVES.crit.chance[lv])}%，暴擊倍率 +${PASSIVES.crit.multiplier[lv].toFixed(2)}` },
};
