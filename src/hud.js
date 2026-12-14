import { CONFIG, formatAffix, resolveAffixes } from './progression.js';
import { PASSIVES, PASSIVE_CAP } from './passives.js';
import { iconEl, installIcons } from './icons.js';

const routeDetails = {
  blade: {
    A: '出刀較慢，刀氣更長、更窄且傷害更高。把刀尖對準前方的強敵。',
    B: '先斬前方，再回斬背後，單斬傷害較低。被前後夾擊時能兼顧兩側。',
  },
  dart: {
    A: '飛鏢沿同一直線依序射出，飛得更遠且首擊更重。適合瞄準排成一列的敵人。',
    B: '飛鏢原路折返，去回兩程各自判定命中。把敵人引到飛鏢的往返路徑上可打兩次。',
  },
  talisman: {
    A: '陣圈較小，中央減速更強，陣內持續造成傷害。讓敵人往陣心靠攏以守住一處。',
    B: '布陣更頻繁，啟動後先減速，收束時才集中造成爆發傷害。可沿走位路線留下伏擊點。',
  },
};

export function clockLabel(seconds) {
  const t = Math.floor(seconds);
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}

function chip(iconId, route, level, max, label, evolved = false) {
  const item = document.createElement('span');
  item.className = 'chip';
  item.title = label;
  item.setAttribute('aria-label', label);
  item.append(iconEl(iconId, route));
  const pips = document.createElement('i');
  pips.className = 'pips';
  for (let i = 1; i <= max; i++) {
    const pip = document.createElement('b');
    if (i <= level) pip.className = 'on';
    pips.append(pip);
  }
  item.append(pips);
  item.toggleAttribute('data-evolved', evolved);
  return item;
}

function textBlock(label, detail) {
  const box = document.createElement('span');
  box.className = 'txt';
  const title = document.createElement('strong');
  title.textContent = label;
  const description = document.createElement('small');
  description.textContent = detail;
  box.append(title, description);
  return box;
}

function loadoutLine(label, detail, iconId, route, tone) {
  const row = document.createElement('li');
  if (tone) row.dataset.tone = tone;
  if (iconId) row.append(iconEl(iconId, route));
  row.append(textBlock(label, detail));
  return row;
}

export function createHud(weapons, passives, actions) {
  installIcons();
  if (/[?&](lowdpr=1|stress=)/.test(location.search)) document.documentElement.classList.add('calm');
  const find = selector => document.querySelector(selector);
  const grid = find('#weapon-hud');
  const passiveRow = find('#passives');
  const toast = find('#toast');
  const choice = find('#evolution');
  const title = find('#evolution-title');
  const buttons = [...choice.querySelectorAll('button')];
  const levelCard = find('#level-up');
  const levelTitle = find('#level-up-title');
  const levelButtons = [...levelCard.querySelectorAll('button')];
  const xp = find('#run-xp');
  const xpBar = find('#run-xp-bar');
  const hpBar = find('#hp-bar');
  const hpText = find('#hp');
  const lowHpVignette = find('#lowhp-vignette');
  const timer = find('#timer');
  const bossRow = find('#boss-hud');
  const bossBar = find('#boss-bar');
  const bossText = find('#boss-hp');
  const startScreen = find('#start-screen');
  const pauseButton = find('#pause-button');
  const pausePanel = find('#pause-panel');
  const pauseWeapons = find('#pause-weapons');
  const tokenCount = find('#elite-tokens');
  const pausePassives = find('#pause-passives');
  const outcome = find('#outcome');
  const field = find('#field');
  const bossCard = find('#boss-card');
  const inkEdge = find('#ink-edge');
  const eliteAlert = find('#elite-alert');
  const timers = new Map();
  let lastLevel = 1;

  // 重新播放一次性動畫並在 ms 後隱藏（不影響遊戲進行）
  function flash(el, ms) {
    clearTimeout(timers.get(el));
    el.hidden = true;
    void el.offsetWidth;
    el.hidden = false;
    timers.set(el, setTimeout(() => { el.hidden = true; }, ms));
  }
  function shakeField() {
    field.classList.remove('shake');
    void field.offsetWidth;
    field.classList.add('shake');
    setTimeout(() => field.classList.remove('shake'), 480);
  }
  let shownLevels;
  let offered;
  let toastTimer;
  let previousHp;
  let previousSecond;
  let previousBoss;
  let previousBossHp;

  for (const button of buttons) {
    button.addEventListener('click', () => {
      if (offered) actions.selectRoute(offered, button.dataset.route);
    });
  }
  levelButtons.forEach((button, index) => button.addEventListener('click', () => actions.selectLevel(index)));
  find('#start-button').addEventListener('click', actions.start);
  pauseButton.addEventListener('click', actions.pause);
  find('#resume-button').addEventListener('click', actions.resume);
  for (const id of ['#restart', '#pause-restart']) find(id).addEventListener('click', () => location.reload());

  function showChoice(id) {
    if (offered === id) return;
    offered = id;
    choice.hidden = !id;
    if (!id) return;
    const spec = CONFIG.weapons[id];
    title.textContent = `${spec.name}進化`;
    for (const button of buttons) {
      const route = button.dataset.route;
      button.replaceChildren(iconEl(id, route), textBlock(`${route} · ${spec.routes[route]}`, routeDetails[id][route]));
    }
  }

  function weaponLabel(id, weapon) {
    const spec = CONFIG.weapons[id];
    return `${spec.name} Lv${weapon.level}${weapon.evolution ? ` · ${spec.routes[weapon.evolution]}` : ''}`;
  }

  return {
    showChoice,
    showLevel(choices, level) {
      if (shownLevels === choices) return;
      shownLevels = choices;
      levelCard.hidden = !choices.length;
      if (!choices.length) return;
      levelTitle.textContent = `境界 ${level} · ${choices.length === 3 ? '三選一' : '選擇強化'}`;
      levelButtons.forEach((button, index) => {
        const entry = choices[index];
        button.hidden = !entry;
        if (!entry) return;
        button.dataset.kind = entry.kind;
        button.replaceChildren(iconEl(entry.id), textBlock(entry.label, entry.detail));
      });
    },
    showStart(started) {
      startScreen.hidden = started;
      find('#hud').hidden = !started;
    },
    showPauseButton(visible) {
      pauseButton.hidden = !visible;
    },
    showPause(open) {
      pausePanel.hidden = !open;
    },
    progress(tokens, run, threshold) {
      lastLevel = run.level;
      xp.value = `境界 ${run.level}`;
      xpBar.max = threshold;
      xpBar.value = run.xp;
      const owned = Object.entries(weapons).filter(([, weapon]) => weapon.owned);
      grid.replaceChildren(...owned.map(([id, weapon]) =>
        chip(id, weapon.evolution, weapon.level, CONFIG.maxLevel, weaponLabel(id, weapon), Boolean(weapon.evolution))));
      passiveRow.replaceChildren(...Array.from(passives, ([id, level]) =>
        chip(id, null, level, PASSIVE_CAP, `${PASSIVES[id].name} Lv${level}`)));
      pauseWeapons.replaceChildren(...owned.map(([id, weapon]) => {
        const passive = passives.get(CONFIG.weapons[id].passive) ?? 0;
        const affixes = resolveAffixes(weapon, weapon.evolution, passive).map(a => formatAffix(a));
        return loadoutLine(weaponLabel(id, weapon), [weapon.rarity, ...affixes].join(' · '), id, weapon.evolution, weapon.evolution ? 'evolved' : 'weapon');
      }));
      pausePassives.replaceChildren(...Array.from(passives, ([id, level]) =>
        loadoutLine(`${PASSIVES[id].name} Lv${level}/${PASSIVE_CAP}`, PASSIVES[id].describe(level), id, null, 'passive')));
      if (!passives.size) pausePassives.append(loadoutLine('尚未習得', ''));
      tokenCount.value = String(tokens);
    },
    toast(message) {
      toast.hidden = false;
      toast.textContent = message;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { toast.hidden = true; }, 2400);
    },
    vitals(hp, maxHp, seconds, boss) {
      if (hp !== previousHp) {
        hpBar.max = maxHp;
        hpBar.value = hp;
        const shownHp = Math.ceil(hp);
        if (shownHp !== Math.ceil(previousHp)) hpText.value = `${shownHp}/${maxHp}`;
        const low = hp / maxHp <= 0.30;
        if (lowHpVignette.hidden === low) {
          lowHpVignette.hidden = !low;
          document.body.classList.toggle('low-hp', low);
        }
        previousHp = hp;
      }
      const second = Math.floor(seconds);
      if (second !== previousSecond) {
        timer.value = clockLabel(second);
        previousSecond = second;
      }
      if (boss !== previousBoss || boss?.hp !== previousBossHp) {
        bossRow.hidden = !boss;
        if (boss) {
          bossBar.max = boss.maxHp;
          bossBar.value = boss.hp;
          bossText.value = `${Math.ceil(boss.hp)}/${boss.maxHp}`;
        }
        previousBoss = boss;
        previousBossHp = boss?.hp;
      }
    },
    announce(type) {
      if (type === 'boss') {
        flash(bossCard, 1800);
        flash(inkEdge, 1500);
        shakeField();
      } else if (type === 'elite') {
        flash(eliteAlert, 1600);
      }
    },
    end(won, time, kills) {
      outcome.hidden = false;
      outcome.dataset.result = won ? 'win' : 'lose';
      find('#outcome-title').textContent = won ? '勝利' : '身亡';
      find('#outcome-stats').textContent = `存活 ${clockLabel(time)} · 擊倒 ${kills}`;
      const row = (label, value) => {
        const item = document.createElement('div');
        const dt = document.createElement('dt');
        dt.textContent = label;
        const dd = document.createElement('dd');
        dd.textContent = value;
        item.append(dt, dd);
        return item;
      };
      find('#outcome-rows').replaceChildren(row('存活時間', clockLabel(time)), row('擊倒', String(kills)), row('境界', String(lastLevel)));
      const owned = Object.entries(weapons).filter(([, weapon]) => weapon.owned);
      find('#outcome-weapons').replaceChildren(...owned.map(([id, weapon]) => {
        const spec = CONFIG.weapons[id];
        const line = loadoutLine(`${spec.name} Lv${weapon.level}`,
          weapon.evolution ? `進化 · ${weapon.evolution} ${spec.routes[weapon.evolution]}` : '未進化',
          id, weapon.evolution, weapon.evolution ? 'evolved' : 'weapon');
        if (weapon.evolution) line.querySelector('small').classList.add('evo');
        return line;
      }));
      const learned = Array.from(passives, ([id, level]) =>
        loadoutLine(`${PASSIVES[id].name} Lv${level}`, '', id, null, 'passive'));
      if (!learned.length) {
        const none = document.createElement('li');
        none.className = 'none';
        none.textContent = '未習得被動';
        learned.push(none);
      }
      find('#outcome-passives').replaceChildren(...learned);
    },
  };
}
