import { CONFIG, formatAffix, resolveAffixes } from './progression.js';

export function clockLabel(seconds) {
  const t = Math.floor(seconds);
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}

export function createHud(weapons, passives, selectRoute, selectLevel) {
  const find = selector => document.querySelector(selector);
  const grid = find('#weapon-hud');
  const passiveRow = find('#passives');
  const tokenCount = find('#elite-tokens');
  const toast = find('#toast');
  const choice = find('#evolution');
  const title = find('#evolution-title');
  const buttons = [...choice.querySelectorAll('button')];
  const levelCard = find('#level-up');
  const levelTitle = find('#level-up-title');
  const levelButtons = Array.from(levelCard.querySelectorAll('button'));
  const xp = find('#run-xp');
  const xpBar = find('#run-xp-bar');
  let shownLevels;
  const hpBar = find('#hp-bar');
  const hpText = find('#hp');
  const timer = find('#timer');
  const bossRow = find('#boss-hud');
  const bossBar = find('#boss-bar');
  const bossText = find('#boss-hp');
  const outcome = find('#outcome');
  const restart = find('#restart');
  const cards = {};
  let offered;
  let toastTimer;
  let previousHp;
  let previousSecond;
  let previousBoss;
  let previousBossHp;

  for (const [id, spec] of Object.entries(CONFIG.weapons)) {
    const card = document.createElement('section');
    card.className = 'weapon-card';
    card.id = id === 'blade' ? 'weapon-card' : `weapon-${id}`;
    card.innerHTML = '<div class="weapon-heading"><strong></strong><span class="rarity"></span></div>' +
      '<p class="weapon-xp"></p>' +
      '<div class="route"></div><ul class="affixes"></ul>';
    card.setAttribute('aria-label', spec.name);
    grid.append(card);
    const [name, rarity, xp, route, affixes] = card.querySelectorAll('strong, .rarity, .weapon-xp, .route, ul');
    cards[id] = { name, rarity, xp, route, affixes };
    if (id === 'blade') {
      name.id = 'weapon-level';
      rarity.id = 'weapon-rarity';
      xp.id = 'weapon-xp';
      affixes.id = 'weapon-affixes';
    }
  }

  buttons.forEach(button => button.addEventListener('click', () => {
    if (offered) selectRoute(offered, button.dataset.route);
  }));
  levelButtons.forEach((button, index) => button.addEventListener('click', () => selectLevel(index)));
  restart.addEventListener('click', () => location.reload());

  function showChoice(id) {
    if (offered === id) return;
    offered = id;
    choice.hidden = !id;
    if (!id) return;
    const spec = CONFIG.weapons[id];
    title.textContent = `${spec.name}進化 · 1 精英印記`;
    for (const button of buttons) {
      const route = button.dataset.route;
      const preview = document.createElement('small');
      preview.textContent = resolveAffixes(weapons[id], route, passives.get(spec.passive) ?? 0).map(a => formatAffix(a)).join('・');
      button.replaceChildren(`${route} ${spec.routes[route]}`, preview);
    }
  }

  return {
    showLevel(choices, level) {
      if (!choices.length) {
        if (!levelCard.hidden) levelCard.hidden = true;
        shownLevels = null;
        return;
      }
      if (shownLevels === choices) return;
      shownLevels = choices;
      levelTitle.textContent = `修為 Lv${level} · 三選一`;
      levelButtons.forEach((button, index) => {
        button.firstElementChild.textContent = choices[index].label;
        button.lastElementChild.textContent = choices[index].detail;
      });
      levelCard.hidden = false;
      levelButtons[0].focus({ preventScroll: true });
    },
    progress(tokens, run, threshold) {
      xp.value = `修為 Lv${run.level} · ${run.xp}/${threshold}`;
      xpBar.max = threshold;
      xpBar.value = run.xp;
      for (const [id, spec] of Object.entries(CONFIG.weapons)) {
        const weapon = weapons[id];
        const card = cards[id];
        const passive = passives.get(spec.passive) ?? 0;
        if (card.level === weapon.level && card.owned === weapon.owned && card.evolution === weapon.evolution
          && card.passive === passive) continue;
        card.level = weapon.level;
        card.owned = weapon.owned;
        card.evolution = weapon.evolution;
        card.passive = passive;
        card.name.textContent = weapon.owned ? `${spec.name} Lv${weapon.level}` : spec.name;
        card.rarity.textContent = weapon.rarity ?? '';
        card.rarity.dataset.rarity = weapon.rarity ?? '';
        card.xp.textContent = weapon.owned ? '' : '升級自選';
        card.route.textContent = weapon.evolution ? `${weapon.evolution} ${spec.routes[weapon.evolution]}` : '';
        const lines = weapon.owned ? resolveAffixes(weapon, weapon.evolution, passive).map(a => {
          const line = document.createElement('li');
          line.textContent = formatAffix(a);
          return line;
        }) : [];
        card.affixes.replaceChildren(...lines);
      }
      passiveRow.textContent = Object.values(CONFIG.weapons).map(spec => passives.has(spec.passive)
        ? `${spec.passiveName} Lv${passives.get(spec.passive)}` : '空槽').join(' · ');
      tokenCount.value = String(tokens);
    },
    showChoice,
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
        hpText.value = `${hp}/${maxHp}`;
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
    end(won, time, kills) {
      showChoice(null);
      outcome.hidden = false;
      find('#outcome-title').textContent = won ? '勝利' : '身亡';
      find('#outcome-stats').textContent = `存活 ${clockLabel(time)} · 擊倒 ${kills}`;
      restart.focus();
    },
  };
}
