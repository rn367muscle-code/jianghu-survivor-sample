import { CONFIG, formatAffix, resolveAffixes } from './progression.js';

export function clockLabel(seconds) {
  const t = Math.floor(seconds);
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}

export function createHud(weapons, passives, selectRoute) {
  const find = selector => document.querySelector(selector);
  const grid = find('#weapon-hud');
  const passiveRow = find('#passives');
  const tokenCount = find('#elite-tokens');
  const toast = find('#toast');
  const choice = find('#evolution');
  const title = find('#evolution-title');
  const buttons = [...choice.querySelectorAll('button')];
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
      '<p class="weapon-xp"></p><progress class="weapon-bar" aria-label="修為"></progress>' +
      '<div class="route"></div><ul class="affixes"></ul>';
    card.setAttribute('aria-label', spec.name);
    grid.append(card);
    cards[id] = card;
    if (id === 'blade') {
      const ids = ['level', 'rarity', 'xp', 'bar', 'affixes'];
      [...card.querySelectorAll('strong, .rarity, .weapon-xp, progress, ul')]
        .forEach((element, index) => { element.id = `weapon-${ids[index]}`; });
    }
  }

  buttons.forEach(button => button.addEventListener('click', () => {
    if (offered) selectRoute(offered, button.dataset.route);
  }));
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
      preview.textContent = resolveAffixes(weapons[id], route, passives.has(spec.passive)).map(a => formatAffix(a)).join('・');
      button.replaceChildren(`${route} ${spec.routes[route]}`, preview);
    }
  }

  return {
    progress(tokens) {
      for (const [id, spec] of Object.entries(CONFIG.weapons)) {
        const weapon = weapons[id];
        const threshold = weapon.level === CONFIG.maxLevel ? null : CONFIG.threshold(weapon.level);
        const card = cards[id];
        card.querySelector('strong').textContent = weapon.owned ? `${spec.name} Lv${weapon.level}` : spec.name;
        const rarity = card.querySelector('.rarity');
        rarity.textContent = weapon.rarity ?? '';
        rarity.dataset.rarity = weapon.rarity ?? '';
        card.querySelector('.weapon-xp').textContent = !weapon.owned ? `${spec.unlock} 擊倒解鎖`
          : threshold === null ? '修為 MAX' : `修為 ${weapon.xp}/${threshold}`;
        const bar = card.querySelector('progress');
        bar.hidden = !weapon.owned;
        bar.max = threshold ?? 1;
        bar.value = threshold === null ? 1 : weapon.xp;
        card.querySelector('.route').textContent = weapon.evolution ? `${weapon.evolution} ${spec.routes[weapon.evolution]}` : '';
        const lines = weapon.owned ? resolveAffixes(weapon, weapon.evolution, passives.has(spec.passive)).map(a => {
          const line = document.createElement('li');
          line.textContent = formatAffix(a);
          return line;
        }) : [];
        card.querySelector('ul').replaceChildren(...lines);
      }
      passiveRow.textContent = Object.values(CONFIG.weapons).map(spec => passives.has(spec.passive)
        ? spec.passiveName : '空槽').join(' · ');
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
